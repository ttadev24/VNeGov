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
import { isGuest, guestLabel } from './guest.js'
import { formatDay } from './asOf.js'

const DAY = { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' }
/** ISO date or datetime -> dd/mm/yyyy (the ward's calendar day); '' when missing or invalid. */
export function fmtDate(value) {
  const d = value ? new Date(value) : null
  return d && !Number.isNaN(d.getTime()) ? new Intl.DateTimeFormat('en-GB', DAY).format(d) : ''
}

const TIME = { ...DAY, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }
/** ISO datetime -> dd/mm/yyyy HH:mm in the ward's time zone; '' when missing or invalid. */
export function fmtDateTime(value) {
  const d = value ? new Date(value) : null
  return d && !Number.isNaN(d.getTime()) ? new Intl.DateTimeFormat('en-GB', TIME).format(d).replace(',', '') : ''
}

/** A citation uri (absolute, from the server) -> the in-app path; null for anything that is not an /id/ path. */
export function citationHref(uri) {
  try {
    const { pathname } = new URL(uri)
    return pathname.startsWith('/id/') ? pathname : null
  } catch {
    return null
  }
}

const MAX_HISTORY = 6
const MAX_TURN = 500
/** The citizen's earlier questions in the shape /public/ask accepts: at most 6, each at most 500 characters. */
export const askHistory = (questions) => questions.slice(-MAX_HISTORY).map((content) => ({ role: 'user', content: content.slice(0, MAX_TURN) }))

/**
 * Applies an AI draft to a form: only known, non-file fields, and only values the field would accept
 * (a choice must be one of its options, a date must look like yyyy-mm-dd). Existing values the draft leaves out stay.
 */
export function mergeDraft(fields, current, draft, fileFields = []) {
  const accepted = Object.fromEntries(fields.filter((f) => f.writable && !fileFields.includes(f.id)).flatMap((f) => {
    const v = typeof draft?.[f.id] === 'string' || typeof draft?.[f.id] === 'number' ? String(draft[f.id]).trim() : ''
    if (!v) return []
    if (f.type === 'enum' && !(f.enumValues ?? []).some((o) => o.id === v)) return []
    if (f.type === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(v)) return []
    if (f.type === 'long' && !/^-?\d{1,15}$/.test(v)) return []
    return [[f.id, v]]
  }))
  return { ...current, ...accepted }
}

/** Flowable dates arrive as ISO datetimes; a date input wants yyyy-mm-dd. */
export const dateInputValue = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v) ? v.slice(0, 10) : v)

/** A copy of list with the item at index from moved to index to (both clamped to the list). */
export function moved(list, from, to) {
  const target = Math.max(0, Math.min(list.length - 1, to))
  if (from === target || from < 0 || from >= list.length) return list
  const rest = list.filter((_, i) => i !== from)
  return [...rest.slice(0, target), list[from], ...rest.slice(target)]
}

const HOLDER_FIELDS = [
  { id: 'holderName', label: 'Họ, chữ đệm và tên', type: 'text', required: true },
  { id: 'holderBirthDate', label: 'Ngày, tháng, năm sinh', type: 'date', required: true },
]
const HOLDER_IDS = HOLDER_FIELDS.map((f) => f.id)
/**
 * The service with "issues a QR certificate" switched on or off. On: the holder fields the certificate prints are added
 * (first, required) unless present, and a validity is set. Off: both are removed, since holderName/holderBirthDate are reserved then.
 */
export function withCertificate(service, on) {
  const fields = service['x:fields'] ?? []
  if (!on) {
    const { 'x:certificateValidityMonths': _, ...rest } = service
    return { ...rest, 'x:issuesCertificate': false, 'x:fields': fields.filter((f) => !HOLDER_IDS.includes(f.id)) }
  }
  const missing = HOLDER_FIELDS.filter((h) => !fields.some((f) => f.id === h.id)).map((h) => ({ ...h }))
  return { ...service, 'x:issuesCertificate': true, 'x:certificateValidityMonths': service['x:certificateValidityMonths'] ?? 12, 'x:fields': [...missing, ...fields] }
}

const AREA = /\/id\/area\//
const LEGACY = /\/id\/legacy-area\//
const MAX_WARDS = 10
const fold = (s) => String(s ?? '').normalize('NFC').toLocaleLowerCase('vi').trim()
const asList = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]).map((x) => (typeof x === 'string' ? x : x?.['@id'])).filter(Boolean)

/**
 * The chain shown by the graph page, from /id/graph.jsonld: legacy ward(s) -> new ward(s) -> published services -> their articles.
 * A legacy name shows the new wards it became; a new name shows the legacy wards it replaces. Every service serves all of TP.HCM.
 * Exact name matches win over partial ones. Returns { columns: [[{ id, name, note }]] x4, edges: [[fromId, toId]] }.
 */
export function wardChain(graph, query) {
  const nodes = graph?.['@graph'] ?? []
  const byId = new Map(nodes.map((n) => [n['@id'], n]))
  const q = fold(query)
  const find = (re) => {
    const all = q ? nodes.filter((n) => re.test(n['@id'] ?? '') && fold(n.name).includes(q)) : []
    const exact = all.filter((n) => fold(n.name) === q || fold(n.name).replace(/^(phường|xã|thị trấn|đặc khu) /, '') === q)
    // shortcut: at most 10 wards per column; a broad query ("Phường 1") is cut, the user types more to narrow it.
    return (exact.length ? exact : all).slice(0, MAX_WARDS)
  }
  const legacyHit = find(LEGACY)
  const areaHit = find(AREA)
  const areaIds = new Set([...areaHit.map((n) => n['@id']), ...legacyHit.flatMap((n) => asList(n.isReplacedBy))])
  const legacy = legacyHit.length ? legacyHit : areaHit.flatMap((n) => asList(n.replaces)).map((id) => byId.get(id)).filter(Boolean)
  const areas = [...areaIds].map((id) => byId.get(id)).filter(Boolean)
  const services = areas.length ? nodes.filter((n) => n['@type'] === 'GovernmentService') : []
  const articleIds = new Set(services.flatMap((s) => asList(s.legislation)).filter((id) => byId.has(id)))
  const articles = [...articleIds].map((id) => byId.get(id))
  const note = (n) => n.containedInPlace?.name ?? n.legislationIdentifier ?? n.identifier ?? ''
  const edges = [
    ...legacy.flatMap((l) => asList(l.isReplacedBy).filter((id) => areaIds.has(id)).map((id) => [l['@id'], id])),
    ...areas.flatMap((a) => services.map((s) => [a['@id'], s['@id']])),
    ...services.flatMap((s) => asList(s.legislation).filter((id) => articleIds.has(id)).map((id) => [s['@id'], id])),
  ]
  return { columns: [legacy, areas, services, articles].map((col) => col.map((n) => ({ id: n['@id'], name: n.name ?? n['@id'], note: note(n) }))), edges }
}

const LD_LABELS = {
  identifier: 'Mã', serviceType: 'Lĩnh vực', provider: 'Cơ quan giải quyết', legislationIdentifier: 'Số hiệu', containedInPlace: 'Thuộc',
  isPartOf: 'Thuộc văn bản', replaces: 'Thay cho (đơn vị cũ)', isReplacedBy: 'Nay là', areaServed: 'Phạm vi', processingTime: 'Thời hạn giải quyết',
  'x:processingTimeNote': 'Ghi chú thời hạn', 'x:verificationTime': 'Thời hạn khi xác minh', offers: 'Lệ phí', documentsRequired: 'Giấy tờ', legislation: 'Căn cứ pháp lý',
  'x:jurisdiction': 'Nơi nộp', 'x:fields': 'Thông tin cần khai', 'x:issuesCertificate': 'Cấp giấy có mã QR',
  'x:certificateValidityMonths': 'Giá trị của giấy (tháng)', geo: 'Tọa độ', 'dcterms:valid': 'Hiệu lực', text: 'Nội dung',
  source: 'Nguồn', 'dcterms:source': 'Nguồn', validFrom: 'Có hiệu lực từ', validThrough: 'Còn hiệu lực đến hết ngày',
}
// x:status is a machine word (con-hieu-luc); the law page says it in a chip with a glyph instead.
const LD_SKIP = new Set(['@context', '@id', '@type', 'name', 'x:status'])
const LD_DAYS = new Set(['validFrom', 'validThrough'])

function ldValues(v, names) {
  if (v == null || v === '') return []
  if (Array.isArray(v)) return v.flatMap((x) => ldValues(x, names))
  if (typeof v === 'boolean') return [{ text: v ? 'Có' : 'Không' }]
  if (typeof v !== 'object') {
    const href = citationHref(String(v))
    return [href ? { text: names.get(v) ?? href, href } : { text: String(v) }]
  }
  if (v['@id']) return ldValues(v['@id'], new Map([...names, ...(v.name ? [[v['@id'], v.name]] : [])]))
  const own = [v.name ?? v.label, v.price != null ? `${v.price.toLocaleString('vi-VN')} ${v.priceCurrency ?? ''}`.trim() : null, v.description,
    v.latitude != null ? `${v.latitude}, ${v.longitude}` : null, v.required === true ? 'bắt buộc' : null].filter(Boolean).join(' — ')
  const parent = v.containedInPlace ? ldValues(v.containedInPlace, names).map((p) => p.text).join(', ') : ''
  return [{ text: [own, parent].filter(Boolean).join(', ') }]
}

/**
 * A linked-data node as rows for a readable card: [{ label, values: [{ text, href? }] }], in the node's key order.
 * Links are built only for /id/ URIs (as in-app paths); names maps a URI to a display name.
 */
export const entityRows = (node, names = new Map()) => Object.entries(node ?? {})
  .filter(([k]) => !LD_SKIP.has(k))
  .map(([k, v]) => ({ label: LD_LABELS[k] ?? k, values: LD_DAYS.has(k) && /^\d{4}-\d{2}-\d{2}$/.test(v) ? [{ text: formatDay(v) }] : ldValues(v, names) }))
  .filter((r) => r.values.length)

// The colour family of a procedure (style.css [data-domain]); Documents only knows the code, so known codes come first.
const DOMAIN_CODES = { '1.000894': 'hon-nhan', '1.004873': 'hon-nhan', '1.001193': 'khai-sinh', '2.000815': 'chung-thuc', '2.000884': 'chung-thuc' }
const DOMAIN_WORDS = [[/hôn nhân|kết hôn/i, 'hon-nhan'], [/khai sinh/i, 'khai-sinh'], [/chứng thực/i, 'chung-thuc']]
/** Service code and/or name -> 'hon-nhan' | 'khai-sinh' | 'chung-thuc' | 'khac'. */
export const domainOf = (code, name = '') => DOMAIN_CODES[code] ?? DOMAIN_WORDS.find(([re]) => re.test(name ?? ''))?.[1] ?? 'khac'

// Weeks, days and hours only, as the server's hoursOf reads them; months have no fixed number of working days.
const DURATION = /^P(?:(\d+)W)?(?:(\d+)D)?(?:T(\d+)H)?$/
/** ISO 8601 working time in words, e.g. 'P1D' -> '1 ngày làm việc'; anything else is shown as it is. */
export function durationText(iso) {
  const m = typeof iso === 'string' ? DURATION.exec(iso) : null
  if (!m || m.slice(1).every((x) => x === undefined)) return iso ?? ''
  const parts = [[m[1], 'tuần'], [m[2], 'ngày'], [m[3], 'giờ']].filter(([n]) => n !== undefined).map(([n, unit]) => `${Number(n)} ${unit}`)
  return `${parts.join(' ')} làm việc`
}

const JURISDICTION_TEXT = { 'bat-ky': 'Nộp ở phường, xã nào cũng được', 'noi-cu-tru': 'Nộp ở phường, xã nơi cư trú' }
const list = (v) => (Array.isArray(v) ? v : null)
export const ROLES = { 'mot-cua': 'Một cửa', 'cong-chuc': 'Công chức', 'lanh-dao': 'Lãnh đạo' }
export const FIELD_TYPES = { text: 'Văn bản', number: 'Số', date: 'Ngày', choice: 'Lựa chọn', file: 'Tệp đính kèm' }
const roleText = (vai) => ROLES[vai] ?? vai
const FIELD_TEXT = {
  processingTime: durationText,
  offers: (v) => Number.isFinite(v?.price) && `${v.price.toLocaleString('vi-VN')} ${v.priceCurrency === 'VND' ? 'đồng' : v.priceCurrency ?? ''}${v.description ? `: ${v.description}` : ''}`,
  documentsRequired: (v) => list(v)?.map((d) => d?.name).join('; '),
  legislation: (v) => list(v)?.join(', '),
  'x:fields': (v) => list(v) && `${v.length} trường: ${v.map((f) => f?.label).join(', ')}`,
  'x:flow': (v) => list(v) && `Tổng ${v.reduce((sum, s) => sum + (Number(s?.so_gio) || 0), 0)} giờ qua ${v.length} bước: ${v.map((s) => `${s?.ten}${s?.vai ? ` (${roleText(s.vai)})` : ''} ${s?.so_gio} giờ`).join(', ')}`,
  'x:xacMinh': (v) => Number.isFinite(v?.so_gio) && `Xác minh ${v.so_gio} giờ, vai ${roleText(v.vai)}, gắn với bước ${v.buoc ?? 'Công chức đầu tiên'}`,
  'x:issuesCertificate': (v) => (v ? 'Có cấp giấy' : 'Không cấp giấy'),
  'x:certificateValidityMonths': (v) => `${v} tháng`,
  'x:jurisdiction': (v) => JURISDICTION_TEXT[v],
}
/** A field of a composed service as a clerk reads it on the comparison screen; a value of an unexpected shape is shown raw. */
export function valueText(field, value) {
  if (value === undefined || value === null) return 'Không có'
  const text = FIELD_TEXT[field]?.(value)
  if (typeof text === 'string') return text
  return typeof value === 'string' && !FIELD_TEXT[field] ? value : JSON.stringify(value)
}

// A guest's form starts with a made-up holder, so nobody has to type a real name (design mục 3).
export function guestPrefill(fields, username) {
  if (!isGuest(username)) return {}
  const made = { holderName: guestLabel(username), holderBirthDate: '1990-01-01' }
  return Object.fromEntries(fields.filter((f) => f.id in made).map((f) => [f.id, made[f.id]]))
}
