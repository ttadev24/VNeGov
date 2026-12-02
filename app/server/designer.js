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
import { isDeepStrictEqual } from 'node:util'
import { refuse } from './forms.js'
import { lawStatus, todayVN } from './lawTime.js'
import { loadWorkCalendar } from './workHours.js'
import { gw as platformGw } from './platform.js'
import { syncChunks } from './rag.js'

/** Ids a service field may not use. */
export const RESERVED = ['initiator', 'wardCode', 'serviceCode', 'decision', 'comment', 'issued', 'documentId', 'workerError', 'aiNotes', 'signed_by', 'signed_by_name', 'signed_by_title', 'issueError', 'flow', 'deadlineAt', 'xac_minh_da_cong', 'supplementFrom', 'result']
const FIELD_TYPES = ['text', 'number', 'date', 'choice', 'file']
export const JURISDICTIONS = ['noi-cu-tru', 'bat-ky']
export const CODE = /^[a-z0-9.-]{3,40}$/
export const FIELD_ID = /^[a-zA-Z][a-zA-Z0-9_]{1,30}$/
export const DURATION = /^P(?!$)(\d+Y)?(\d+M)?(\d+W)?(\d+D)?(T(?=\d)(\d+H)?(\d+M)?(\d+S)?)?$/

// Keys a procedure snapshot may carry, in the order the national procedure pages list them.
export const THU_TUC_KEYS = ['serviceType', 'provider', 'offers', 'processingTime', 'x:processingTimeNote', 'x:verificationTime', 'documentsRequired', 'legislation', 'x:jurisdiction', 'dcterms:source']

const WORK_DURATION = /^P(?:(\d+)W)?(?:(\d+)D)?(?:T(\d+)H)?$/
// Tuần là 5 ngày làm việc; tháng không có số ngày cố định nên không quy ra giờ.
export function hoursOf(iso, cal = loadWorkCalendar()) {
  const m = typeof iso === 'string' ? WORK_DURATION.exec(iso) : null
  if (!m || m.slice(1).every((x) => x === undefined)) return null
  const [weeks, days, hours] = m.slice(1).map((x) => Number(x ?? 0))
  return (weeks * 5 + days) * cal.dayHours + hours
}

const text = (v, min, max) => typeof v === 'string' && v.trim().length >= min && v.length <= max
// Options are compared after trimming the user's input, so they must be trimmed and distinct.
const validOptions = (o) => Array.isArray(o) && o.length >= 2 && o.length <= 20 && new Set(o).size === o.length
  && o.every((x) => text(x, 1, 200) && x === x.trim())

export function fieldErrors(fields) {
  if (!Array.isArray(fields)) return ['Danh sách trường thông tin không hợp lệ']
  const errors = []
  const seen = new Set()
  for (const [i, f] of fields.entries()) {
    const at = `Trường thứ ${i + 1}${typeof f?.id === 'string' ? ` (${f.id})` : ''}`
    if (!FIELD_ID.test(f?.id ?? '')) { errors.push(`${at}: mã trường phải bắt đầu bằng chữ cái, 2–31 ký tự chữ, số hoặc "_"`); continue }
    if (seen.has(f.id)) errors.push(`${at}: mã trường bị trùng`)
    seen.add(f.id)
    if (RESERVED.includes(f.id)) errors.push(`${at}: mã "${f.id}" do hệ thống dùng, hãy đặt mã khác`)
    if (!text(f.label, 1, 200)) errors.push(`${at}: thiếu nhãn (tối đa 200 ký tự)`)
    if (!FIELD_TYPES.includes(f.type)) errors.push(`${at}: kiểu phải là một trong ${FIELD_TYPES.join(', ')}`)
    else if (f.type === 'choice' && !validOptions(f.options)) {
      errors.push(`${at}: lựa chọn cần từ 2 đến 20 phương án khác nhau, không có khoảng trắng thừa ở đầu hoặc cuối`)
    }
  }
  return errors
}

export const stepErrors = (steps) => {
  if (!Array.isArray(steps) || steps.length < 1 || steps.length > 10) return ['Các bước người dân thấy cần từ 1 đến 10 bước']
  return steps.flatMap((st, i) => {
    const at = `Bước người dân thấy thứ ${i + 1}`
    if (!text(st?.title, 1, 120)) return [`${at}: tiêu đề cần từ 1 đến 120 ký tự`]
    return st.note !== undefined && !text(st.note, 0, 300) ? [`${at}: ghi chú tối đa 300 ký tự`] : []
  })
}

/** Problems of the papers a reading adds; the rule that one paper must be required belongs to the whole service (validateService). */
export const documentErrors = (docs) => docs.flatMap((d, i) => {
  const at = `Giấy tờ thứ ${i + 1}`
  if (!text(d?.name, 1, 1000)) return [`${at}: tên cần từ 1 đến 1000 ký tự`]
  return d.docType !== undefined && d.docType !== null && !text(d.docType, 1, 100) ? [`${at}: loại giấy tờ tối đa 100 ký tự`] : []
})

/**
 * Which part of the procedure on the Xưởng board each refusal below belongs to, so no page has to guess it from the
 * wording. Every sentence matches exactly one row: a new sentence needs its row here. The last row also holds the two
 * sentences the checks of a draft add (drafts.js).
 */
export const SERVICE_ERROR_PART = [
  [/^Cần ít nhất một giấy tờ bắt buộc/, 'giay-to'],
  [/^(Danh sách trường thông tin|Trường thứ \d+)/, 'to-khai'],
  [/^(Các bước người dân thấy|Bước người dân thấy thứ \d+)/, 'quy-trinh'],
  [/^(Mã thủ tục|Tên thủ tục|Cần ít nhất một căn cứ pháp lý|Căn cứ pháp lý|Nơi nộp|Thời hạn|Lệ phí|Thiếu mô tả lệ phí|Đã có phiên bản mới hơn)/, 'thong-tin'],
]

/** Vietnamese messages, one per problem; empty when the service can be published. existingCodes excludes the service itself when it is being edited. */
export function validateService(draft, existingCodes, articleIds) {
  const s = draft ?? {}
  const errors = []
  if (typeof s.identifier !== 'string' || !CODE.test(s.identifier)) errors.push('Mã thủ tục chỉ gồm chữ thường, số, dấu chấm, gạch ngang (3–40 ký tự)')
  else if (existingCodes.includes(s.identifier)) errors.push(`Mã thủ tục ${s.identifier} đã tồn tại`)
  if (!text(s.name, 5, 200)) errors.push('Tên thủ tục cần từ 5 đến 200 ký tự')
  if (!Array.isArray(s.documentsRequired) || !s.documentsRequired.some((d) => d?.required && text(d.name, 1, 1000))) {
    errors.push('Cần ít nhất một giấy tờ bắt buộc')
  }
  const legislation = Array.isArray(s.legislation) ? s.legislation : []
  if (!legislation.length) errors.push('Cần ít nhất một căn cứ pháp lý')
  const unknown = legislation.filter((id) => !articleIds.includes(id))
  if (unknown.length) errors.push(`Căn cứ pháp lý không có trong cơ sở dữ liệu: ${unknown.join(', ')}`)
  errors.push(...fieldErrors(s['x:fields']))
  errors.push(...stepErrors(s['x:steps']))
  if (!JURISDICTIONS.includes(s['x:jurisdiction'])) errors.push('Nơi nộp phải là "noi-cu-tru" hoặc "bat-ky"')
  if (!DURATION.test(s.processingTime ?? '')) errors.push('Thời hạn giải quyết phải theo ISO 8601, ví dụ P3D')
  if (s['x:verificationTime'] !== undefined && hoursOf(s['x:verificationTime']) === null) errors.push('Thời hạn khi xác minh phải theo ISO 8601 quy ra giờ được, ví dụ P5D')
  if (!Number.isSafeInteger(s.offers?.price) || s.offers.price < 0) errors.push('Lệ phí phải là số nguyên không âm')
  if (!text(s.offers?.description, 1, 2000)) errors.push('Thiếu mô tả lệ phí (tối đa 2000 ký tự)')
  const months = s['x:certificateValidityMonths']
  if (months !== undefined && !(Number.isInteger(months) && months >= 1 && months <= 120)) errors.push('Thời hạn của giấy phải từ 1 đến 120 tháng')
  return errors
}

// An article whose law is not in the store cannot be named, so it counts as missing like an absent one.
// Order of precedence: missing, replaced, expired (its law ended before `today`), pending (its law takes effect after `today`), ok.
export function citationStatus(ids, articles, laws, today = todayVN()) {
  const lawBySlug = new Map(laws.map((l) => [l.slug, l]))
  const byId = new Map(articles.filter((a) => lawBySlug.has(a.law_slug)).map((a) => [a.id, a]))
  return ids.map((id) => {
    const a = byId.get(id)
    if (!a) return { id, status: 'missing', label: null, replacedBy: null }
    const law = lawBySlug.get(a.law_slug)
    const label = `${law.number} – ${a.number == null ? 'Phụ lục' : `Điều ${a.number}`}. ${a.title}`
    if (a.replaced_by) return { id, status: 'replaced', label, replacedBy: a.replaced_by }
    const status = lawStatus(law, today)
    if (status === 'expired') return { id, status, label, replacedBy: null, effectiveTo: law.effective_to }
    if (status === 'pending') return { id, status, label, replacedBy: null, effectiveFrom: law.effective_from }
    return { id, status: 'ok', label, replacedBy: null }
  })
}


/**
 * Validates, stores the service as published and refreshes its RAG chunk. Throws HttpError 400 with `errors` when
 * invalid; nothing is written then. The Xưởng draft is cleared only when it is the body published: approval and the
 * promotion of a dated version publish later, and an edit the officer saved meanwhile stays.
 */
export async function publish(svc, service, actor, { gw = platformGw, sync = syncChunks, afterPublish } = {}) {
  const [codes, articles] = await Promise.all([gw(svc, '/data/services?select=code'), gw(svc, '/data/law_articles?select=id')])
  const errors = validateService(service, codes.map((r) => r.code).filter((c) => c !== service?.identifier), articles.map((a) => a.id))
  if (errors.length) throw refuse(errors, 'Thủ tục chưa hợp lệ')

  const [current] = await gw(svc, `/data/services?code=eq.${encodeURIComponent(service.identifier)}&select=draft`)
  const draft = current?.draft ?? null
  // Leaving the column out of the upsert keeps the stored draft.
  const clearDraft = draft === null || isDeepStrictEqual(draft, service)
  await gw(svc, '/data/services', {
    method: 'POST', prefer: 'resolution=merge-duplicates',
    body: [{
      code: service.identifier, name: service.name, jsonld: service, jurisdiction: service['x:jurisdiction'],
      status: 'xuat-ban', process_key: null, ...(clearDraft ? { draft: null } : {}), updated_by: actor, updated_at: new Date().toISOString(),
    }],
  })
  await sync({ gw, svc })
  await afterPublish?.(service)
  return { code: service.identifier }
}
