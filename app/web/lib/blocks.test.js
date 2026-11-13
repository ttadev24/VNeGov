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
import { MAX_QUESTION } from './askParam.js'
import { actionHref, choiceView, citeLabel, curlCommand, followUp, lawLinks, serviceFacts } from './blocks.js'

test('actionHref checklist goes to /phieu?thu-tuc=<code>', () => {
  assert.equal(actionHref({ kind: 'checklist' }, { serviceCode: '1.004873' }), '/phieu?thu-tuc=1.004873')
  assert.equal(actionHref({ kind: 'checklist' }, {}), null)
  assert.equal(actionHref({ kind: 'checklist' }, { serviceCode: '../x' }), null)
})

test('actionHref upload goes to /doc-giay and read has no address', () => {
  assert.equal(actionHref({ kind: 'upload' }), '/doc-giay')
  assert.equal(actionHref({ kind: 'read' }), null)
})

test('actionHref portal accepts only an https dichvucong.gov.vn address', () => {
  assert.equal(actionHref({ kind: 'portal', href: 'https://dichvucong.gov.vn/p/home' }), 'https://dichvucong.gov.vn/p/home')
  assert.equal(actionHref({ kind: 'portal', href: 'http://dichvucong.gov.vn/' }), null)
  assert.equal(actionHref({ kind: 'portal', href: 'https://evil.example/dichvucong.gov.vn' }), null)
  assert.equal(actionHref({ kind: 'portal', href: 'javascript:alert(1)' }), null)
})

test('citeLabel numbers from 1', () => {
  assert.equal(citeLabel(1), '1')
  assert.equal(citeLabel(12), '12')
  assert.equal(citeLabel(0), null)
  assert.equal(citeLabel(undefined), null)
})

test('serviceFacts reads figures from the record and leaves out what it lacks', () => {
  const ld = { offers: { price: 4000, priceCurrency: 'VND' }, processingTime: 'P3D', 'x:certificateValidityMonths': 6, provider: 'UBND cấp xã' }
  assert.deepEqual(serviceFacts(ld).map(({ key, value }) => [key, value]), [['fee', '4.000 đồng'], ['time', '3 ngày làm việc'], ['validity', '6 tháng'], ['place', 'UBND cấp xã']])
  assert.deepEqual(serviceFacts({}), [])
})

test('lawLinks points at /id/law and drops anything that is not a slug', () => {
  assert.deepEqual(lawLinks({ legislation: ['nd-123-2015/dieu-22', 'nq-18-2026-hdnd-hcm/phu-luc', '../x'] }), [
    { href: '/id/law/nd-123-2015/dieu-22', label: 'nd-123-2015, Điều 22' },
    { href: '/id/law/nq-18-2026-hdnd-hcm/phu-luc', label: 'nq-18-2026-hdnd-hcm, Phụ lục' },
  ])
})

test('curlCommand asks for JSON-LD at /id/service/<code>', () => {
  assert.equal(curlCommand('https://vnegov.example', '1.004873'), "curl -H 'Accept: application/ld+json' https://vnegov.example/id/service/1.004873")
})

test('choiceView turns a rule question into fact picks and the model question into label picks', () => {
  const rule = choiceView({ kind: 'clarify', source: 'rule', text: 'Đã kết hôn chưa?', fact: 'da-ket-hon', options: [{ value: 'khong', label: 'Chưa từng' }, { value: 'ly-hon', label: 'Đã ly hôn' }] })
  assert.deepEqual(rule.options.map((o) => o.pick), [{ fact: 'da-ket-hon', value: 'khong' }, { fact: 'da-ket-hon', value: 'ly-hon' }])
  const ai = choiceView({ kind: 'clarify', source: 'ai', text: 'Bạn muốn làm gì?', options: [{ value: 'Khai sinh', label: 'Khai sinh' }] })
  assert.deepEqual(ai.options[0].pick, { answer: 'Khai sinh' })
  assert.equal(choiceView({ kind: 'answer' }), null)
})

test('choiceView offers the officer next to the model question only', () => {
  const rule = choiceView({ kind: 'clarify', source: 'rule', text: 'Đã kết hôn chưa?', fact: 'da-ket-hon', options: [{ value: 'khong', label: 'Chưa từng' }] })
  const ai = choiceView({ kind: 'clarify', source: 'ai', text: 'Bạn muốn làm gì?', options: [{ value: 'Khai sinh', label: 'Khai sinh' }] })
  const ward = choiceView({ kind: 'choose-ward', text: 't', candidates: [{ code: '26740', name: 'Phường Sài Gòn' }] })
  assert.equal(ai.officer, true)
  assert.equal(rule.officer, false)
  assert.ok(!ward.officer)
})

test('choiceView lists districts then new wards for ask-district and marks the default ward', () => {
  const district = choiceView({ kind: 'ask-district', text: 't', districts: ['Quận 1'], newCandidates: [{ code: '26740', name: 'Phường Sài Gòn' }] })
  assert.deepEqual(district.options.map((o) => o.pick), [{ district: 'Quận 1' }, { wardCode: '26740' }])
  const ward = choiceView({ kind: 'choose-ward', text: 't', candidates: [{ code: '26740', name: 'Phường Sài Gòn', isDefault: true }] })
  assert.equal(ward.options[0].isDefault, true)
})

test('followUp adds the fact, keeps the procedure and counts a round', () => {
  const m = { question: 'Xin giấy xác nhận độc thân', history: [], facts: { a: '1' }, clarifyRounds: 0 }
  const next = followUp(m, { fact: 'da-ket-hon', value: 'ly-hon' }, { serviceCode: '1.004873' })
  assert.deepEqual(next, { question: m.question, history: [], wardCode: undefined, serviceCode: '1.004873', facts: { a: '1', 'da-ket-hon': 'ly-hon' }, clarifyRounds: 1 })
})

test('followUp answers the model by adding the label to the question, and a ward choice costs no round', () => {
  const m = { question: 'Tôi cần giấy', history: [], clarifyRounds: 1 }
  assert.equal(followUp(m, { answer: 'Khai sinh' }, {}).question, 'Tôi cần giấy Khai sinh')
  assert.equal(followUp(m, { answer: 'Khai sinh' }, {}).clarifyRounds, 2)
  const ward = followUp(m, { wardCode: '26740' }, {})
  assert.equal(ward.wardCode, '26740')
  assert.equal(ward.clarifyRounds, 1)
})

test('followUp keeps the question within the length the server accepts', () => {
  const m = { question: 'a'.repeat(MAX_QUESTION), history: [], clarifyRounds: 0 }
  const next = followUp(m, { answer: 'Khai sinh' }, {}).question
  assert.equal(next.length, MAX_QUESTION)
  assert.ok(next.endsWith('Khai sinh'))
})
