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
// web/ may not import server/: these limits are copied from app/server/routes/lawUpdates.js (MAX_TEXT, MAX_TARGETS) and
// app/server/lawUpdates.js (MIN_REASON, NO_TARGET). The parity table in lawUpdates.test.js pins them; change both together.
export const MIN_REASON = 10
export const MAX_TEXT = 2000
export const MAX_TARGETS = 3
const NO_TARGET = ['bo', 'cho-nghi-dinh']

const WHERE = { 'dang-chay': 'đang chạy', 'ban-nhap': 'bản nháp', 'goi-da-giu': 'gói đã giữ', 'danh-muc': 'danh mục nguồn' }
const IMPACT_STATUS = { 'chua-soan': 'Chưa soạn', 'ban-nhap': 'Bản nháp', 'da-duyet': 'Đã duyệt', 'da-phat-hanh': 'Đã phát hành' }
const SOURCE = {
  ai: { label: 'Do AI soạn', tone: 'warn', mark: '!' },
  'bang-doi-chieu': { label: 'Từ bảng đối chiếu', tone: 'info', mark: 'i' },
}
const UNKNOWN_SOURCE = { label: 'Chưa rõ nguồn', tone: 'warn', mark: '!' }
const ACTION = { 'chap-nhan': 'Chấp nhận', sua: 'Sửa', bac: 'Bác' }

const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const isText = (v) => typeof v === 'string' && v.length > 0
const articleNumber = (id) => (typeof id === 'string' && /\/dieu-\d{1,4}$/.test(id) ? Number(id.slice(id.lastIndexOf('-') + 1)) : null)

/** The server's refusal for a text field, or null: the cap is on the raw text, spaces included (optionalText). */
export function textError(value) {
  return typeof value === 'string' && value.length <= MAX_TEXT ? null : `Tối đa ${MAX_TEXT} ký tự`
}

/** The server's refusal for the reason of «Bác», or null: the raw cap first, then at least 10 characters once trimmed. */
export function reasonError(value) {
  const tooLong = textError(value)
  if (tooLong) return typeof value === 'string' ? tooLong : `Lý do bác cần ít nhất ${MIN_REASON} ký tự`
  return value.trim().length >= MIN_REASON ? null : `Lý do bác cần ít nhất ${MIN_REASON} ký tự`
}

const impactRow = (p) => isRecord(p) && isText(p.code) && typeof p.name === 'string' && Array.isArray(p.where) && typeof p.status === 'string'
  && Array.isArray(p.cites) && p.cites.every((c) => isRecord(c) && isText(c.id) && Number.isInteger(c.article))

/**
 * What «Tác động» shows. A failed read, or an answer that is not the impact table, is an error, never an empty table: "no
 * procedure is affected" would be read as safe.
 * @param {unknown} payload the answer of GET /api/law-impact
 * @param {string} [failure] the message of the request that failed
 */
export function impactView(payload, failure) {
  if (failure) return { state: 'error', message: failure }
  if (!isRecord(payload) || !Array.isArray(payload.procedures) || !payload.procedures.every(impactRow)) {
    return { state: 'error', message: 'Bảng tác động trả về không đúng dạng' }
  }
  if (!payload.procedures.length) return { state: 'empty' }
  return {
    state: 'ready',
    rows: payload.procedures.map((p) => ({
      code: p.code,
      name: p.name,
      where: p.where.map((w) => WHERE[w] ?? w),
      cites: p.cites.map((c) => `Điều ${c.article}`),
      status: IMPACT_STATUS[p.status] ?? 'Chưa rõ',
      national: p.national !== false,
    })),
  }
}

/** True for the shape GET /api/law-updates/:id sends; anything else is shown as an error. */
export function isDetail(payload) {
  return isRecord(payload) && isRecord(payload.update) && isText(payload.update.id) && typeof payload.update.status === 'string'
    && Number.isInteger(payload.update.expected_items) && Array.isArray(payload.items) && payload.items.every((i) => isRecord(i) && isText(i.old_article))
    && Array.isArray(payload.notes) && payload.notes.every((n) => isRecord(n) && isText(n.code)) && isRecord(payload.caps)
}

const targetsOf = (to, checks) => (Array.isArray(to) ? to : [])
  .filter((t) => isRecord(t) && Number.isInteger(t.article))
  .map((t, i) => ({ article: t.article, quote: typeof t.quote_new === 'string' ? t.quote_new : '', checked: checks?.new?.[i] === true }))

function decisionOf(item) {
  const key = ACTION[item.decision] ? item.decision : 'chua'
  if (key === 'chap-nhan') return { key, label: 'Đã chấp nhận', mark: '✓' }
  if (key === 'sua') return { key, label: 'Đã sửa', mark: '✎' }
  if (key === 'bac') return { key, label: `Đã bác: ${typeof item.final?.reason === 'string' ? item.final.reason : ''}`, mark: '✕' }
  return { key, label: 'Chưa quyết định', mark: '○' }
}

/** One step of a trail, newest first as the server stores it; a note's steps have no action. */
export const trailView = (review) => (Array.isArray(review) ? review : []).filter(isRecord).map((s) => ({
  label: ACTION[s.action] ?? 'Sửa ghi chú', by: typeof s.by === 'string' ? s.by : '', at: typeof s.at === 'string' ? s.at : '',
}))

/**
 * One line of «Duyệt». A quote is checked only when the server's check says so for that very quote; an error line shows its
 * error and no quote, and only a proposal with every quote checked can be accepted (the server's acceptedFinal).
 */
export function itemView(item) {
  const p = isRecord(item?.proposal) ? item.proposal : {}
  const error = isText(p.error) ? p.error : null
  const pieces = (Array.isArray(p.quote_old) ? p.quote_old : [p.quote_old]).filter(isText)
  const old = error ? [] : pieces.map((text) => ({ text, checked: p.checks?.old === true }))
  const targets = error ? [] : targetsOf(p.to, p.checks)
  const final = isRecord(item?.final) ? item.final : null
  return {
    id: item?.old_article,
    number: articleNumber(item?.old_article),
    source: SOURCE[p.source] ?? UNKNOWN_SOURCE,
    ai: p.source === 'ai',
    error,
    old,
    targets,
    note: typeof p.note === 'string' ? p.note : '',
    decision: decisionOf(item ?? {}),
    final: final ? targetsOf(final.to, final.checks) : [],
    trail: trailView(item?.review),
    canAccept: !error && targets.length > 0 && targets.every((t) => t.checked) && old.length > 0 && old.every((q) => q.checked),
  }
}

/**
 * What «Sửa» opens with: a line already edited starts from its edit (targets and note), so a second edit keeps the first;
 * any other line from the proposal's targets with an empty note. A line with neither gets one empty row on `firstArticle`.
 */
export function editStart(item, firstArticle = '') {
  const view = itemView(item)
  const edited = view.decision.key === 'sua' && view.final.length > 0
  const from = edited ? view.final : view.targets.length ? view.targets : view.final
  const rows = from.length ? from.slice(0, MAX_TARGETS).map((t) => ({ article: t.article, quote: t.quote })) : [{ article: firstArticle, quote: '' }]
  return { rows, note: edited && typeof item.final?.note === 'string' ? item.final.note : '' }
}

/** {done, total} of an AI draft that is still being written; stuck when no job runs for it any more. */
export function draftingProgress(detail) {
  const drafting = detail?.drafting === true
  return { done: detail?.items?.length ?? 0, total: detail?.update?.expected_items ?? 0, drafting, stuck: drafting && detail?.running !== true }
}

/**
 * Whether «Duyệt» can be pressed, and why not, as the approve route judges it: a draft, finished, every line decided, every
 * procedure with a national package passing its live check (D9, D18).
 */
export function canApprove(detail) {
  if (!isRecord(detail?.update)) return { ok: false, reasons: ['Chưa tải được bản cập nhật'] }
  if (detail.update.status !== 'nhap') return { ok: false, reasons: ['Bản cập nhật đã duyệt'] }
  const reasons = []
  const items = Array.isArray(detail.items) ? detail.items : []
  const missing = detail.update.expected_items - items.length
  if (detail.drafting === true || missing > 0) reasons.push(`Còn ${Math.max(missing, 0)} dòng đang soạn`)
  for (const item of items) if (!ACTION[item.decision]) reasons.push(`Dòng Điều ${articleNumber(item.old_article) ?? item.old_article} chưa có quyết định`)
  for (const note of Array.isArray(detail.notes) ? detail.notes : []) {
    if (note.national !== false && note.check?.ok !== true) reasons.push(`Thủ tục ${note.code} chưa qua kiểm`)
  }
  return { ok: reasons.length === 0, reasons }
}

const percent = (rate) => `${String(Math.round(rate * 1000) / 10).replace('.', ',')}%`

/** The D10 accuracy line of an AI draft, or null for a crosswalk draft or when nothing was scored. */
export function scoreLabel(score, { source, model, drafting = false } = {}) {
  if (source !== 'ai' || !isRecord(score) || !Number.isInteger(score.correct) || !Number.isInteger(score.total) || score.total < 1) return null
  if (typeof score.rate !== 'number' || !Number.isFinite(score.rate)) return null
  const line = `AI ghép đúng ${score.correct}/${score.total} điều (${percent(score.rate)}) so với bảng đối chiếu làm tay; mô hình ${isText(model) ? model : 'chưa rõ'}.`
  return drafting ? `${line} (tính trên các dòng đã soạn)` : line
}

const line = (mark, tone, text) => ({ mark, tone, text })

/**
 * The publish area of «Thủ tục và phát hành». The latest entry of each code in `published` decides it, except that a
 * code once released stays released (the publish route skips it). Only a real release is green.
 * @param {object} update the law_updates row
 * @param {{ nationalSource?: boolean }} caps from the detail answer
 * @param {object[]} notes the notes of the detail answer, with `national`
 */
export function publishState(update, caps, notes = []) {
  const national = notes.filter((n) => n.national !== false).map((n) => n.code)
  const local = notes.filter((n) => n.national === false).map((n) => n.code)
  const published = Array.isArray(update?.published) ? update.published.filter(isRecord) : []
  const released = []
  const retry = []
  for (const code of national) {
    const done = published.find((p) => p.code === code && isText(p.ref))
    const last = published.findLast((p) => p.code === code)
    if (done) released.push({ code, ref: done.ref, version: done.version })
    else if (last) retry.push({ code, version: last.version, error: isText(last.error) ? last.error : last.pending ? 'Chưa biết kết quả lần gửi trước' : '' })
  }
  // What «Phát hành» would send now: the dialog names these and no code already released.
  const toRelease = national.filter((code) => !released.some((r) => r.code === code))
  const base = { national, toRelease, local, released, retry, canPublish: false }
  if (update?.status === 'nhap') return { ...base, state: 'chua-duyet', line: line('○', 'muted', 'Chưa duyệt: duyệt xong mới phát hành được.') }
  if (update?.status === 'da-phat-hanh') {
    return released.length
      ? { ...base, state: 'da-phat-hanh', line: line('✓', 'ok', 'Đã phát hành') }
      : { ...base, state: 'da-phat-hanh', line: line('i', 'info', 'Không có thủ tục quốc gia nào để phát hành; các thủ tục còn lại do tỉnh quản lý.') }
  }
  if (update?.status !== 'da-duyet') return { ...base, state: 'error', line: line('✕', 'bad', 'Không rõ trạng thái của bản cập nhật') }
  if (caps?.nationalSource !== true) return { ...base, state: 'chua-noi', line: line('!', 'warn', 'Instance này chưa nối Nguồn quốc gia nên chưa phát hành được.') }
  if (retry.length) return { ...base, state: 'can-thu-lai', canPublish: true, line: line('!', 'warn', `Còn ${retry.length} thủ tục chưa phát hành xong: bấm «Phát hành» lại.`) }
  return { ...base, state: 'san-sang', canPublish: true, line: line('●', 'info', 'Đã duyệt, sẵn sàng phát hành.') }
}

/**
 * The crosswalk's proposal for one old article as an edit («sua») the server takes: the targets of its rows that point at
 * a new article, one per article with its first quote, as proposalFromCrosswalk builds them. `none` when the crosswalk
 * points at nothing (the reviewer refuses with a reason), `too-many` when the edit route would refuse more than 3 targets.
 * @param {string} oldArticle '<old law>/dieu-<n>'
 * @param {{ from: string, to: string, rows: object[] }} crosswalk as GET /public/evidence serves it
 * @param {{ from_law: string, to_law: string }} update
 */
export function crosswalkSuggestion(oldArticle, crosswalk, update) {
  const prefix = `${update?.from_law}/dieu-`
  if (!isRecord(crosswalk) || crosswalk.from !== update?.from_law || crosswalk.to !== update?.to_law || !Array.isArray(crosswalk.rows)) return { kind: 'unavailable' }
  if (typeof oldArticle !== 'string' || !oldArticle.startsWith(prefix)) return { kind: 'unavailable' }
  const number = articleNumber(oldArticle)
  const rows = crosswalk.rows.filter((r) => isRecord(r) && r.from?.article === number)
  const to = []
  for (const side of rows.filter((r) => !NO_TARGET.includes(r.change) && Array.isArray(r.to)).flatMap((r) => r.to)) {
    if (isRecord(side) && Number.isInteger(side.article) && isText(side.quote) && !to.some((t) => t.article === side.article)) to.push({ article: side.article, quote_new: side.quote })
  }
  if (!to.length) return { kind: 'none' }
  if (to.length > MAX_TARGETS) return { kind: 'too-many', count: to.length }
  return { kind: 'use', to, note: `Theo bảng đối chiếu: ${rows.map((r) => r.id).join(', ')}` }
}

/** An AI line the reviewer is offered the crosswalk for: one that failed, or one the D10 count marks wrong. */
export function wrongAiLine(item, score) {
  if (item?.proposal?.source !== 'ai') return false
  if (isText(item.proposal.error)) return true
  return (Array.isArray(score?.rows) ? score.rows : []).some((r) => r?.old_article === item.old_article && r.ok === false)
}

// Copied from PROBLEM in app/server/routes/lawUpdates.js, so the page and the approve refusal word a problem the same way.
const PROBLEM = { amount: 'số tiền', time: 'thời hạn', price: 'lệ phí', verification: 'thời hạn xác minh', unresolved: 'căn cứ chưa quyết định', 'article-missing': 'điều luật không có trên instance', 'law-not-in-force': 'luật không còn hiệu lực vào ngày áp dụng' }

/** One problem of a procedure's live check, in words. */
export function problemText(p) {
  if (!isRecord(p) || typeof p.kind !== 'string') return 'vấn đề chưa rõ'
  return p.kind === 'missing' ? String(p.value) : `${PROBLEM[p.kind] ?? p.kind} ${p.value}`
}

/**
 * slug -> "Luật Hộ tịch 03/2026/QH16" from the documents of the evidence answer (GET /public/evidence), which the page
 * already reads for the crosswalk. An entry without a text id and title is skipped.
 */
export function lawLabels(payload) {
  const documents = Array.isArray(payload?.evidence?.documents) ? payload.evidence.documents : []
  return new Map(documents.filter((d) => isRecord(d) && isText(d.id) && isText(d.title))
    .map((d) => [d.id, isText(d.number) ? `${d.title} ${d.number}` : d.title]))
}

/** The law's label, or its slug when the evidence answer does not name it. */
export const lawLabel = (labels, slug) => labels?.get(slug) ?? slug
