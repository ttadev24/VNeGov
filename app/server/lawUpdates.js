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
import { normalizeQuote } from './crosswalk.js'
import { HttpError } from './forms.js'

// A model that copies a few words or the whole article has not located anything (D8).
const MIN_QUOTE = 20
const WHOLE_ARTICLE = 0.95
const NO_MATCH = 'Không ghép được: đoạn trích không có trong điều luật'
const MIN_REASON = 10
const DECISIONS = ['chap-nhan', 'sua', 'bac']
const CHANGE_LABEL = {
  'giu-nguyen': 'Giữ nguyên',
  'doi-thoi-han': 'Đổi thời hạn',
  'doi-noi-dung': 'Đổi nội dung',
  bo: 'Bỏ',
  gop: 'Gộp',
  'cho-nghi-dinh': 'Chờ nghị định',
}
const CLAIMS = /\d{1,3}(\.\d{3})+|\d+ giờ|\d+ (\([^)]*\) )?ngày làm việc|\d+ tháng/g
const AMOUNT = /^\d{1,3}(\.\d{3})+$/
const CEILING = /^P(?:(\d+)W)?(?:(\d+)D)?$/

const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const fail = (status, code, message) => Object.assign(new HttpError(status, message), { code })

function quoteOk(quote, text, strict) {
  if (typeof quote !== 'string' || typeof text !== 'string') return false
  const q = normalizeQuote(quote)
  const t = normalizeQuote(text)
  if (!q || !t.includes(q)) return false
  return !strict || (q.length >= MIN_QUOTE && q.length < t.length * WHOLE_ARTICLE)
}

// Crosswalk lines quote each clause of the old article on its own, so the old side may be several pieces.
function oldQuoteOk(quote, oldArticle, strict) {
  const pieces = Array.isArray(quote) ? quote : [quote]
  return pieces.length > 0 && pieces.every((q) => quoteOk(q, oldArticle?.text, strict))
}

// The checked form of one target, or null when its article is unknown or its quote is not verbatim.
function checkedEntry(entry, newArticles, strict) {
  if (!isRecord(entry) || !Number.isInteger(entry.article)) return null
  const article = newArticles.find((a) => a.number === entry.article)
  return article && quoteOk(entry.quote_new, article.text, strict) ? { article: entry.article, quote_new: entry.quote_new } : null
}

/**
 * Keeps only the targets whose quote is verbatim in the cited article of the new law (D8). Law text and model output are
 * data: they are only compared, never run or interpolated.
 * @param {object} proposal { to: [{article, quote_new}], quote_old: string | string[], note, ... }
 * @param {{ oldArticle?: {text: string}, newArticles: {number: number, text: string}[] }} articles
 * @param {{ strict?: boolean }} [options] strict for model output: a quote under 20 characters or the whole article fails
 * @returns {object} a new proposal with the kept `to`, `checks: {old, new}` aligned with it, and the note
 */
export function checkQuotes(proposal, { oldArticle, newArticles = [] } = {}, { strict = false } = {}) {
  const input = isRecord(proposal) ? structuredClone(proposal) : {}
  const given = Array.isArray(input.to) ? input.to : []
  const to = given.map((e) => checkedEntry(e, newArticles, strict)).filter(Boolean)
  const note = typeof input.note === 'string' ? input.note : ''
  const lost = given.length > 0 && to.length === 0 && !note.includes(NO_MATCH)
  return {
    ...input,
    to,
    checks: { old: oldQuoteOk(input.quote_old, oldArticle, strict), new: to.map(() => true) },
    note: lost ? [note, NO_MATCH].filter(Boolean).join('\n') : note,
  }
}

/**
 * The proposal the crosswalk table gives for one old article: every new article its rows point at (first quote in row
 * order), the old quotes of all its rows, and their notes labelled by the kind of change.
 * @param {string} oldArticleId '<old law>/dieu-<n>'
 * @param {{ from: string, rows: object[] }} crosswalk the table as readCrosswalk returns it
 * @param {{number: number, text: string}[]} newLawArticles articles of the new law
 * @param {{text: string}} [oldArticle] the old article; without it the old side stays unchecked
 */
export function proposalFromCrosswalk(oldArticleId, crosswalk, newLawArticles, oldArticle) {
  const prefix = `${crosswalk.from}/dieu-`
  const number = oldArticleId.startsWith(prefix) ? Number(oldArticleId.slice(prefix.length)) : NaN
  const rows = crosswalk.rows.filter((r) => r.from.article === number)
  const to = []
  for (const side of rows.flatMap((r) => r.to)) {
    if (!to.some((t) => t.article === side.article)) to.push({ article: side.article, quote_new: side.quote })
  }
  const note = rows.length
    ? rows.map((r) => `${CHANGE_LABEL[r.change]} (${r.id}): ${r.note}`).join('\n')
    : 'Bảng đối chiếu không có hàng nào cho điều này.'
  const proposal = { source: 'bang-doi-chieu', to, quote_old: [...new Set(rows.map((r) => r.from.quote))], note }
  return checkQuotes(proposal, { oldArticle, newArticles: newLawArticles }, { strict: false })
}

/**
 * One line per old article cited by the affected procedures, in article order, each with its crosswalk proposal.
 * @param {{ impact: object, crosswalk: object, articles: {id: string, number: number, text: string}[] }} input impact as
 *   lawImpact returns it; articles of both laws, shaped as api.law_articles rows
 */
export function buildItems({ impact, crosswalk, articles }) {
  if (crosswalk?.from !== impact.from || crosswalk?.to !== impact.to) {
    throw fail(409, 'crosswalk-missing', `Chưa có bảng đối chiếu từ ${impact.from} sang ${impact.to}`)
  }
  const cited = new Map(impact.procedures.flatMap((p) => p.cites.map((c) => [c.id, c.article])))
  const newArticles = articles.filter((a) => a.id.startsWith(`${impact.to}/`))
  return [...cited]
    .sort((a, b) => a[1] - b[1])
    .map(([id]) => ({ old_article: id, proposal: proposalFromCrosswalk(id, crosswalk, newArticles, articles.find((a) => a.id === id)) }))
}

/** The amounts and deadlines a text states, as the seed check reads them. */
export const claimTokens = (text) => (typeof text === 'string' ? text.match(CLAIMS) ?? [] : [])

// 'P5D' -> '05 ngày làm việc'; a week is five working days, as in layers.hoursOf. null for anything not whole days.
function ceilingPhrase(iso) {
  const m = typeof iso === 'string' ? CEILING.exec(iso) : null
  const days = m ? Number(m[1] ?? 0) * 5 + Number(m[2] ?? 0) : 0
  return days > 0 ? `${String(days).padStart(2, '0')} ngày làm việc` : null
}

/**
 * Every amount and deadline in a procedure's text, its price and its verification ceiling must be in an article it cites
 * (D9, the rule of seed.test.js).
 * @param {{ text: string, citedTexts: string[], price?: number, verificationTime?: string }} input
 * @returns {{ ok: boolean, problems: { kind: 'amount' | 'time' | 'price' | 'verification', value: string }[] }}
 */
export function checkNote({ text, citedTexts, price, verificationTime }) {
  const cited = citedTexts.join('\n')
  const claimed = typeof text === 'string' ? text : ''
  const problems = []
  for (const token of new Set(claimTokens(text))) {
    if (!cited.includes(token)) problems.push({ kind: AMOUNT.test(token) ? 'amount' : 'time', value: token })
  }
  if (Number.isFinite(price) && price > 0) {
    const value = price.toLocaleString('de-DE')
    if (!cited.includes(value)) problems.push({ kind: 'price', value })
  }
  if (verificationTime !== undefined && verificationTime !== null) {
    const phrase = ceilingPhrase(verificationTime)
    if (!phrase) problems.push({ kind: 'verification', value: String(verificationTime) })
    else if (!claimed.includes(phrase) || !cited.includes(phrase)) problems.push({ kind: 'verification', value: phrase })
  }
  return { ok: problems.length === 0, problems }
}

function acceptedFinal(proposal) {
  const { to, checks } = isRecord(proposal) ? proposal : {}
  const passed = Array.isArray(to) && to.length > 0 && checks?.old === true && Array.isArray(checks.new) &&
    checks.new.length === to.length && checks.new.every((c) => c === true)
  if (!passed) throw fail(409, 'proposal-unchecked', 'Đề xuất chưa qua kiểm nguyên văn hoặc không có điều mới: hãy sửa hoặc bác dòng này')
  return { to: structuredClone(to), note: typeof proposal.note === 'string' ? proposal.note : '', checks: structuredClone(checks) }
}

// A human edit is kept whole or refused: dropping one of its entries quietly would lose the correction.
function editedFinal(proposal, payload, articles) {
  const given = Array.isArray(payload?.to) ? payload.to : []
  const newArticles = articles.newArticles ?? []
  const refused = given.filter((e) => !checkedEntry(e, newArticles, false))
  if (!given.length || refused.length) {
    const which = refused.map((e) => `Điều ${isRecord(e) ? e.article : '?'}`).join(', ')
    throw fail(422, 'quote-unchecked', given.length ? `Đoạn trích không có nguyên văn trong điều luật mới: ${which}` : 'Cần chọn ít nhất một điều mới kèm đoạn trích')
  }
  const note = typeof payload.note === 'string' ? payload.note : ''
  const checked = checkQuotes({ to: given, quote_old: proposal?.quote_old, note }, articles, { strict: false })
  return { to: checked.to, note: checked.note, checks: checked.checks }
}

function refusedFinal(payload) {
  const reason = typeof payload?.reason === 'string' ? payload.reason.trim() : ''
  if (reason.length < MIN_REASON) throw fail(400, 'reason-short', `Lý do bác cần ít nhất ${MIN_REASON} ký tự`)
  return { to: [], reason }
}

/**
 * Records one decision on a line. The proposal is never changed; the trail gets the new step first.
 * @param {object} item a law_update_items row: proposal, decision, final, review
 * @param {'chap-nhan' | 'sua' | 'bac'} decision
 * @param {object} payload sua: { to: [{article, quote_new}], note }; bac: { reason }
 * @param {{ by: string, at: string, oldArticle?: object, newArticles?: object[] }} context who and when; sua also
 *   needs the articles to check the edited quotes against
 * @returns {object} a new item
 */
export function decide(item, decision, payload, { by, at, ...articles }) {
  if (!DECISIONS.includes(decision)) throw fail(400, 'decision-unknown', 'Quyết định phải là chấp nhận, sửa hoặc bác')
  if (typeof by !== 'string' || !by || typeof at !== 'string' || !at) throw new TypeError('decide needs by and at')
  const final =
    decision === 'chap-nhan' ? acceptedFinal(item.proposal) : decision === 'sua' ? editedFinal(item.proposal, payload, articles) : refusedFinal(payload)
  const before = { decision: item.decision ?? 'chua', final: structuredClone(item.final ?? null) }
  const step = { action: decision, before, after: { decision, final: structuredClone(final) }, by, at }
  return { ...structuredClone(item), decision, final, review: [step, ...structuredClone(Array.isArray(item.review) ? item.review : [])] }
}

const idOf = (entry) => (typeof entry === 'string' ? entry : isRecord(entry) && typeof entry.id === 'string' ? entry.id : null)
const lawOf = (id) => id.slice(0, id.indexOf('/') + 1)

/**
 * The citations of a procedure once the decided lines are applied: an old article becomes the new articles of its
 * accepted or edited line, a refused one is dropped, and one with no decision is unresolved. Citations of other laws are
 * kept in place with their excerpt, or `trich: null` when they came as a bare id (the caller takes it from the law store).
 * @param {(string | {id: string, trich?: string})[]} ids the procedure's legislation
 * @param {object[]} items the update's lines
 * @param {{id: string, number: number}[]} newArticles articles of the new law
 */
export function resultingLegislation(ids, items, newArticles) {
  const byArticle = new Map(items.map((i) => [i.old_article, i]))
  const oldLaws = new Set(items.map((i) => lawOf(i.old_article)))
  const idByNumber = new Map(newArticles.map((a) => [a.number, a.id]))
  const legislation = []
  const dropped = []
  const unresolved = []
  const add = (id, trich) => { if (!legislation.some((c) => c.id === id)) legislation.push({ id, trich }) }
  for (const entry of ids) {
    const id = idOf(entry)
    if (!id) continue
    const item = byArticle.get(id)
    if (!item && !oldLaws.has(lawOf(id))) add(id, typeof entry.trich === 'string' ? entry.trich : null)
    else if (item?.decision === 'bac') dropped.push(id)
    else if (item?.decision === 'chap-nhan' || item?.decision === 'sua') {
      const targets = item.final.to.filter((t, i) => item.final.checks?.new?.[i] === true && idByNumber.has(t.article))
      if (targets.length) for (const t of targets) add(idByNumber.get(t.article), t.quote_new)
      else unresolved.push(id)
    } else unresolved.push(id)
  }
  return { legislation, dropped: [...new Set(dropped)], unresolved: [...new Set(unresolved)] }
}
