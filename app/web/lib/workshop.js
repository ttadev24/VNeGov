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
import { vnNumber } from './reader.js'
import { BO_NO_FLOW } from './roles.js'

export const blank = () => ({
  '@type': 'GovernmentService', identifier: '', name: '', serviceType: '', provider: 'UBND cấp xã',
  offers: { '@type': 'Offer', price: 0, priceCurrency: 'VND', description: '' },
  processingTime: 'P1D', 'x:processingTimeNote': '', documentsRequired: [{ name: '', required: true }], legislation: [],
  'x:jurisdiction': 'noi-cu-tru', 'x:fields': [], 'x:issuesCertificate': false,
})

// Same table as FLOWABLE_TYPE in app/server/designer.js (web/ and server/ may not import each other): change both together.
export const FLOWABLE_TYPE = { text: 'string', number: 'long', date: 'date', choice: 'enum', file: 'string' }

const trimmed = (v) => (typeof v === 'string' ? v.trim() : '')

// A draft is checked only on save, so mid-edit it can hold repeated ids and options. The form keys, labels and file inputs
// all go by id: typed ids keep theirs (first one wins), every other field takes the first free `-N` suffix.
function uniqueIds(xFields) {
  const typed = xFields.map((f) => trimmed(f?.id))
  const used = new Set()
  const kept = typed.map((id) => id !== '' && !used.has(id) && used.add(id))
  return typed.map((id, i) => {
    if (kept[i]) return id
    const base = id || `truong-${i + 1}`
    let candidate = base
    for (let n = 2; used.has(candidate); n++) candidate = `${base}-${n}`
    used.add(candidate)
    return candidate
  })
}

const optionValues = (options) => [...new Set((Array.isArray(options) ? options : []).map(trimmed).filter((o) => o !== ''))]

/** The draft's x:fields in the shape the citizen form reads, so the preview renders the real form component. */
export function fieldsAsForm(xFields) {
  if (!Array.isArray(xFields)) return { form: [], fileFields: [] }
  const ids = uniqueIds(xFields)
  const form = xFields.map((f, i) => {
    const type = Object.hasOwn(FLOWABLE_TYPE, f?.type) ? FLOWABLE_TYPE[f.type] : 'string'
    const item = { id: ids[i], name: trimmed(f?.label) || '(chưa có nhãn)', type, required: f?.required === true, writable: true }
    if (type === 'enum') item.enumValues = optionValues(f.options).map((o) => ({ id: o, name: o }))
    return item
  })
  const fileFields = xFields.flatMap((f, i) => (f?.type === 'file' ? [ids[i]] : []))
  return { form, fileFields }
}

const isRecord = (v) => typeof v === 'object' && v !== null && !Array.isArray(v)

/** The server fills a draft that has no x:flow with the default flow when it releases, so flow-check has nothing to say yet. */
export const hasFlow = (s) => Array.isArray(s?.['x:flow'])

/**
 * The draft as it is now with the default flow the first save created, for that same procedure only and only while it
 * still has no flow of its own: what was typed while the save was out stays.
 */
export function withDefaultFlow(cur, code, flow) {
  if (!cur || cur.identifier !== code || hasFlow(cur) || !Array.isArray(flow)) return cur
  return { ...cur, 'x:flow': structuredClone(flow) }
}

/** The body of POST /api/designer/flow-check for a draft: the same keys flowCheckBody builds for a reading. */
export function draftCheckBody(s) {
  const body = { flow: s?.['x:flow'] ?? [], processingTime: s?.processingTime, xacMinh: s?.['x:xacMinh'] ?? null }
  if (s?.['x:verificationTime'] !== undefined) body.verificationTime = s['x:verificationTime']
  return body
}

/** The body of POST /api/designer/certificate-preview: the three keys the server reads, as typed, since the server rules on them. */
export const certificatePreviewBody = (s) => ({ name: s?.name, identifier: s?.identifier, 'x:certificateValidityMonths': s?.['x:certificateValidityMonths'] })

const usable = (n) => typeof n === 'number' && Number.isFinite(n)
const line = (id, text, tone, share = null) => ({ id, text, tone, share })
// The default flow comes with the first save; the Bộ role (readOnly) cannot save, so it is told who can.
const noFlowText = (readOnly) => (readOnly ? BO_NO_FLOW : 'Luồng mặc định có sau khi lưu nháp')
const percent = (used, limit) => Math.max(0, Math.min(100, (used / limit) * 100))

function branchLine(check, s, total) {
  if (!isRecord(s['x:xacMinh'])) return line('branch', 'Không có nhánh xác minh', 'info')
  const extra = check.branchHours
  if (!usable(extra) || !usable(total)) return line('branch', 'Giờ của nhánh xác minh chưa đọc được', 'info')
  const cap = check.branchLimitHours
  if (!usable(cap) || cap <= 0) return line('branch', `Khi xác minh: thêm ${vnNumber(extra)} giờ, không tính vào thời hạn đường chính`, 'info')
  const text = `Khi xác minh: ${vnNumber(total + extra)} / ${vnNumber(cap)} giờ`
  const rule = Array.isArray(check.rules) ? check.rules.find((r) => r?.id === 'branch-hours') : undefined
  const share = percent(total + extra, cap)
  if (rule?.ok === false || total + extra > cap) return line('branch', text, 'bad', share)
  // The server judges the cap; without its rule row, or on an empty main line, the sum alone is no pass.
  return line('branch', text, rule?.ok === true && total > 0 ? 'ok' : 'info', share)
}

function mainLine(check) {
  const total = check.totalHours
  if (!usable(total)) return line('main', 'Đường chính: chưa tính được giờ', 'info')
  const limit = check.limitHours
  if (!usable(limit) || limit <= 0) return line('main', `Đường chính: ${vnNumber(total)} giờ; thời hạn chưa quy ra giờ được`, 'info')
  const text = `Đường chính: ${vnNumber(total)} / ${vnNumber(limit)} giờ`
  if (total > limit) return line('main', text, 'bad', percent(total, limit))
  return line('main', text, total > 0 ? 'ok' : 'info', percent(total, limit))
}

/** The two budget lines of the middle column: the main line against the deadline, the branch against the national cap. */
export function budgetLines(check, s, { readOnly = false } = {}) {
  if (!hasFlow(s)) return [line('main', noFlowText(readOnly), 'info')]
  if (!isRecord(check)) return [line('main', 'Đang kiểm…', 'info'), line('branch', 'Đang kiểm…', 'info')]
  return [mainLine(check), branchLine(check, s, check.totalHours)]
}

/**
 * Clerk steps the branch may hang off, as the server's branchErrors accepts them: Công chức, before the last Lãnh đạo
 * step (every one when there is none), and the first step carrying that code, since the server finds the step by code.
 */
export function branchSteps(flow) {
  if (!Array.isArray(flow)) return []
  const sign = flow.findLastIndex((s) => s?.vai === 'lanh-dao')
  return flow
    .filter((s, at) => s?.vai === 'cong-chuc' && typeof s.ma === 'string' && s.ma !== '' && (sign < 0 || at < sign) && flow.findIndex((o) => o?.ma === s.ma) === at)
    .map((s) => ({ ma: s.ma, ten: typeof s.ten === 'string' ? s.ten : '' }))
}

const failedRules = (check) => check.rules.filter((r) => r?.ok === false).length
const complete = (check) => isRecord(check) && Array.isArray(check.errors) && Array.isArray(check.rules)

/** The gate over publishing: green only for a complete check of the current draft with nothing left to fix. */
// The same DURATION as app/server/designer.js (web/ and server/ may not import each other): change both together.
const DURATION = /^P(?!$)(\d+Y)?(\d+M)?(\d+W)?(\d+D)?(T(?=\d)(\d+H)?(\d+M)?(\d+S)?)?$/

export function gateState({ check, error, differs, hasFlow: flowed, capped = false, processingTime, readOnly = false } = {}) {
  if (!flowed) return { tone: 'info', text: noFlowText(readOnly) }
  if (error !== null && error !== undefined && error !== false) {
    return { tone: 'bad', text: `Chưa kiểm được luồng: ${error instanceof Error ? error.message : error}` }
  }
  if (!complete(check)) return { tone: 'info', text: 'Đang kiểm luồng…' }
  if (Array.isArray(differs) && differs.length > 0) return { tone: 'bad', text: `Khác lớp quốc gia: ${differs.length} mục` }
  const problems = Math.max(check.errors.length, failedRules(check))
  if (problems > 0) return { tone: 'bad', text: `Rào chắn chưa qua: ${problems} lỗi luồng` }
  // The flow rules pass against a deadline they cannot read. Publishing refuses one that is not ISO 8601, and a cap it
  // cannot convert; a valid deadline in months, years or minutes it accepts, so that one is only unchecked, not refused.
  if (typeof processingTime !== 'string' || !DURATION.test(processingTime)) return { tone: 'bad', text: 'Thời hạn giải quyết phải theo ISO 8601, ví dụ P3D' }
  if (capped && !usable(check.branchLimitHours)) return { tone: 'bad', text: 'Thời hạn khi có xác minh chưa quy ra giờ được' }
  if (!usable(check.limitHours) || check.limitHours <= 0) return { tone: 'info', text: 'Thời hạn giải quyết không quy ra giờ làm việc được, chưa kiểm được số giờ' }
  return { tone: 'ok', text: 'Rào chắn đã qua' }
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

/** The question asked before leaving the workshop, naming what would be lost: unsaved edits, an open reading, or both. */
export function discardQuestion({ dirty, reading }) {
  if (!reading) return { title: 'Bỏ các thay đổi chưa lưu?', note: '' }
  return { title: dirty ? 'Bỏ các thay đổi chưa lưu và lần đọc tài liệu đang mở?' : 'Bỏ lần đọc tài liệu đang mở?', note: READING_LOST }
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
  const documents = Array.isArray(lookup.service?.documentsRequired) ? lookup.service.documentsRequired.length : 0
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

/** The footer question before a lookup replaces typed work, or null for any other question. */
export function lookupQuestion(asking, asked) {
  if (!asked) return null
  if (asking === 'open-existing') return { title: `Mã ${asked.code} đã có. Mở thủ tục đó?`, note: 'Các ô đã nhập ở thủ tục mới sẽ bỏ.', keep: 'Tiếp tục sửa', go: 'Mở thủ tục đó' }
  if (asking === 'fill') return { title: `Thay các ô đã nhập bằng giá trị từ ${Object.hasOwn(FROM, asked.lookup.source) ? FROM[asked.lookup.source](asked.lookup) : 'kết quả tra mã'}?`, note: '', keep: 'Hủy', go: 'Thay' }
  return null
}

/**
 * Whether an error may move focus: only when nobody is using it (the page itself, the procedure heading, or a part that
 * is hidden or inert now). Focus is never taken from a field or button the person has moved on to.
 */
export const focusIsFree = (el) => !el || el.tagName === 'BODY' || el.id === 'h-procedure' || Boolean(el.closest?.('[hidden], [inert]'))

/** The question left open once a new lookup starts: a lookup's own question goes with the answer it was about. */
export const withoutLookupQuestion = (asking) => (asking === 'fill' || asking === 'open-existing' ? null : asking)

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

/** The publish button's words: the real ward count of this instance, or no number when the list is empty or unread. */
export function wardsText(areas) {
  return Array.isArray(areas) && areas.length > 0 ? `Xuất bản cho ${areas.length} phường` : 'Xuất bản'
}

const text = (v) => (typeof v === 'string' && v.trim() !== '' ? v : null)
// Package files are named <code>-<publisher>-<version>.tar.gz; anything else is shown as text, never put in an address.
const SAFE_PACKAGE_FILE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,200}\.tar\.gz$/

/**
 * The rows of the publish result panel, or null when the answer lacks the file or the sha256: an empty or partial answer
 * is never shown as a published package. Every value is a string, so the panel renders text nodes only.
 */
export function publishRows(result, areas) {
  const file = text(result?.file)
  const sha256 = text(result?.sha256)
  if (!file || !sha256) return null
  const wards = areas === undefined ? 'Đang đọc danh sách phường…' : Array.isArray(areas) && areas.length > 0 ? `${areas.length} phường` : 'Chưa đọc được danh sách phường'
  return [
    { label: 'Gói', value: text(result.ref) ?? '—' },
    { label: 'Tệp', value: file, ...(SAFE_PACKAGE_FILE.test(file) ? { href: `/packages/${file}` } : {}) },
    { label: 'Mã băm', value: sha256 },
    { label: 'Dựa trên', value: text(result.basedOn) ?? 'Không có lớp quốc gia' },
    { label: 'Số phường nhận', value: wards },
  ]
}

/** Whether the signer of a publish answer has what SignatureBlock reads; it throws on a missing chain. */
export function signatureShown(signer) {
  if (signer?.status === 'dau-van-tay') return text(signer.fingerprint) !== null
  return signer?.status === 'chung-thu' && text(signer.cn) !== null && Array.isArray(signer.chain)
}
