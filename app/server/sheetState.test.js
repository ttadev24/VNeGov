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

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sheetIssues, issueKey, mergeIssues, issueText, nextStep } from './sheetState.js'

const f = (id, value, checked = true) => ({ id, value, checked })
const reading = (source, docType, fields) => ({ source, docType, fields })
const catalog = [
  { code: 'can-cuoc', name: 'Căn cước', fields: [{ id: 'holderName', label: 'Họ và tên' }] },
  { code: 'giay-khai-sinh', name: 'Giấy khai sinh', fields: [{ id: 'holderName', label: 'Họ và tên' }, { id: 'holderBirthDate', label: 'Ngày sinh', type: 'date' }] },
  {
    code: 'to-khai-1.004873',
    name: 'Tờ khai cấp Giấy xác nhận tình trạng hôn nhân',
    form: '1.004873',
    fields: [{ id: 'holderName', label: 'Họ, chữ đệm và tên', required: true }, { id: 'holderBirthDate', label: 'Ngày, tháng, năm sinh', required: true }],
  },
]

test('a name mismatch between two papers is stored without the names', () => {
  const readings = [
    reading('anh-1', 'can-cuoc', [f('holderName', 'TRẦN THỊ BÍCH PHƯỢNG')]),
    reading('anh-2', 'giay-khai-sinh', [f('holderName', 'TRAN THI BICH PHUONG')]),
  ]
  const issues = sheetIssues(readings, catalog)
  assert.deepEqual(issues, [{ kind: 'mismatch', fieldId: 'holderName', papers: ['can-cuoc', 'giay-khai-sinh'] }])
  const text = JSON.stringify(issues)
  assert.ok(!/PH[UƯ]/i.test(text) && !text.includes('TRẦN') && !text.includes('TRAN'))
})

test('a missing required field of a form is stored with its field id only', () => {
  const issues = sheetIssues([reading('anh-1', 'to-khai-1.004873', [f('holderName', 'LÊ VĂN HẢI')])], catalog)
  assert.deepEqual(issues, [{ kind: 'missing', fieldId: 'holderBirthDate', papers: ['to-khai-1.004873'] }])
  assert.ok(!JSON.stringify(issues).includes('LÊ'))
})

test('a format issue names the paper and the field, not the value', () => {
  const issues = sheetIssues([reading('anh-1', 'giay-khai-sinh', [f('holderBirthDate', '30/02/2020')])], catalog)
  assert.deepEqual(issues, [{ kind: 'format', fieldId: 'holderBirthDate', papers: ['giay-khai-sinh'] }])
})

test('two warnings with the same key are kept once', () => {
  const readings = [
    reading('anh-1', 'giay-khai-sinh', [f('holderBirthDate', '30/02/2020')]),
    reading('anh-2', 'giay-khai-sinh', [f('holderBirthDate', '31/02/2020')]),
  ]
  assert.equal(sheetIssues(readings, catalog).length, 1)
})

test('issueKey joins kind, field and papers', () => {
  assert.equal(issueKey({ kind: 'mismatch', fieldId: 'holderName', papers: ['a', 'b'] }), 'mismatch|holderName|a+b')
})

const between = { kind: 'mismatch', fieldId: 'holderName', papers: ['can-cuoc', 'giay-khai-sinh'] }

test('a warning naming a paper absent from the request is kept', () => {
  assert.deepEqual(mergeIssues([{ ...between, seen: true }], [], ['can-cuoc']), [{ ...between, seen: true }])
})

test('a warning whose papers are all present is replaced by the new result', () => {
  assert.deepEqual(mergeIssues([{ ...between, seen: false }], [], ['can-cuoc', 'giay-khai-sinh']), [])
})

test('a seen warning that is found again stays seen, a new one is unseen', () => {
  const fresh = { kind: 'format', fieldId: 'holderBirthDate', papers: ['giay-khai-sinh'] }
  const merged = mergeIssues([{ ...between, seen: true }], [between, fresh], ['can-cuoc', 'giay-khai-sinh'])
  assert.deepEqual(merged, [{ ...between, seen: true }, { ...fresh, seen: false }])
})

test('issueText words the four kinds', () => {
  assert.equal(issueText({ kind: 'mismatch', fieldId: 'holderName', papers: ['can-cuoc', 'giay-khai-sinh'] }, catalog), 'Họ tên ghi khác nhau giữa Căn cước và Giấy khai sinh.')
  assert.equal(issueText({ kind: 'mismatch', fieldId: 'holderBirthDate', papers: ['can-cuoc', 'giay-khai-sinh'] }, catalog), 'Ngày sinh ghi khác nhau giữa Căn cước và Giấy khai sinh.')
  assert.equal(issueText({ kind: 'missing', fieldId: 'holderBirthDate', papers: ['to-khai-1.004873'] }, catalog), 'Tờ khai còn trống ô: Ngày, tháng, năm sinh.')
  assert.equal(issueText({ kind: 'format', fieldId: 'holderBirthDate', papers: ['giay-khai-sinh'] }, catalog), 'Giấy khai sinh sai dạng ở ô: Ngày sinh.')
  assert.equal(issueText({ kind: 'format', fieldId: 'unknownField', papers: ['giay-khai-sinh'] }, catalog), 'Giấy khai sinh sai dạng ở ô: unknownField.')
})

const row = (key, o = {}) => ({ key, name: key, title: `Tên ${key}`, docType: null, canPhoto: false, required: 'yes', status: 'missing', ...o })
const portalUrl = 'https://dichvucong.gov.vn/x'
const next = (o) => nextStep({ items: [], issues: [], portalUrl, catalog, ...o })

test('nextStep asks to review an unseen warning first', () => {
  const n = next({ items: [row('can-cuoc', { docType: 'can-cuoc', canPhoto: true })], issues: [{ ...between, seen: false }] })
  assert.equal(n.step, 'review')
  assert.equal(n.action, 'retake')
  assert.equal(n.text, 'Giấy tờ của bạn có chỗ cần xem lại')
  assert.equal(n.detail, 'Họ tên ghi khác nhau giữa Căn cước và Giấy khai sinh.')
  assert.equal(n.hint, 'Hãy so lại trên giấy thật. Máy đọc sai thì chụp lại; giấy ghi khác nhau thật thì hỏi cán bộ.')
})

test('unseen warnings come before missing papers', () => {
  const issues = [{ ...between, seen: true }, { kind: 'format', fieldId: 'holderBirthDate', papers: ['giay-khai-sinh'], seen: false }]
  const n = next({ items: [row('a', { canPhoto: true, docType: 'can-cuoc' })], issues })
  assert.equal(n.step, 'review')
  assert.equal(n.detail, 'Giấy khai sinh sai dạng ở ô: Ngày sinh.')
})

test('a seen warning does not stop the next step', () => {
  const n = next({ items: [row('a', { canPhoto: true, docType: 'can-cuoc' })], issues: [{ ...between, seen: true }] })
  assert.equal(n.step, 'paper')
})

test('nextStep picks the first missing paper that can be photographed', () => {
  const items = [row('ban-chinh'), row('can-cuoc', { docType: 'can-cuoc', canPhoto: true }), row('khai-sinh', { docType: 'giay-khai-sinh', canPhoto: true })]
  assert.deepEqual(next({ items }), { step: 'paper', action: 'photo', key: 'can-cuoc', text: 'Chuẩn bị: Tên can-cuoc' })
})

test('nextStep ticks the first missing paper when none can be photographed', () => {
  const items = [row('ban-chinh', { title: 'Bản chính' })]
  assert.deepEqual(next({ items }), { step: 'paper', action: 'tick', key: 'ban-chinh', text: 'Chuẩn bị: Bản chính' })
})

test('nextStep skips papers that are had, only maybe, or the form', () => {
  const items = [row('a', { status: 'have' }), row('b', { required: 'maybe', status: 'maybe' }), row('c', { docType: 'to-khai', status: 'missing' })]
  assert.equal(next({ items }).step, 'form')
})

test('nextStep offers the form when only the form is missing', () => {
  assert.deepEqual(next({ items: [row('tk', { docType: 'to-khai' })] }), { step: 'form', action: 'form', text: 'Tải tờ khai' })
})

test('nextStep submits when nothing is missing, naming the place when there is one', () => {
  const items = [row('a', { status: 'have' }), row('tk', { docType: 'to-khai', status: 'have' })]
  const place = 'UBND Phường Bến Nghé'
  assert.deepEqual(next({ items, place }), { step: 'submit', action: 'portal', text: `Bạn đã đủ giấy. Nộp trên Cổng Dịch vụ công hoặc mang giấy tới ${place}.` })
  assert.equal(next({ items }).text, 'Bạn đã đủ giấy. Nộp trên Cổng Dịch vụ công.')
})

test('a procedure with no required paper goes straight to submit', () => {
  assert.equal(next({ items: [row('a', { required: 'maybe', status: 'maybe' })] }).step, 'submit')
  assert.equal(next({ items: [] }).step, 'submit')
})

test('submit has no action without a portal link', () => {
  assert.equal(next({ items: [], portalUrl: undefined }).action, null)
  assert.equal(next({ items: [], portalUrl: null }).action, null)
})

test('2.000815 with no declaration form and only ban-chinh missing ticks ban-chinh', () => {
  const items = [row('ban-chinh', { title: 'Bản chính giấy tờ' }), row('can-cuoc', { docType: 'can-cuoc', canPhoto: true, status: 'have' })]
  const n = next({ items })
  assert.equal(n.step, 'paper')
  assert.equal(n.action, 'tick')
  assert.equal(n.key, 'ban-chinh')
})

test('1.001193 missing giay-chung-sinh and can-cuoc photographs can-cuoc', () => {
  const items = [row('giay-chung-sinh'), row('can-cuoc', { docType: 'can-cuoc', canPhoto: true })]
  const n = next({ items })
  assert.equal(n.action, 'photo')
  assert.equal(n.key, 'can-cuoc')
})

const cardUntil = (date) => reading('anh-1', 'can-cuoc', [f('expiresAt', date)])
const today = new Date('2026-12-01T00:00:00Z')

test('without a date no paper is called expired', () => {
  assert.deepEqual(sheetIssues([cardUntil('01/01/2025')], catalog), [])
  assert.deepEqual(sheetIssues([cardUntil('01/01/2025')], catalog, { expiredAt: today }), [{ kind: 'expired', fieldId: 'expiresAt', papers: ['can-cuoc'] }])
  assert.deepEqual(sheetIssues([cardUntil('01/01/2035')], catalog, { expiredAt: today }), [])
})

test('an expired generic paper is stored without the field id the browser sent', () => {
  const paper = { source: 'anh-1', docType: 'giay-to-khac', name: 'Giấy phép', fields: [{ id: '079123456789', label: 'Có giá trị đến', value: '01/01/2025', checked: true }] }
  assert.deepEqual(sheetIssues([paper], catalog, { expiredAt: today }), [{ kind: 'expired', fieldId: 'expiresAt', papers: ['giay-to-khac'] }])
})

test('the sentence of an expired paper names it', () => {
  const warning = { kind: 'expired', fieldId: 'expiresAt', papers: ['can-cuoc'] }
  assert.equal(issueText(warning, catalog), 'Căn cước đã hết hạn.')
  assert.equal(issueText(warning, [{ code: 'can-cuoc', name: 'Căn cước/Căn cước công dân', fields: [] }]), 'Căn cước đã hết hạn.')
})
