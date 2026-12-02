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
const ACCEPTED = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
const MAX_BYTES = 10 * 1024 * 1024
const MAX_READINGS = 10 // the most papers /public/papers/reply and /public/ask accept
const MAX_FIELDS = 20
const MAX_VALUE = 200
const MAX_NAME = 120 // a generic paper's printed title and labels, as the server caps them
const MAX_LABEL = 80
const MAX_MESSAGE = 500
const GENERIC = 'giay-to-khac'
const SERVICE_CODE = /^\d\.\d{6}$/

// The reader's own refusal texts (app/server/ocr.js REFUSALS), so a file turned away here reads the same as one the server turns away.
const NOT_ACCEPTED = 'Chỉ đọc được ảnh JPEG, PNG, WebP hoặc tệp PDF'
const TOO_BIG = 'Tệp quá lớn, hãy chụp lại nhỏ hơn hoặc chọn tệp dưới 10 MB'
const UNREADABLE = 'Không đọc được tệp này, hãy chụp lại rõ hơn hoặc chọn tệp khác'

/**
 * Splits what the citizen picked into files to read and files turned away, each with the reason to show.
 * A file refused for its type or size does not count against `max`; the files beyond `max` are refused with a reason of their own.
 */
export function pickFiles(files, { max }) {
  const taken = []
  const refused = []
  for (const file of Array.from(files ?? [])) {
    const reason = !ACCEPTED.has(file.type) ? NOT_ACCEPTED : file.size > MAX_BYTES ? TOO_BIG : taken.length >= max ? `Mỗi lần gửi tối đa ${max} tệp` : null
    if (reason) refused.push({ name: file.name, reason })
    else taken.push(file)
  }
  return { files: taken, refused }
}

/**
 * Reads the files one at a time (the reader answers one photo at a time). `readOne(file)` resolves to a reading or throws;
 * a file that throws becomes { file, error } with the text to show and the next files are still read.
 */
export async function readAll(files, readOne) {
  const results = []
  for (const file of files) {
    try {
      results.push({ file, reading: await readOne(file) })
    } catch (err) {
      results.push({ file, error: err?.message || UNREADABLE })
    }
  }
  return results
}

const isPaper = (item) => (item?.kind === undefined || item.kind === 'paper') && typeof item?.docType === 'string' && item.docType !== ''

// A title or label as the server takes it: one line, cut to its limit.
const printed = (text, max) => (typeof text === 'string' ? text.replace(/\s+/g, ' ').trim().slice(0, max).trim() : '')

// Only id and a trimmed, non-empty value: a catalogue label and the box are the reader's, and an empty value is a field that was
// not read. A generic paper has no catalogue to name its fields, so it keeps the printed label, and a field without one is dropped.
const filled = (fields, generic = false) => (Array.isArray(fields) ? fields : [])
  .filter((f) => typeof f?.id === 'string' && typeof f.value === 'string' && f.value.trim() && (!generic || printed(f.label, MAX_LABEL)))
  .slice(0, MAX_FIELDS)
  .map((f) => ({ id: f.id, ...(generic && { label: printed(f.label, MAX_LABEL) }), value: f.value.trim().slice(0, MAX_VALUE), checked: f.checked === true }))

const isGeneric = (item) => item.docType === GENERIC
// The printed title the server needs with a generic paper; the type's own name when the reader gave none.
const titleOf = (item) => (isGeneric(item) ? { name: printed(item.name, MAX_NAME) || 'Giấy tờ khác' } : {})
const unchecked = ({ checked, ...field }) => field

/**
 * The body of POST /public/papers/reply. `items` are the turn's readings, each with the `source` label (anh-1...) added.
 * Returns null when no reading is a paper: the server answers 400 to an empty `readings`, so the caller skips the call then.
 * A paper whose fields are all empty is kept, so the server can say nothing was read and ask for a retake.
 * `earlier` are the papers confirmed before (paperSession.earlierPapers()): sent for the checks across papers, once per source,
 * none that is a paper of this turn or has no filled field, and only as many as keep the two lists within ten papers.
 * Never carries a box, the pages or the image.
 */
export function replyBody({ message = '', items = [], serviceCode, earlier = [] } = {}) {
  const readings = (Array.isArray(items) ? items : []).filter(isPaper).slice(0, MAX_READINGS)
    .map((item) => ({ source: item.source, docType: item.docType, ...titleOf(item), fields: filled(item.fields, isGeneric(item)) }))
  if (readings.length === 0) return null
  const seen = new Set(readings.map((r) => r.source))
  const before = (Array.isArray(earlier) ? earlier : []).filter(isPaper)
    .map((p) => ({ source: p.source, docType: p.docType, ...titleOf(p), fields: filled(p.fields, isGeneric(p)).map(unchecked) }))
    .filter((p) => p.fields.length > 0 && !seen.has(p.source) && seen.add(p.source))
    .slice(0, MAX_READINGS - readings.length)
  return {
    message: String(message ?? '').trim().slice(0, MAX_MESSAGE),
    readings,
    ...(before.length && { earlier: before }),
    ...(SERVICE_CODE.test(serviceCode ?? '') && { serviceCode }),
  }
}

const toAsk = (items) => (Array.isArray(items) ? items : [])
  .filter(isPaper)
  .map((item) => ({ docType: item.docType, ...titleOf(item), fields: filled(item.fields, isGeneric(item)).map(unchecked) }))
  .filter((paper) => paper.fields.length > 0)

/**
 * The `papers` of POST /public/ask: type and filled fields of each paper read, no image. The body limit is 32 KB,
 * so a paper with no filled field is left out. `items` may be readings of this turn or papers kept in the session.
 */
export const askPapers = (items) => toAsk(items).slice(0, MAX_READINGS)

const pageItems = (messages) => (Array.isArray(messages) ? messages : []).filter((m) => m.kind === 'papers' && Array.isArray(m.items)).flatMap((m) => m.items)

/**
 * The papers a question carries (spec 6.4, 6.6): every paper read on this page, as corrected on its card, whether confirmed or
 * not, then before them the confirmed papers (`earlier`, paperSession.earlierPapers()) whose photo is no longer on the page.
 * One paper per source, the page's copy first; past ten, the newest are kept. Confirming still decides alone what reaches the
 * sheet and the declaration form.
 */
export function pagePapers(messages, earlier) {
  const onPage = pageItems(messages).filter((i) => i.state === 'paper' && i.reading).map((i) => corrected({ source: i.source, reading: i.reading, values: i.values }))
  const sources = new Set(onPage.map((p) => p.source))
  const before = (Array.isArray(earlier) ? earlier : []).filter((p) => !sources.has(p.source))
  return toAsk([...before, ...onPage]).slice(-MAX_READINGS)
}

// The same rule as app/server/paperReply.js. A question mark, a question word, or a "không" ending the message with any particle after it. "bản sao", "sao y" (a certified
// copy) and "có gì … thì" (a condition) ask nothing, and a "không" inside the sentence is a negation ("tôi không có bản chính").
const ASKS = /\?|(?<!\p{L})(gì|nào|sao|đâu|bao nhiêu|bao giờ|mấy|có phải|được không)(?!\p{L})|(?<!\p{L})(không|chưa|ko|k|hông|hok|hem|chứ)(\s+(á|ạ|à|vậy|nhỉ|nhé|hả|hở|ha|chứ|thế))*[\s.!]*$/iu
// The same, for text typed without marks: only words that fold into no common other word ("dau" is also "đầu", "may" "máy").
const ASKS_FOLDED = /(^|[^a-z0-9])(gi|nao|bao nhieu|bao gio|co phai|duoc khong|lam sao|tai sao|vi sao|o dau)([^a-z0-9]|$)|(^|[^a-z0-9])(khong|chua|ko|k|hong|hok|hem)(\s+(a|vay|nhi|nhe|ha|ho|the))*[\s.!]*$/
const NOT_ASKING = /(?<!\p{L})(bản sao|sao y)(?!\p{L})|(?<!\p{L})có gì(?=.*(?<!\p{L})thì(?!\p{L}))/giu
const NOT_ASKING_FOLDED = /(^|[^a-z0-9])(ban sao|sao y)(?=[^a-z0-9]|$)|(^|[^a-z0-9])co gi(?=.*[^a-z0-9]thi([^a-z0-9]|$))/g
const fold = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd').replaceAll('Đ', 'D').toLowerCase()

/** Whether the words sent with photos ask something, so the page asks them as a question once the papers are read. */
export const asksSomething = (text) => {
  const said = String(text ?? '').normalize('NFC').trim()
  return ASKS.test(said.replace(NOT_ASKING, ' ')) || ASKS_FOLDED.test(fold(said).replace(NOT_ASKING_FOLDED, ' '))
}

// The same rule as app/server/paperReply.js, on the text folded and without punctuation, so marks and "?" change nothing: a
// subject ("đây", "cái này", "giấy này") or none, "là" or not, a kind of paper or not, "gì", then particles only.
const WHAT_IT_IS = /^(cho (toi|em|minh|chau) hoi )?((day|nay|(cai|giay|giay to|to|anh|tam|ban|van ban) (nay|day|do|kia)) )?(la )?((cai|giay|giay to|loai giay|loai giay to|to|van ban|ban) )?gi( (day|vay|the|a|ha|nhi|ne|nhe|vay a|day a|the a))*$/

/**
 * Whether the words sent with photos only ask what the paper is ("đây là gì", "giấy gì đây"). The paper reply already says what
 * each paper is, so such words are not asked again as a question: a second answer would repeat it.
 */
export const asksWhatItIs = (text) => WHAT_IT_IS.test(fold(String(text ?? '').normalize('NFC')).replace(/[?!.,…]+/g, ' ').replace(/\s+/g, ' ').trim())

const CUT_OFF = 'Trang đã tải lại trước khi đọc xong ảnh này.'
const REPLY_CUT_OFF = 'Trang đã tải lại trước khi kiểm xong các giấy.'

// A card as it may be saved: the values read and the values as corrected, so a corrected field still says "Đã sửa", and nothing
// of the photo. Its file and object URL die with the page, so a card that failed or was still reading cannot be read again.
function savedItem(item) {
  const base = { key: item.key, ...(item.source && { source: item.source }), name: item.name }
  if (item.state === 'paper' && Array.isArray(item.reading?.fields)) {
    const fields = item.reading.fields.map(({ id, label, value, checked }) => ({ id, label, value, checked }))
    return {
      ...base,
      state: 'paper',
      ...(item.confirmed && { confirmed: true }),
      reading: { kind: 'paper', docType: item.reading.docType, name: item.reading.name, fields },
      values: Object.fromEntries(fields.map((f) => [f.id, item.values?.[f.id] ?? f.value])),
    }
  }
  if (item.state === 'none') return { ...base, state: 'none', reading: { kind: item.reading?.kind, message: item.reading?.message } }
  return { ...base, state: 'error', error: item.state === 'error' ? item.error : CUT_OFF, ...(item.down && { down: true }), retry: false }
}

function savedMessage(m) {
  if (m.files) return { id: m.id, role: m.role, text: m.text, files: m.files.map(({ key, name }) => ({ key, name })) }
  if (m.kind !== 'papers') return m
  const { replying, items, ...turn } = m
  return { ...turn, items: items.map(savedItem), ...(replying && { replyError: REPLY_CUT_OFF }) }
}

/**
 * The chat as it may be saved (sessionStorage of this tab, DESIGN.md section 5, Papers in the chat): a turn of photos keeps its
 * words, the names of its files, each card as read and as corrected, the reply and a question still to ask, so a reload shows it
 * again and a follow-up still carries its papers. Never a file, an object URL, a frame or a page picture; the values read live in
 * this tab until it closes.
 */
export const chatToSave = (messages) => messages.map(savedMessage)

const MAX_CARDS = 20 // a turn's files and the ones turned away, well past PAPER_MAX_FILES
const isText = (v) => typeof v === 'string'
const savedField = (f) => isText(f?.id) && isText(f.value) && (f.label === undefined || isText(f.label))
const savedPaper = (r) => isText(r?.docType) && Array.isArray(r.fields) && r.fields.length <= MAX_FIELDS && r.fields.every(savedField)
const savedCard = (i) => Number.isInteger(i?.key) && (i.state === 'paper' ? savedPaper(i.reading) && i.values !== null && typeof i.values === 'object'
  : i.state === 'none' ? isText(i.reading?.message) : i.state === 'error' && isText(i.error))
const savedReply = (r) => r === undefined || (isText(r?.text) && Array.isArray(r.blocks) && (r.suggestions === undefined || Array.isArray(r.suggestions)))
const savedFollowUp = (f) => f === undefined || (isText(f?.question) && f.question.length <= MAX_MESSAGE && Number.isInteger(f.bubble))

/**
 * Whether a saved message of a turn of photos is one the page can draw: the bubble's files, the turn's cards, its reply and the
 * question still to ask. An older or damaged shape is dropped rather than drawn.
 */
export const validSavedPhotos = (m) => (m.role === 'user'
  ? Array.isArray(m.files) && m.files.length <= MAX_CARDS && m.files.every((f) => Number.isInteger(f?.key) && isText(f.name))
  : m.kind === 'papers' && Array.isArray(m.items) && m.items.length <= MAX_CARDS && m.items.every(savedCard) && savedReply(m.reply) && savedFollowUp(m.followUp))

// /public/ask refuses a body past 32 KB whole; the papers give way first, so the question still goes.
const BODY_BUDGET = 30 * 1024
const bytes = (value) => new TextEncoder().encode(JSON.stringify(value)).length

/** The newest of `papers` (oldest first, as pagePapers gives them) that keep the body of /public/ask within 30 KB. */
export function fitPapers(body, papers) {
  let kept = Array.isArray(papers) ? papers : []
  while (kept.length && bytes({ ...body, papers: kept }) > BODY_BUDGET) kept = kept.slice(1)
  return kept
}

/** The next file key and the last photo number in use after a reload, so a new photo neither reuses a card's key nor its source. */
export function restoredCounters(messages) {
  const keys = (Array.isArray(messages) ? messages : []).flatMap((m) => [...(m.files ?? []), ...(m.items ?? [])].map((x) => x.key)).filter(Number.isInteger)
  return { key: keys.length ? Math.max(...keys) + 1 : 0, source: Math.max(0, ...pageItems(messages).map((i) => sourceNumber(i.source))) }
}

/**
 * The type a confirmed paper is kept under. A procedure's declaration form is read as to-khai-<code>, while the procedure's
 * paper row calls it to-khai (app/data/services/1.004873.jsonld), so under that name the confirmed form ticks its row on the sheet.
 */
export const storedType = (docType) => (docType.startsWith('to-khai-') ? 'to-khai' : docType)

/**
 * A paper card's reading as the citizen corrected it, with its source: a changed value is theirs, so it no longer counts as
 * matched to a line of the photo. `item` is { source, reading, values }. A photo that is no paper, or unreadable, has no fields
 * and passes through as it came.
 */
export function corrected(item) {
  if (!Array.isArray(item.reading?.fields)) return { ...item.reading, source: item.source }
  return {
    ...item.reading,
    source: item.source,
    fields: item.reading.fields.map((f) => {
      const value = item.values?.[f.id] ?? f.value
      return { ...f, value, checked: f.checked === true && value === f.value }
    }),
  }
}

const FORM_PREFIX = 'to-khai-'

/**
 * What "Xác nhận, thêm vào phiếu" keeps (paperSession.addPaper): the corrected values under the stored type, for a declaration
 * form the code of its procedure, and for a generic paper its printed title and labels.
 */
export function confirmedPaper(item) {
  const paper = corrected(item)
  const form = paper.docType.startsWith(FORM_PREFIX) ? { form: paper.docType.slice(FORM_PREFIX.length) } : {}
  const generic = isGeneric(paper)
  const fields = paper.fields.map(({ id, label, value }) => ({ id, ...(generic && { label }), value }))
  return { docType: storedType(paper.docType), ...form, ...titleOf(paper), source: item.source, fields }
}

const READ_DOWN = 'Chưa đọc được ảnh lúc này vì dịch vụ đọc ảnh đang tắt.'
const READ_LOST = 'Chưa đọc được ảnh này vì đường truyền bị gián đoạn.'
const REPLY_LOST = 'Chưa kiểm được các giấy vì đường truyền bị gián đoạn.'

// The client's fallback text when the server gave no sentence of its own (api.js): never shown, it is only a status code.
const bare = (message) => !message || /^Lỗi \d+$/.test(message)

/**
 * What a failed read shows on its card: the reader's own sentence for a file it refused, a plain sentence for anything else, never
 * a code. `down` is the service-off state (503); `retry` says whether reading the same file again can help.
 */
export function readFailure(e) {
  if (e?.status === 503) return { error: READ_DOWN, down: true, retry: true }
  if (e?.superseded) return { error: e.message, retry: true }
  if (!e?.status || e.status >= 500) return { error: READ_LOST, retry: true }
  return { error: bare(e.message) ? UNREADABLE : e.message, retry: e.status === 429 }
}

/** What a failed POST /public/papers/reply shows: the server's sentence for a refusal (413), a plain sentence for anything else. */
export const replyFailure = (e) => (e?.status && e.status < 500 && !bare(e.message) ? e.message : REPLY_LOST)

/** The reader's answer as its card keeps it: a paper with the values to correct, anything else with its sentence only. */
export const settled = (reading) => (reading?.kind === 'paper' && Array.isArray(reading.fields)
  ? { state: 'paper', reading, values: Object.fromEntries(reading.fields.map((f) => [f.id, f.value])) }
  : { state: 'none', reading: { ...reading, message: reading?.message || UNREADABLE } })

const sourceNumber = (source) => Number(/^anh-(\d+)$/.exec(source ?? '')?.[1] ?? 0)

/**
 * The source of the next photo, unique in the tab: past `last`, the page's own highest number, and past every paper confirmed
 * before (paperSession.confirmed()), whose numbers may have gaps where a paper was replaced. Returns { last, source }.
 */
export function takeSource(last, confirmed) {
  const n = Math.max(last, ...(Array.isArray(confirmed) ? confirmed : []).map((p) => sourceNumber(p?.source))) + 1
  return { last: n, source: `anh-${n}` }
}

/** The kinds of paper a procedure asks for (from /public/services), a hint for the reader; its own declaration form is not one. */
export function expectedTypes(services, code) {
  const service = Array.isArray(services) && code ? services.find((s) => s.code === code) : null
  return [...new Set((service?.documentsRequired ?? []).map((d) => d?.docType).filter((t) => t && t !== 'to-khai'))]
}
