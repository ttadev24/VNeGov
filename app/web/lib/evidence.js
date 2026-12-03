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
import { fmtDate } from './helpers.js'

// The labels are copied from app/server/evidence.js, crosswalk.js and qtnb.js: web/ may not import server/. A value this
// file does not know gets a plain fallback, never a green one.
const CHECKS = {
  'khop-van-ban-goc': { label: 'Khớp văn bản gốc', tone: 'ok' },
  'cac-nguon-lech-nhau': { label: 'Các nguồn lệch nhau', tone: 'warn' },
  'chua-doi-chieu-duoc': { label: 'Chưa đối chiếu được', tone: 'muted' },
}
const UNCHECKED = CHECKS['chua-doi-chieu-duoc']
// The muted mark is a ring, not a dash: a dash in visible text reads as punctuation (DESIGN.md section 2).
const MARKS = { ok: '✓', warn: '!', muted: '○' }
const FIELDS = {
  name: 'Tên thủ tục', agency: 'Cơ quan thực hiện', deadline: 'Thời hạn', fee: 'Phí, lệ phí', feeExemption: 'Diện miễn phí, lệ phí',
  documents: 'Thành phần hồ sơ', legalBasis: 'Căn cứ pháp lý', jurisdiction: 'Nơi nộp hồ sơ', internalProcess: 'Quy trình nội bộ',
  effectiveFrom: 'Có hiệu lực từ', articleCount: 'Số điều', trichLuc: 'Cụm «trích lục»', defaultDeadline: 'Thời hạn mặc định',
  copiesDelegated: 'Cấp bản sao giao cho Chính phủ', replaces: 'Thay thế Luật 2014', feeRow: 'Dòng phí khai thác thông tin',
  exemptions: 'Diện miễn', certifiedCopyFee: 'Phí cấp bản sao',
}
const CHANGES = {
  'giu-nguyen': 'Giữ nguyên', 'doi-thoi-han': 'Đổi thời hạn', 'doi-noi-dung': 'Đổi nội dung', bo: 'Bỏ', gop: 'Gộp', 'cho-nghi-dinh': 'Chuyển cho nghị định',
}
// «cao» is not green on purpose: the banner says nobody with legal training has read these rows.
const CONFIDENCES = {
  cao: { label: 'Độ tin cậy cao', tone: 'muted' },
  'trung-binh': { label: 'Độ tin cậy trung bình', tone: 'muted' },
  'can-xac-minh': { label: 'Cần xác minh', tone: 'warn' },
}
const PROCEDURE_CODE = /^\d\.\d{6}$/
const DO_TA_CONG = 'do ta cộng'
const VAN_BAN_GHI = 'văn bản ghi'

/** A shape the page cannot show. evidenceView turns it into status 'error'; the builders below throw it. */
class Malformed extends Error {}
const need = (ok, what) => {
  if (!ok) throw new Malformed(what)
}
const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/đ/g, 'd')
const slug = (s) => fold(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const isObject = (o) => o !== null && typeof o === 'object' && !Array.isArray(o)
const isText = (s) => typeof s === 'string' && s.trim() !== ''
const isHttps = (s) => typeof s === 'string' && /^https:\/\/\S+$/.test(s)
const isCount = (n) => n === null || (typeof n === 'number' && Number.isFinite(n) && n >= 0)

/** @param {unknown} check the `check` of a claim @returns {{ label: string, tone: 'ok'|'warn'|'muted' }} */
export const checkChip = (check) => ({ ...(CHECKS[check] ?? UNCHECKED) })

/** The glyph that goes with a tone, so that colour is never the only signal. */
export const toneMark = (tone) => MARKS[tone] ?? MARKS.muted

const decimal = (n) => String(n).replace('.', ',')
export const hoursText = (n) => `${decimal(n)} giờ`
const daysText = (n) => `${decimal(n)} ngày`

/**
 * Shortens long text at a word for a summary line; the caller keeps the full text for the part that opens.
 * @param {unknown} text @param {number} [max]
 * @returns {{ short: string, clipped: boolean }}
 */
export function clipText(text, max = 200) {
  if (typeof text !== 'string') return { short: '', clipped: false }
  if (text.length <= max) return { short: text, clipped: false }
  const head = text.slice(0, max)
  const at = head.search(/\s\S*$/)
  return { short: `${(at > max / 2 ? head.slice(0, at) : head).trimEnd()}…`, clipped: true }
}

function documentsOf(list) {
  need(Array.isArray(list), 'documents must be a list')
  const byId = new Map()
  for (const d of list) {
    need(isObject(d) && isText(d.id) && isText(d.title) && typeof d.issuer === 'string' && isHttps(d.url), `document ${d?.id}`)
    need(d.number === null || isText(d.number), `document ${d.id}: number`)
    need(fmtDate(d.retrievedAt) !== '', `document ${d.id}: retrievedAt`)
    byId.set(d.id, { id: d.id, title: d.title, number: d.number, issuer: d.issuer, url: d.url, retrievedAt: fmtDate(d.retrievedAt), textLayer: d.textLayer })
  }
  return byId
}

const linkOf = ({ title, number, issuer, url, retrievedAt }) => ({ title, number, issuer, url, retrievedAt })

function claimOf(c, docs) {
  need(isObject(c) && isText(c.id), 'a claim needs an id')
  need(isText(c.subject) && isText(c.field) && isText(c.value) && typeof c.note === 'string' && typeof c.check === 'string', `claim ${c.id}`)
  need(Array.isArray(c.sources) && c.sources.length > 0, `claim ${c.id}: sources`)
  need(Array.isArray(c.conflicts), `claim ${c.id}: conflicts`)
  const sources = c.sources.map((s) => {
    need(isObject(s) && docs.has(s.doc) && isText(s.locator) && (s.quote === null || isText(s.quote)), `claim ${c.id}: a source`)
    return { ...linkOf(docs.get(s.doc)), locator: s.locator, quote: s.quote }
  })
  const conflicts = c.conflicts.map((x) => {
    need(isObject(x) && docs.has(x.doc) && isText(x.value), `claim ${c.id}: a conflict`)
    return { ...linkOf(docs.get(x.doc)), value: x.value }
  })
  if (c.check === 'khop-van-ban-goc') {
    // A green chip needs a text layer somebody checked and nothing that says otherwise (the server holds the same line).
    need(conflicts.length === 0, `claim ${c.id}: matches the original but has conflicts`)
    need(c.sources.every((s) => docs.get(s.doc).textLayer === true), `claim ${c.id}: matches the original but rests on a document with no checked text layer`)
  }
  const check = CHECKS[c.check] ? c.check : 'chua-doi-chieu-duoc'
  return { id: c.id, subject: c.subject, field: c.field, fieldLabel: FIELDS[c.field] ?? c.field, value: c.value, check, chip: checkChip(check), sources, conflicts, note: c.note }
}

// A document's title can run to a whole sentence: the heading is its type and number, with the title for the tooltip.
const KINDS = [['Thông tư', 'TT'], ['Nghị định', 'NĐ'], ['Quyết định', 'QĐ']]
function groupHeading(subject, doc) {
  if (PROCEDURE_CODE.test(subject)) return { label: `Thủ tục ${subject}`, title: undefined }
  if (!doc) return { label: subject, title: undefined }
  const kind = KINDS.find(([name]) => doc.title.startsWith(name))
  if (kind && doc.number) return { label: `${kind[1]} ${doc.number}`, title: doc.title }
  return { label: `${doc.title}${doc.number ? ` ${doc.number}` : ''}`, title: undefined }
}

function claimGroupsOf(claims, docs) {
  need(Array.isArray(claims), 'claims must be a list')
  const groups = new Map()
  for (const raw of claims) {
    const claim = claimOf(raw, docs)
    if (!groups.has(claim.subject)) {
      groups.set(claim.subject, { subject: claim.subject, anchor: `bang-chung-${slug(claim.subject)}`, ...groupHeading(claim.subject, docs.get(claim.subject)), claims: [] })
    }
    groups.get(claim.subject).claims.push(claim)
  }
  return [...groups.values()]
}

function verifyOf(list, docs) {
  need(Array.isArray(list), 'verify must be a list')
  return list.map((v) => {
    need(isObject(v) && isText(v.id) && isText(v.question) && isText(v.why) && Array.isArray(v.sources), 'a verify item')
    return { id: v.id, question: v.question, why: v.why, docs: [...v.sources], sources: v.sources.map((id) => (need(docs.has(id), `verify ${v.id}: document ${id}`), linkOf(docs.get(id)))) }
  })
}

const sideOf = (s, where) => {
  need(isObject(s) && Number.isInteger(s.article) && isText(s.quote), where)
  return { article: s.article, quote: s.quote }
}

/**
 * The rows of the crosswalk Luật Hộ tịch 2014 to 2026, as the page shows them. Throws Malformed on a shape the page cannot show.
 * @param {{ rows: object[] }} crosswalk
 */
export function crosswalkRows(crosswalk) {
  need(isObject(crosswalk) && Array.isArray(crosswalk.rows), 'crosswalk rows must be a list')
  return crosswalk.rows.map((r) => {
    need(isObject(r) && isText(r.id) && typeof r.note === 'string' && Array.isArray(r.to), 'a crosswalk row')
    return {
      id: r.id,
      from: sideOf(r.from, `crosswalk ${r.id}: from`),
      to: r.to.map((t, i) => sideOf(t, `crosswalk ${r.id}: to[${i}]`)),
      change: { key: String(r.change), label: CHANGES[r.change] ?? 'Chưa phân loại' },
      same: r.to.length === 1 && r.to[0].quote === r.from.quote,
      confidence: { ...(CONFIDENCES[r.confidence] ?? { label: 'Chưa rõ độ tin cậy', tone: 'muted' }) },
      note: r.note,
    }
  })
}

function stepOf(s) {
  need(isObject(s) && ['no', 'content', 'role', 'time'].every((k) => typeof s[k] === 'string'), 'a step needs no, content, role and time')
  return { no: s.no, content: s.content, role: s.role, time: s.time, clip: clipText(s.content) }
}

// The team adds the steps only when the document states no total: «do ta cộng». A total the document states says so.
function totalOf(hours, days, computed, none) {
  need(isCount(hours) && isCount(days) && typeof computed === 'boolean', 'a total')
  const by = computed ? DO_TA_CONG : VAN_BAN_GHI
  if (hours !== null) return { text: hoursText(hours), by }
  if (days !== null) return { text: daysText(days), by }
  return { text: none, by: null }
}

function provinceOf(p) {
  need(isObject(p) && isText(p.id) && isText(p.name) && typeof p.note === 'string', 'a province')
  if (p.status === 'khong-tim-thay') {
    // No document, no steps, no total: not a zero. The row must not hold a number.
    need(p.document === null && (p.steps === undefined || (Array.isArray(p.steps) && p.steps.length === 0)), `province ${p.id}: not found but holds data`)
    return { id: p.id, name: p.name, found: false, statusText: 'không tìm thấy văn bản', document: null, restructure: null, steps: [], stepCount: null, total: null, note: p.note }
  }
  need(p.status === 'co-van-ban', `province ${p.id}: status`)
  const d = p.document
  need(isObject(d) && isText(d.number) && isText(d.issuer) && isHttps(d.url) && fmtDate(d.date) !== '', `province ${p.id}: document`)
  need(Array.isArray(p.steps) && p.steps.length > 0, `province ${p.id}: steps`)
  need(p.afterRestructure === null || typeof p.afterRestructure === 'boolean', `province ${p.id}: afterRestructure`)
  const restructure = p.afterRestructure === null || p.afterRestructure === undefined
    ? null
    : p.afterRestructure ? { label: 'Sau sáp nhập', tone: 'muted' } : { label: 'Trước sáp nhập', tone: 'warn' }
  const steps = p.steps.map(stepOf)
  return {
    id: p.id, name: p.name, found: true, statusText: 'có văn bản',
    document: { number: d.number, date: fmtDate(d.date), issuer: d.issuer, url: d.url },
    restructure, steps, stepCount: steps.length,
    total: totalOf(p.totalHours ?? null, null, p.computed, 'Không có tổng giờ'),
    note: p.note,
  }
}

/**
 * One row per province for the comparison of the internal process. Each row holds that province's own steps with the
 * time cell as the document words it: steps are not lined up by number, since B3 of one province is not Bước 3 of another.
 * @param {object[]} provinces the `provinces.provinces` of the answer
 */
export function compareRows(provinces) {
  need(Array.isArray(provinces), 'provinces must be a list')
  return provinces.map(provinceOf)
}

function hcmOf(qtnb) {
  need(isObject(qtnb) && isObject(qtnb.source) && Array.isArray(qtnb.processes), 'qtnb')
  const s = qtnb.source
  need(isText(s.number) && isText(s.issuer) && isHttps(s.url) && fmtDate(s.date) !== '', 'qtnb source')
  const processes = qtnb.processes.map((p) => {
    need(isObject(p) && ['stt', 'code', 'name', 'form', 'deadline', 'fee'].every((k) => typeof p[k] === 'string') && Array.isArray(p.branches) && p.branches.length > 0, `process ${p?.code}`)
    return {
      stt: p.stt, code: p.code, name: p.name, form: p.form, deadline: p.deadline, fee: p.fee,
      branches: p.branches.map((b) => {
        need(isObject(b) && (b.name === null || isText(b.name)) && Array.isArray(b.steps) && b.steps.length > 0 && typeof b.note === 'string', `process ${p.code}: a branch`)
        return { name: b.name, steps: b.steps.map(stepOf), total: totalOf(b.totalHours ?? null, b.totalDays ?? null, b.computed, 'Không có tổng'), note: b.note }
      }),
    }
  })
  return { source: { number: s.number, date: fmtDate(s.date), issuer: s.issuer, url: s.url }, processes }
}


/**
 * The TP.HCM processes whose number, code or name hold every word of the query, whatever the accents and case.
 * @param {{ stt: string, code: string, name: string }[]} processes
 * @param {string} query
 */
export function searchProcesses(processes, query) {
  const words = fold(String(query ?? '')).split(/\s+/).filter(Boolean)
  if (!words.length) return processes
  return processes.filter((p) => {
    const text = fold(`${p.stt} ${p.code} ${p.name}`)
    return words.every((w) => text.includes(w))
  })
}

/**
 * What /nguon draws from the answer of GET /public/evidence. 'ready' only when every part has the shape the page
 * shows and holds something; an answer that is missing, malformed or empty is never 'ready', so no check chip is drawn for it.
 * @param {unknown} payload
 * @returns {{ status: 'ready', sections: object } | { status: 'empty', sections: null } | { status: 'error', sections: null, reason: string }}
 */
export function evidenceView(payload) {
  try {
    need(isObject(payload) && isObject(payload.evidence) && isObject(payload.provinces), 'the answer has no evidence or provinces')
    const docs = documentsOf(payload.evidence.documents)
    const sections = {
      claimGroups: claimGroupsOf(payload.evidence.claims, docs),
      crosswalk: crosswalkRows(payload.crosswalk),
      provinces: compareRows(payload.provinces.provinces),
      hcm: hcmOf(payload.qtnb),
      verify: verifyOf(payload.evidence.verify, docs),
      documents: [...docs.values()].map((d) => ({ id: d.id, ...linkOf(d) })),
    }
    const empty = !sections.claimGroups.length || !sections.crosswalk.length || !sections.provinces.length || !sections.hcm.processes.length || !sections.verify.length
    return empty ? { status: 'empty', sections: null } : { status: 'ready', sections }
  } catch (e) {
    if (!(e instanceof Malformed)) throw e
    return { status: 'error', sections: null, reason: e.message }
  }
}

const ALL = 'all'
const countOf = (items, keyOf) => items.reduce((m, x) => m.set(keyOf(x), (m.get(keyOf(x)) ?? 0) + 1), new Map())

/** The check-level filter of Bằng chứng: «Tất cả», then each level that has a claim, in the order of the levels. */
export function claimFilters(groups) {
  const claims = groups.flatMap((g) => g.claims)
  const counts = countOf(claims, (c) => c.check)
  return [
    { key: ALL, label: 'Tất cả', count: claims.length },
    ...Object.entries(CHECKS).filter(([key]) => counts.has(key)).map(([key, { label }]) => ({ key, label, count: counts.get(key) })),
  ]
}

/** The claim groups that still hold a claim of that level; «all» gives the groups back as they are. */
export function filterClaimGroups(groups, key) {
  if (key === ALL) return groups
  return groups.map((g) => ({ ...g, claims: g.claims.filter((c) => c.check === key) })).filter((g) => g.claims.length > 0)
}

const byCountThenLabel = (a, b) => b.count - a.count || a.label.localeCompare(b.label, 'vi')

/** The change filter of Đối chiếu: «Tất cả», then each kind of change present, the most frequent first. */
export function crosswalkFilters(rows) {
  const kinds = new Map()
  for (const r of rows) kinds.set(r.change.key, { key: r.change.key, label: r.change.label, count: (kinds.get(r.change.key)?.count ?? 0) + 1 })
  return [{ key: ALL, label: 'Tất cả', count: rows.length }, ...[...kinds.values()].sort(byCountThenLabel)]
}

export const filterCrosswalk = (rows, key) => (key === ALL ? rows : rows.filter((r) => r.change.key === key))

const lower = (label) => label.charAt(0).toLowerCase() + label.slice(1)
const SHORT_CHECK = { 'khop-van-ban-goc': 'khớp văn bản gốc', 'cac-nguon-lech-nhau': 'nguồn lệch nhau', 'chua-doi-chieu-duoc': 'chưa đối chiếu được' }

/** One tile per section for the top of /nguon: its count and one line of what it holds, both counted from the data. */
export function pageSummary(sections) {
  const claims = claimFilters(sections.claimGroups).slice(1)
  const kinds = crosswalkFilters(sections.crosswalk).slice(1, 4)
  const found = sections.provinces.filter((p) => p.found).length
  return [
    { id: 'bang-chung', count: claims.reduce((n, f) => n + f.count, 0), label: 'Khẳng định có nguồn', detail: claims.map((f) => `${f.count} ${SHORT_CHECK[f.key]}`).join(', ') },
    { id: 'doi-chieu', count: sections.crosswalk.length, label: 'Điều luật đối chiếu', detail: kinds.map((f) => `${f.count} ${lower(f.label)}`).join(', ') },
    { id: 'quy-trinh', count: sections.provinces.length, label: 'Tỉnh so sánh quy trình', detail: `${found} có văn bản, ${sections.hcm.processes.length} quy trình của TP.HCM` },
    { id: 'can-xac-minh', count: sections.verify.length, label: 'Điểm cần xác minh', detail: 'Chỉ người có chuyên môn pháp lý kết luận được' },
  ]
}
