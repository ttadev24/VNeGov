// ============================================================================
// VNeGov — Chính Quyền Số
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
import { HttpError } from '../forms.js'
import { CODE } from '../designer.js'
import { staffAny, cvOnly } from '../roles.js'
import { evaluateChecklist, nextQuestion, validateRuleSet } from '../rules.js'
import { cleanFacts } from '../checklists.js'
import { quoteIn } from '../quoteCheck.js'
import { draftView } from '../drafts.js'
import { publicRules } from '../publicRules.js'
import { suggestRules } from '../ruleSuggest.js'

const enc = encodeURIComponent
const ARTICLE_ID = /^[\w./-]+$/
const DRAFT_COLUMNS = 'id,kind,ref,body,effective_from,status,drafted_by,approved_by,return_reason,created_at,updated_at'
const MALFORMED = 'Bộ quy tắc sai cấu trúc, hãy kiểm tra từng quy tắc'
const DOC_TYPES = JSON.parse(readFileSync(new URL('../../data/doc-types.json', import.meta.url), 'utf8')).map(({ code, name }) => ({ code, name }))

const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const isFact = (f) => isRecord(f) && typeof f.id === 'string' && Array.isArray(f.options) && f.options.every((o) => isRecord(o) && typeof o.value === 'string')

function codeOf(req) {
  if (!CODE.test(req.params.code)) throw new HttpError(404, 'Không tìm thấy thủ tục')
  return req.params.code
}

// The rule set the page sends back is data to check, never trusted: only the shape the checkers read is required here.
function ruleSetOf(value) {
  if (!isRecord(value) || !Array.isArray(value.rules) || !Array.isArray(value.facts) || !value.facts.every(isFact)) throw new HttpError(400, MALFORMED)
  return value
}

async function serviceRow(gw, svc, code) {
  const [row] = await gw(svc, `/data/services?code=eq.${enc(code)}&select=jsonld,draft`)
  if (!row) throw new HttpError(404, 'Không tìm thấy thủ tục')
  return row
}

async function storedRules(gw, svc, code) {
  return (await gw(svc, `/data/service_rules?service_code=eq.${enc(code)}&select=body`))[0]?.body ?? null
}

async function articlesFor(gw, svc, ruleSet) {
  const ids = [...new Set((ruleSet.rules ?? []).map((r) => r?.basis?.article).filter((id) => typeof id === 'string' && ARTICLE_ID.test(id)))]
  const found = ids.length ? await gw(svc, `/data/law_articles?id=in.${enc(`(${ids.join(',')})`)}&select=id,text`) : []
  return Object.fromEntries(found.map((a) => [a.id, a]))
}

export default async function ruleRoutes(app, { gw, bffToken, chat }) {
  // Only code lists the officer picks from: not a secret, but the Xưởng is the only place that shows it.
  app.get('/api/doc-types', { preHandler: staffAny }, async () => DOC_TYPES)

  app.get('/api/rules/:code', { preHandler: staffAny }, async (req) => {
    const code = codeOf(req)
    const svc = await bffToken()
    await serviceRow(gw, svc, code)
    const [ruleSet, [draft]] = await Promise.all([
      storedRules(gw, svc, code),
      gw(svc, `/data/drafts?kind=eq.quy-tac&ref=eq.${enc(code)}&status=neq.da-duyet&select=${DRAFT_COLUMNS}&order=updated_at.desc&limit=1`),
    ])
    return { code, ruleSet, draft: draft ? draftView(draft) : null }
  })

  // The same evaluateChecklist the citizen's checklist runs, so a trial and a real checklist cannot differ.
  app.post('/api/rules/:code/try', { preHandler: staffAny }, async (req) => {
    const code = codeOf(req)
    const svc = await bffToken()
    const row = await serviceRow(gw, svc, code)
    const given = req.body?.service
    const service = isRecord(given) && Array.isArray(given.documentsRequired) ? given : (row.draft ?? row.jsonld)
    const ruleSet = req.body?.ruleSet === undefined ? await storedRules(gw, svc, code) : ruleSetOf(req.body.ruleSet)
    const facts = cleanFacts(req.body?.facts ?? {}, ruleSet)
    try {
      return { checklist: evaluateChecklist({ service, ruleSet, facts }), next: nextQuestion(ruleSet, facts) }
    } catch (err) {
      if (err instanceof TypeError) throw new HttpError(400, MALFORMED)
      throw err
    }
  })

  // What submitting this rule set would say, plus whether each quote is word for word in its article (the chip beside the quote).
  app.post('/api/rules/:code/check', { preHandler: staffAny }, async (req) => {
    const code = codeOf(req)
    const svc = await bffToken()
    const row = await serviceRow(gw, svc, code)
    const ruleSet = ruleSetOf(req.body?.ruleSet)
    const articles = await articlesFor(gw, svc, ruleSet)
    let errors
    try {
      errors = validateRuleSet(ruleSet, { service: row.jsonld, articles })
    } catch (err) {
      if (err instanceof TypeError) throw new HttpError(400, MALFORMED)
      throw err
    }
    const quotes = Object.fromEntries(ruleSet.rules.map((r) => [r?.id, articles[r?.basis?.article] ? quoteIn(r.basis.quote, articles[r.basis.article].text).ok : false]))
    return { errors, quotes }
  })

  app.post('/api/rules/:code/suggest', {
    preHandler: cvOnly,
    config: { rateLimit: { max: 10, timeWindow: '1 minute', hook: 'preHandler', keyGenerator: (req) => req.user.username } },
  }, async (req) => {
    const code = codeOf(req)
    const id = req.body?.article
    if (typeof id !== 'string' || !ARTICLE_ID.test(id)) throw new HttpError(400, 'Hãy chọn một điều luật')
    const svc = await bffToken()
    const row = await serviceRow(gw, svc, code)
    const [article] = await gw(svc, `/data/law_articles?id=eq.${enc(id)}&select=id,text`)
    if (!article) throw new HttpError(404, 'Không tìm thấy điều luật')
    const current = req.body?.ruleSet === undefined ? await storedRules(gw, svc, code) : ruleSetOf(req.body.ruleSet)
    const rules = await suggestRules({ chat, article, facts: current?.facts ?? [], service: row.jsonld })
    return { rules }
  })

  // The facts a citizen can be asked and the approved rules in plain words; no rule ids, no condition structure.
  app.get('/public/services/:code/facts', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (req) => {
    const code = codeOf(req)
    const svc = await bffToken()
    const [row] = await gw(svc, `/data/services?code=eq.${enc(code)}&status=eq.xuat-ban&select=jsonld`)
    if (!row) throw new HttpError(404, 'Không tìm thấy thủ tục')
    return publicRules(row.jsonld, await storedRules(gw, svc, code))
  })
}
