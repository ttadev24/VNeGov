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
import { isDeepStrictEqual } from 'node:util'
import { HttpError, isRecord } from '../forms.js'
import { CODE } from '../designer.js'
import { staffAny, cvOnly } from '../roles.js'
import { evaluateChecklist, nextQuestion, validateRuleSet } from '../rules.js'
import { cleanFacts } from '../checklists.js'
import { quoteIn } from '../quoteCheck.js'
import { ARTICLE_ID, draftView, safeIds } from '../drafts.js'
import { publicRules } from '../publicRules.js'
import { suggestRules } from '../ruleSuggest.js'

const enc = encodeURIComponent
const DRAFT_COLUMNS = 'id,kind,ref,body,effective_from,status,drafted_by,approved_by,return_reason,created_at,updated_at'
const SOURCE = /^HD-[\w-]{1,20}$/
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const MALFORMED = 'Bộ quy tắc sai cấu trúc, hãy kiểm tra từng quy tắc'
export const DOC_TYPES = JSON.parse(readFileSync(new URL('../../data/doc-types.json', import.meta.url), 'utf8')).map(({ code, name }) => ({ code, name }))

export const isFact = (f) => isRecord(f) && typeof f.id === 'string' && Array.isArray(f.options) && f.options.every((o) => isRecord(o) && typeof o.value === 'string')

// Every sent rule must be one stored rule, and a stored rule matches only once.
export function isSubsetOf(stored, sent) {
  if (!Array.isArray(sent) || sent.length > stored.length) return false
  const unmatched = [...stored]
  return sent.every((rule) => {
    const at = unmatched.findIndex((s) => isDeepStrictEqual(s, rule))
    if (at < 0) return false
    unmatched.splice(at, 1)
    return true
  })
}

function codeOf(req) {
  if (!CODE.test(req.params.code)) throw new HttpError(404, 'Không tìm thấy thủ tục')
  return req.params.code
}

// The rule set the page sends back is data to check, never trusted: only the shape the checkers read is required here.
function ruleSetOf(value) {
  if (!isRecord(value) || !Array.isArray(value.rules) || !Array.isArray(value.facts) || !value.facts.every(isFact)) throw new HttpError(400, MALFORMED)
  return value
}

export async function serviceRow(gw, svc, code) {
  const [row] = await gw(svc, `/data/services?code=eq.${enc(code)}&select=jsonld,draft`)
  if (!row) throw new HttpError(404, 'Không tìm thấy thủ tục')
  return row
}

export async function storedRules(gw, svc, code) {
  return (await gw(svc, `/data/service_rules?service_code=eq.${enc(code)}&select=body`))[0]?.body ?? null
}

const listOf = (value) => (Array.isArray(value) ? value : [])

/**
 * What the staff screens call the answer each option of these rule sets came from: { [from]: question code }. `from` is a
 * question id; one saved earlier as the code stands for itself. A draft is the officer's own text, so only an id goes into
 * the query. The names are an extra: when they cannot be read, the rules are still answered, without them.
 */
async function originsOf(gw, svc, ruleSets, log) {
  const froms = [...new Set(ruleSets.flatMap((s) => listOf(s?.facts)).flatMap((f) => listOf(f?.options)).map((o) => o?.from).filter((v) => typeof v === 'string'))]
  const ids = froms.filter((v) => UUID.test(v))
  let rows = []
  try {
    if (ids.length) rows = await gw(svc, `/data/questions?id=in.${enc(`(${ids.join(',')})`)}&select=id,code`)
  } catch (err) {
    log.error({ err }, 'the question codes behind rule options could not be read')
  }
  return Object.fromEntries([...froms.filter((v) => SOURCE.test(v)).map((v) => [v, v]), ...rows.map((q) => [q.id, q.code])])
}

async function articlesFor(gw, svc, ruleSet) {
  const ids = safeIds((ruleSet.rules ?? []).map((r) => r?.basis?.article))
  const found = ids.length ? await gw(svc, `/data/law_articles?id=in.${enc(`(${ids.join(',')})`)}&select=id,text`) : []
  return Object.fromEntries(found.map((a) => [a.id, a]))
}

/**
 * One row per officer, article and source, replaced by each new answer, so a reload finds the suggestions not yet used. An
 * empty answer removes the row. `source` is the question code of an answer that gave the rules ('' for the officer's own
 * request); `option` is the new situation option that came with them.
 */
export async function storeSuggestions({ gw, token, code, user, article, rules, source = '', option = null }) {
  if (rules.length) {
    await gw(token, '/data/rule_suggestions?on_conflict=service_code,created_by,article,source', {
      method: 'POST',
      prefer: 'resolution=merge-duplicates,return=minimal',
      body: { service_code: code, created_by: user.username, article, rules, source, option },
    })
  } else {
    await gw(token, `/data/rule_suggestions?service_code=eq.${enc(code)}&created_by=eq.${enc(user.username)}&article=eq.${enc(article)}&source=eq.${enc(source)}`, { method: 'DELETE', prefer: 'return=minimal' })
  }
}

export default async function ruleRoutes(app, { gw, bffToken, localChat }) {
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
    return { code, ruleSet, draft: draft ? draftView(draft) : null, origins: await originsOf(gw, svc, [ruleSet, draft?.body], req.log) }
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
    // The local model, like law mapping, so every stored suggestion has the same known origin.
    const rules = await suggestRules({ chat: localChat, article, facts: current?.facts ?? [], service: row.jsonld })
    await storeSuggestions({ gw, token: svc, code, user: req.user, article: id, rules })
    return { rules }
  })

  app.get('/api/rules/:code/suggestions', { preHandler: staffAny }, async (req) => {
    const code = codeOf(req)
    return gw(await bffToken(), `/data/rule_suggestions?service_code=eq.${enc(code)}&created_by=eq.${enc(req.user.username)}&select=article,rules,source,option&order=created_at.asc`)
  })

  // The body is what is left after the officer used or dropped some; it can only shrink the stored set, never add to it.
  app.put('/api/rules/:code/suggestions/:article', { preHandler: cvOnly }, async (req) => {
    const code = codeOf(req)
    const id = req.params.article
    if (!ARTICLE_ID.test(id)) throw new HttpError(404, 'Không tìm thấy đề xuất')
    const svc = await bffToken()
    const source = req.query?.nguon ?? ''
    if (typeof source !== 'string' || (source !== '' && !SOURCE.test(source))) throw new HttpError(400, 'Mã câu hỏi nguồn không hợp lệ')
    const where = `service_code=eq.${enc(code)}&created_by=eq.${enc(req.user.username)}&article=eq.${enc(id)}&source=eq.${enc(source)}`
    const [stored] = await gw(svc, `/data/rule_suggestions?${where}&select=rules,option`)
    if (!stored) throw new HttpError(404, 'Không tìm thấy đề xuất')
    const rules = req.body?.rules
    if (!isSubsetOf(stored.rules, rules)) throw new HttpError(400, 'Đề xuất không khớp với đề xuất đã lưu')
    // The option is kept as stored, or recorded as taken (null); it is never changed.
    const sentOption = req.body?.option
    if (sentOption !== undefined && sentOption !== null && !isDeepStrictEqual(sentOption, stored.option)) throw new HttpError(400, 'Đề xuất không khớp với đề xuất đã lưu')
    if (rules.length) await gw(svc, `/data/rule_suggestions?${where}`, { method: 'PATCH', prefer: 'return=minimal', body: { rules, ...(sentOption === null && { option: null }) } })
    else await gw(svc, `/data/rule_suggestions?${where}`, { method: 'DELETE', prefer: 'return=minimal' })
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
