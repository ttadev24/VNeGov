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

const STILL_RUNNING = 'Còn việc AI đang chạy, kết quả của nó sẽ mất.'

/** The question asked before leaving the workshop, naming what would be lost: unsaved edits, and jobs still running. */
export function discardQuestion({ dirty, running = false }) {
  if (!running) return { title: 'Bỏ các thay đổi chưa lưu?', note: '' }
  return { title: dirty ? 'Bỏ các thay đổi chưa lưu?' : 'Rời khi AI đang phác thủ tục?', note: STILL_RUNNING }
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
