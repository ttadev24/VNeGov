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
import { forGood, GENERIC_ERROR, HttpError } from '../forms.js'
import { normalizeCode } from '../codes.js'
import { speechFor } from '../speech.js'
import { embed as embedTexts, sourceIdOf } from '../rag.js'
import { lawInForce, todayVN } from '../lawTime.js'
import { citedLawSlugs } from '../knowledge.js'
import { cvOnly, ldOnly, staffAny } from '../roles.js'
import { listDrafts } from '../drafts.js'
import {
  submitQuestion, submitPrecheckQuestion, publicView, createSimilar, loadLawMaps, draftWithAi, saveDraft, approveQuestion, itemCitations,
  staffRow, lastAskedAt, loadQuestion, claim, moveAndComplete, ruleSetFor, readableFacts, OPEN, STAFF_COLUMNS, NOT_CHECKED,
  setNotifyEmail, clearNotifyEmail, withoutBody,
} from '../questions.js'
import { checklistRow } from '../checklists.js'
import { createMailer, dailyMax, mailBudget, mailOn } from '../mail.js'
import { enterClarify, askCitizen, citizenMessage, clarifyClock, durationMs } from '../clarify.js'
import { ruleSuggestion } from '../clarifySuggest.js'
import { ruleFacts } from '../precheck.js'
import { draftBody, draftQuestion } from '../officerDraft.js'
import { paperNames } from '../officerHistory.js'
import { catalogOf, FORM_PREFIX } from '../paperCatalog.js'
import { chat as agentChat } from '../agent.js'
import { afterAnswer } from '../answerSuggest.js'
import { clusterText, sameCase } from '../questionClusters.js'

const NOT_FOUND = 'Không tìm thấy câu hỏi với mã này'
const TOO_MANY_WITH_EMAIL = 'Bạn đã gửi nhiều câu hỏi kèm email, hãy thử lại sau một giờ'
const givesAddress = (email) => (typeof email === 'string' ? email.trim() !== '' : email !== undefined && email !== null)

const questionCode = (raw) => {
  const code = normalizeCode(raw)
  if (!code?.startsWith('HD-')) throw new HttpError(404, NOT_FOUND)
  return code
}

const enc = encodeURIComponent
const MAX_SUGGESTED = 3
const MAX_REMEMBERED = 200
const PENDING_MEMORY_MS = 60_000
// Ids named in one read of merged questions, so the address stays short however long the queue is.
const IDS_PER_READ = 100

const ITEM_ID = /^KT-\d{4,6}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MAX_ATTACHED = 20
const BAD_IDS = `Hãy chọn từ 1 đến ${MAX_ATTACHED} câu hỏi khác nhau`
const NO_ITEM = 'Không tìm thấy mục tri thức còn hiệu lực'
const LAPSED_ITEM = 'Mục tri thức này trích luật đã hết hiệu lực, hãy soạn câu trả lời mới'
const SORTED = 'Câu hỏi đã được phân loại'
const NOT_YOUR_DRAFT = 'Câu hỏi này do cán bộ khác đang soạn, nên không soạn nháp AI thay được.'
// Why the attach sheet locks a row: only a question that is still new can be attached.
const LOCKED = { 'dang-soan': 'Đang soạn', 'lam-ro': 'Đang làm rõ', 'cho-dan': 'Đang làm rõ', 'cho-duyet': 'Chờ duyệt' }

const isItemId = (value) => typeof value === 'string' && ITEM_ID.test(value)
const isIdList = (ids) => Array.isArray(ids) && ids.length >= 1 && ids.length <= MAX_ATTACHED
  && ids.every((id) => typeof id === 'string' && UUID.test(id)) && new Set(ids.map((id) => id.toLowerCase())).size === ids.length

// A stored message as staff read it: who wrote, the text, when, and the choices the department offered.
const messageView = (m) => ({ from: m.sender, text: m.body, at: m.at, ...(Array.isArray(m.options) && m.options.length ? { options: m.options } : {}) })

// When the reminder goes and when the wait ends, counted from the start of the wait; only a waiting question has them.
const waitClock = (row) => {
  if (row.status !== 'cho-dan' || !row.waiting_since) return { remindAt: null, expiresAt: null }
  const since = new Date(row.waiting_since).getTime()
  const { remindAfter, waitLimit } = clarifyClock()
  return { remindAt: new Date(since + durationMs(remindAfter)).toISOString(), expiresAt: new Date(since + durationMs(waitLimit)).toISOString() }
}

// The deadline of a cluster: the earliest among its questions, leaving out those that wait for the citizen, whose clock stands still.
const earliestDue = (rows) => rows.filter((r) => r.status !== 'cho-dan').map((r) => r.due_at).sort((a, b) => new Date(a) - new Date(b))[0] ?? null

// A cluster as the desk reads it; its people are its questions and every question merged into one of them.
function clusterView({ id, rows }, merged, knowledge) {
  const [first] = rows
  return {
    id,
    representative: { id: first.id, code: first.code, question: first.question },
    serviceCode: first.context?.serviceCode ?? null,
    people: rows.reduce((n, r) => n + 1 + (merged.get(r.id) ?? 0), 0),
    dueAt: earliestDue(rows),
    rows: rows.map((r) => r.id),
    knowledge: knowledge.get(id) ?? null,
  }
}

// Suggested entries are an extra: when they cannot be made, the log says so and the caller goes on without them.
const warnNoSuggestions = (log, err) => log.warn({ err: err.message, detail: err.detail }, 'knowledge suggestions unavailable')

// The claim itself requires the stored checks to have passed, so a failing draft saved a moment earlier cannot be submitted.
const PASSED = '&checks->>citations=eq.true&checks->>numbers=eq.true&checks->>inForce=eq.true'

export default async function questionRoutes(app, {
  gw, bffToken, signer, now = () => new Date(), chat = agentChat, localChat, catalog, retrieve, sync, recheck, embed = embedTexts,
  env = process.env, mailer = createMailer({ env }), budget = mailBudget({ dailyMax: dailyMax(env) }),
}) {
  const similar = createSimilar({ embed, log: app.log })
  // The server decides what may be spoken; the browser only asks for it. The answer, and the Sở's question while it waits for the
  // citizen, which Chữ lớn reads aloud; every route that returns the view signs them, so no reply takes the reading away.
  const spoken = (view) => {
    if (!view || !signer) return view
    const sign = (part) => ({ ...part, speech: speechFor(part.text, signer) })
    return { ...view, ...(view.answer && { answer: sign(view.answer) }), ...(view.ask && { ask: sign(view.ask) }) }
  }

  // The declaration forms depend on the published procedures, so they are read only when a form code is among the papers. Unreadable,
  // the forms drop out of the names (the document types and "Giấy tờ khác" still resolve) and the page still opens.
  async function paperCatalogFor(codes, log, token) {
    if (!codes.some((c) => c.startsWith(FORM_PREFIX))) return catalogOf([])
    try {
      return catalogOf((await catalog.publishedServices(token ?? await bffToken())).map((r) => r.jsonld))
    } catch (err) {
      log.warn({ errName: err?.name }, 'published procedures unreadable; paper names are given without the forms')
      return catalogOf([])
    }
  }

  // The other cases with the rule question they answer, and the papers the machine did not know: only what the citizen wrote.
  const precheckView = (precheck, ruleSet) => (precheck
    ? { others: Object.entries(precheck.others ?? {}).map(([id, text]) => ({ id, question: ruleSet?.facts?.find((f) => f.id === id)?.question ?? id, text })), papers: precheck.papers ?? [] }
    : null)

  // A usage count is not worth losing the citizen's question over.
  async function countUse(req, svc, serviceCode) {
    try {
      await gw(svc, '/data/usage_events', { method: 'POST', body: { kind: 'gui-can-bo', service_code: serviceCode ?? null, ward_code: null } })
    } catch (err) {
      req.log.warn({ err, detail: err.detail }, 'usage event not recorded')
    }
  }

  // A question with an address sends a mail, so it also counts against five an hour from one IP, as setting the address on the
  // track page does: the day's mails cannot be spent from one place. A question without an address, or without SMTP, does not count.
  const withAddress = app.createRateLimit({ max: 5, timeWindow: '1 hour' })

  app.post('/public/questions', { bodyLimit: 16384, config: { rateLimit: { max: 5, timeWindow: '1 minute' } } }, async (req) => {
    const { question, context, email, checklist, lines } = req.body ?? {}
    const svc = await bffToken()
    // A pre-check question mails the address saved with the file, never the one in the body, so the file decides whether it counts.
    const saved = typeof checklist === 'string' ? normalizeCode(checklist) : null
    const addressed = typeof checklist === 'string'
      ? mailOn(env) && saved?.startsWith('PCB-') && Boolean((await checklistRow({ gw, svc, code: saved }))?.notify_email)
      : givesAddress(email)
    if (mailOn(env) && addressed && (await withAddress(req)).isExceeded) throw new HttpError(429, TOO_MANY_WITH_EMAIL)
    // A pre-check question is made from the saved file alone: what the page sent as context, email or text is not used.
    if (typeof checklist === 'string') {
      const made = await submitPrecheckQuestion({ gw, token: svc, code: checklist, lines, now, log: req.log, env, mailer, budget })
      await countUse(req, svc, null)
      return made
    }
    // Only a pre-check file sets context.precheck, after hiding numbers; a page cannot.
    const { precheck: _forged, ...plain } = context && typeof context === 'object' ? context : {}
    const made = await submitQuestion({ gw, token: svc, question, context: plain, email, now, log: req.log, env, mailer, budget })
    await countUse(req, svc, context?.serviceCode)
    return made
  })

  // Capped at 7 seconds inside draftQuestion, so the page always gets an answer; a model failure is a 200 with the last question.
  app.post('/public/questions/draft', { bodyLimit: 16384, config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req) => {
    const body = draftBody(req.body)
    return draftQuestion({ ...body, catalog: await paperCatalogFor(body.papers, req.log), chat, log: req.log })
  })

  // The tracking page reads every 5 seconds while open (12 a minute); 120 leaves room for several tabs or a shared address. The
  // read changes nothing and codes cannot be guessed, so a higher limit opens nothing.
  app.get('/public/questions/:code', { config: { rateLimit: { max: 120, timeWindow: '1 minute' } } }, async (req, reply) => {
    const view = await publicView({ gw, token: await bffToken(), code: questionCode(req.params.code), env })
    if (!view) throw new HttpError(404, NOT_FOUND)
    reply.header('Cache-Control', 'no-store')
    return spoken(view)
  })

  app.post('/public/questions/:code/reply', { bodyLimit: 4096, config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const code = questionCode(req.params.code)
    const svc = await bffToken()
    await citizenMessage({ gw, token: svc, code, text: req.body?.text, choice: req.body?.choice, now, log: req.log })
    reply.header('Cache-Control', 'no-store')
    return spoken(await publicView({ gw, token: svc, code, env }))
  })

  // The address lives only in the body and the notify_email column: never in a path, a log or an answer, which says only whether
  // there is one. Five an hour from one IP, as for the checklist mail.
  app.put('/public/questions/:code/email', { bodyLimit: 1024, config: { rateLimit: { max: 5, timeWindow: '1 hour' } } }, async (req, reply) => {
    const code = questionCode(req.params.code)
    const svc = await bffToken()
    await setNotifyEmail({ gw, token: svc, code, email: req.body?.email, mailer, budget, env, log: req.log })
    reply.header('Cache-Control', 'no-store')
    return spoken(await publicView({ gw, token: svc, code, env }))
  })

  app.delete('/public/questions/:code/email', { config: { rateLimit: { max: 5, timeWindow: '1 hour' } } }, async (req, reply) => {
    const code = questionCode(req.params.code)
    const svc = await bffToken()
    await clearNotifyEmail({ gw, token: svc, code })
    reply.header('Cache-Control', 'no-store')
    return spoken(await publicView({ gw, token: svc, code, env }))
  })

  // Knowledge items close to the question whose laws all apply today, so an officer never attaches an answer that has gone stale.
  // Throws when the text cannot be embedded: that is not the same as finding nothing.
  async function suggestedKnowledge(svc, row, lawMaps) {
    const [vectors, { laws, itemLaws, itemTitles }] = await Promise.all([similar.vectors([clusterText(row)]), lawMaps ?? loadLawMaps(gw, svc)])
    const [vector] = vectors ?? []
    if (!vector) throw new Error('question embeddings unavailable')
    const today = todayVN(now())
    const rows = await gw(svc, '/data/rpc/match_chunks', { method: 'POST', body: { query_embedding: JSON.stringify(vector), k: 12 } })
    const best = new Map()
    for (const c of rows) {
      if (c.source_kind !== 'hoi-dap') continue
      const id = sourceIdOf(c.source_id)
      const cited = itemLaws.get(id)
      if (!cited || !cited.every((slug) => laws.has(slug) && lawInForce(laws.get(slug), today))) continue
      if (!best.has(id)) best.set(id, c.score)
    }
    return [...best.keys()].slice(0, MAX_SUGGESTED).map((id) => ({ id, title: itemTitles.get(id), score: best.get(id) }))
  }

  // The desk reloads itself, so what was found for a text is remembered until a newer knowledge entry is approved. That entry can
  // be searched only once it is indexed, so what is found before then is remembered for a minute only. A law can lapse at
  // midnight in Vietnam, so nothing found is kept past the day it was found on.
  const remembered = new Map()

  /** Map cluster id -> the first entry suggested for its representative; a cluster whose lookup failed is left out. */
  async function clusterKnowledge(svc, clusters, log) {
    if (!clusters.length) return new Map()
    const [newest] = await gw(svc, '/data/knowledge_items?select=id,approved_at&order=approved_at.desc&limit=1')
    if (!newest) return new Map()
    const day = todayVN(now())
    const asked = clusters.map(({ id, rows: [row] }) => ({ id, row, key: `${clusterText(row)}|${newest.approved_at}|${day}` }))
    const at = now().getTime()
    const found = new Map(asked.filter((a) => remembered.get(a.key)?.until > at).map((a) => [a.key, remembered.get(a.key).entry]))
    const missing = new Map(asked.filter((a) => !found.has(a.key)).map((a) => [a.key, a.row]))
    // A search that cannot start must not take away what is already remembered.
    const reads = missing.size && await Promise.all([
      gw(svc, `/data/chunks?source_kind=eq.hoi-dap&source_id=like.${enc(`${newest.id}*`)}&embedding=not.is.null&select=source_id&limit=1`),
      loadLawMaps(gw, svc),
    ]).catch((err) => { warnNoSuggestions(log, err) })
    if (reads) {
      const [indexed, lawMaps] = reads
      await Promise.all([...missing].map(async ([key, row]) => {
        try {
          const [first] = await suggestedKnowledge(svc, row, lawMaps)
          const entry = first ? { id: first.id, title: first.title } : null
          found.set(key, entry)
          if (!remembered.has(key) && remembered.size >= MAX_REMEMBERED) remembered.clear()
          remembered.set(key, { entry, until: indexed.length ? Infinity : now().getTime() + PENDING_MEMORY_MS })
        } catch (err) {
          warnNoSuggestions(log, err)
        }
      }))
    }
    return new Map(asked.map((a) => [a.id, found.get(a.key)]))
  }

  /** Map question id -> how many questions were merged into it. */
  async function mergedCounts(svc, rows) {
    const batches = Array.from({ length: Math.ceil(rows.length / IDS_PER_READ) }, (_, i) => rows.slice(i * IDS_PER_READ, (i + 1) * IDS_PER_READ))
    const merged = await Promise.all(batches.map((batch) => gw(svc, `/data/questions?merged_into=in.${enc(`(${batch.map((r) => r.id).join(',')})`)}&select=merged_into`)))
    const counts = new Map()
    for (const { merged_into: into } of merged.flat()) counts.set(into, (counts.get(into) ?? 0) + 1)
    return counts
  }

  // Map procedure code -> its name, read in one call for the codes the rows carry. The names are an extra: when they cannot be
  // read, the log says so and the queue still opens, with the codes alone.
  async function serviceNames(svc, rows, log) {
    const codes = [...new Set(rows.map((r) => r.context?.serviceCode).filter((c) => typeof c === 'string' && c))]
    if (!codes.length) return new Map()
    try {
      const list = await gw(svc, `/data/services?code=in.${enc(`(${codes.map((c) => `"${c.replace(/["\\]/g, '')}"`).join(',')})`)}&select=code,name`)
      return new Map(list.map((sv) => [sv.code, sv.name]))
    } catch (err) {
      log.warn({ err: err.message }, 'procedure names unavailable')
      return new Map()
    }
  }

  const openRows = async (svc, statuses = OPEN) => gw(svc, `/data/questions?status=in.${enc(`(${statuses.join(',')})`)}&select=${STAFF_COLUMNS},drafted_by&order=due_at.asc,created_at.asc`)

  app.get('/api/questions', { preHandler: staffAny }, async (req) => {
    const { status } = req.query ?? {}
    if (status !== undefined && !OPEN.includes(status)) throw new HttpError(400, 'Trạng thái không hợp lệ')
    const svc = await bffToken()
    const open = await openRows(svc)
    const rows = status ? open.filter((r) => r.status === status) : open
    // Closeness is counted among every open question, not only the filtered ones.
    const counts = await similar.counts(open)
    const at = now()
    const [asked, names] = await Promise.all([lastAskedAt(gw, svc, rows), serviceNames(svc, rows, req.log)])
    const serviceOf = (r) => (r.context?.serviceCode ? { code: r.context.serviceCode, name: names.get(r.context.serviceCode) ?? null } : null)
    // The queue card names the drafter and counts the waiting time from when the question came (DESIGN.md section 5, Queue card);
    // the dashboard names the procedure each question is about.
    return rows.map((r) => ({ ...staffRow(r, at, asked.get(r.id)), similarCount: counts.get(r.id) ?? 0, draftedBy: r.drafted_by ?? null, createdAt: r.created_at, service: serviceOf(r) }))
  })

  app.get('/api/questions/clusters', { preHandler: staffAny }, async (req) => {
    const svc = await bffToken()
    const open = await openRows(svc)
    const [{ clusters, singles, grouped, capped }, merged] = await Promise.all([similar.clusters(open), mergedCounts(svc, open)])
    // Without embeddings nothing is searched; a card past the limit is not compared, so it gets no suggestion either.
    const knowledge = grouped
      ? await clusterKnowledge(svc, clusters, req.log).catch((err) => { warnNoSuggestions(req.log, err); return new Map() })
      : new Map()
    return { clusters: [...clusters, ...singles].map((c) => clusterView(c, merged, knowledge)), grouped, capped }
  })

  // The entry an officer may hand to a citizen, read again at every use: not replaced, and every law it cites applies today.
  // Fail closed, as retrieval does.
  async function attachableItem(svc, knowledgeId) {
    const [item] = isItemId(knowledgeId) ? await gw(svc, `/data/knowledge_items?id=eq.${enc(knowledgeId)}&replaced_by=is.null&select=id,title,answer,citations`) : []
    if (!item) throw forGood(400, NO_ITEM)
    const { laws } = await loadLawMaps(gw, svc)
    const today = todayVN(now())
    if (!citedLawSlugs(item).every((slug) => laws.has(slug) && lawInForce(laws.get(slug), today))) throw forGood(400, LAPSED_ITEM)
    return { item, laws }
  }

  // The files waiting for an attached question, or for one merged into it, are checked once for each procedure those pre-check
  // questions belong to, always under the attached question's code, which covers the merged ones. Unreadable merged questions
  // leave its own files to be checked.
  async function recheckAttached({ svc, row, log }) {
    const merged = await gw(svc, `/data/questions?merged_into=eq.${enc(row.id)}&select=context`)
      .catch((err) => { log.error({ err, detail: err.detail }, 'questions merged into an attached question not read'); return [] })
    const procedures = new Set([row, ...merged].filter((q) => q.context?.precheck).map((q) => q.context.serviceCode))
    await Promise.all([...procedures].map(async (serviceCode) => recheck?.(serviceCode, row.code)))
  }

  // The question an entry came from: the earliest one answered with it that has a drafter, which an attached question never has.
  // The sheet compares cases with it and an attach copies its draft, so both ask here.
  const originOf = async (svc, itemId) => (await gw(svc, `/data/questions?knowledge_id=eq.${enc(itemId)}&drafted_by=not.is.null&draft=not.is.null&order=answered_at.asc&limit=1&select=draft,context`))[0]

  // Answers a new question with an approved entry. The move is made only from 'moi', so two officers cannot both attach one.
  async function attachOne({ svc, row, knowledgeId, log }) {
    if (row.status !== 'moi') throw forGood(409, SORTED)
    const { item, laws } = await attachableItem(svc, knowledgeId)
    // With no drafted question, any other answered with this entry still holds its draft.
    const source = await originOf(svc, item.id)
      ?? (await gw(svc, `/data/questions?knowledge_id=eq.${enc(item.id)}&draft=not.is.null&select=draft&limit=1`))[0]
    // The citizen reads the answer from the question's draft, so it is copied from the question that was answered with this item.
    const draft = source?.draft ?? { title: item.title, text: item.answer, citations: await itemCitations({ gw, token: svc, item, laws }) }
    const patch = { status: 'da-tra-loi', knowledge_id: item.id, draft, answered_at: now().toISOString() }
    await moveAndComplete({ gw, token: svc, row, from: 'moi', patch, taskKey: 'phan-loai', variables: { action: 'attach' }, log })
    // Nobody waits for the re-check, and its failure leaves the answer in place.
    recheckAttached({ svc, row, log }).catch((err) => log.error({ err }, 're-check after attaching an answer failed'))
  }

  // What the officer reviews before handing an entry to a cluster. A row is the same case only when it matches the question the
  // entry came from (originOf).
  app.get('/api/questions/clusters/:id/attach', { preHandler: cvOnly }, async (req) => {
    const svc = await bffToken()
    const { clusters, singles } = await similar.clusters(await openRows(svc))
    const cluster = [...clusters, ...singles].find((c) => c.id === req.params.id)
    if (!cluster) throw new HttpError(404, 'Không tìm thấy câu hỏi')
    const { item } = await attachableItem(svc, req.query?.knowledge)
    const origin = await originOf(svc, item.id)
    const ruleSet = await ruleSetFor(gw, svc, origin?.context?.serviceCode, req.log)
    return {
      knowledge: { id: item.id, title: item.title, answer: item.answer },
      rows: cluster.rows.map((r) => ({
        id: r.id, code: r.code, question: r.question, ...sameCase(origin?.context, r.context, ruleSet),
        attachable: r.status === 'moi', reason: LOCKED[r.status] ?? null,
      })),
    }
  })

  // One at a time, each question and the entry read afresh: one that cannot be attached is reported and stops no other. A question
  // already answered with this entry (an earlier send whose answer was lost, or another officer) is reported attached.
  app.post('/api/questions/attach', { preHandler: cvOnly, bodyLimit: 8192 }, async (req) => {
    const { knowledgeId, ids } = req.body ?? {}
    if (!isItemId(knowledgeId)) throw new HttpError(400, NO_ITEM)
    if (!isIdList(ids)) throw new HttpError(400, BAD_IDS)
    const svc = await bffToken()
    const results = []
    for (const id of ids) {
      try {
        const row = await loadQuestion(gw, svc, id)
        if (row.status !== 'da-tra-loi' || row.knowledge_id !== knowledgeId) await attachOne({ svc, row, knowledgeId, log: req.log })
        results.push({ id, ok: true })
      } catch (err) {
        // As the error handler does: only a message written for users leaves the server.
        const ours = err instanceof HttpError
        if (!ours || err.status >= 500) req.log.error({ err: withoutBody(err), detail: err.detail, id }, 'question not attached')
        results.push({ id, ok: false, error: ours ? err.message : GENERIC_ERROR, ...(err.final && { final: true }) })
      }
    }
    return { results }
  })

  app.get('/api/questions/:id', { preHandler: staffAny }, async (req) => {
    const svc = await bffToken()
    const row = await loadQuestion(gw, svc, req.params.id)
    const [messages, open] = await Promise.all([
      gw(svc, `/data/question_messages?question_id=eq.${enc(row.id)}&select=sender,body,at,options&order=at.asc,id.asc`),
      openRows(svc),
    ])
    const history = row.context?.history
    const [knowledge, near, ruleSet, papers] = await Promise.all([
      suggestedKnowledge(svc, row).catch((err) => { warnNoSuggestions(req.log, err); return [] }),
      similar.near(row, open),
      ruleSetFor(gw, svc, row.context?.serviceCode, req.log),
      history ? paperCatalogFor(history.papers, req.log, svc) : null,
    ])
    return {
      ...staffRow(row, now(), messages.filter((m) => m.sender === 'so').at(-1)?.at),
      ...waitClock(row),
      facts: readableFacts(row.context?.facts, ruleSet),
      // A question answered "Trường hợp khác" counts as answered, so it is not suggested again.
      suggestion: ruleSuggestion({ ruleSet, facts: ruleFacts(row.context?.facts, row.context?.precheck?.others) }),
      context: row.context ?? {},
      createdAt: row.created_at,
      draftedBy: row.drafted_by ?? null,
      draft: row.draft ?? null,
      // What the AI wrote first, so the answer slip can tell the figures the officer left as the AI put them.
      aiDraft: row.ai_draft ?? null,
      checks: row.checks ?? null,
      returnReason: row.return_reason ?? null,
      knowledgeId: row.knowledge_id ?? null,
      mergedInto: row.merged_into ?? null,
      messages: messages.map(messageView),
      suggestions: { knowledge, similar: near },
      precheck: precheckView(row.context?.precheck, ruleSet),
      ruleSuggested: row.rule_suggested ?? null,
      askedBefore: history ? { turns: history.turns, papers: paperNames(history.papers, papers), summarized: history.summarized === true } : null,
    }
  })

  app.post('/api/questions/:id/classify', { preHandler: cvOnly, bodyLimit: 4096 }, async (req) => {
    const svc = await bffToken()
    const row = await loadQuestion(gw, svc, req.params.id)
    const { action } = req.body ?? {}
    if (row.status !== 'moi') throw new HttpError(409, SORTED)
    const run = (patch) => moveAndComplete({ gw, token: svc, row, from: 'moi', patch, taskKey: 'phan-loai', variables: { action }, log: req.log })
    if (action === 'draft') {
      await run({ status: 'dang-soan', drafted_by: req.user.username })
    } else if (action === 'attach') {
      await attachOne({ svc, row, knowledgeId: req.body.knowledgeId, log: req.log })
    } else if (action === 'clarify') {
      await enterClarify({ gw, token: svc, row, username: req.user.username, from: 'moi', log: req.log })
    } else if (action === 'merge') {
      const { into } = req.body
      if (typeof into !== 'string' || into === row.id) throw new HttpError(400, 'Câu hỏi để gộp vào không hợp lệ')
      const target = await loadQuestion(gw, svc, into).catch((err) => { throw err.status === 404 ? new HttpError(400, 'Không tìm thấy câu hỏi để gộp vào') : err })
      if (!OPEN.includes(target.status)) throw new HttpError(409, 'Câu hỏi để gộp vào không còn mở')
      await run({ status: 'da-gop', merged_into: target.id })
      // Questions merged into this one follow it, so approving the new main question answers them too (approve_answer only
      // updates the rows merged straight into it). If this fails the citizen still sees the answer: publicView follows chains.
      await gw(svc, `/data/questions?merged_into=eq.${enc(row.id)}`, { method: 'PATCH', body: { merged_into: target.id } })
        .catch((err) => req.log.error({ err, detail: err.detail }, 'questions merged into a merged question were not moved'))
    } else {
      throw new HttpError(400, 'Cách phân loại không hợp lệ')
    }
    return { status: (await loadQuestion(gw, svc, row.id)).status }
  })

  app.post('/api/questions/:id/draft-ai', { preHandler: cvOnly }, async (req) => {
    const svc = await bffToken()
    const row = await loadQuestion(gw, svc, req.params.id)
    if (row.status !== 'dang-soan') throw new HttpError(409, 'Câu hỏi chưa ở bước soạn')
    // The AI text is the drafter's: another officer opening the question must neither start the model nor replace it.
    const { username } = req.user
    if (row.drafted_by && row.drafted_by !== username) throw new HttpError(409, NOT_YOUR_DRAFT)
    const draft = await draftWithAi({ gw, token: svc, row, chat, retrieve, now: now() })
    // Kept so the leader sees what the officer changed from it. A failed write fails the request: an answer must never be
    // shown to the leader as written by hand when the AI wrote it. It is written only while the drafter is still the one read.
    const drafter = row.drafted_by ? `&drafted_by=eq.${enc(username)}` : '&drafted_by=is.null'
    if (draft.text) await claim(gw, svc, row, 'dang-soan', { ai_draft: draft.text }, drafter, { busy: NOT_YOUR_DRAFT })
    return draft
  })

  app.put('/api/questions/:id/draft', { preHandler: cvOnly, bodyLimit: 32768 }, async (req) => {
    const svc = await bffToken()
    const row = await loadQuestion(gw, svc, req.params.id)
    return saveDraft({ gw, token: svc, row, body: req.body, username: req.user.username, now: now() })
  })

  app.post('/api/questions/:id/ask-citizen', { preHandler: cvOnly, bodyLimit: 4096 }, async (req) => {
    const svc = await bffToken()
    const row = await loadQuestion(gw, svc, req.params.id)
    const { text, options, factId } = req.body ?? {}
    // Only a rule question needs the rule set: its options are taken from there.
    const ruleSet = factId === undefined || factId === null ? null : await ruleSetFor(gw, svc, row.context?.serviceCode, req.log)
    return askCitizen({ gw, token: svc, row, text, options, factId, ruleSet, env, now, log: req.log, mailer, budget })
  })

  app.post('/api/questions/:id/submit', { preHandler: cvOnly }, async (req) => {
    const svc = await bffToken()
    const row = await loadQuestion(gw, svc, req.params.id)
    if (row.status !== 'dang-soan') throw new HttpError(409, 'Câu hỏi chưa ở bước soạn')
    const checks = row.checks
    if (!row.draft || !checks || typeof checks !== 'object' || !Object.values(checks).length || Object.values(checks).includes(false)) throw new HttpError(422, NOT_CHECKED)
    await moveAndComplete({ gw, token: svc, row, from: 'dang-soan', patch: { status: 'cho-duyet' }, extra: PASSED, taskKey: 'soan', variables: { next: 'submit' }, log: req.log })
    return { status: 'cho-duyet' }
  })

  app.post('/api/questions/:id/approve', { preHandler: ldOnly }, async (req) => {
    const svc = await bffToken()
    const row = await loadQuestion(gw, svc, req.params.id)
    // Not only a pre-check question: a file may be linked to one merged into this answer.
    return approveQuestion({ gw, token: svc, row, username: req.user.username, sync, log: req.log, onAnswered: (answered) => Promise.all([
        recheck?.(answered.context?.serviceCode, answered.code),
        // Only a pre-check question gets suggestions; each part may fail without the other or the approval.
        afterAnswer({ gw, token: svc, row: answered, localChat, log: req.log }).catch((err) => req.log.error({ err }, 'suggestions after an answer failed')),
      ]) })
  })

  app.post('/api/questions/:id/return', { preHandler: ldOnly, bodyLimit: 4096 }, async (req) => {
    const svc = await bffToken()
    const row = await loadQuestion(gw, svc, req.params.id)
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : ''
    if (reason.length < 5 || reason.length > 500) throw new HttpError(400, 'Lý do trả lại cần từ 5 đến 500 ký tự')
    if (row.status !== 'cho-duyet') throw new HttpError(409, 'Câu hỏi chưa chờ duyệt')
    await moveAndComplete({ gw, token: svc, row, from: 'cho-duyet', patch: { status: 'dang-soan', return_reason: reason }, taskKey: 'duyet', variables: { decision: 'return' }, log: req.log })
    return { status: 'dang-soan' }
  })

  app.get('/api/approvals', { preHandler: ldOnly }, async (req) => {
    const svc = await bffToken()
    const at = now()
    const [rows, drafts] = await Promise.all([
      gw(svc, `/data/questions?status=eq.cho-duyet&select=${STAFF_COLUMNS},drafted_by,draft,checks,ai_draft&order=due_at.asc,created_at.asc`),
      listDrafts({ gw, token: svc, status: 'cho-duyet' }),
    ])
    // The leader reads what the answer rests on: the exchange with the citizen (one read for every answer) and the facts it set.
    const codes = [...new Set(rows.map((r) => r.context?.serviceCode).filter(Boolean))]
    const [asked, messages, ruleSets] = await Promise.all([
      lastAskedAt(gw, svc, rows),
      rows.length
        ? gw(svc, `/data/question_messages?question_id=in.${enc(`(${rows.map((r) => r.id).join(',')})`)}&select=question_id,sender,body,at,options&order=at.asc,id.asc`)
        : [],
      Promise.all(codes.map(async (code) => [code, await ruleSetFor(gw, svc, code, req.log)])).then((pairs) => new Map(pairs)),
    ])
    return {
      answers: rows.map((r) => ({
        ...staffRow(r, at, asked.get(r.id)),
        draftedBy: r.drafted_by ?? null, draft: r.draft, checks: r.checks, aiDraft: r.ai_draft ?? null,
        messages: messages.filter((m) => m.question_id === r.id).map(messageView),
        facts: readableFacts(r.context?.facts, ruleSets.get(r.context?.serviceCode) ?? null),
      })),
      drafts,
    }
  })
}
