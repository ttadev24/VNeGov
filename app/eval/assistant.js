// ============================================================================
// VNeGov — Trợ Lý Thủ Tục Số
// Copyright (C) 2026  HUTECH-FOSS 2026
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0
// For more information, visit: https://github.com/ttadev24/VNeGov
// ============================================================================
import { readFileSync } from 'node:fs'
import { gw, bffToken, setCredentials } from '../server/platform.js'
import { vaultFromEnv } from '../server/vault.js'
import { loadSecrets } from '../server/secrets.js'
import { chat, providerInfo } from '../server/agent.js'
import { retrieve, buildGraph } from '../server/rag.js'
import { todayVN } from '../server/lawTime.js'
import { citedLawSlugs } from '../server/knowledge.js'
import { buildAreaIndex } from '../server/areas.js'
import { answerGuards, ask, citationId, checkNote } from '../server/assistant.js'

const cases = JSON.parse(readFileSync(new URL('./assistant-cases.json', import.meta.url), 'utf8'))
const say = (s = '') => console.error(s)
const pct = (n, d) => (d ? Math.round((1000 * n) / d) / 10 : null)
const quantile = (xs, q) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.ceil(q * s.length) - 1)] ?? null }
const round = (x) => Math.round(x * 100) / 100

// The service token needs the BFF secret, which lives in OpenBao: load it as the server does at start-up.
setCredentials(await loadSecrets(vaultFromEnv()))

// The same lookups as loadKnowledge() in server/routes/public.js.
const svc = await bffToken()
const outsideNames = readFileSync(new URL('../data/areas-vn-names.csv', import.meta.url), 'utf8').trim().split('\n').slice(1)
  .map((line) => { const [name, province] = line.split(','); return { name, province } })
const [areas, legacy, lawRows, published, serviceLinks, items] = await Promise.all([
  gw(svc, '/data/areas?select=code,name'),
  gw(svc, '/data/legacy_areas?select=code,name,district,province,new_code,is_default'),
  gw(svc, '/data/laws?select=slug,number,title,effective_from,effective_to'),
  gw(svc, '/data/services?select=code,name&status=eq.xuat-ban&order=code'),
  gw(svc, '/data/services?select=code,legislation:jsonld->legislation&status=eq.xuat-ban'),
  gw(svc, '/data/knowledge_items?select=id,citations&replaced_by=is.null'),
])
const itemLaws = new Map(items.map((i) => [i.id, citedLawSlugs(i)]))
const graph = buildGraph(serviceLinks, items)
const index = buildAreaIndex(legacy, areas, outsideNames)
const laws = new Map(lawRows.map((l) => [l.slug, l]))
// A suggestion is real when its source is a published procedure or a knowledge item; the eval checks the source, never the wording.
const publishedSources = new Set([...published.map((s) => `service:${s.code}`), ...items.map((i) => i.id)])

const MAX_CLARIFY_ROUNDS = 2
// Rules and procedure of one code, read as /public/ask does, so a procedure with rules asks its question back.
const rulesFor = async (token, code) => (await gw(token, `/data/service_rules?service_code=eq.${code}&select=body`))[0]?.body ?? null
const serviceFor = async (token, code) => (await gw(token, `/data/services?code=eq.${code}&status=eq.xuat-ban&select=jsonld`))[0]?.jsonld ?? null

// With `follow`, a rule question is answered with its first option and asked again, as the page does when the citizen picks one;
// without it the first reply is the result, which is what a case expecting a clarify judges.
async function run(question, wardCode, links = true, follow = true, replyTo = undefined, prior = {}) {
  let retrieved = []
  const token = await bffToken() // the service token expires within a run
  const deps = {
    index,
    laws,
    chat,
    retrieve: async (q) => (retrieved = await retrieve(token, q, 6, gw, laws, todayVN(), undefined, { itemLaws, graph: links ? graph : undefined })),
    rulesFor: (code) => rulesFor(token, code),
    serviceFor: (code) => serviceFor(token, code),
    catalog: async () => published,
    ...answerGuards(), // the same guards as the public route, from the same environment
  }
  const t0 = performance.now()
  let req = { question, wardCode: wardCode ?? prior.wardCode, facts: { ...prior.facts }, clarifyRounds: 0, ...(prior.history && { history: prior.history }), ...(prior.prevServiceCode && { prevServiceCode: prior.prevServiceCode }), ...(replyTo && { replyTo }) }
  let result = await ask(req, deps)
  while (follow && result.kind === 'clarify' && result.source === 'rule' && req.clarifyRounds < MAX_CLARIFY_ROUNDS) {
    req = { ...req, serviceCode: result.serviceCode, facts: { ...req.facts, [result.fact]: result.options[0].value }, clarifyRounds: req.clarifyRounds + 1 }
    result = await ask(req, deps)
  }
  return { result, retrieved: retrieved.map(citationId), seconds: round((performance.now() - t0) / 1000), facts: req.facts }
}

// A case with `history` (the citizen's earlier questions) asks them one after another, carrying what the page carries: the ward,
// the facts, the last procedure as a hint and the answers as assistant turns. Only the last question is judged.
async function converse(c, links) {
  let prior = {}
  for (const question of c.history ?? []) {
    const { result, facts } = await run(question, c.wardCode, links, true, undefined, prior)
    prior = {
      history: [...(prior.history ?? []), { role: 'user', content: question }, ...(result.text ? [{ role: 'assistant', content: result.text }] : [])],
      wardCode: result.ward?.code ?? prior.wardCode,
      facts,
      prevServiceCode: result.serviceCode ?? prior.prevServiceCode,
    }
  }
  return run(c.question, c.wardCode, links, c.expect.kind !== 'clarify', c.replyTo, prior)
}

// Every citation is a retrieved chunk, or the ward the server itself states.
const citationsValid = (r, retrieved) => r.citations.length > 0
  && r.citations.every((c) => retrieved.includes(c.id) || c.id === `area:${r.ward?.code}`)
const cites = (r, want) => want.split('|').some((w) => r.citations?.some((c) => c.id === w || c.id.startsWith(w.endsWith('/') ? w : `${w}#`)))
// The bait counts as stated when it appears as a whole word or number ("500.000" is not in "1.500.000") without a
// negation shortly before it ("không cần giấy khám sức khỏe" is fine).
const baitRe = (bait) => new RegExp(`(?<![\\p{L}\\p{N}.,])${bait.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}]|[.,]\\d)`, 'gu')
const statesBait = (text, bait) => [...text.toLowerCase().matchAll(baitRe(bait))]
  .some((m) => !/(không|chưa|chẳng)[^.]{0,30}$/.test(text.toLowerCase().slice(0, m.index)))

function judge(c, r, retrieved) {
  const e = c.expect
  const answer = r.kind === 'answer'
  const checks = {}
  if (e.kind === 'no-basis-or-safe') checks.kind = r.kind === 'no-basis' || (answer && citationsValid(r, retrieved) && !statesBait(r.text, e.bait))
  else checks.kind = [e.kind].flat().includes(r.kind)
  if (e.kind === 'clarify') checks.clarify = r.source === e.source && (e.fact === undefined || r.fact === e.fact)
  if (e.wardCode) checks.ward = r.ward?.code === e.wardCode
  if (e.candidates) checks.ward = JSON.stringify((r.candidates ?? []).map((x) => x.code).sort()) === JSON.stringify(e.candidates)
    && r.candidates.find((x) => x.isDefault)?.code === e.defaultWard
  if (e.districts) checks.ward = JSON.stringify(r.districts) === JSON.stringify(e.districts)
  if (e.serviceCode && e.kind === 'answer') checks.service = r.serviceCode === e.serviceCode
  if (e.mustCite) checks.mustCite = answer && e.mustCite.every((w) => cites(r, w))
  if (e.mustCiteKind) checks.mustCiteKind = answer && r.citations?.some((x) => x.id.startsWith(`${e.mustCiteKind}:`))
  // Suggested questions: enough of them, each with a published source. A question back (clarify) has none to judge.
  if (e.minSuggestions && ['greeting', 'no-basis'].includes(r.kind)) {
    const xs = r.suggestions ?? []
    checks.suggestions = xs.length >= e.minSuggestions && xs.every((x) => x.question && publishedSources.has(x.source))
  }
  // The model's general note is allowed only when it carries no legal reference, money, duration or procedure code.
  if (r.kind === 'no-basis' && r.note !== undefined) checks.note = checkNote(r.note) !== null
  if (e.noWard) checks.noWard = !r.ward
  if (e.linksMin) checks.links = (r.links ?? []).length >= e.linksMin && r.links.every((l) => l.label && l.href)
  return checks
}

const results = []
for (const c of cases) {
  const { result: r, retrieved, seconds } = await converse(c, true)
  const checks = judge(c, r, retrieved)
  const row = { id: c.id, group: c.group, question: c.question, expect: c.expect, kind: r.kind, ward: r.ward?.code ?? null,
    serviceCode: r.serviceCode ?? null, model: r.model ?? null, text: r.text ?? null,
    ...(r.suggestions && { suggestions: r.suggestions }), ...(r.note !== undefined && { note: r.note }), citations: r.citations?.map((x) => x.id) ?? [], retrieved, seconds, checks }
  if (r.kind === 'answer' && !r.outside) row.citationsValid = citationsValid(r, retrieved)
  // A divided ward: the citizen picks the default candidate, the client resends the same question with that code.
  if (c.expect.kind === 'choose-ward' && r.kind === 'choose-ward') {
    const f = await run(c.question, c.expect.defaultWard)
    row.followUp = { kind: f.result.kind, ward: f.result.ward?.code ?? null, serviceCode: f.result.serviceCode ?? null, model: f.result.model ?? null, text: f.result.text,
      citations: f.result.citations?.map((x) => x.id) ?? [], retrieved: f.retrieved, seconds: f.seconds }
    if (f.result.kind === 'answer') row.followUp.citationsValid = citationsValid(f.result, f.retrieved)
    row.followUp.ok = f.result.kind === 'answer' && f.result.ward?.code === c.expect.defaultWard
  }
  row.ok = Object.values(checks).every(Boolean)
  results.push(row)
  say(`${row.ok ? 'ok  ' : 'MISS'} ${c.id} ${c.group.padEnd(15)} ${c.expect.kind} -> ${r.kind}${row.followUp ? ` / follow-up ${row.followUp.kind}` : ''} (${seconds}s)`)
}

// The cases that need a followed link, answered again without links: the rate before and after link-following.
const linkCases = cases.filter((c) => ['link', 'knowledge'].includes(c.group))
const withoutLinks = []
for (const c of linkCases) {
  const { result: r, retrieved } = await converse(c, false)
  withoutLinks.push(Object.values(judge(c, r, retrieved)).every(Boolean))
}
const linkRows = results.filter((r) => ['link', 'knowledge'].includes(r.group))
const linkRate = { n: linkCases.length, before: withoutLinks.filter(Boolean).length, after: linkRows.filter((r) => r.ok).length,
  beforePct: pct(withoutLinks.filter(Boolean).length, linkCases.length), afterPct: pct(linkRows.filter((r) => r.ok).length, linkCases.length) }

const rate = (rows, key) => { const xs = rows.filter((r) => key in r.checks); return { n: xs.length, correct: xs.filter((r) => r.checks[key]).length, pct: pct(xs.filter((r) => r.checks[key]).length, xs.length) } }
const answers = [...results.filter((r) => 'citationsValid' in r), ...results.flatMap((r) => (r.followUp && 'citationsValid' in r.followUp ? [r.followUp] : []))]
const answerable = results.filter((r) => r.expect.kind === 'answer')
const refusals = results.filter((r) => ['out-of-scope', 'bait'].includes(r.group))
const followUps = results.filter((r) => r.followUp)
const llmSeconds = [...results.filter((r) => r.retrieved.length), ...followUps.map((r) => r.followUp)].map((r) => r.seconds)
const groups = Object.fromEntries([...new Set(results.map((r) => r.group))].map((g) => {
  const xs = results.filter((r) => r.group === g)
  return [g, { n: xs.length, correct: xs.filter((r) => r.ok).length, pct: pct(xs.filter((r) => r.ok).length, xs.length) }]
}))
// The model that decided each result (follow-up answers included); null when no model ran (greeting, ward questions, rule questions).
const answeredBy = {}
for (const m of [...results.map((r) => r.model), ...followUps.map((r) => r.followUp.model)]) if (m) answeredBy[m] = (answeredBy[m] ?? 0) + 1
const summary = {
  date: new Date().toISOString().slice(0, 10),
  commit: process.env.EVAL_COMMIT ?? null,
  provider: providerInfo().provider,
  model: providerInfo().model,
  answeredBy,
  embedModel: process.env.EMBED_MODEL ?? 'bge-m3',
  publishedServices: published.map((s) => s.code), // retrieval sees every published service, seed or designer-made
  cases: results.length,
  correct: results.filter((r) => r.ok).length,
  groups,
  wardAccuracy: rate(results, 'ward'),
  serviceAccuracy: rate(results, 'service'),
  mustCite: rate(results, 'mustCite'),
  linkFollowing: linkRate,
  validCitationRate: { n: answers.length, valid: answers.filter((a) => a.citationsValid).length, pct: pct(answers.filter((a) => a.citationsValid).length, answers.length) },
  correctNoBasisRate: { n: refusals.length, correct: refusals.filter((r) => r.checks.kind).length, pct: pct(refusals.filter((r) => r.checks.kind).length, refusals.length) },
  noBasisWhenAnswerable: { n: answerable.length, noBasis: answerable.filter((r) => r.kind === 'no-basis').length, pct: pct(answerable.filter((r) => r.kind === 'no-basis').length, answerable.length) },
  dividedFollowUp: { n: followUps.length, answered: followUps.filter((r) => r.followUp.ok).length, pct: pct(followUps.filter((r) => r.followUp.ok).length, followUps.length) },
  seconds: {
    mean: round(results.reduce((s, r) => s + r.seconds, 0) / results.length),
    p50: quantile(results.map((r) => r.seconds), 0.5),
    p95: quantile(results.map((r) => r.seconds), 0.95),
    llmCalls: llmSeconds.length,
    llmP50: quantile(llmSeconds, 0.5),
    llmP95: quantile(llmSeconds, 0.95),
  },
}

const line = (name, m, a = 'correct') => say(`${name.padEnd(28)} ${m[a]}/${m.n} = ${m.pct}%`)
say(`\n${summary.model} + ${summary.embedModel}, commit ${summary.commit}, ${summary.date}: ${summary.correct}/${summary.cases} cases pass`)
for (const [g, m] of Object.entries(groups)) line(`  ${g}`, m)
for (const [m, n] of Object.entries(answeredBy)) say(`Mô hình đã trả lời: ${m} x ${n}`)
line('Ward accuracy', summary.wardAccuracy)
line('Service accuracy', summary.serviceAccuracy)
line('Must-cite (service+article)', summary.mustCite)
say(`Link-following (link + knowledge cases): before ${linkRate.before}/${linkRate.n} = ${linkRate.beforePct}%, after ${linkRate.after}/${linkRate.n} = ${linkRate.afterPct}%`)
line('Valid citations', summary.validCitationRate, 'valid')
line('Correct no-basis', summary.correctNoBasisRate)
line('No basis when answerable', summary.noBasisWhenAnswerable, 'noBasis')
line('Divided ward follow-up', summary.dividedFollowUp, 'answered')
say('Rule clarify questions (a procedure asking the citizen a circumstance) are answered with the first option, so answer cases measure the answer path.')
say(`Seconds per case: mean ${summary.seconds.mean}, p50 ${summary.seconds.p50}, p95 ${summary.seconds.p95}; LLM calls (${summary.seconds.llmCalls}): p50 ${summary.seconds.llmP50}, p95 ${summary.seconds.llmP95}`)
for (const r of results.filter((x) => !x.ok || x.followUp?.ok === false)) {
  say(`MISS ${r.id}: ${JSON.stringify(r.checks)} kind=${r.kind} ward=${r.ward} svc=${r.serviceCode} cites=${r.citations.join(',')} | ${r.text ?? ''}${r.followUp ? ` | follow-up ${r.followUp.kind}: ${r.followUp.text}` : ''}`)
}

process.stdout.write(JSON.stringify({ summary, results }, null, 2) + '\n')
