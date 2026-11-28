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
import { papersOf } from './paperProcedures.js'

// The keys of the draft the part «Giấy tờ và tờ khai» edits; «Các bước người dân thấy» sits in «Quy trình» and stays as typed.
const PART_OF_KEY = { documentsRequired: 'giay-to', 'x:fields': 'to-khai' }
const OWN_KEYS = ['x:steps']
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
// Every box of a draft the officer fills, by the label the screen gives it.
const BOXES = [
  ['Lĩnh vực', (s) => s.serviceType], ['Tên thủ tục', (s) => s.name], ['Thời hạn giải quyết', (s) => s.processingTime],
  ['Thời hạn khi có xác minh', (s) => s['x:verificationTime']], ['Lệ phí', (s) => s.offers?.price],
  ['Mô tả lệ phí', (s) => s.offers?.description], ['Ghi chú thời hạn', (s) => s['x:processingTimeNote']],
  ['Nơi nộp hồ sơ', (s) => s['x:jurisdiction']], ['Căn cứ pháp lý', (s) => s.legislation],
  ['Giấy tờ phải nộp', (s) => s.documentsRequired], ['Thông tin người dân khai', (s) => s['x:fields']],
  ['Các bước người dân thấy', (s) => s['x:steps']],
]

/**
 * The draft once the assistant may have written `parts` ('thong-tin', 'to-khai', 'giay-to') of it on the server, merged three ways against
 * `base`, the draft as last saved: a key of those parts comes from `server` when the step changed it, or when the screen
 * still holds the saved value; otherwise what the officer typed since stays. Keys of other parts stay as on screen. The
 * server's values are copied.
 */
export function withServerParts(current, server, parts, base) {
  const written = (key) => (key in PART_OF_KEY ? parts.includes(PART_OF_KEY[key]) : !OWN_KEYS.includes(key) && parts.includes('thong-tin'))
  const fromServer = (key) => written(key) && (!same(server[key], base?.[key]) || same(current[key], base?.[key]))
  // The server's order first, so a draft that took every key from it reads as unchanged.
  const keys = new Set([...Object.keys(server), ...Object.keys(current)])
  const out = {}
  for (const key of keys) {
    const value = fromServer(key) ? server[key] : current[key]
    if (value !== undefined) out[key] = structuredClone(value)
  }
  return out
}

/**
 * A new procedure the page never saved turns out to be one the system already has: `draft` is a copy of the stored one,
 * whole, so no blank or half-typed form is ever saved over it. `notice` names the boxes the officer had changed from
 * `base` to something the stored draft does not hold, and is empty when there is none.
 */
export function adoptStored(current, server, base) {
  const lost = lostBoxes(current, server, base)
  const notice = lost ? `Mã ${server.identifier} đã có thủ tục trong hệ thống, nên bạn đang thấy nội dung đã lưu của thủ tục đó. ${lost}` : ''
  return { draft: structuredClone(server), notice }
}

/**
 * A new procedure the page never saved, which the assistant has just created on the server: `draft` is withServerParts() for
 * the `parts` its steps wrote, and `notice` names the boxes the officer had changed from `base` that it does not hold.
 */
export function adoptCreated(current, server, parts, base) {
  const draft = withServerParts(current, server, parts, base)
  const lost = lostBoxes(current, draft, base)
  const notice = lost ? `Trợ lý vừa tạo thủ tục ${server.identifier} và ghi các phần của nó, nên bạn đang thấy nội dung trợ lý đã ghi. ${lost}` : ''
  return { draft, notice }
}

// The sentence that names the boxes the officer changed from `base` to something `shown` does not hold, or '' when none.
function lostBoxes(current, shown, base) {
  const lost = BOXES.filter(([, read]) => !same(read(current), read(base)) && !same(read(current), read(shown))).map(([label]) => `«${label}»`)
  return lost.length ? `Chưa áp dụng những mục bạn vừa nhập: ${lost.join(', ')}.` : ''
}

export const blank = () => ({
  '@type': 'GovernmentService', identifier: '', name: '', serviceType: '', provider: 'UBND cấp xã',
  offers: { '@type': 'Offer', price: 0, priceCurrency: 'VND', description: '' },
  processingTime: 'P1D', 'x:processingTimeNote': '', documentsRequired: [{ name: '', required: true }], legislation: [],
  'x:jurisdiction': 'noi-cu-tru', 'x:fields': [], 'x:steps': [],
})

const isRecord = (v) => typeof v === 'object' && v !== null && !Array.isArray(v)

/**
 * The draft with an optional key set, or without the key at all when the value is undefined. A key set again keeps
 * its place, since unsaved edits are told by comparing the draft's JSON.
 */
export function withOptional(s, key, value) {
  if (value !== undefined) return { ...s, [key]: value }
  const { [key]: _, ...rest } = s
  return rest
}

/**
 * The paper with its new full name. A short name was written against the old text, so it goes when the name changes
 * (the row falls back to the type name) and stays when the name is the same.
 */
export function renameDocument(doc, name) {
  if (name === doc.name) return { ...doc }
  const { 'x:shortName': _, ...rest } = doc
  return { ...rest, name }
}

/** The tab a key leads to in a tab row (Tabs pattern: arrows wrap, Home and End jump), or null for any other key. */
export function tabAfter(tabs, tab, key) {
  if (key === 'Home') return tabs[0]
  if (key === 'End') return tabs.at(-1)
  const step = { ArrowRight: 1, ArrowLeft: -1 }[key]
  if (!step) return null
  return tabs[(tabs.indexOf(tab) + step + tabs.length) % tabs.length]
}

/** The tab to show: the one picked while it is still in the row, else `fallback` (a closed trial run gives way to Thủ tục). */
export const shownTab = (tabs, tab, fallback = 'thu-tuc') => (tabs.includes(tab) ? tab : fallback)

// An open reading holds confirmed and corrected cards that exist nowhere else until they are applied.
const READING_LOST = 'Các mục đã xác nhận hoặc đã sửa trong khung đọc tài liệu chưa áp dụng vào bản nháp và sẽ mất.'

const STILL_RUNNING = 'Còn việc AI đang chạy, kết quả của nó sẽ mất.'

/** The question asked before leaving the workshop, naming what would be lost: unsaved edits, an open reading, or both. */
export function discardQuestion({ dirty, reading, running = false }) {
  const asked = !reading
    ? { title: 'Bỏ các thay đổi chưa lưu?', note: '' }
    : { title: dirty ? 'Bỏ các thay đổi chưa lưu và lần đọc tài liệu đang mở?' : 'Bỏ lần đọc tài liệu đang mở?', note: READING_LOST }
  if (!running) return asked
  const title = !reading && !dirty ? 'Rời khi AI đang phác thủ tục?' : asked.title
  return { title, note: asked.note ? `${asked.note} ${STILL_RUNNING}` : STILL_RUNNING }
}

// The same CODE as app/server/designer.js (web/ and server/ may not import each other): change both together. The
// server does not clean a code: the page cleans it here (NFC, no invisible characters, trimmed) before sending it.
const CODE = /^[a-z0-9.-]{3,40}$/
const INVISIBLE = /[\u200b-\u200d\u2060\ufeff]/g

/** The code the page sends, cleaned of what a paste can carry, or null when the server's CODE would refuse it. */
export function lookupCode(text) {
  // String(undefined) is the valid-looking code "undefined"; only typed text is a code.
  if (typeof text !== 'string') return null
  const code = text.normalize('NFC').replace(INVISIBLE, '').trim()
  return CODE.test(code) ? code : null
}

/** The draft with its code as the page sends it, so a reading is filed under the code the draft is saved with. */
export function withCleanCode(s) {
  const code = s ? lookupCode(s.identifier) : null
  return code && code !== s.identifier ? { ...s, identifier: code } : s
}

/** A draft that is still the blank one, apart from the code typed into it: a lookup may fill it without losing typed work. */
export const isUntouched = (s) => JSON.stringify(s) === JSON.stringify({ ...blank(), identifier: s.identifier })

/**
 * The draft with the looked-up national values copied in unchanged (provinceFiles deep-compares the locked fields, so no
 * trimming). A locked key the answer lacks is removed, not left over from an earlier fill. The province part is kept.
 * Returns null for a code that already has a row: the page opens that row.
 */
export function fillFromLookup(draft, lookup) {
  // The national version read here may differ from the base an existing installation publishes on: open the row instead.
  if (lookup.existing === true) return null
  const { service } = lookup
  const out = structuredClone(draft)
  for (const f of lookup.nationalFields) {
    if (f === 'identifier') continue
    if (Object.hasOwn(service, f)) out[f] = structuredClone(service[f])
    else delete out[f]
  }
  if (Object.hasOwn(service, 'identifier')) out.identifier = structuredClone(service.identifier)
  // Reset rather than kept or deleted: an earlier fill's fee and citations must not ride on another code, and the
  // fee field reads offers.price.
  const empty = blank()
  for (const f of ['offers', 'legislation']) out[f] = structuredClone(Object.hasOwn(service, f) ? service[f] : empty[f])
  return out
}

const nameOf = (c) => ({ id: c.id, label: c.label ?? c.id })

/** One plain sentence about a fill and the citations it brought; green only for a held national package with all of them in the store. */
export function lookupSummary(lookup) {
  const { source } = lookup
  if (lookup.existing === true || (source !== 'national' && source !== 'snapshot')) {
    return { tone: 'warn', text: 'Mã này đã có trong danh sách thủ tục, nên mở bản đó thay vì điền từ gói', missing: [], replaced: [], open: true }
  }
  // The server keeps a repeated id, so count each article once.
  const citations = [...new Map((Array.isArray(lookup.citations) ? lookup.citations : []).map((c) => [c.id, c])).values()]
  const missing = citations.filter((c) => c.status === 'missing').map(nameOf)
  const replaced = citations.filter((c) => c.status === 'replaced').map((c) => ({ ...nameOf(c), replacedBy: c.replacedBy }))
  const head = source === 'national' ? `Điền từ gói quốc gia ${lookup.ref}` : 'Điền từ ảnh chụp đi kèm (chưa thẩm định, không chữ ký)'
  const documents = papersOf(lookup.service?.documentsRequired).length
  const fee = isRecord(lookup.service?.offers) ? 'lệ phí' : 'chưa có lệ phí'
  let text = `${head}, ${documents} giấy tờ, ${fee}, ${citations.length > 0 ? `${citations.length} căn cứ` : 'không có căn cứ nào'}`
  if (missing.length > 0) text += `; ${missing.length} căn cứ chưa có trong kho điều luật`
  if (replaced.length > 0) text += `; ${replaced.length} căn cứ đã bị thay thế`
  const allOk = citations.length > 0 && citations.every((c) => c.status === 'ok')
  return { tone: source === 'national' && allOk ? 'ok' : 'warn', text, missing, replaced, open: false }
}

// ISO day -> dd/mm/yyyy by its parts, so no time zone can move it; '' for anything that is not a plain ISO day.
function isoDay(value) {
  const m = typeof value === 'string' ? /^(\d{4})-(\d{2})-(\d{2})/.exec(value) : null
  return m ? `${m[3]}/${m[2]}/${m[1]}` : ''
}

// The day after an ISO day, as dd/mm/yyyy, from UTC parts so no time zone moves it; '' when the value is not a real day.
export function dayAfter(value) {
  const m = typeof value === 'string' ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value) : null
  if (!m) return ''
  const last = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
  if (last.getUTCFullYear() !== Number(m[1]) || last.getUTCMonth() !== Number(m[2]) - 1 || last.getUTCDate() !== Number(m[3])) return ''
  return isoDay(new Date(last.getTime() + 86_400_000).toISOString())
}

const WARNING = {
  missing: (c) => `Căn cứ chưa có trong kho điều luật: ${c.label ?? c.id}`,
  replaced: (c, labels) => `Căn cứ đã bị thay thế: ${c.label ?? c.id}, thay bằng ${labels.get(c.replacedBy) ?? c.replacedBy ?? 'văn bản khác'}`,
  pending: (c) => {
    const from = isoDay(c.effectiveFrom)
    return `Căn cứ chưa có hiệu lực: ${c.label ?? c.id}${from ? ` (từ ${from})` : ''}`
  },
  // effectiveTo is the last day the law applies, so the warning names the first day it no longer does.
  expired: (c) => {
    const from = dayAfter(c.effectiveTo)
    return `Căn cứ đã hết hiệu lực${from ? ` từ ${from}` : ''}: ${c.label ?? c.id}`
  },
}

/**
 * One sentence per citation the person should look at, in the order given (a repeated article counts once): the only
 * place the wording lives, shown at the code slot, the legislation slot and the publish question. `labels` names what
 * replaced an article. A pending citation is a warning only: nothing here, nor the gate, blocks publishing.
 */
export function citationWarnings(citations, labels = new Map()) {
  if (!Array.isArray(citations)) return []
  const once = [...new Map(citations.filter((c) => isRecord(c)).map((c) => [c.id, c])).values()]
  return once.flatMap((c) => (Object.hasOwn(WARNING, c.status) ? [WARNING[c.status](c, labels)] : []))
}

/** The citations of `legislation` that are not in force on the day viewed: the ones the officer is warned about. */
export const pendingCitations = (citations, legislation) => (Array.isArray(citations) && Array.isArray(legislation)
  ? citations.filter((c) => (c?.status === 'pending' || c?.status === 'expired') && legislation.includes(c.id))
  : [])

/** The code a link to /thiet-ke?ma=<code> asks for, or null when there is none the lookup could send. */
export const linkedCode = (search) => lookupCode(new URLSearchParams(search).get('ma'))

const FROM = { national: (lookup) => `gói quốc gia ${lookup.ref}`, snapshot: () => 'ảnh chụp đi kèm (chưa thẩm định, không chữ ký)' }

/**
 * The summary line of a fill and its slot state. lookupSummary's ok only knows the citations; the slot is done only
 * when the package was reviewed too, so an unreviewed package never shows a green tick.
 */
export function lookupLine(lookup) {
  const summary = lookupSummary(lookup)
  const unreviewed = !summary.open && lookup.source === 'national' && lookup.reviewed !== true
  return {
    ...summary,
    state: summary.tone === 'ok' && lookup.reviewed === true ? 'done' : 'warn',
    text: unreviewed ? `${summary.text}; gói chưa thẩm định` : summary.text,
  }
}

const STALE_LOOKUP = 'Kết quả tra mã theo ngày khác; bấm «Tra mã» lại'

/**
 * The last lookup as the code slot may show it on the day viewed now (`day`, null for today): its line and the citations that
 * give warnings. A lookup made for another day has citation statuses that are no longer true, so its line is never done and
 * its citations give no warnings. A lookup that opened an existing procedure says nothing about citations and is left as it is.
 * Only reads `looked`: the undo record belongs to the draft, not to the day, and stays.
 */
export function lookupOnDay(looked, day) {
  const line = lookupLine(looked.lookup)
  if (line.open) return { line, citations: [], stale: false }
  if ((looked.day ?? null) !== day) return { line: { ...line, state: 'warn', tone: 'warn', text: STALE_LOOKUP, missing: [], replaced: [] }, citations: [], stale: true }
  return { line, citations: Array.isArray(looked.lookup.citations) ? looked.lookup.citations : [], stale: false }
}

/**
 * Whether a lookup's answer still belongs to the draft on screen now, not the one it was asked from: not when that draft
 * is gone, saved, being read from, or carries another code.
 */
export const lookupFor = ({ s, isNew, reading }, code) => Boolean(s) && isNew === true && reading === null && lookupCode(s.identifier) === code

/** See lookupFor; then 'open' or 'fill' while the draft is still blank, 'ask-open' or 'ask-fill' once something was typed. */
export function lookupNext(screen, code, lookup) {
  if (!lookupFor(screen, code)) return 'drop'
  const untouched = isUntouched(screen.s)
  if (lookup.existing === true) return untouched ? 'open' : 'ask-open'
  return untouched ? 'fill' : 'ask-fill'
}

/**
 * The question of the start screen before a lookup replaces typed work, before the sketch goes into a procedure that already
 * has the code (the dropped files stay), or before the sample starts over; null for any other question.
 */
export function lookupQuestion(asking, asked) {
  if (!asked) return null
  if (asking === 'open-existing') return { title: `Mã ${asked.code} đã có. Mở thủ tục đó?`, note: 'Các ô đã nhập ở thủ tục mới sẽ bỏ.', keep: 'Tiếp tục sửa', go: 'Mở thủ tục đó' }
  if (asking === 'fill') return { title: `Thay các ô đã nhập bằng giá trị từ ${Object.hasOwn(FROM, asked.lookup.source) ? FROM[asked.lookup.source](asked.lookup) : 'kết quả tra mã'}?`, note: '', keep: 'Hủy', go: 'Thay' }
  if (asking === 'sketch-existing') return { title: `Mã ${asked.code} đã có. Mở thủ tục đó và phác thêm từ các tệp này?`, note: 'Các tệp đã thả vẫn giữ.', keep: 'Hủy', go: 'Mở và phác thêm' }
  // A waiting draft cannot be thrown away (the server refuses), so it can only be opened.
  if (asking === 'sample-reset') {
    return asked.waiting ? { title: 'Bản mẫu đang chờ Lãnh đạo Sở duyệt.', keep: 'Hủy', go: 'Mở bản đang làm' }
      : { title: `Đã có bản nháp mẫu ${asked.code}.`, note: '', keep: 'Mở bản đang làm', go: 'Làm lại từ đầu' }
  }
  return null
}

/**
 * Whether an error may move focus: only when nobody is using it (the page itself, the procedure heading, or a part that
 * is hidden or inert now). Focus is never taken from a field or button the person has moved on to.
 */
export const focusIsFree = (el) => !el || el.tagName === 'BODY' || el.id === 'h-procedure' || Boolean(el.closest?.('[hidden], [inert]'))

/** The question left open once a new lookup starts: a lookup's own question goes with the answer it was about. */
export const withoutLookupQuestion = (asking) => (['fill', 'open-existing', 'sketch-existing', 'sample-reset'].includes(asking) ? null : asking)

/**
 * The sentence shown next to the code when a lookup fails. The server's own sentence is kept: a 404 is not always
 * "not found" (a held package whose file is gone) and a 503 says the key store is not ready.
 */
export function lookupFailure(error) {
  if (error?.name === 'TimeoutError') return 'Máy chủ trả lời quá lâu, thử lại.'
  if (error?.superseded) return error.message
  if (!error?.status) return 'Không kết nối được máy chủ, chưa tra được mã.'
  const text = String(error.message ?? '').trim()
  if (text && !/^Lỗi \d+$/.test(text)) return text
  return error.status >= 500 ? 'Máy chủ đang bận hoặc tạm dừng, thử lại sau ít phút.' : `Chưa tra được mã (lỗi ${error.status}).`
}

// The deadline units the officer picks, the ones the server's hoursOf turns into working hours (server/designer.js).
export const DURATION_UNITS = { D: 'ngày làm việc', H: 'giờ làm việc', W: 'tuần làm việc' }
const ONE_UNIT = /^P(?:(\d+)([WD])|T(\d+)H)$/

/** An ISO duration of one unit as its number and unit, e.g. 'P3D' -> { amount: 3, unit: 'D' }; null for anything else. */
export function durationParts(iso) {
  const m = typeof iso === 'string' ? ONE_UNIT.exec(iso) : null
  if (!m) return null
  return m[3] === undefined ? { amount: Number(m[1]), unit: m[2] } : { amount: Number(m[3]), unit: 'H' }
}

/** The ISO duration of a whole number of one unit, e.g. ('3', 'D') -> 'P3D'; '' while the number is not a positive whole one. */
export function durationIso(amount, unit) {
  const n = String(amount ?? '').trim() === '' ? NaN : Number(amount)
  if (!Number.isInteger(n) || n < 1 || !Object.hasOwn(DURATION_UNITS, unit)) return ''
  return unit === 'H' ? `PT${n}H` : `P${n}${unit}`
}

// server/designer.js FIELD_ID and RESERVED, repeated because the web never imports the server: a made-up id must pass them.
const FIELD_ID_MAX = 31
const RESERVED_FIELD_IDS = ['initiator', 'wardCode', 'serviceCode', 'decision', 'comment', 'issued', 'documentId', 'workerError', 'aiNotes', 'signed_by',
  'signed_by_name', 'signed_by_title', 'issueError', 'flow', 'deadlineAt', 'xac_minh_da_cong', 'supplementFrom', 'result']

/**
 * The id of a citizen field from its label, so the officer never types one: no accents, lower case, "_" between words,
 * a letter first, at most 31 characters, and neither taken by another field nor kept by the system. '' for an empty label.
 */
export function fieldIdFromLabel(label, taken = []) {
  const words = String(label ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase()
    .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
  if (!words) return ''
  // Room for a "_99" suffix, so a numbered id is still short enough.
  const base = (/^[a-z]/.test(words) ? words : `truong_${words}`).slice(0, FIELD_ID_MAX - 3).replace(/_+$/, '')
  let id = base
  for (let n = 2; taken.includes(id) || RESERVED_FIELD_IDS.includes(id); n++) id = `${base}_${n}`
  return id
}
