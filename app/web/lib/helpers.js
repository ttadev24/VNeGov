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
import { formatDay } from './asOf.js'
import { isNote } from './paperProcedures.js'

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
/**
 * The earlier turns in the shape /public/ask accepts, from the chat messages: the questions the person typed (not the buttons they
 * pressed) as user turns, and each answer the server signed as an assistant token; at most 6, a question cut to 500 characters.
 */
export const askHistory = (messages) => messages
  .flatMap((m) => (m.role === 'user' && !m.choice ? [{ role: 'user', content: m.text.slice(0, MAX_TURN) }]
    : m.role === 'bot' && m.result?.turn ? [{ role: 'assistant', token: m.result.turn }] : []))
  .slice(-MAX_HISTORY)

/** A copy of list with the item at index from moved to index to (both clamped to the list). */
export function moved(list, from, to) {
  const target = Math.max(0, Math.min(list.length - 1, to))
  if (from === target || from < 0 || from >= list.length) return list
  const rest = list.filter((_, i) => i !== from)
  return [...rest.slice(0, target), list[from], ...rest.slice(target)]
}

const AREA = /\/id\/area\//
const LEGACY = /\/id\/legacy-area\//
const MAX_WARDS = 10
// Accents and case do not count: people type ward names on a phone, often without accents.
const fold = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/đ/g, 'd').replace(/\s+/g, ' ').trim()
const WARD_KIND = /^(phuong|xa|thi tran|dac khu) /
// The same name with its accents kept: "Thạnh An" typed with accents is not "Thanh An".
const spelt = (s) => String(s ?? '').normalize('NFC').toLocaleLowerCase('vi').replace(/\s+/g, ' ').trim()
const SPELT_KIND = /^(phường|xã|thị trấn|đặc khu) /
const asList = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]).map((x) => (typeof x === 'string' ? x : x?.['@id'])).filter(Boolean)
const lawOf = (id) => /\/id\/law\/([^/]+)\//.exec(id)?.[1] ?? id

/**
 * What the graph page shows for a ward name, from /id/graph.jsonld. A name matches an old ward (legacy-area) or a new one (area),
 * case aside: the whole name as typed wins, then the whole name without accents, then a part of a name; at most ten old and ten
 * new names are kept (`total` says how many matched, `shown` how many were kept).
 * `merges` holds one entry per new ward: the new ward and every old ward it took in, marking the ones asked for and those split
 * between several new wards. `services` are the published services, the same for every ward of TP.HCM, each with its articles
 * grouped by the document they belong to; there are none when no ward matched.
 */
export function wardView(graph, query) {
  const nodes = graph?.['@graph'] ?? []
  const byId = new Map(nodes.map((n) => [n['@id'], n]))
  const q = fold(query)
  const typed = spelt(query)
  // The whole name as typed wins, then the whole name without accents, then any name that holds the query.
  const match = (re) => {
    const all = q ? nodes.filter((n) => re.test(n['@id'] ?? '') && fold(n.name).includes(q)) : []
    const asTyped = all.filter((n) => spelt(n.name) === typed || spelt(n.name).replace(SPELT_KIND, '') === typed)
    const exact = all.filter((n) => fold(n.name) === q || fold(n.name).replace(WARD_KIND, '') === q)
    return asTyped.length ? asTyped : exact.length ? exact : all
  }
  const legacyAll = match(LEGACY)
  const areaAll = match(AREA)
  const legacyHit = legacyAll.slice(0, MAX_WARDS)
  const areaHit = areaAll.slice(0, MAX_WARDS)
  const hits = new Set([...legacyHit, ...areaHit].map((n) => n['@id']))
  const areaIds = [...new Set([...areaHit.map((n) => n['@id']), ...legacyHit.flatMap((n) => asList(n.isReplacedBy))])]
  const ward = (n) => ({ id: n['@id'], name: n.name ?? n['@id'], href: citationHref(n['@id']), hit: hits.has(n['@id']) })
  const merges = areaIds.map((id) => byId.get(id)).filter(Boolean).map((a) => ({
    area: { ...ward(a), code: a.identifier ?? '' },
    olds: asList(a.replaces).map((id) => byId.get(id)).filter(Boolean)
      .map((o) => ({ ...ward(o), district: o.containedInPlace?.name ?? '', splitInto: asList(o.isReplacedBy).length || 1 })),
  }))
  const services = merges.length ? nodes.filter((n) => n['@type'] === 'GovernmentService').map((s) => {
    const documents = new Map()
    for (const id of asList(s.legislation)) {
      const article = byId.get(id)
      if (!article) continue
      const key = lawOf(id)
      if (!documents.has(key)) {
        const part = article.isPartOf ?? {}
        documents.set(key, { id: key, code: part.legislationIdentifier ?? String(article.legislationIdentifier ?? '').split(' - ')[0], title: part.name ?? '', articles: [] })
      }
      documents.get(key).articles.push({ id, name: article.name ?? id, href: citationHref(id) })
    }
    const docs = [...documents.values()]
    return { id: s['@id'], name: s.name ?? s['@id'], code: s.identifier ?? '', href: citationHref(s['@id']), articleCount: docs.reduce((n, d) => n + d.articles.length, 0), documents: docs }
  }) : []
  const articles = new Set(services.flatMap((s) => s.documents.flatMap((d) => d.articles.map((a) => a.id))))
  const documents = new Set(services.flatMap((s) => s.documents.map((d) => d.id)))
  return {
    merges, services,
    total: legacyAll.length + areaAll.length, shown: legacyHit.length + areaHit.length,
    counts: { olds: new Set(merges.flatMap((m) => m.olds.map((o) => o.id))).size, areas: merges.length, services: services.length, articles: articles.size, documents: documents.size },
  }
}

const LD_LABELS = {
  identifier: 'Mã', serviceType: 'Lĩnh vực', provider: 'Cơ quan giải quyết', legislationIdentifier: 'Số hiệu', containedInPlace: 'Thuộc',
  isPartOf: 'Thuộc văn bản', replaces: 'Thay cho (đơn vị cũ)', isReplacedBy: 'Nay là', areaServed: 'Phạm vi', processingTime: 'Thời hạn giải quyết',
  'x:processingTimeNote': 'Ghi chú thời hạn', 'x:verificationTime': 'Thời hạn khi xác minh', offers: 'Lệ phí', documentsRequired: 'Giấy tờ', legislation: 'Căn cứ pháp lý',
  'x:jurisdiction': 'Nơi nộp', 'x:fields': 'Thông tin cần khai', 'x:steps': 'Các bước giải quyết',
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
    if (href) return [{ text: names.get(v) ?? href, href }]
    // A source outside the graph (the gazette, the national portal) is a link that leaves the site.
    return [/^https?:\/\//.test(String(v)) ? { text: String(v), href: String(v), external: true } : { text: String(v) }]
  }
  if (v['@id']) return ldValues(v['@id'], new Map([...names, ...(v.name ? [[v['@id'], v.name]] : [])]))
  const [head, ...rest] = [v.name ?? v.label ?? v.title, v.price != null ? `${v.price.toLocaleString('vi-VN')} ${v.priceCurrency ?? ''}`.trim() : null, v.description ?? v.note,
    v.latitude != null ? `${v.latitude}, ${v.longitude}` : null, v.required === true ? 'bắt buộc' : null].filter(Boolean)
  // No dash in visible text (DESIGN.md section 2): the name, then what is said about it.
  const own = rest.length ? `${head}: ${rest.join(', ')}` : head ?? ''
  const parent = v.containedInPlace ? ldValues(v.containedInPlace, names).map((p) => p.text).join(', ') : ''
  return [{ text: [own, parent].filter(Boolean).join(', ') }]
}

/**
 * A linked-data node as rows for a readable card: [{ label, values: [{ text, href? }] }], in the node's key order.
 * /id/ URIs become in-app paths and http(s) sources links out (`external`); names maps a URI to a display name.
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
export const FIELD_TYPES = { text: 'Văn bản', number: 'Số', date: 'Ngày', choice: 'Lựa chọn', file: 'Tệp đính kèm' }
const FIELD_TEXT = {
  processingTime: durationText,
  offers: (v) => Number.isFinite(v?.price) && `${v.price.toLocaleString('vi-VN')} ${v.priceCurrency === 'VND' ? 'đồng' : v.priceCurrency ?? ''}${v.description ? `: ${v.description}` : ''}`,
  documentsRequired: (v) => list(v)?.map((d) => (isNote(d) ? `Lưu ý: ${d.name}` : d?.name)).join('; '),
  legislation: (v) => list(v)?.join(', '),
  'x:fields': (v) => list(v) && `${v.length} trường: ${v.map((f) => f?.label).join(', ')}`,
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
