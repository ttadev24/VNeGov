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
import { HttpError, refuse } from './forms.js'
import { decisionTargets, decisionsOf, flowShape, forwardTo, stepAfter, xmlChars } from './flow.js'
import { defaultFlow, hoursOf } from './layers.js'
import { gw as platformGw } from './platform.js'
import { syncChunks } from './rag.js'

export const SO_ROLE = 'designer'
export const BO_ROLE = 'designer-bo'
export const BO_READ_ONLY = 'Vai Bộ chỉ xem và chạy thử; lưu, xuất bản, cài gói và sửa nguồn là việc của Sở'
const NO_DESIGNER = 'Chỉ người thiết kế thủ tục được dùng chức năng này'
const isSo = (roles) => roles.includes(SO_ROLE)

// Rows are read with the service token, so these guards are the access rule. Every write route of the Xưởng and the Kho
// is Sở-only (spec D14); the law update is the one place the Bộ writes (M07 D13).
/** Route options for write endpoints: the Sở role only; a Bộ designer is told why. */
export const designerOnly = { preHandler: async (req) => {
  const { roles } = req.user
  if (isSo(roles)) return
  throw new HttpError(403, roles.includes(BO_ROLE) ? BO_READ_ONLY : NO_DESIGNER)
} }
export const BO_ONLY = 'Chỉ vai Bộ được duyệt bản cập nhật luật'
/** Route options for the write endpoints of a law update: the Bộ role only. */
export const boOnly = { preHandler: async (req) => {
  if (!req.user.roles.includes(BO_ROLE)) throw new HttpError(403, BO_ONLY)
} }
/** Route options for read and try endpoints: the Sở or the Bộ role. */
export const designerAny = { preHandler: async (req) => {
  const { roles } = req.user
  if (!isSo(roles) && !roles.includes(BO_ROLE)) throw new HttpError(403, NO_DESIGNER)
} }

/** Process variables the platform writes; a service field may not use these ids. */
export const RESERVED = ['initiator', 'wardCode', 'serviceCode', 'holderName', 'holderBirthDate', 'decision', 'comment', 'issued', 'documentId', 'workerError', 'aiNotes', 'signed_by', 'signed_by_name', 'signed_by_title', 'issueError', 'flow', 'deadlineAt', 'xac_minh_da_cong', 'supplementFrom', 'result']
const HOLDER = { holderName: 'text', holderBirthDate: 'date' }
const FLOWABLE_TYPE = { text: 'string', number: 'long', date: 'date', choice: 'enum', file: 'string' }
export const JURISDICTIONS = ['noi-cu-tru', 'bat-ky']
export const CODE = /^[a-z0-9.-]{3,40}$/
export const FIELD_ID = /^[a-zA-Z][a-zA-Z0-9_]{1,30}$/
export const DURATION = /^P(?!$)(\d+Y)?(\d+M)?(\d+W)?(\d+D)?(T(?=\d)(\d+H)?(\d+M)?(\d+S)?)?$/

const text = (v, min, max) => typeof v === 'string' && v.trim().length >= min && v.length <= max
// Options become enum ids that toVariables compares after trimming the user's input, so they must be trimmed and distinct.
const validOptions = (o) => Array.isArray(o) && o.length >= 2 && o.length <= 20 && new Set(o).size === o.length
  && o.every((x) => text(x, 1, 200) && x === x.trim())

export function fieldErrors(fields, issuesCertificate, stepCodes) {
  if (!Array.isArray(fields)) return ['Danh sách trường thông tin không hợp lệ']
  const errors = []
  const seen = new Set()
  for (const [i, f] of fields.entries()) {
    const at = `Trường thứ ${i + 1}${typeof f?.id === 'string' ? ` (${f.id})` : ''}`
    if (!FIELD_ID.test(f?.id ?? '')) { errors.push(`${at}: mã trường phải bắt đầu bằng chữ cái, 2–31 ký tự chữ, số hoặc "_"`); continue }
    if (seen.has(f.id)) errors.push(`${at}: mã trường bị trùng`)
    seen.add(f.id)
    // A field named <step>_by would let the applicant forge who handled that step.
    const forgesHandler = f.id.endsWith('_by') && stepCodes.includes(f.id.slice(0, -3))
    if (forgesHandler || (RESERVED.includes(f.id) && !(issuesCertificate && Object.hasOwn(HOLDER, f.id)))) errors.push(`${at}: mã "${f.id}" do hệ thống dùng, hãy đặt mã khác`)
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

/** The rules for the code, the name and the validity months, shared with the certificate preview so they cannot drift apart. Each is a Vietnamese message or null. */
export function basicProblems({ identifier, name, months }) {
  return {
    identifier: typeof identifier === 'string' && CODE.test(identifier) ? null : 'Mã thủ tục chỉ gồm chữ thường, số, dấu chấm, gạch ngang (3–40 ký tự)',
    name: text(name, 5, 200) ? null : 'Tên thủ tục cần từ 5 đến 200 ký tự',
    months: Number.isInteger(months) && months >= 1 && months <= 120 ? null : 'Thời hạn của giấy phải từ 1 đến 120 tháng',
  }
}

/** Vietnamese messages, one per problem; empty when the service can be published. existingCodes excludes the service itself when it is being edited. */
export function validateService(draft, existingCodes, articleIds) {
  const s = draft ?? {}
  const errors = []
  const basics = basicProblems({ identifier: s.identifier, name: s.name, months: s['x:certificateValidityMonths'] })
  if (basics.identifier) errors.push(basics.identifier)
  else if (existingCodes.includes(s.identifier)) errors.push(`Mã thủ tục ${s.identifier} đã tồn tại`)
  if (basics.name) errors.push(basics.name)
  if (!Array.isArray(s.documentsRequired) || !s.documentsRequired.some((d) => d?.required && text(d.name, 1, 1000))) {
    errors.push('Cần ít nhất một giấy tờ bắt buộc')
  }
  const legislation = Array.isArray(s.legislation) ? s.legislation : []
  if (!legislation.length) errors.push('Cần ít nhất một căn cứ pháp lý')
  const unknown = legislation.filter((id) => !articleIds.includes(id))
  if (unknown.length) errors.push(`Căn cứ pháp lý không có trong cơ sở dữ liệu: ${unknown.join(', ')}`)
  const flow = Array.isArray(s['x:flow']) ? s['x:flow'] : defaultFlow(s.processingTime)
  errors.push(...fieldErrors(s['x:fields'], s['x:issuesCertificate'] === true, flow.map((st) => st?.ma)))
  if (!JURISDICTIONS.includes(s['x:jurisdiction'])) errors.push('Nơi nộp phải là "noi-cu-tru" hoặc "bat-ky"')
  if (!DURATION.test(s.processingTime ?? '')) errors.push('Thời hạn giải quyết phải theo ISO 8601, ví dụ P3D')
  if (s['x:verificationTime'] !== undefined && hoursOf(s['x:verificationTime']) === null) errors.push('Thời hạn khi xác minh phải theo ISO 8601 quy ra giờ được, ví dụ P5D')
  if (!Number.isSafeInteger(s.offers?.price) || s.offers.price < 0) errors.push('Lệ phí phải là số nguyên không âm')
  if (!text(s.offers?.description, 1, 2000)) errors.push('Thiếu mô tả lệ phí (tối đa 2000 ký tự)')
  if (s['x:issuesCertificate'] === true && basics.months) errors.push(basics.months)
  return errors
}

// Escaping does not stop an expression: Flowable evaluates a user task's name and candidateGroups, so stepErrors refuses
// expressions in `ten` and only allows known roles in `vai`. Form property names and the process name stay text.
const xml = (v) => xmlChars(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c])

export const processKey = (code) => `svc-${code.replace(/\./g, '-')}`

function formProperty(f) {
  const type = FLOWABLE_TYPE[f.type]
  const attrs = `id="${xml(f.id)}" name="${xml(f.label)}" type="${type}"${type === 'date' ? ' datePattern="yyyy-MM-dd"' : ''} required="${f.required === true}"`
  if (type !== 'enum') return `        <flowable:formProperty ${attrs}/>`
  const values = f.options.map((o) => `          <flowable:value id="${xml(o)}" name="${xml(o)}"/>`).join('\n')
  return `        <flowable:formProperty ${attrs}>\n${values}\n        </flowable:formProperty>`
}

const DECISION_NAMES = {
  'chuyen-tiep': 'Chuyển bước tiếp theo', 'tra-ve': 'Trả về bước trước', 'tra-lai': 'Trả lại để bổ sung', 'tu-choi': 'Từ chối',
  'xac-minh': 'Cần xác minh', xong: 'Đã xác minh', duyet: 'Duyệt', 'da-tra': 'Đã trả kết quả',
}

const flowTo = (id, from, to, condition) => (condition
  ? `    <sequenceFlow id="${id}" sourceRef="${from}" targetRef="${to}">\n      <conditionExpression xsi:type="tFormalExpression">${condition}</conditionExpression>\n    </sequenceFlow>`
  : `    <sequenceFlow id="${id}" sourceRef="${from}" targetRef="${to}"/>`)

function userTask({ ma, ten, vai }, decisionCodes) {
  const decisions = decisionCodes.map((id) => `          <flowable:value id="${id}" name="${DECISION_NAMES[id]}"/>`).join('\n')
  return `    <userTask id="${ma}" name="${xml(ten)}" flowable:candidateGroups="${xml(vai)}">
      <extensionElements>
        <flowable:formProperty id="decision" name="Quyết định" type="enum" required="true">
${decisions}
        </flowable:formProperty>
        <flowable:formProperty id="comment" name="Ý kiến" type="string"/>
      </extensionElements>
    </userTask>`
}

// A task with one decision connects straight on; otherwise a gateway has one conditional flow per decision.
// Ids hold a character a step code cannot ("_"), so they never collide with a step.
function afterTask(ma, routes) {
  if (routes.length === 1) return flowTo(`f_${ma}_${routes[0][0]}`, ma, routes[0][1])
  return [flowTo(`after_${ma}`, ma, `gw_${ma}`), `    <exclusiveGateway id="gw_${ma}"/>`,
    ...routes.map(([decision, to]) => flowTo(`f_${ma}_${decision}`, `gw_${ma}`, to, `\${decision == '${decision}'}`))].join('\n')
}

/**
 * BPMN 2.0 XML for a valid service: one user task per step of its flow, plus ai-notes before the first clerk step,
 * [xac-minh], [issue] and the end events. Each step is a user task for its role; the BFF writes the process variables
 * the gateways read (decision, supplementFrom).
 */
export function toBpmn(service) {
  const issues = service['x:issuesCertificate'] === true
  const shape = flowShape(service['x:flow'] ?? defaultFlow(service.processingTime), service['x:xacMinh'])
  const { steps, signStep, firstClerkStep, branchStep } = shape
  const targets = decisionTargets(shape, issues)
  const stepXml = (step) => {
    const codes = decisionsOf(shape, step.ma)
    return `${userTask(step, codes)}\n${afterTask(step.ma, codes.map((d) => [d, targets[d](step.ma)]))}\n`
  }
  const startFields = service['x:fields'].map(formProperty).join('\n')
  const resubmitting = steps.filter((s) => s.ma !== firstClerkStep && decisionsOf(shape, s.ma).includes('tra-lai'))
  return `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL"
             xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
             xmlns:flowable="http://flowable.org/bpmn"
             targetNamespace="https://vnegov.local/processes">
  <process id="${processKey(service.identifier)}" name="${xml(service.name)}" isExecutable="true" flowable:candidateStarterGroups="citizen">

    <startEvent id="start">
      <extensionElements>
${startFields}
        <flowable:formProperty id="wardCode" name="Phường/xã" type="string" writable="false"/>
      </extensionElements>
    </startEvent>
${flowTo('toFirstStep', 'start', forwardTo(shape, steps[0].ma))}

    <!-- AI notes for the reviewer; if no worker answers within 2 minutes the reviewer gets the file anyway. -->
    <serviceTask id="ai-notes" name="Rà soát hồ sơ (AI)" flowable:type="external-worker" flowable:topic="ai-notes"/>
    <boundaryEvent id="aiNotesTimeout" attachedToRef="ai-notes" cancelActivity="true">
      <timerEventDefinition><timeDuration>PT2M</timeDuration></timerEventDefinition>
    </boundaryEvent>
${flowTo('notesDone', 'ai-notes', firstClerkStep)}
${flowTo('notesTimedOut', 'aiNotesTimeout', firstClerkStep)}

${steps.map((step) => (step.ma === branchStep ? `${stepXml(step)}
${userTask({ ma: 'xac-minh', ten: 'Xác minh', vai: service['x:xacMinh'].vai }, decisionsOf(shape, 'xac-minh'))}
${afterTask('xac-minh', [['xong', targets.xong()]])}
` : stepXml(step))).join('\n')}
    <userTask id="supplement" name="Bổ sung hồ sơ" flowable:assignee="\${initiator}">
      <extensionElements>
${startFields}
      </extensionElements>
    </userTask>
${flowTo('f_supplement', 'supplement', 'gwResubmit')}
    <exclusiveGateway id="gwResubmit" default="resubmitToNotes"/>
${resubmitting.map((s) => flowTo(`resubmitTo_${s.ma}`, 'gwResubmit', s.ma, `\${supplementFrom == '${s.ma}'}`)).join('\n')}
${flowTo('resubmitToNotes', 'gwResubmit', 'ai-notes')}
${issues ? `
    <serviceTask id="issue" name="Cấp giấy" flowable:type="external-worker" flowable:topic="issue-document"/>
${flowTo('toIssued', 'issue', 'gwIssued')}
    <!-- The worker always answers with \`issued\`; a failed issue goes back to the signer. -->
    <exclusiveGateway id="gwIssued" default="notIssued"/>
${flowTo('wasIssued', 'gwIssued', stepAfter(shape, signStep), '${issued == true}')}
${flowTo('notIssued', 'gwIssued', signStep)}
` : ''}
    <endEvent id="end-approved" name="${issues ? 'Đã cấp giấy' : 'Đã duyệt'}"/>
    <endEvent id="end-rejected" name="Từ chối"/>
  </process>
</definitions>
`
}

/**
 * Validates, deploys (unless the same BPMN is already deployed), stores the service as published and refreshes its
 * RAG chunk. Throws HttpError 400 with `errors` when invalid; nothing is written then.
 */
export async function publish(svc, service, actor, { gw = platformGw, sync = syncChunks, afterPublish } = {}) {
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
  await afterPublish?.(service)
  return { code: service.identifier, processKey: key }
}
