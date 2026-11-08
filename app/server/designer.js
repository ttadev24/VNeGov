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
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { HttpError, refuse } from './forms.js'
import { gw as platformGw } from './platform.js'
import { syncChunks } from './rag.js'

/** Route options for procedure-designer-only endpoints; rows are read with the service token, so this check is the access rule. */
export const designerOnly = { preHandler: async (req) => { if (!req.user.roles.includes('designer')) throw new HttpError(403, 'Chỉ người thiết kế thủ tục được dùng chức năng này') } }

const TEMPLATE = readFileSync(new URL('../processes/template/ward-service.bpmn20.xml.tpl', import.meta.url), 'utf8')

/** Process variables the platform writes; a service field may not use these ids. */
export const RESERVED = ['initiator', 'wardCode', 'serviceCode', 'holderName', 'holderBirthDate', 'decision', 'comment', 'issued', 'documentId', 'workerError', 'aiNotes', 'review_by', 'review_by_name', 'review_by_title', 'issueError']
const HOLDER = { holderName: 'text', holderBirthDate: 'date' }
const FLOWABLE_TYPE = { text: 'string', number: 'long', date: 'date', choice: 'enum', file: 'string' }
export const JURISDICTIONS = ['noi-cu-tru', 'bat-ky']
export const CODE = /^[a-z0-9.-]{3,40}$/
const FIELD_ID = /^[a-zA-Z][a-zA-Z0-9_]{1,30}$/
const DURATION = /^P(?!$)(\d+Y)?(\d+M)?(\d+W)?(\d+D)?(T(?=\d)(\d+H)?(\d+M)?(\d+S)?)?$/

const text = (v, min, max) => typeof v === 'string' && v.trim().length >= min && v.length <= max
// Options become enum ids that toVariables compares after trimming the user's input, so they must be trimmed and distinct.
const validOptions = (o) => Array.isArray(o) && o.length >= 2 && o.length <= 20 && new Set(o).size === o.length
  && o.every((x) => text(x, 1, 200) && x === x.trim())

function fieldErrors(fields, issuesCertificate) {
  if (!Array.isArray(fields)) return ['Danh sách trường thông tin không hợp lệ']
  const errors = []
  const seen = new Set()
  for (const [i, f] of fields.entries()) {
    const at = `Trường thứ ${i + 1}${typeof f?.id === 'string' ? ` (${f.id})` : ''}`
    if (!FIELD_ID.test(f?.id ?? '')) { errors.push(`${at}: mã trường phải bắt đầu bằng chữ cái, 2–31 ký tự chữ, số hoặc "_"`); continue }
    if (seen.has(f.id)) errors.push(`${at}: mã trường bị trùng`)
    seen.add(f.id)
    if (RESERVED.includes(f.id) && !(issuesCertificate && Object.hasOwn(HOLDER, f.id))) errors.push(`${at}: mã "${f.id}" do hệ thống dùng, hãy đặt mã khác`)
    if (!text(f.label, 1, 200)) errors.push(`${at}: thiếu nhãn (tối đa 200 ký tự)`)
    if (!Object.hasOwn(FLOWABLE_TYPE, f.type)) errors.push(`${at}: kiểu phải là một trong ${Object.keys(FLOWABLE_TYPE).join(', ')}`)
    else if (f.type === 'choice' && !validOptions(f.options)) {
      errors.push(`${at}: lựa chọn cần từ 2 đến 20 phương án khác nhau, không có khoảng trắng thừa ở đầu hoặc cuối`)
    }
  }
  if (issuesCertificate) {
    for (const [id, type] of Object.entries(HOLDER)) {
      if (!fields.some((f) => f?.id === id && f.type === type && f.required === true)) errors.push(`Thủ tục cấp giấy cần trường bắt buộc "${id}" kiểu ${type}`)
    }
  }
  return errors
}

/** Vietnamese messages, one per problem; empty when the service can be published. existingCodes excludes the service itself when it is being edited. */
export function validateService(draft, existingCodes, articleIds) {
  const s = draft ?? {}
  const errors = []
  if (!CODE.test(s.identifier ?? '')) errors.push('Mã thủ tục chỉ gồm chữ thường, số, dấu chấm, gạch ngang (3–40 ký tự)')
  else if (existingCodes.includes(s.identifier)) errors.push(`Mã thủ tục ${s.identifier} đã tồn tại`)
  if (!text(s.name, 5, 200)) errors.push('Tên thủ tục cần từ 5 đến 200 ký tự')
  if (!Array.isArray(s.documentsRequired) || !s.documentsRequired.some((d) => d?.required && text(d.name, 1, 1000))) {
    errors.push('Cần ít nhất một giấy tờ bắt buộc')
  }
  const legislation = Array.isArray(s.legislation) ? s.legislation : []
  if (!legislation.length) errors.push('Cần ít nhất một căn cứ pháp lý')
  const unknown = legislation.filter((id) => !articleIds.includes(id))
  if (unknown.length) errors.push(`Căn cứ pháp lý không có trong cơ sở dữ liệu: ${unknown.join(', ')}`)
  errors.push(...fieldErrors(s['x:fields'], s['x:issuesCertificate'] === true))
  if (!JURISDICTIONS.includes(s['x:jurisdiction'])) errors.push('Nơi nộp phải là "noi-cu-tru" hoặc "bat-ky"')
  if (!DURATION.test(s.processingTime ?? '')) errors.push('Thời hạn giải quyết phải theo ISO 8601, ví dụ P3D')
  if (!Number.isSafeInteger(s.offers?.price) || s.offers.price < 0) errors.push('Lệ phí phải là số nguyên không âm')
  if (!text(s.offers?.description, 1, 2000)) errors.push('Thiếu mô tả lệ phí (tối đa 2000 ký tự)')
  if (s['x:issuesCertificate'] === true) {
    const months = s['x:certificateValidityMonths']
    if (!Number.isInteger(months) || months < 1 || months > 120) errors.push('Thời hạn của giấy phải từ 1 đến 120 tháng')
  }
  return errors
}

// Characters outside XML 1.0's Char production are dropped; the rest is escaped. Expressions such as ${...} stay text:
// they only ever land in name/id attributes, which Flowable does not evaluate.
const xml = (v) => String(v).replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c])

export const processKey = (code) => `svc-${code.replace(/\./g, '-')}`

function formProperty(f) {
  const type = FLOWABLE_TYPE[f.type]
  const attrs = `id="${xml(f.id)}" name="${xml(f.label)}" type="${type}"${type === 'date' ? ' datePattern="yyyy-MM-dd"' : ''} required="${f.required === true}"`
  if (type !== 'enum') return `        <flowable:formProperty ${attrs}/>`
  const values = f.options.map((o) => `          <flowable:value id="${xml(o)}" name="${xml(o)}"/>`).join('\n')
  return `        <flowable:formProperty ${attrs}>\n${values}\n        </flowable:formProperty>`
}

/** BPMN 2.0 XML for a valid service (see the template for the flow). */
export function toBpmn(service) {
  const drop = service['x:issuesCertificate'] === true ? 'direct' : 'issue'
  const values = {
    processId: processKey(service.identifier),
    processName: xml(service.name),
    startFields: service['x:fields'].map(formProperty).join('\n'),
  }
  return TEMPLATE
    .replace(new RegExp(`<!-- ${drop}:begin -->[\\s\\S]*?<!-- ${drop}:end -->\\n`), '')
    .replace(/<!-- (issue|direct):(begin|end) -->\n/g, '')
    .replace(/\{\{(\w+)\}\}/g, (_, name) => values[name])
}

/**
 * Validates, deploys (unless the same BPMN is already deployed), stores the service as published and refreshes its
 * RAG chunk. Throws HttpError 400 with `errors` when invalid; nothing is written then.
 */
export async function publish(svc, service, actor, { gw = platformGw, sync = syncChunks } = {}) {
  const [codes, articles] = await Promise.all([gw(svc, '/data/services?select=code'), gw(svc, '/data/law_articles?select=id')])
  const errors = validateService(service, codes.map((r) => r.code).filter((c) => c !== service?.identifier), articles.map((a) => a.id))
  if (errors.length) throw refuse(errors, 'Thủ tục chưa hợp lệ')

  const key = processKey(service.identifier)
  const bpmn = toBpmn(service)
  // The deployment name carries a hash of the XML; deploy unless the latest definition came from this very XML
  // (an older deployment with the same hash does not count: publishing A, B, A must make A current again).
  const name = `${key}-${createHash('sha256').update(bpmn).digest('hex').slice(0, 16)}`
  const [latest, same] = await Promise.all([
    gw(svc, `/workflow/repository/process-definitions?key=${encodeURIComponent(key)}&latest=true`),
    gw(svc, `/workflow/repository/deployments?name=${encodeURIComponent(name)}`),
  ])
  if (!same.data.some((d) => d.id === latest.data[0]?.deploymentId)) {
    const form = new FormData()
    form.append('file', new Blob([bpmn], { type: 'text/xml' }), `${key}.bpmn20.xml`)
    await gw(svc, `/workflow/repository/deployments?deploymentName=${encodeURIComponent(name)}`, { method: 'POST', form })
  }
  await gw(svc, '/data/services', {
    method: 'POST', prefer: 'resolution=merge-duplicates',
    body: [{
      code: service.identifier, name: service.name, jsonld: service, jurisdiction: service['x:jurisdiction'],
      status: 'xuat-ban', process_key: key, draft: null, updated_by: actor, updated_at: new Date().toISOString(),
    }],
  })
  await sync({ gw, svc })
  return { code: service.identifier, processKey: key }
}
