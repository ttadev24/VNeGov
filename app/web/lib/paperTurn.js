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

/**
 * The `papers` of POST /public/ask: type and filled fields of each paper read, no image. The body limit is 32 KB,
 * so a paper with no filled field is left out. `items` may be readings of this turn or papers kept in the session.
 */
export const askPapers = (items) => (Array.isArray(items) ? items : [])
  .filter(isPaper)
  .map((item) => ({ docType: item.docType, ...titleOf(item), fields: filled(item.fields, isGeneric(item)).map(unchecked) }))
  .filter((paper) => paper.fields.length > 0)
  .slice(0, MAX_READINGS)

/**
 * The chat as it may be saved (sessionStorage): without the turns of photos. Their values were not confirmed and their photos
 * are object URLs that die with the page, so a reload drops them (DESIGN.md section 5, Papers in the chat).
 */
export const chatToSave = (messages) => messages.filter((m) => !m.files && m.kind !== 'papers')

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
