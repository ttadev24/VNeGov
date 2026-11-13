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
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validateService, toBpmn, publish, RESERVED } from './designer.js'
import { buildApp } from './index.js'
import { HttpError } from './forms.js'
import { LOCKED_FIELDS, defaultFlow, nationalFiles } from './layers.js'
import { sign } from 'node:crypto'
import { readFileSync, existsSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildPackage, readPackage, verifyPackage } from './package.js'
import { signatureOf } from './packageStore.js'

const fx = (name) => readFileSync(new URL(`./fixtures/pki/${name}.pem`, import.meta.url), 'utf8')
const signerOf = (key, chainPem) => ({ sign: (bytes) => sign('sha256', bytes, key).toString('base64'), chainPem })
const OWN_KEY = signerOf(fx('nha-phat-hanh-hcm.key'), fx('nha-phat-hanh-hcm') + fx('tinh-hcm'))
const NATIONAL_KEY = signerOf(fx('bo.key'), fx('bo'))
const ARTICLES = ['luat-ho-tich-2014/dieu-16']
const ARTICLE_ROWS = [
  { id: 'luat-ho-tich-2014/dieu-16', law_slug: 'luat-ho-tich-2014', number: 16, title: 'Thủ tục đăng ký khai sinh', replaced_by: null, text: 'Điều 16. Thủ tục đăng ký khai sinh' },
  { id: 'luat-ho-tich-2014/dieu-3', law_slug: 'luat-ho-tich-2014', number: 3, title: 'Nội dung đăng ký hộ tịch', replaced_by: 'luat-ho-tich-2014/dieu-16', text: 'Điều 3. Nội dung đăng ký hộ tịch' },
  { id: 'luat-ho-tich-2014/phu-luc', law_slug: 'luat-ho-tich-2014', number: null, title: 'Phụ lục biểu mẫu', replaced_by: null, text: 'Phụ lục biểu mẫu' },
]
const LAW_ROWS = [{ slug: 'luat-ho-tich-2014', number: '60/2014/QH13', title: 'Luật Hộ tịch', effective_from: '2015-01-01' }]
const service = (over = {}) => ({
  '@type': 'GovernmentService',
  identifier: '9.000001',
  name: 'Thủ tục thử nghiệm',
  offers: { '@type': 'Offer', price: 0, priceCurrency: 'VND', description: 'Miễn phí' },
  processingTime: 'P1D',
  documentsRequired: [{ name: 'Tờ khai', required: true }],
  legislation: ['luat-ho-tich-2014/dieu-16'],
  'x:jurisdiction': 'noi-cu-tru',
  'x:fields': [
    { id: 'full_name', label: 'Họ tên', type: 'text', required: true },
    { id: 'count', label: 'Số bản', type: 'number', required: true },
    { id: 'when', label: 'Ngày', type: 'date', required: false },
    { id: 'kind', label: 'Loại', type: 'choice', required: true, options: ['A', 'B'] },
    { id: 'scan', label: 'Bản chụp', type: 'file', required: false },
  ],
  'x:issuesCertificate': false,
  'x:flow': defaultFlow('P1D'),
  ...over,
})

test('a valid service has no errors', () => {
  assert.deepEqual(validateService(service(), [], ARTICLES), [])
})

test('x:verificationTime is optional, must be an hour-convertible duration when present', () => {
  assert.deepEqual(validateService(service({ 'x:verificationTime': 'P5D' }), [], ARTICLES), [])
  for (const bad of ['P5', 'P1M', '5 ngày', null, 5]) {
    assert.deepEqual(validateService(service({ 'x:verificationTime': bad }), [], ARTICLES), ['Thời hạn khi xác minh phải theo ISO 8601 quy ra giờ được, ví dụ P5D'], String(bad))
  }
})

test('rejects duplicate code', () => {
  assert.equal(validateService(service(), ['9.000001'], ARTICLES).length, 1)
  assert.match(validateService(service(), ['9.000001'], ARTICLES)[0], /Mã thủ tục/)
})

test('rejects reserved field id', () => {
  const fields = [...service()['x:fields'], { id: 'decision', label: 'Quyết định', type: 'text' }]
  assert.match(validateService(service({ 'x:fields': fields }), [], ARTICLES).join('\n'), /decision/)
})

test('rejects a field id that would forge who handled a step, or the signer', () => {
  const flow = [{ ma: 'nhan', ten: 'Nhận', vai: 'mot-cua', so_gio: 1 }, { ma: 'kiemtra', ten: 'Kiểm tra', vai: 'cong-chuc', so_gio: 1 }, { ma: 'trinh-ky', ten: 'Trình ký', vai: 'lanh-dao', so_gio: 1 }, { ma: 'ky', ten: 'Ký', vai: 'lanh-dao', so_gio: 1 }]
  const withId = (id, over = {}) => service({ 'x:flow': flow, 'x:fields': [...service()['x:fields'], { id, label: 'Giả mạo', type: 'text' }], ...over })
  for (const id of ['kiemtra_by', 'nhan_by', 'ky_by', 'signed_by']) {
    assert.match(validateService(withId(id), [], ARTICLES).join('\n'), new RegExp(id), id)
  }
  // The code "trinh-ky" has a hyphen, which a field id cannot have, so "trinh-ky_by" fails the id format itself.
  assert.equal(validateService(withId('trinh-ky_by'), [], ARTICLES).length, 1)
  assert.deepEqual(validateService(withId('other_by'), [], ARTICLES), [])
  // Without an own flow the default one (tiep-nhan, tham-dinh, ky) applies.
  assert.match(validateService(service({ 'x:flow': undefined, 'x:fields': [{ id: 'ky_by', label: 'Giả mạo', type: 'text' }] }), [], ARTICLES).join('\n'), /ky_by/)
})

test('rejects missing legislation / unknown article', () => {
  assert.equal(validateService(service({ legislation: [] }), [], ARTICLES).length, 1)
  assert.match(validateService(service({ legislation: ['khong-co/dieu-1'] }), [], ARTICLES).join('\n'), /khong-co\/dieu-1/)
})

test('rejects no required document', () => {
  assert.equal(validateService(service({ documentsRequired: [{ name: 'Bản sao', required: false }] }), [], ARTICLES).length, 1)
})

test('rejects bad field shapes, jurisdiction, duration and price', () => {
  const errors = validateService(service({
    'x:fields': [
      { id: '1bad', label: 'X', type: 'text' },
      { id: 'dup', label: 'X', type: 'text' },
      { id: 'dup', label: 'Y', type: 'text' },
      { id: 'pick', label: 'Z', type: 'choice', options: ['only'] },
      { id: 'blob', label: 'W', type: 'image' },
    ],
    'x:jurisdiction': 'tinh',
    processingTime: '3 ngày',
    offers: { price: -1, description: 'Miễn phí' },
  }), [], ARTICLES)
  assert.equal(errors.length, 7, errors.join('\n'))
})

test('a certificate needs holderName (text), holderBirthDate (date) and a validity in months', () => {
  const cert = { 'x:issuesCertificate': true, 'x:certificateValidityMonths': 6 }
  assert.equal(validateService(service(cert), [], ARTICLES).length, 2)
  const holder = [{ id: 'holderName', label: 'Họ tên', type: 'text', required: true }, { id: 'holderBirthDate', label: 'Ngày sinh', type: 'date', required: true }]
  assert.deepEqual(validateService(service({ ...cert, 'x:fields': holder }), [], ARTICLES), [])
  assert.equal(validateService(service({ ...cert, 'x:fields': holder, 'x:certificateValidityMonths': 0 }), [], ARTICLES).length, 1)
  // Outside a certificate the holder ids are reserved like the others.
  assert.equal(validateService(service({ 'x:fields': holder }), [], ARTICLES).length, 2)
})

test('rejects prototype keys as field types', () => {
  const errors = validateService(service({ 'x:fields': [{ id: 'odd', label: 'Lạ', type: 'constructor' }, { id: 'odd2', label: 'Lạ', type: '__proto__' }] }), [], ARTICLES)
  assert.equal(errors.length, 2, errors.join('\n'))
})

test('requires a fee description', () => {
  assert.equal(validateService(service({ offers: { price: 0, description: ' ' } }), [], ARTICLES).length, 1)
  assert.equal(validateService(service({ offers: { price: 0 } }), [], ARTICLES).length, 1)
})

test('certificate holder fields must be required', () => {
  const holder = [{ id: 'holderName', label: 'Họ tên', type: 'text', required: false }, { id: 'holderBirthDate', label: 'Ngày sinh', type: 'date' }]
  const errors = validateService(service({ 'x:issuesCertificate': true, 'x:certificateValidityMonths': 6, 'x:fields': holder }), [], ARTICLES)
  assert.equal(errors.length, 2, errors.join('\n'))
})

test('choice options must be distinct and trimmed', () => {
  const field = (options) => service({ 'x:fields': [{ id: 'kind', label: 'Loại', type: 'choice', options }] })
  assert.equal(validateService(field(['A', 'A']), [], ARTICLES).length, 1)
  assert.equal(validateService(field(['A', ' B']), [], ARTICLES).length, 1)
})

test('signed_by and issueError are reserved, ky_by is not', () => {
  assert.ok(RESERVED.includes('signed_by') && RESERVED.includes('issueError') && !RESERVED.includes('ky_by'))
  for (const id of ['flow', 'deadlineAt', 'xac_minh_da_cong', 'supplementFrom', 'result', 'signed_by_name', 'signed_by_title']) assert.ok(RESERVED.includes(id), id)
  for (const id of ['ky_by_name', 'ky_by_title']) assert.equal(RESERVED.includes(id), false, id)
})

test('a field cannot take the name or title printed as the approver', () => {
  for (const id of ['signed_by', 'signed_by_name', 'signed_by_title']) {
    const errors = validateService(service({ 'x:fields': [{ id, label: 'Người ký', type: 'text' }] }), [], ARTICLES)
    assert.deepEqual(errors, [`Trường thứ 1 (${id}): mã "${id}" do hệ thống dùng, hãy đặt mã khác`])
  }
})

test('toBpmn drops characters that are illegal in XML 1.0', () => {
  assert.match(toBpmn(service({ name: 'Thủ\u0000 tục\u0008 thử\uFFFE' })), /name="Thủ tục thử"/)
})

test('expressions in labels and options are emitted as literal text', () => {
  const xml = toBpmn(service({ 'x:fields': [{ id: 'kind', label: '${1+1}', type: 'choice', options: ['#{x}', '${initiator}'] }] }))
  assert.match(xml, /name="\$\{1\+1\}" type="enum"/)
  assert.match(xml, /<flowable:value id="#\{x\}" name="#\{x\}"\/>/)
  assert.equal(/flowable:formProperty[^>]*(expression|variable)=/.test(xml), false)
})

test('toBpmn escapes XML in names', () => {
  const xml = toBpmn(service({ name: 'A & <B>', 'x:fields': [{ id: 'kind', label: 'Loại "x"', type: 'choice', options: ['<1>', '2 & 3'] }] }))
  assert.match(xml, /<process id="svc-9-000001" name="A &amp; &lt;B&gt;"/)
  assert.match(xml, /name="Loại &quot;x&quot;"/)
  assert.match(xml, /<flowable:value id="2 &amp; 3" name="2 &amp; 3"\/>/)
  assert.equal(xml.includes('<B>'), false)
})

test('toBpmn includes issue task only when issuesCertificate', () => {
  assert.equal(toBpmn(service()).includes('issue-document'), false)
  assert.match(toBpmn(service({ 'x:issuesCertificate': true })), /flowable:topic="issue-document"/)
  for (const xml of [toBpmn(service()), toBpmn(service({ 'x:issuesCertificate': true }))]) {
    assert.match(xml, /flowable:candidateStarterGroups="citizen"/)
    assert.match(xml, /flowable:topic="ai-notes"/)
    assert.match(xml, /<timeDuration>PT2M<\/timeDuration>/)
    assert.match(xml, /<endEvent id="end-approved"/)
    assert.equal(/\{\{|<!-- (issue|direct):/.test(xml), false)
  }
})

const userTasks = (xml) => [...xml.matchAll(/<userTask id="([^"]+)"([^>]*)>/g)].map((m) => [m[1], m[2].match(/flowable:candidateGroups="([^"]*)"/)?.[1]])
  .sort((a, b) => (a[0] === 'supplement') - (b[0] === 'supplement'))
const flowsOf = (xml, from) => [...xml.matchAll(/<sequenceFlow [^>]*sourceRef="([^"]+)" targetRef="([^"]+)"[^>]*?(?:\/>|>\s*(?:<conditionExpression[^>]*>([^<]*)<\/conditionExpression>)?)/g)]
  .filter((m) => m[1] === from).map((m) => [m[2], m[3]])
const taskXml = (xml, id) => xml.match(new RegExp(`<userTask id="${id}"[\\s\\S]*?</userTask>`))[0]
const decisions = (xml, id) => [...taskXml(xml, id).matchAll(/<flowable:value id="([^"]+)"/g)].map((m) => m[1])

test('toBpmn builds the default flow as role-bound user tasks', () => {
  const xml = toBpmn(service())
  assert.deepEqual(userTasks(xml), [['tiep-nhan', 'mot-cua'], ['tham-dinh', 'cong-chuc'], ['ky', 'lanh-dao'], ['tra-ket-qua', 'mot-cua'], ['supplement', undefined]])
  assert.deepEqual(decisions(xml, 'tiep-nhan'), ['chuyen-tiep'])
  assert.deepEqual(decisions(xml, 'tham-dinh'), ['chuyen-tiep', 'tra-ve', 'tra-lai', 'tu-choi'])
  assert.deepEqual(decisions(xml, 'ky'), ['duyet', 'tra-ve'])
  assert.deepEqual(decisions(xml, 'tra-ket-qua'), ['da-tra'])
  for (const id of ['tiep-nhan', 'tham-dinh', 'ky', 'tra-ket-qua']) assert.match(taskXml(xml, id), /<flowable:formProperty id="comment"/)
  assert.equal(/officer|"review"|id="review"/.test(xml), false)
  assert.deepEqual(flowsOf(xml, 'start'), [['tiep-nhan', undefined]])
  assert.deepEqual(flowsOf(xml, 'tiep-nhan'), [['ai-notes', undefined]])
  assert.deepEqual(flowsOf(xml, 'ai-notes'), [['tham-dinh', undefined]])
  assert.deepEqual(flowsOf(xml, 'aiNotesTimeout'), [['tham-dinh', undefined]])
})

test('toBpmn routes the decision gateways', () => {
  const xml = toBpmn(service())
  assert.equal(xml.includes('gw_tiep-nhan'), false) // reception has one outcome: a request for supplement comes only from a clerk step
  assert.deepEqual(flowsOf(xml, 'gw_tham-dinh'), [
    ['ky', "${decision == 'chuyen-tiep'}"], ['tiep-nhan', "${decision == 'tra-ve'}"], ['supplement', "${decision == 'tra-lai'}"], ['end-rejected', "${decision == 'tu-choi'}"]])
  assert.deepEqual(flowsOf(xml, 'gw_ky'), [['tra-ket-qua', "${decision == 'duyet'}"], ['tham-dinh', "${decision == 'tra-ve'}"]])
  assert.deepEqual(flowsOf(xml, 'tra-ket-qua'), [['end-approved', undefined]])
  assert.match(xml, /<endEvent id="end-approved" name="Đã duyệt"\/>/)
})

test('the supplement task goes back to the AI review, then to the appraisal', () => {
  const xml = toBpmn(service())
  assert.match(taskXml(xml, 'supplement'), /flowable:assignee="\$\{initiator\}"/)
  // The only step that can ask is the first clerk step, so gwResubmit holds nothing but its default to the AI review.
  assert.deepEqual(flowsOf(xml, 'supplement'), [['gwResubmit', undefined]])
  assert.deepEqual(flowsOf(xml, 'gwResubmit'), [['ai-notes', undefined]])
  assert.equal(xml.includes('resubmitTo_tiep-nhan'), false)
})

test('the verification branch exists only when the flow has one', () => {
  const without = toBpmn(service())
  assert.equal(without.includes('xac-minh'), false)
  const xml = toBpmn(service({ 'x:xacMinh': { vai: 'cong-chuc', so_gio: 7.5 } }))
  assert.deepEqual(userTasks(xml).slice(0, 4), [['tiep-nhan', 'mot-cua'], ['tham-dinh', 'cong-chuc'], ['xac-minh', 'cong-chuc'], ['ky', 'lanh-dao']])
  assert.deepEqual(decisions(xml, 'tham-dinh'), ['chuyen-tiep', 'tra-ve', 'tra-lai', 'tu-choi', 'xac-minh'])
  assert.deepEqual(decisions(xml, 'xac-minh'), ['xong'])
  assert.deepEqual(flowsOf(xml, 'gw_tham-dinh').map((f) => f[0]), ['ky', 'tiep-nhan', 'supplement', 'end-rejected', 'xac-minh'])
  assert.deepEqual(flowsOf(xml, 'xac-minh'), [['ky', undefined]])
})

test('a procedure that issues a certificate issues it between ky and tra-ket-qua', () => {
  const xml = toBpmn(service({ 'x:issuesCertificate': true }))
  assert.deepEqual(flowsOf(xml, 'gw_ky'), [['issue', "${decision == 'duyet'}"], ['tham-dinh', "${decision == 'tra-ve'}"]])
  assert.deepEqual(flowsOf(xml, 'issue'), [['gwIssued', undefined]])
  assert.deepEqual(flowsOf(xml, 'gwIssued'), [['tra-ket-qua', '${issued == true}'], ['ky', undefined]])
  assert.match(xml, /<exclusiveGateway id="gwIssued" default="notIssued"\/>/)
  assert.match(xml, /<endEvent id="end-approved" name="Đã cấp giấy"\/>/)
})

test('toBpmn adds the result step when the flow lacks it', () => {
  const flow = defaultFlow('P1D')
  assert.equal(flow.some((s) => s.ma === 'tra-ket-qua'), false)
  assert.deepEqual(userTasks(toBpmn(service({ 'x:flow': flow })))[3], ['tra-ket-qua', 'mot-cua'])
  const withResult = [...flow, { ma: 'tra-ket-qua', ten: 'Giao kết quả', vai: 'mot-cua', so_gio: 1 }]
  const xml = toBpmn(service({ 'x:flow': withResult }))
  assert.equal(xml.match(/<userTask id="tra-ket-qua"/g).length, 1)
  assert.match(xml, /<userTask id="tra-ket-qua" name="Giao kết quả"/)
})

test('toBpmn falls back to the default flow when x:flow is absent', () => {
  const xml = toBpmn(service({ 'x:flow': undefined }))
  assert.deepEqual(userTasks(xml).map((t) => t[0]), ['tiep-nhan', 'tham-dinh', 'ky', 'tra-ket-qua', 'supplement'])
})

// Every id is unique and every reference points at an element of the process; formProperty ids are not BPMN ids.
function assertReferencesResolve(xml) {
  const ids = [...xml.matchAll(/<(?:process|startEvent|endEvent|userTask|serviceTask|boundaryEvent|exclusiveGateway|sequenceFlow) [^>]*?\bid="([^"]+)"/g)].map((m) => m[1])
  assert.equal(new Set(ids).size, ids.length, `duplicate ids: ${ids.filter((id, i) => ids.indexOf(id) !== i)}`)
  const refs = [...xml.matchAll(/\b(?:sourceRef|targetRef|attachedToRef|default)="([^"]+)"/g)].map((m) => m[1])
  assert.ok(refs.length > 0)
  for (const ref of refs) assert.ok(ids.includes(ref), `dangling reference ${ref}`)
}

const five = [
  { ma: 'nhan', ten: 'Nhận', vai: 'mot-cua', so_gio: 1 }, { ma: 'kiem-tra', ten: 'Kiểm tra', vai: 'cong-chuc', so_gio: 1 },
  { ma: 'tham-dinh', ten: 'Thẩm định', vai: 'cong-chuc', so_gio: 1 }, { ma: 'trinh-ky', ten: 'Trình ký', vai: 'mot-cua', so_gio: 1 },
  { ma: 'ky', ten: 'Ký', vai: 'lanh-dao', so_gio: 1 },
]
const withTwoAfterSign = [...five, { ma: 'in-giay', ten: 'In giấy', vai: 'mot-cua', so_gio: 1 }, { ma: 'tra-ket-qua', ten: 'Trả kết quả', vai: 'mot-cua', so_gio: 1 }]

test('generated ids are unique and every reference resolves, for several flow shapes', () => {
  const shapes = [
    {}, { 'x:issuesCertificate': true }, { 'x:flow': five }, { 'x:flow': five, 'x:issuesCertificate': true },
    { 'x:flow': five, 'x:xacMinh': { vai: 'cong-chuc', so_gio: 2, buoc: 'tham-dinh' } },
    { 'x:flow': withTwoAfterSign }, { 'x:flow': withTwoAfterSign, 'x:issuesCertificate': true, 'x:xacMinh': { vai: 'cong-chuc', so_gio: 2 } },
  ]
  for (const over of shapes) assertReferencesResolve(toBpmn(service(over)))
})

test('a step coded like a former static flow id does not collide', () => {
  const flow = five.map((s) => (s.ma === 'trinh-ky' ? { ...s, ma: 'resubmitted' } : s))
  assertReferencesResolve(toBpmn(service({ 'x:flow': flow })))
})

test('a five-step flow gets one task per step with its role and decisions', () => {
  const xml = toBpmn(service({ 'x:flow': five }))
  assert.deepEqual(userTasks(xml), [['nhan', 'mot-cua'], ['kiem-tra', 'cong-chuc'], ['tham-dinh', 'cong-chuc'], ['trinh-ky', 'mot-cua'], ['ky', 'lanh-dao'], ['tra-ket-qua', 'mot-cua'], ['supplement', undefined]])
  assert.deepEqual(decisions(xml, 'nhan'), ['chuyen-tiep'])
  assert.deepEqual(decisions(xml, 'kiem-tra'), ['chuyen-tiep', 'tra-ve', 'tra-lai', 'tu-choi'])
  assert.deepEqual(decisions(xml, 'trinh-ky'), ['chuyen-tiep', 'tra-ve'])
  assert.deepEqual(decisions(xml, 'ky'), ['duyet', 'tra-ve'])
})

test('forward entry into the first clerk step goes through ai-notes, a return does not', () => {
  const xml = toBpmn(service({ 'x:flow': five }))
  assert.deepEqual(flowsOf(xml, 'nhan'), [['ai-notes', undefined]])
  assert.deepEqual(flowsOf(xml, 'ai-notes'), [['kiem-tra', undefined]])
  assert.deepEqual(flowsOf(xml, 'aiNotesTimeout'), [['kiem-tra', undefined]])
  assert.deepEqual(flowsOf(xml, 'gw_kiem-tra').slice(0, 2), [['tham-dinh', "${decision == 'chuyen-tiep'}"], ['nhan', "${decision == 'tra-ve'}"]])
  assert.deepEqual(flowsOf(xml, 'gw_ky'), [['tra-ket-qua', "${decision == 'duyet'}"], ['trinh-ky', "${decision == 'tra-ve'}"]])
})

test('gwResubmit returns to the requesting clerk step and defaults to ai-notes; mot-cua steps cannot ask', () => {
  const xml = toBpmn(service({ 'x:flow': five }))
  assert.deepEqual(flowsOf(xml, 'gwResubmit'), [['tham-dinh', "${supplementFrom == 'tham-dinh'}"], ['ai-notes', undefined]])
  assert.match(xml, /<exclusiveGateway id="gwResubmit" default="resubmitToNotes"\/>/)
})

test('a branch at the second clerk step returns to the step after it', () => {
  const xml = toBpmn(service({ 'x:flow': five, 'x:xacMinh': { vai: 'cong-chuc', so_gio: 2, buoc: 'tham-dinh' } }))
  assert.deepEqual(flowsOf(xml, 'xac-minh'), [['trinh-ky', undefined]])
  assert.ok(decisions(xml, 'tham-dinh').includes('xac-minh') && !decisions(xml, 'kiem-tra').includes('xac-minh'))
  assert.deepEqual(flowsOf(xml, 'gw_tham-dinh').at(-1), ['xac-minh', "${decision == 'xac-minh'}"])
})

test('a certificate is issued after the last signature and a failed issue returns to the signer', () => {
  const xml = toBpmn(service({ 'x:flow': five, 'x:issuesCertificate': true }))
  assert.deepEqual(flowsOf(xml, 'gw_ky')[0], ['issue', "${decision == 'duyet'}"])
  assert.deepEqual(flowsOf(xml, 'gwIssued'), [['tra-ket-qua', '${issued == true}'], ['ky', undefined]])
})

test('steps after signing are chained by da-tra up to the end event', () => {
  const xml = toBpmn(service({ 'x:flow': withTwoAfterSign }))
  assert.deepEqual(flowsOf(xml, 'gw_ky')[0], ['in-giay', "${decision == 'duyet'}"])
  assert.deepEqual(flowsOf(xml, 'in-giay'), [['tra-ket-qua', undefined]])
  assert.deepEqual(flowsOf(xml, 'tra-ket-qua'), [['end-approved', undefined]])
  const certified = toBpmn(service({ 'x:flow': withTwoAfterSign, 'x:issuesCertificate': true }))
  assert.deepEqual(flowsOf(certified, 'gwIssued'), [['in-giay', '${issued == true}'], ['ky', undefined]])
})

test('step names are escaped in the BPMN', () => {
  const flow = defaultFlow('P1D').map((s) => (s.ma === 'ky' ? { ...s, ten: 'Ký <&"> duyệt' } : s))
  const xml = toBpmn(service({ 'x:flow': flow }))
  assert.match(xml, /<userTask id="ky" name="Ký &lt;&amp;&quot;&gt; duyệt"/)
  assert.equal(xml.includes('<&"'), false)
})

test('toBpmn maps field types', () => {
  const xml = toBpmn(service())
  assert.match(xml, /id="full_name" name="Họ tên" type="string" required="true"/)
  assert.match(xml, /id="count" name="Số bản" type="long" required="true"/)
  assert.match(xml, /id="when" name="Ngày" type="date" datePattern="yyyy-MM-dd" required="false"/)
  assert.match(xml, /id="kind" name="Loại" type="enum" required="true">\s*<flowable:value id="A" name="A"\/>/)
  assert.match(xml, /id="scan" name="Bản chụp" type="string" required="false"/)
  assert.match(xml, /id="wardCode" name="Phường\/xã" type="string" writable="false"/)
  // The supplement task asks for the start fields again.
  assert.equal(xml.match(/id="full_name"/g).length, 2)
})

/**
 * Stateful stand-in for PostgREST + Flowable: services rows, deployments, the latest definition per key, and the
 * package tables a release writes through the store.
 */
function fakePlatform(rows = [], { packages = [], installations = [], articles = ARTICLE_ROWS, laws = LAW_ROWS } = {}) {
  const calls = []
  const deployments = []
  const events = []
  const services = new Map(rows.map((r) => [r.code, r]))
  const tables = { packages, installations, package_sources: [], trusted_publishers: [] }
  const keys = { packages: ['code', 'publisher_id', 'version'], installations: ['service_code'] }
  const eq = (params) => params.get('code')?.replace(/^eq\./, '')
  const matches = (params) => (row) => [...params].every(([k, v]) => !v.startsWith('eq.') || String(row[k]) === v.slice(3))
  const gw = async (_token, path, opts = {}) => {
    const method = opts.method ?? 'GET'
    const [base, query = ''] = path.split('?')
    const params = new URLSearchParams(query)
    calls.push(`${method} ${base}`)
    const table = base.slice('/data/'.length)
    if (Object.hasOwn(tables, table)) {
      if (method === 'GET') return tables[table].filter(matches(params))
      for (const r of opts.body) {
        const at = tables[table].findIndex((x) => keys[table].every((k) => x[k] === r[k]))
        if (at < 0) tables[table].push(r)
        else tables[table][at] = { ...tables[table][at], ...r }
      }
      return null
    }
    if (base === '/data/rpc/append_package_event') { events.push(opts.body.p); return null }
    if (base === '/data/law_articles') return articles
    if (base === '/data/laws') return laws
    if (base === '/data/services' && method === 'GET') return [...services.values()].filter((r) => !eq(params) || r.code === eq(params))
    if (base === '/data/services' && method === 'POST') { for (const r of opts.body) services.set(r.code, { ...services.get(r.code), ...r }); return [] }
    if (base === '/data/services' && method === 'PATCH') { services.set(eq(params), { ...services.get(eq(params)), ...opts.body }); return null }
    if (base === '/workflow/repository/deployments' && method === 'POST') {
      deployments.push({ id: `d${deployments.length + 1}`, name: params.get('deploymentName') })
      return {}
    }
    if (base === '/workflow/repository/deployments') return { data: deployments.filter((d) => d.name === params.get('name')) }
    if (base === '/workflow/repository/process-definitions') return { data: deployments.length ? [{ deploymentId: deployments.at(-1).id }] : [] }
    throw new Error(`Unexpected gateway request: ${method} ${path}`)
  }
  return { calls, deployments, events, services, tables, gw, sync: async () => { calls.push('sync'); return {} } }
}
const writes = (calls) => calls.filter((c) => !c.startsWith('GET'))

test('publish deploys then upserts then embeds, in that order', async () => {
  const { calls, gw, sync } = fakePlatform()
  assert.deepEqual(await publish('svc', service(), 'quantri', { gw, sync }), { code: '9.000001', processKey: 'svc-9-000001' })
  assert.deepEqual(writes(calls), ['POST /workflow/repository/deployments', 'POST /data/services', 'sync'])
})

test('publish calls afterPublish with the service once it is stored, and not when invalid', async () => {
  const { calls, gw, sync } = fakePlatform()
  const seen = []
  const afterPublish = async (s) => { seen.push([s.identifier, calls.filter((c) => c.startsWith('POST /data/services')).length]) }
  await publish('svc', service(), 'quantri', { gw, sync, afterPublish })
  assert.deepEqual(seen, [['9.000001', 1]])
  await assert.rejects(publish('svc', service({ name: '' }), 'quantri', { gw, sync, afterPublish }))
  assert.equal(seen.length, 1)
})

test('publish skips the deployment only when the latest definition is this BPMN (A, A, B, A)', async () => {
  const { deployments, gw, sync } = fakePlatform()
  const a = service()
  const b = service({ name: 'Thủ tục thử nghiệm đã sửa' })
  for (const s of [a, a, b, a]) await publish('svc', s, 'quantri', { gw, sync })
  assert.equal(deployments.length, 3)
  assert.equal(deployments[0].name, deployments[2].name)
})

test('publish of an invalid service deploys nothing and lists the errors', async () => {
  const { calls, gw, sync } = fakePlatform()
  await assert.rejects(publish('svc', service({ legislation: [] }), 'quantri', { gw, sync }), (e) => e.status === 400 && e.errors.length === 1)
  assert.deepEqual(writes(calls), [])
})

async function app(t, roles, rows = [], held, { snapshots, pki = { rootPems: [fx('goc')], signer: OWN_KEY }, articles, laws, now } = {}) {
  const env = { ...process.env }
  t.after(() => { process.env = env })
  process.env = { ...env, INSTANCE_ID: 'hcm' }
  const fake = fakePlatform(rows, { ...held, articles, laws })
  const files = new Map(Object.entries(held?.files ?? {}))
  const instance = await buildApp({ logger: false,
    verifyUser: async (header) => { if (!header) throw new HttpError(401, 'Chưa đăng nhập'); return { username: 'quantri', roles, token: 'user' } },
    bffToken: async () => 'service',
    gw: fake.gw,
    sync: fake.sync,
    putFile: async (key, bytes) => { fake.calls.push(`PUT ${key}`); files.set(key, bytes) },
    getFile: async (key) => new Response(files.get(key)),
    snapshots,
    now,
  })
  t.after(() => instance.close())
  // waitForPlatform sets this once OpenBao answers; the fixtures stand in for the tree it builds.
  instance.pki = pki
  const call = (method, url, payload) => instance.inject({ method, url, headers: { authorization: 'Bearer x' }, payload })
  return { call, files, ...fake }
}

test('non-designer gets 403 on publish', async (t) => {
  const { call, calls } = await app(t, ['cong-chuc'], [{ code: '9.000001', jsonld: service(), status: 'nhap' }])
  assert.equal((await call('POST', '/api/designer/services/9.000001/publish')).statusCode, 403)
  assert.equal((await call('GET', '/api/designer/services')).statusCode, 403)
  assert.equal((await call('PUT', '/api/designer/services/9.000001', service())).statusCode, 403)
  assert.deepEqual(calls, [])
})

test('a new draft is stored as nhap; an invalid publish answers 400 with errors', async (t) => {
  const { call, services, deployments } = await app(t, ['designer'])
  assert.equal((await call('PUT', '/api/designer/services/9.000001', service({ identifier: 'khac' }))).statusCode, 400)
  const saved = await call('PUT', '/api/designer/services/9.000001', service({ legislation: [] }))
  assert.equal(saved.statusCode, 200, saved.body)
  assert.equal(services.get('9.000001').status, 'nhap')
  assert.equal((await call('PUT', '/api/designer/services/9.000001?new=1', service())).statusCode, 400)
  const res = await call('POST', '/api/designer/services/9.000001/publish')
  assert.equal(res.statusCode, 400)
  assert.ok(res.json().message && res.json().errors.length === 1)
  assert.equal(deployments.length, 0)
})

test('saving a draft keeps the published version live', async (t) => {
  const live = service()
  const { call, services } = await app(t, ['designer'], [{ code: '9.000001', name: live.name, jsonld: live, status: 'xuat-ban', process_key: 'svc-9-000001', draft: null }])
  const edit = service({ name: 'Tên mới đang soạn' })
  assert.equal((await call('PUT', '/api/designer/services/9.000001', edit)).statusCode, 200)
  const row = services.get('9.000001')
  assert.equal(row.status, 'xuat-ban')
  assert.equal(row.name, live.name)
  assert.deepEqual(row.jsonld, live)
  assert.deepEqual(row.draft, edit)
  const listed = (await call('GET', '/api/designer/services')).json()
  assert.deepEqual(listed[0].draft, edit)
  assert.deepEqual(listed[0].jsonld, live)
})

test('a draft keeps a flow of any length and the verification branch through save and load; one step edit leaves the others', async (t) => {
  const { call } = await app(t, ['designer'])
  const branch = { vai: 'cong-chuc', so_gio: 2, buoc: 'tham-dinh' }
  const draft = service({ 'x:flow': five, 'x:xacMinh': branch })
  assert.equal((await call('PUT', '/api/designer/services/9.000001', draft)).statusCode, 200)
  const [row] = (await call('GET', '/api/designer/services')).json()
  assert.deepEqual(row.flow, five)
  assert.deepEqual(row.draft['x:xacMinh'], branch)
  // The page edits a copy of the draft: one step's hours change, the rest goes back as loaded.
  const edit = { ...row.draft, 'x:flow': row.draft['x:flow'].map((s, i) => (i === 2 ? { ...s, so_gio: 4.5 } : s)) }
  assert.equal((await call('PUT', '/api/designer/services/9.000001', edit)).statusCode, 200)
  const [after] = (await call('GET', '/api/designer/services')).json()
  assert.deepEqual(after.flow.map((s) => s.so_gio), [1, 1, 4.5, 1, 1])
  assert.deepEqual(after.flow.map((s) => s.ma), five.map((s) => s.ma))
  assert.deepEqual(after.draft['x:xacMinh'], branch)
})

test('publish promotes the draft', async (t) => {
  const live = service()
  const { call, services, deployments, files } = await app(t, ['designer'], [{ code: '9.000001', name: live.name, jsonld: live, status: 'xuat-ban', draft: null }])
  const edit = service({ name: 'Tên mới đã xuất bản' })
  await call('PUT', '/api/designer/services/9.000001', edit)
  const res = await call('POST', '/api/designer/services/9.000001/publish')
  assert.equal(res.statusCode, 200, res.body)
  // The page shows what was signed, so each value is read back from the stored package itself.
  const pkg = readPackage(files.get('packages/9.000001-hcm-1.0.0.tar.gz'))
  const { cn, chain, notAfter } = await verifyPackage(pkg, { rootPems: [fx('goc')] })
  assert.deepEqual(res.json(), {
    code: '9.000001', processKey: 'svc-9-000001', ref: '9.000001/hcm@1.0.0', file: '9.000001-hcm-1.0.0.tar.gz', sha256: pkg.sha256, basedOn: null,
    // No CRL is served to the test app, so the list cannot be read and the signer carries that state.
    signer: { status: 'chung-thu', cn, chain, notAfter, revocation: { state: 'unknown' } },
  })
  assert.match(res.json().sha256, /^sha256:[0-9a-f]{64}$/)
  assert.ok(cn && Array.isArray(chain) && chain.length > 0)
  const row = services.get('9.000001')
  assert.deepEqual([row.status, row.name, row.draft, row.updated_by], ['xuat-ban', edit.name, null, 'quantri'])
  assert.deepEqual(row.jsonld, edit)
  assert.equal(deployments.length, 1)
})

test('publish signs a package with the instance key and installs it', async (t) => {
  const { call, files, tables, events } = await app(t, ['designer'], [{ code: '9.000001', name: service().name, jsonld: service(), status: 'nhap', draft: null }])
  assert.equal((await call('POST', '/api/designer/services/9.000001/publish')).statusCode, 200)
  assert.ok(files.has('packages/9.000001-hcm-1.0.0.tar.gz'))
  assert.deepEqual(tables.installations.map((i) => [i.service_code, i.package_ref, i.national_ref]), [['9.000001', '9.000001/hcm@1.0.0', null]])
  assert.deepEqual(events.map((e) => [e.kind, e.package_ref, e.actor]), [['cai', '9.000001/hcm@1.0.0', 'quantri']])
  assert.equal((await call('POST', '/api/designer/services/9.000001/publish')).json().ref, '9.000001/hcm@1.1.0')
})

test('signatureOf turns a verified signer into the publish result shape', () => {
  assert.deepEqual(signatureOf({ path: 'dau-van-tay', fingerprint: 'ab', publicKey: 'k' }), { status: 'dau-van-tay', fingerprint: 'ab' })
  assert.deepEqual(signatureOf({ path: 'dau-van-tay', fingerprint: 'ab', revocation: 'unknown' }), { status: 'dau-van-tay', fingerprint: 'ab', revocation: { state: 'unknown' } })
  const cert = { path: 'chung-thu', cn: 'Sở', chain: ['Sở', 'CA', 'Gốc'], notAfter: '2027-01-01T00:00:00.000Z' }
  assert.deepEqual(signatureOf(cert), { status: 'chung-thu', cn: 'Sở', chain: ['Sở', 'CA', 'Gốc'], notAfter: '2027-01-01T00:00:00.000Z' })
  assert.deepEqual(signatureOf({ ...cert, revocation: 'ok' }).revocation, { state: 'ok' })
})

// A national package for 9.000001 built from service(), held in the store as a pull would leave it.
async function heldNationalPackage({ version = '1.0.0', reviewed = false, over = {} } = {}) {
  const bytes = await buildPackage({
    dinh_dang: 1, ma: '9.000001', ten: service().name, phien_ban: version, lop: 'quoc-gia', nha_phat_hanh: 'quoc-gia',
    hieu_luc_tu: '2026-01-01', tham_dinh: reviewed, dua_tren: { quoc_gia: null, tinh: null },
  }, nationalFiles(service(over), ARTICLE_ROWS), NATIONAL_KEY)
  const file = `9.000001-quoc-gia-${version}.tar.gz`
  return {
    packages: [{ code: '9.000001', publisher_id: 'quoc-gia', version, layer: 'quoc-gia', file, sha256: readPackage(bytes).sha256, manifest_sha256: readPackage(bytes).manifestSha256, storage_key: `packages/${file}` }],
    files: { [`packages/${file}`]: bytes },
  }
}

test('a draft that differs from the national layer is offered the national values, and releases once reset', async (t) => {
  const draft = service({ name: 'Tên do tỉnh tự đặt', processingTime: 'P3D' })
  const { call, events, tables } = await app(t, ['designer'], [{ code: '9.000001', name: service().name, jsonld: service(), status: 'xuat-ban', draft }], await heldNationalPackage())
  const [listed] = (await call('GET', '/api/designer/services')).json()
  assert.deepEqual(listed.package.locked, LOCKED_FIELDS)
  assert.equal(listed.package.nationalRef, '9.000001/quoc-gia@1.0.0')
  assert.deepEqual([listed.package.national.name, listed.package.national.processingTime], [service().name, 'P1D'])
  assert.deepEqual(listed.package.national.documentsRequired, service().documentsRequired)
  const refusedRes = await call('POST', '/api/designer/services/9.000001/publish')
  assert.equal(refusedRes.statusCode, 400)
  assert.deepEqual(refusedRes.json().errors, ['Tên thủ tục do lớp quốc gia quy định, tỉnh không được đổi', 'Thời hạn do lớp quốc gia quy định, tỉnh không được đổi'])
  assert.deepEqual(events.map((e) => e.kind), ['tu-choi'])
  const reset = { ...draft, name: listed.package.national.name, processingTime: listed.package.national.processingTime }
  assert.equal((await call('PUT', '/api/designer/services/9.000001', reset)).statusCode, 200)
  const res = await call('POST', '/api/designer/services/9.000001/publish')
  assert.equal(res.statusCode, 200, res.body)
  assert.equal(res.json().ref, '9.000001/hcm@1.0.0')
  assert.equal(res.json().basedOn, '9.000001/quoc-gia@1.0.0')
  assert.deepEqual(tables.installations.map((i) => i.national_ref), ['9.000001/quoc-gia@1.0.0'])
})

test('the service list carries the package, the flow and the deadline in hours', async (t) => {
  const own = service({ identifier: '9.000002', processingTime: 'P2D', 'x:flow': undefined })
  const { call } = await app(t, ['designer'], [
    { code: '9.000001', name: service().name, jsonld: service(), status: 'xuat-ban', draft: null },
    { code: '9.000002', name: own.name, jsonld: service(), status: 'xuat-ban', draft: own },
  ], { packages: [{ code: '9.000002', publisher_id: 'quoc-gia', version: '1.0.0', layer: 'quoc-gia' }] })
  const [plain, based] = (await call('GET', '/api/designer/services')).json()
  assert.deepEqual([plain.package, plain.flow, plain.deadlineHours], [null, service()['x:flow'], 7.5])
  // The national package row has no stored file here, so its values cannot be read and are reported as null.
  assert.deepEqual(based.package, { ref: null, nationalRef: '9.000002/quoc-gia@1.0.0', locked: LOCKED_FIELDS, national: null, foreign: false })
  assert.deepEqual([based.flow, based.deadlineHours], [defaultFlow('P2D'), 15])
})

test('the legislation picker searches articles in force by law number, article and title', async (t) => {
  const { call } = await app(t, ['designer'])
  const found = (q) => call('GET', `/api/designer/articles?q=${encodeURIComponent(q)}`).then((r) => r.json().map((a) => a.id))
  assert.deepEqual(await found('khai sinh'), ['luat-ho-tich-2014/dieu-16'])
  assert.deepEqual(await found('60/2014 điều 16'), ['luat-ho-tich-2014/dieu-16'])
  assert.deepEqual(await found('NỘI DUNG'), [], 'a replaced article is not offered')
  const [annex] = (await call('GET', '/api/designer/articles?q=phụ lục')).json()
  assert.deepEqual(annex, { id: 'luat-ho-tich-2014/phu-luc', law: '60/2014/QH13', article: 'Phụ lục', title: 'Phụ lục biểu mẫu' })
  assert.equal((await call('GET', '/api/designer/articles')).json().length, 2)
})

// Luật Hộ tịch 2026 takes effect on 2027-03-01; the picker follows the day the server is asked, not the day it started.
const FUTURE_LAW = { slug: 'luat-moi', number: '03/2026/QH16', title: 'Luật Hộ tịch', effective_from: '2027-03-01' }
const FUTURE_ARTICLE = { id: 'luat-moi/dieu-1', law_slug: 'luat-moi', number: 1, title: 'Phạm vi điều chỉnh', replaced_by: null, text: 'Điều 1. Phạm vi điều chỉnh' }
const withFutureLaw = { laws: [...LAW_ROWS, FUTURE_LAW], articles: [...ARTICLE_ROWS, FUTURE_ARTICLE] }

test('the legislation picker leaves out articles of a law not yet in force, and offers them from the effective day', async (t) => {
  let day = '2027-02-28T10:00:00+07:00'
  const { call } = await app(t, ['designer'], [], undefined, { ...withFutureLaw, now: () => new Date(day) })
  const ids = async () => (await call('GET', '/api/designer/articles?q=phạm vi')).json().map((a) => a.id)
  assert.deepEqual(await ids(), [])
  day = '2027-03-01T00:00:00+07:00'
  assert.deepEqual(await ids(), ['luat-moi/dieu-1'])
})

test('lookup reports a citation of a law not yet in force as pending, and ok from the effective day', async (t) => {
  let day = '2027-02-28T10:00:00+07:00'
  const row = { code: '9.000009', name: 'Thủ tục thử', jsonld: service({ identifier: '9.000009', legislation: ['luat-moi/dieu-1'] }), status: 'nhap', draft: null }
  const { call } = await app(t, ['designer'], [row], undefined, { ...withFutureLaw, now: () => new Date(day) })
  const citation = async () => (await lookupOf(call, '9.000009')).json().citations[0]
  assert.deepEqual(await citation(), { id: 'luat-moi/dieu-1', status: 'pending', label: '03/2026/QH16 – Điều 1. Phạm vi điều chỉnh', replacedBy: null, effectiveFrom: '2027-03-01' })
  day = '2027-03-01T00:00:00+07:00'
  assert.equal((await citation()).status, 'ok')
})

const ENDED_LAW = { slug: 'luat-cu', number: '60/2014/QH13', title: 'Luật Hộ tịch', effective_from: '2016-01-01', effective_to: '2027-02-28' }
const ENDED_ARTICLE = { id: 'luat-cu/dieu-1', law_slug: 'luat-cu', number: 1, title: 'Phạm vi cũ', replaced_by: null, text: 'Điều 1. Phạm vi cũ' }

test('the legislation picker stops offering the articles of a law after its last day', async (t) => {
  let day = '2027-02-28T23:00:00+07:00'
  const { call } = await app(t, ['designer'], [], undefined, { laws: [...LAW_ROWS, ENDED_LAW], articles: [...ARTICLE_ROWS, ENDED_ARTICLE], now: () => new Date(day) })
  const ids = async () => (await call('GET', '/api/designer/articles?q=phạm vi cũ')).json().map((a) => a.id)
  assert.deepEqual(await ids(), ['luat-cu/dieu-1'])
  day = '2027-03-01T00:00:00+07:00'
  assert.deepEqual(await ids(), [])
})

test('lookup reports a citation of a law that has ended as expired with its last day, and ok on that day', async (t) => {
  let day = '2027-03-01T10:00:00+07:00'
  const row = { code: '9.000009', name: 'Thủ tục thử', jsonld: service({ identifier: '9.000009', legislation: ['luat-cu/dieu-1'] }), status: 'nhap', draft: null }
  const { call } = await app(t, ['designer'], [row], undefined, { laws: [...LAW_ROWS, ENDED_LAW], articles: [...ARTICLE_ROWS, ENDED_ARTICLE], now: () => new Date(day) })
  const citation = async () => (await lookupOf(call, '9.000009')).json().citations[0]
  assert.deepEqual(await citation(), { id: 'luat-cu/dieu-1', status: 'expired', label: '60/2014/QH13 – Điều 1. Phạm vi cũ', replacedBy: null, effectiveTo: '2027-02-28' })
  day = '2027-02-28T10:00:00+07:00'
  assert.equal((await citation()).status, 'ok')
})

test('the legislation picker follows the asked day instead of today', async (t) => {
  const { call } = await app(t, ['designer'], [], undefined, { laws: [...LAW_ROWS, ENDED_LAW, FUTURE_LAW], articles: [...ARTICLE_ROWS, ENDED_ARTICLE, FUTURE_ARTICLE], now: () => new Date('2027-02-20T10:00:00+07:00') })
  const ids = async (query) => (await call('GET', `/api/designer/articles?q=phạm vi${query}`)).json().map((a) => a.id)
  assert.deepEqual(await ids(''), ['luat-cu/dieu-1'])
  assert.deepEqual(await ids('&asOf=2027-02-28'), ['luat-cu/dieu-1'])
  assert.deepEqual(await ids('&asOf=2027-03-01'), ['luat-moi/dieu-1'])
  assert.deepEqual(await ids('&asOf=2020-01-01'), ['luat-cu/dieu-1'])
  for (const bad of ['abc', '2027-02-30', '2019-12-31']) assert.equal((await call('GET', `/api/designer/articles?asOf=${bad}`)).statusCode, 400, bad)
})

test('lookup reads the citations as of the asked day, and refuses a bad day', async (t) => {
  const row = { code: '9.000009', name: 'Thủ tục thử', jsonld: service({ identifier: '9.000009', legislation: ['luat-cu/dieu-1', 'luat-moi/dieu-1'] }), status: 'nhap', draft: null }
  const { call } = await app(t, ['designer'], [row], undefined, { laws: [...LAW_ROWS, ENDED_LAW, FUTURE_LAW], articles: [...ARTICLE_ROWS, ENDED_ARTICLE, FUTURE_ARTICLE], now: () => new Date('2027-02-20T10:00:00+07:00') })
  const statuses = async (query) => (await call('GET', `/api/designer/lookup/9.000009${query}`)).json().citations.map((c) => c.status)
  assert.deepEqual(await statuses(''), ['ok', 'pending'])
  assert.deepEqual(await statuses('?asOf=2027-03-01'), ['expired', 'ok'])
  assert.deepEqual(await statuses('?asOf=2027-02-28'), ['ok', 'pending'])
  assert.equal((await call('GET', '/api/designer/lookup/9.000009?asOf=2027-03-32')).statusCode, 400)
  assert.equal((await call('GET', '/api/designer/lookup/9.000009?asOf=')).statusCode, 200, 'an empty asOf is today')
})

test('the legislation picker is for designers only', async (t) => {
  const { call } = await app(t, ['cong-chuc'])
  assert.equal((await call('GET', '/api/designer/articles?q=a')).statusCode, 403)
})

const FLOW_8H = [
  { ma: 'tiep-nhan', ten: 'Tiếp nhận', vai: 'mot-cua', so_gio: 2 },
  { ma: 'tham-dinh', ten: 'Thẩm định', vai: 'cong-chuc', so_gio: 4 },
  { ma: 'ky', ten: 'Ký duyệt', vai: 'lanh-dao', so_gio: 2 },
]

test('flow-check answers 401 without a token and 403 for a non-designer', async (t) => {
  const { call, calls } = await app(t, ['cong-chuc'])
  assert.equal((await call('POST', '/api/designer/flow-check', { flow: FLOW_8H, processingTime: 'PT8H' })).statusCode, 403)
  assert.equal(calls.length, 0)
  const anon = await buildApp({ logger: false, verifyUser: async (h) => { if (!h) throw new HttpError(401, 'Chưa đăng nhập'); return { username: 'a', roles: ['designer'], token: 'x' } }, bffToken: async () => 's', gw: async () => [] })
  t.after(() => anon.close())
  const res = await anon.inject({ method: 'POST', url: '/api/designer/flow-check', payload: { flow: FLOW_8H, processingTime: 'PT8H' } })
  assert.equal(res.statusCode, 401)
})

test('flow-check reports the step count and the hours of a valid flow', async (t) => {
  const { call } = await app(t, ['designer'])
  const long = await call('POST', '/api/designer/flow-check', { flow: Array.from({ length: 13 }, (_, i) => ({ ma: `b${i}`, ten: 'B', vai: 'mot-cua', so_gio: 0 })), processingTime: 'PT8H' })
  assert.equal(long.statusCode, 200)
  assert.ok(long.json().errors.includes('Luồng xử lý cần từ 3 đến 12 bước'))
  assert.equal(long.json().rules.find((r) => r.id === 'step-count').ok, false)
  const ok = await call('POST', '/api/designer/flow-check', { flow: FLOW_8H, processingTime: 'PT8H' })
  assert.equal(ok.statusCode, 200)
  const body = ok.json()
  assert.deepEqual([body.errors, body.totalHours, body.limitHours], [[], 8, 8])
  assert.ok(body.rules.every((r) => r.ok))
  const over = await call('POST', '/api/designer/flow-check', { flow: FLOW_8H, processingTime: 'PT4H', xacMinh: { vai: 'cong-chuc', so_gio: 1 } })
  assert.equal(over.json().rules.find((r) => r.id === 'hours').ok, false)
  assert.equal(over.json().totalHours, 8)
})

test('flow-check counts the main line into the verification deadline and reports the branch hours', async (t) => {
  const { call } = await app(t, ['designer'])
  const check = (body) => call('POST', '/api/designer/flow-check', { flow: defaultFlow('P1D'), processingTime: 'P1D', xacMinh: { vai: 'cong-chuc', so_gio: 31 }, ...body })
  const capped = (await check({ verificationTime: 'P5D' })).json()
  assert.deepEqual([capped.branchHours, capped.branchLimitHours], [31, 37.5])
  assert.ok(capped.errors.includes('Nhánh xác minh 31 giờ, tối đa 30 giờ (thời hạn khi xác minh 37.5 giờ, đường chính đã dùng 7.5 giờ)'), capped.errors.join('\n'))
  assert.equal(capped.rules.at(-1).id, 'branch-hours')
  assert.equal(capped.rules.at(-1).ok, false)
  const free = (await check({})).json()
  assert.deepEqual([free.errors, free.branchHours, free.branchLimitHours], [[], 31, null])
  assert.ok(!free.rules.some((r) => r.id === 'branch-hours'))
  assert.equal((await check({ xacMinh: { vai: 'cong-chuc', so_gio: 'x' } })).json().branchHours, null)
  const long = await check({ verificationTime: 'P'.repeat(201) })
  assert.equal(long.statusCode, 400)
  assert.deepEqual(long.json().errors, ['Mỗi chuỗi tối đa 200 ký tự'])
})

test('publish refuses a branch over the verification deadline, while saving the draft still works', async (t) => {
  const { call, events, deployments } = await app(t, ['designer'])
  const draft = service({ identifier: '9.000003', 'x:verificationTime': 'P5D', 'x:xacMinh': { vai: 'cong-chuc', so_gio: 31 } })
  const saved = await call('PUT', '/api/designer/services/9.000003?new=1', draft)
  assert.equal(saved.statusCode, 200, saved.body)
  const res = await call('POST', '/api/designer/services/9.000003/publish')
  assert.equal(res.statusCode, 400)
  assert.ok(res.json().errors.includes('Nhánh xác minh 31 giờ, tối đa 30 giờ (thời hạn khi xác minh 37.5 giờ, đường chính đã dùng 7.5 giờ)'), res.body)
  assert.deepEqual(events.map((e) => e.kind), ['tu-choi'])
  assert.equal(deployments.length, 0)
})

test('flow-check answers a fixed status for each class of garbage input', async (t) => {
  const { call } = await app(t, ['designer'])
  const status = async (body) => (await call('POST', '/api/designer/flow-check', body)).statusCode
  const step = { ma: 'a', ten: 'B', vai: 'mot-cua', so_gio: 0 }
  // Not an object, or over a cap: refused with 400.
  for (const body of [null, 7, [], [1, 2]]) assert.equal(await status(body), 400, JSON.stringify(body))
  assert.equal(await status({ flow: Array.from({ length: 51 }, () => step), processingTime: 'PT8H' }), 400)
  assert.equal(await status({ flow: [{ ...step, ten: 'x'.repeat(5000) }], processingTime: 'PT8H' }), 400)
  assert.equal(await status({ flow: FLOW_8H, processingTime: 'P'.repeat(5000) }), 400)
  assert.equal(await status({ flow: FLOW_8H, processingTime: 'PT8H', xacMinh: { vai: 'x'.repeat(5000), so_gio: 1 } }), 400)
  // Objects with junk inside are answered with errors, never refused or thrown.
  const junk = [{}, { flow: null }, { flow: 5, processingTime: {} }, { flow: { length: 3 } }, { flow: [[[[[[[[[[1]]]]]]]]]] },
    { flow: [null, 1, 'a', [], { ma: {}, ten: [], vai: {}, so_gio: {} }, { so_gio: Infinity }], processingTime: ['PT8H'], xacMinh: 'bad' },
    { flow: FLOW_8H, processingTime: 'PT8H', xacMinh: { vai: {}, so_gio: [], buoc: { a: 1 } } },
    { flow: FLOW_8H, processingTime: 'PT8H', xacMinh: 'bad', verificationTime: 'P5D' }, { flow: FLOW_8H, processingTime: 'PT8H', verificationTime: ['P5D'] }]
  for (const body of junk) assert.equal(await status(body), 200, JSON.stringify(body))
  // Wrong content type and a body over the 32 KB limit never reach the handler.
  assert.equal(await status('x'), 415)
  assert.equal(await status({ flow: Array.from({ length: 100000 }, () => 1), processingTime: 'PT8H' }), 413)
  assert.equal(await status(undefined), 400)
})

test('flow-check limits each user to 120 requests a minute', async (t) => {
  const roles = ['designer']
  const instance = await buildApp({ logger: false,
    verifyUser: async (header) => { if (!header) throw new HttpError(401, 'Chưa đăng nhập'); return { username: header.slice(7), roles, token: 'user' } },
    bffToken: async () => 'service',
    gw: async () => [],
  })
  t.after(() => instance.close())
  const as = (user) => instance.inject({ method: 'POST', url: '/api/designer/flow-check', headers: { authorization: `Bearer ${user}` }, payload: { flow: FLOW_8H, processingTime: 'PT8H' } })
  for (let i = 0; i < 120; i++) assert.equal((await as('user-a')).statusCode, 200, `request ${i + 1}`)
  assert.equal((await as('user-a')).statusCode, 429)
  assert.equal((await as('user-b')).statusCode, 200)
})

// A snapshot file holds only the national keys; readSnapshots adds flags the store must not pass on as service keys.
const SNAPSHOT_SERVICE = {
  '@type': 'GovernmentService', identifier: '9.000002', name: 'Thủ tục chỉ có ảnh chụp', offers: service().offers, processingTime: 'P1D',
  documentsRequired: service().documentsRequired, legislation: ['luat-ho-tich-2014/dieu-16'], 'x:jurisdiction': 'noi-cu-tru',
}
const SNAPSHOT_9_000002 = { ...SNAPSHOT_SERVICE, source: 'snapshot', locked: false, reviewed: false }
const lookupOf = (call, code) => call('GET', `/api/designer/lookup/${encodeURIComponent(code)}`)

test('lookup of a held national package gives its values verbatim, fee and citations included', async (t) => {
  const { call, events } = await app(t, ['designer'], [], await heldNationalPackage())
  const res = await lookupOf(call, '9.000001')
  assert.equal(res.statusCode, 200, res.body)
  const body = res.json()
  assert.deepEqual([body.code, body.source, body.ref, body.locked, body.reviewed, body.existing, body.status], ['9.000001', 'national', '9.000001/quoc-gia@1.0.0', true, false, false, null])
  assert.deepEqual(body.nationalFields, LOCKED_FIELDS)
  assert.deepEqual(body.service.offers, service().offers)
  assert.deepEqual(body.service.legislation, ['luat-ho-tich-2014/dieu-16'])
  for (const f of LOCKED_FIELDS) assert.deepEqual(body.service[f], service()[f], f)
  assert.deepEqual(body.citations, [{ id: 'luat-ho-tich-2014/dieu-16', status: 'ok', label: '60/2014/QH13 – Điều 16. Thủ tục đăng ký khai sinh', replacedBy: null }])
  assert.deepEqual(events, [], 'a lookup writes nothing to the ledger')
})

// Tiêu chí 3 + 5: the page copies the national fields as they came, adds its own form and flow, and the release builds on the package.
test('a draft filled from a national lookup saves, publishes without a lock error and builds on that package', async (t) => {
  const { call, tables } = await app(t, ['designer'], [], await heldNationalPackage())
  const looked = (await lookupOf(call, '9.000001')).json()
  const draft = { 'x:jurisdiction': 'bat-ky', 'x:fields': service()['x:fields'], 'x:issuesCertificate': false }
  for (const f of looked.nationalFields) {
    if (Object.hasOwn(looked.service, f)) draft[f] = looked.service[f]
    else delete draft[f]
  }
  Object.assign(draft, { offers: looked.service.offers, legislation: looked.service.legislation, 'x:flow': defaultFlow(looked.service.processingTime) })
  const saved = await call('PUT', '/api/designer/services/9.000001?new=1', draft)
  assert.equal(saved.statusCode, 200, saved.body)
  const res = await call('POST', '/api/designer/services/9.000001/publish')
  assert.equal(res.statusCode, 200, res.body)
  assert.deepEqual(tables.installations.map((i) => [i.service_code, i.national_ref]), [['9.000001', '9.000001/quoc-gia@1.0.0']])
  assert.equal(res.json().basedOn, '9.000001/quoc-gia@1.0.0')
})

test('lookup falls back to the bundled snapshot, unreviewed and unlocked, without the snapshot flags in the service', async (t) => {
  const { call } = await app(t, ['designer'], [], undefined, { snapshots: new Map([['9.000002', SNAPSHOT_9_000002]]) })
  const res = await lookupOf(call, '9.000002')
  assert.equal(res.statusCode, 200, res.body)
  const body = res.json()
  assert.deepEqual([body.source, body.locked, body.ref, body.reviewed, body.existing], ['snapshot', false, null, false, false])
  assert.deepEqual(body.service, SNAPSHOT_SERVICE)
  assert.deepEqual(body.citations.map((c) => [c.id, c.status]), [['luat-ho-tich-2014/dieu-16', 'ok']])
})

test('lookup reads the highest held national version and reports its review', async (t) => {
  // 1.2.0 comes first and sorts last as text, so neither the first row nor a text sort gives the highest version.
  const low = await heldNationalPackage({ version: '1.2.0', reviewed: true, over: { processingTime: 'P2D' } })
  const high = await heldNationalPackage({ version: '1.10.0' })
  const held = { packages: [...low.packages, ...high.packages], files: { ...low.files, ...high.files } }
  const { call } = await app(t, ['designer'], [], held)
  const body = (await lookupOf(call, '9.000001')).json()
  assert.deepEqual([body.ref, body.reviewed, body.service.processingTime], ['9.000001/quoc-gia@1.10.0', false, 'P1D'])
})

test('lookup carries the review of the national package', async (t) => {
  const { call } = await app(t, ['designer'], [], await heldNationalPackage({ reviewed: true }))
  assert.equal((await lookupOf(call, '9.000001')).json().reviewed, true)
})

test('a held package wins over a snapshot of the same code', async (t) => {
  const snapshots = new Map([['9.000001', { ...SNAPSHOT_9_000002, identifier: '9.000001', name: 'Tên trong ảnh chụp' }]])
  const { call } = await app(t, ['designer'], [], await heldNationalPackage(), { snapshots })
  const body = (await lookupOf(call, '9.000001')).json()
  assert.deepEqual([body.source, body.service.name], ['national', service().name])
})

test('without the key store a held package answers 503, while a snapshot still answers', async (t) => {
  const snapshots = new Map([['9.000002', SNAPSHOT_9_000002]])
  const { call, events } = await app(t, ['designer'], [], await heldNationalPackage(), { snapshots, pki: null })
  const res = await lookupOf(call, '9.000001')
  assert.equal(res.statusCode, 503)
  assert.equal(res.json().message, 'Kho khoá chưa sẵn sàng nên chưa kiểm được chữ ký của gói quốc gia đã giữ; thử lại sau ít phút')
  const snap = await lookupOf(call, '9.000002')
  assert.equal(snap.statusCode, 200, snap.body)
  assert.equal(snap.json().source, 'snapshot')
  assert.deepEqual(events, [])
})

test('a citation the law store lacks is reported missing and the lookup still answers', async (t) => {
  const { call } = await app(t, ['designer'], [], await heldNationalPackage(), { articles: ARTICLE_ROWS.filter((a) => a.id !== 'luat-ho-tich-2014/dieu-16') })
  const res = await lookupOf(call, '9.000001')
  assert.equal(res.statusCode, 200, res.body)
  assert.deepEqual(res.json().citations, [{ id: 'luat-ho-tich-2014/dieu-16', status: 'missing', label: null, replacedBy: null }])
  assert.deepEqual(res.json().service.legislation, ['luat-ho-tich-2014/dieu-16'])
})

test('lookup of a code that already has a row says so, and still gives the values and citations', async (t) => {
  const draft = service({ name: 'Bản đang soạn' })
  const { call } = await app(t, ['designer'], [{ code: '9.000001', name: service().name, jsonld: service(), status: 'nhap', draft }], await heldNationalPackage())
  const body = (await lookupOf(call, '9.000001')).json()
  assert.deepEqual([body.existing, body.status, body.source], [true, 'nhap', 'national'])
  assert.equal(body.service.name, service().name)
  assert.equal(body.citations.length, 1)
  assert.deepEqual(body.current, draft, 'the row as the designer left it, draft first')
})

// Q12: a code the province already has opens that row, even with no national values to fill from.
test('lookup of a code that only has a row answers with that row', async (t) => {
  const draft = service({ identifier: '9.000008', name: 'Bản nháp tự soạn' })
  const { call } = await app(t, ['designer'], [
    { code: '9.000008', name: 'Thủ tục tự soạn', jsonld: service({ identifier: '9.000008' }), status: 'xuat-ban', draft },
    { code: '9.000007', name: 'Thủ tục cũ', jsonld: service({ identifier: '9.000007', legislation: ['khong-co/dieu-1', 5] }), status: 'nhap', draft: null },
    { code: '9.000006', name: 'Thủ tục lạ', jsonld: service({ identifier: '9.000006', legislation: 'x' }), status: 'nhap', draft: null },
  ], undefined, { snapshots: new Map() })
  const res = await lookupOf(call, '9.000008')
  assert.equal(res.statusCode, 200, res.body)
  const body = res.json()
  assert.deepEqual([body.source, body.locked, body.ref, body.reviewed, body.existing, body.status], ['row', false, null, false, true, 'xuat-ban'])
  assert.deepEqual(body.service, draft)
  assert.deepEqual(body.current, draft)
  assert.deepEqual(body.nationalFields, LOCKED_FIELDS)
  assert.deepEqual(body.citations.map((c) => [c.id, c.status]), [['luat-ho-tich-2014/dieu-16', 'ok']])
  // A row is not validated until it is published, so only its string ids are matched.
  assert.deepEqual((await lookupOf(call, '9.000007')).json().citations.map((c) => [c.id, c.status]), [['khong-co/dieu-1', 'missing']])
  assert.deepEqual((await lookupOf(call, '9.000006')).json().citations, [])
})

test('lookup of a code found nowhere answers 404, a malformed code 400', async (t) => {
  const { call, events } = await app(t, ['designer'], [{ code: '9.000008', name: 'Thủ tục tự soạn', jsonld: service(), status: 'nhap', draft: null }], undefined, { snapshots: new Map() })
  const missing = await lookupOf(call, '9.000009')
  assert.equal(missing.statusCode, 404)
  assert.equal(missing.json().message, 'Mã 9.000009 không có trong gói quốc gia đã giữ hay ảnh chụp đi kèm. Hãy nhập tay, hoặc lấy gói quốc gia về ở Kho.')
  const bad = await lookupOf(call, 'ABC')
  assert.equal(bad.statusCode, 400)
  assert.equal(bad.json().message, 'Mã thủ tục không hợp lệ')
  assert.deepEqual(events, [])
})

test('the Bộ role, who cannot fetch packages, is not told to fetch one when a code is found nowhere', async (t) => {
  for (const [roles, message] of [
    [['designer-bo'], 'Mã 9.000009 không có trong gói quốc gia đã giữ hay ảnh chụp đi kèm. Hãy nhập tay để xem thử; người của Sở có thể lấy gói quốc gia về ở Kho.'],
    [['designer', 'designer-bo'], 'Mã 9.000009 không có trong gói quốc gia đã giữ hay ảnh chụp đi kèm. Hãy nhập tay, hoặc lấy gói quốc gia về ở Kho.'],
  ]) {
    const { call } = await app(t, roles, [], undefined, { snapshots: new Map() })
    const missing = await lookupOf(call, '9.000009')
    assert.deepEqual([missing.statusCode, missing.json().message], [404, message], roles.join())
  }
})

test('lookup answers 401 without a token and 403 for a non-designer', async (t) => {
  const { call, calls } = await app(t, ['citizen'], [], await heldNationalPackage())
  assert.equal((await lookupOf(call, '9.000001')).statusCode, 403)
  assert.equal(calls.length, 0)
  const anon = await buildApp({ logger: false, verifyUser: async (h) => { if (!h) throw new HttpError(401, 'Chưa đăng nhập'); return { username: 'a', roles: ['designer'], token: 'x' } }, bffToken: async () => 's', gw: async () => [] })
  t.after(() => anon.close())
  assert.equal((await anon.inject({ method: 'GET', url: '/api/designer/lookup/1.000894' })).statusCode, 401)
})

test('lookup limits each user to 30 requests a minute', async (t) => {
  const instance = await buildApp({ logger: false,
    verifyUser: async (header) => { if (!header) throw new HttpError(401, 'Chưa đăng nhập'); return { username: header.slice(7), roles: ['designer'], token: 'user' } },
    bffToken: async () => 'service',
    gw: async () => [],
  })
  t.after(() => instance.close())
  // The bundled snapshot answers with no package and an empty law store, so every request is a 200.
  const as = (user) => instance.inject({ method: 'GET', url: '/api/designer/lookup/1.000894', headers: { authorization: `Bearer ${user}` } })
  for (let i = 0; i < 30; i++) assert.equal((await as('user-a')).statusCode, 200, `request ${i + 1}`)
  assert.equal((await as('user-a')).statusCode, 429)
  assert.equal((await as('user-b')).statusCode, 200)
})

// Same table as DURATION_CASES in app/web/lib/workshop.test.js: change both together. [processingTime, accepted].
// The workshop's barrier is red exactly for the deadlines refused here, and only info for valid ones hoursOf cannot read.
const DURATION_CASES = [
  ['P5D', true], ['PT8H', true], ['P1W', true], ['P1DT4H', true], ['P1M', true], ['P1Y', true], ['PT30M', true], ['PT45S', true],
  ['', false], ['abc', false], ['P', false], ['PT', false], ['P1DT', false], ['p5d', false], [' P5D', false], ['P5D ', false], ['5D', false],
]
test('validateService accepts exactly the deadlines the workshop barrier does not mark red', () => {
  const refusal = 'Thời hạn giải quyết phải theo ISO 8601, ví dụ P3D'
  for (const [processingTime, valid] of DURATION_CASES) {
    assert.equal(validateService(service({ processingTime }), [], ARTICLES).includes(refusal), !valid, JSON.stringify(processingTime))
  }
})

// Same table as CODE_CASES in app/web/lib/workshop.test.js: change both together. [what was typed, what the page sends or null].
// The server only sees what the page sends, so it reads the second column; a null row sends what was typed as it is.
const CODE_CASES = [
  [' 1.000894 ', '1.000894'],
  ['1.000894\u200b', '1.000894'],
  ['\ufeff2.000815', '2.000815'],
  ['ABC', null],
  ['ab', null],
  ['a'.repeat(41), null],
  ['1.000894/x', null],
]
test('lookup accepts every code the page sends and refuses what the page would not send', async (t) => {
  const { call } = await app(t, ['designer'])
  for (const [raw, cleaned] of CODE_CASES) {
    const res = await lookupOf(call, cleaned ?? raw)
    if (cleaned === null) {
      assert.equal(res.statusCode, 400, JSON.stringify(raw))
      assert.equal(res.json().message, 'Mã thủ tục không hợp lệ', JSON.stringify(raw))
    } else {
      assert.ok([200, 404].includes(res.statusCode), `${JSON.stringify(raw)}: ${res.statusCode}`)
    }
  }
})

// Same table as FLOWABLE_TYPE in app/web/lib/workshop.js, checked in app/web/lib/workshop.test.js (web/ and server/ may not
// import each other): change both together. A type that is not an own key falls back to string in the page preview; the server
// refuses it before anything reaches Flowable, so the preview never shows a form publishing would build.
const TYPE_CASES = [
  ['text', 'string'],
  ['number', 'long'],
  ['date', 'date'],
  ['choice', 'enum'],
  ['file', 'string'],
  ['toString', null],
  ['constructor', null],
  ['hasOwnProperty', null],
  ['__proto__', null],
]
test('the field type table matches the page table, and a prototype member name is refused', () => {
  for (const [type, flowable] of TYPE_CASES) {
    const field = { id: 'pick', label: 'Chọn', type, required: true, options: ['A', 'B'] }
    const errors = validateService(service({ 'x:fields': [field] }), [], ARTICLES)
    if (flowable === null) {
      assert.deepEqual(errors, ['Trường thứ 1 (pick): kiểu phải là một trong text, number, date, choice, file'], type)
    } else {
      assert.deepEqual(errors, [], type)
      assert.match(toBpmn(service({ 'x:fields': [field] })), new RegExp(`id="pick" name="Chọn" type="${flowable}"`), type)
    }
  }
})

const previewFont = process.env.FONT_PATH ?? '/usr/share/fonts/truetype/noto/NotoSerif-Regular.ttf'
const skipPreview = !existsSync(previewFont)
  ? `no Vietnamese font: set FONT_PATH and FONT_BOLD_PATH (tried ${previewFont})`
  : spawnSync('pdftotext', ['-v']).error === undefined ? false : 'pdftotext is not installed'

const PREVIEW = '/api/designer/certificate-preview'
const previewBody = (over = {}) => ({ name: 'Chứng thực bản sao từ bản chính', identifier: '2.000815', 'x:certificateValidityMonths': 6, ...over })
const pdfText = (bytes) => {
  const dir = mkdtempSync(join(tmpdir(), 'preview-'))
  try {
    writeFileSync(join(dir, 'a.pdf'), bytes)
    return spawnSync('pdftotext', [join(dir, 'a.pdf'), '-'], { encoding: 'utf8' }).stdout.replace(/\s+/g, ' ')
  } finally {
    rmSync(dir, { recursive: true })
  }
}

test('certificate-preview is for designers only and answers 401 without a token', async (t) => {
  const { call, calls } = await app(t, ['cong-chuc'])
  assert.equal((await call('POST', PREVIEW, previewBody())).statusCode, 403)
  assert.equal(calls.length, 0)
  const anon = await buildApp({ logger: false, verifyUser: async (h) => { if (!h) throw new HttpError(401, 'Chưa đăng nhập'); return { username: 'a', roles: ['designer'], token: 'x' } }, bffToken: async () => 's', gw: async () => [] })
  t.after(() => anon.close())
  assert.equal((await anon.inject({ method: 'POST', url: PREVIEW, payload: previewBody() })).statusCode, 401)
})

test('certificate-preview refuses a body the draft rules refuse, with the exact messages', async (t) => {
  const { call, calls } = await app(t, ['designer'])
  const empty = await call('POST', PREVIEW, {})
  assert.equal(empty.statusCode, 400)
  assert.deepEqual(empty.json().errors, [
    'Mã thủ tục chỉ gồm chữ thường, số, dấu chấm, gạch ngang (3–40 ký tự)',
    'Tên thủ tục cần từ 5 đến 200 ký tự',
    'Thời hạn của giấy phải từ 1 đến 120 tháng',
  ])
  const list = await call('POST', PREVIEW, [])
  assert.equal(list.statusCode, 400)
  assert.deepEqual(list.json().errors, ['Thân yêu cầu phải là một đối tượng'])
  for (const months of [0, 121, 1.5, '6', null]) {
    const res = await call('POST', PREVIEW, previewBody({ 'x:certificateValidityMonths': months }))
    assert.equal(res.statusCode, 400, String(months))
    assert.deepEqual(res.json().errors, ['Thời hạn của giấy phải từ 1 đến 120 tháng'], String(months))
  }
  assert.equal((await call('POST', PREVIEW, previewBody({ name: 'x'.repeat(201) }))).statusCode, 400)
  assert.equal((await call('POST', PREVIEW, previewBody({ name: '    ab ' }))).statusCode, 400)
  assert.equal((await call('POST', PREVIEW, previewBody({ identifier: 'Hoa' }))).statusCode, 400)
  assert.equal(calls.length, 0)
})

test('certificate-preview renders an unsigned sample PDF and writes nothing', { skip: skipPreview }, async (t) => {
  const { call, calls, files } = await app(t, ['designer'])
  const res = await call('POST', PREVIEW, previewBody())
  assert.equal(res.statusCode, 200, res.body)
  assert.equal(res.headers['content-type'], 'application/pdf')
  assert.equal(res.headers['cache-control'], 'no-store')
  assert.equal(res.headers['x-content-type-options'], 'nosniff')
  assert.equal(res.headers['content-disposition'], 'inline; filename="giay-mau.pdf"')
  const bytes = res.rawPayload
  assert.equal(bytes.subarray(0, 5).toString(), '%PDF-')
  assert.equal(calls.length, 0, 'no platform call, no ledger row, no stored file')
  assert.equal(files.size, 0)
  const text = pdfText(bytes)
  for (const part of ['BẢN XEM TRƯỚC – KHÔNG PHẢI GIẤY THẬT', 'GIẤY KẾT QUẢ GIẢI QUYẾT THỦ TỤC HÀNH CHÍNH', 'Nguyễn Văn A', 'PHƯỜNG MẪU',
    'Người có thẩm quyền (mẫu)', '00000000-0000-0000-0000-000000000000', 'Chứng thực bản sao từ bản chính']) {
    assert.ok(text.includes(part), `${part} in: ${text}`)
  }
  assert.ok(!bytes.includes(Buffer.from('/ByteRange')), 'the sample carries no signature field')
})

test('certificate-preview picks the wording through the selector issue() uses', { skip: skipPreview }, async (t) => {
  const { call } = await app(t, ['designer'])
  const res = await call('POST', PREVIEW, previewBody({ identifier: '1.004873', name: 'Xác nhận tình trạng hôn nhân' }))
  assert.equal(res.statusCode, 200, res.body)
  assert.ok(pdfText(res.rawPayload).includes('GIẤY XÁC NHẬN TÌNH TRẠNG HÔN NHÂN'))
})

// A body that fails the draft rules answers 400 straight away, so these tests reach the limits without rendering a PDF.
const previewApp = async (t) => {
  const instance = await buildApp({ logger: false,
    verifyUser: async (header) => { if (!header) throw new HttpError(401, 'Chưa đăng nhập'); return { username: header.slice(7), roles: ['designer'], token: 'user' } },
    bffToken: async () => 'service',
    gw: async () => [],
  })
  t.after(() => instance.close())
  return (user, payload = {}) => instance.inject({ method: 'POST', url: PREVIEW, headers: { authorization: `Bearer ${user}` }, payload })
}

test('certificate-preview limits each user to 20 requests a minute', async (t) => {
  const as = await previewApp(t)
  for (let i = 0; i < 20; i++) assert.equal((await as('user-a')).statusCode, 400, `request ${i + 1}`)
  assert.equal((await as('user-a')).statusCode, 429)
  assert.equal((await as('user-b')).statusCode, 400)
})

test('certificate-preview refuses a body over 4 KB with 413 before the handler reads it', async (t) => {
  const as = await previewApp(t)
  const res = await as('user-a', previewBody({ name: 'x'.repeat(5000) }))
  assert.equal(res.statusCode, 413)
  assert.equal((await as('user-a', previewBody({ name: 'x'.repeat(100) }))).statusCode, 200)
})
