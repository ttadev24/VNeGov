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
import { coverOf, coverRings, RETURN_PARTS, approvalItems, canApprove, effectsFor, procedureRows, reasonProblem, ruleRows } from './approvals.js'

const answers = [{ id: 'q1', code: 'HD-4F9K-2M', question: 'Hỏi gì?', draft: { title: 'Tiêu đề', text: 'x' }, checks: { citations: true }, draftedBy: 'an', dueAt: '2026-11-14T00:00:00Z' }]
const drafts = [
  { id: 'd1', kind: 'quy-tac', ref: '1.004873', body: { rules: [] }, draftedBy: 'binh' },
  { id: 'd2', kind: 'thu-tuc', ref: '1.004873', body: { name: 'Cấp giấy' }, effectiveFrom: '2027-03-01', draftedBy: 'binh' },
  { id: 'd3', kind: 'tri-thuc', ref: 'KT-0142', body: { title: 'Bản sửa' }, draftedBy: 'an' },
]

test('answers, rules, procedures and revisions share one list, each with the path its approval is posted to', () => {
  const items = approvalItems({ answers, drafts })
  assert.deepEqual(items.map((i) => [i.kind, i.group, i.path]), [
    ['answer', 'answer', '/questions/q1'],
    ['rule', 'rule', '/drafts/d1'],
    ['procedure', 'procedure', '/drafts/d2'],
    ['revision', 'answer', '/drafts/d3'],
  ])
  assert.equal(items[0].title, 'Tiêu đề')
  assert.equal(items[2].title, 'Cấp giấy (1.004873)')
})

test('an answer carries its AI draft, or null when the officer wrote it by hand', () => {
  const [byHand] = approvalItems({ answers })
  assert.equal(byHand.aiDraft, null)
  const [fromAi] = approvalItems({ answers: [{ ...answers[0], aiDraft: 'Nháp của máy' }] })
  assert.equal(fromAi.aiDraft, 'Nháp của máy')
})

test('an answer carries the exchange with the citizen and its facts, empty when there was none', () => {
  const [none] = approvalItems({ answers })
  assert.deepEqual([none.messages, none.facts], [[], []])
  const messages = [{ from: 'dan', text: 'Đã ly hôn', at: '2026-11-12T15:10:00Z' }]
  const facts = [{ id: 'tinh-trang', question: 'Trước đây bạn đã từng kết hôn chưa?', label: 'Đã ly hôn' }]
  const [clarified] = approvalItems({ answers: [{ ...answers[0], messages, facts }] })
  assert.deepEqual([clarified.messages, clarified.facts], [messages, facts])
})

test('the drafter cannot approve their own item', () => {
  const [first] = approvalItems({ answers })
  assert.equal(canApprove(first, 'an'), false)
  assert.equal(canApprove(first, 'nhung'), true)
})

test('an answer names the tracking code, and every kind ends with the ledger', () => {
  const items = approvalItems({ answers, drafts })
  const effects = items.map((i) => effectsFor(i, '2026-11-13'))
  for (const e of effects) {
    assert.equal(e.length, 3)
    assert.equal(e.at(-1).title, 'Ghi sổ duyệt chỉ thêm')
  }
  assert.equal(effects[0][1].note, 'Qua mã theo dõi HD-4F9K-2M')
})

test('a procedure states the day it takes effect and that it is published only when due', () => {
  const [, , procedure] = approvalItems({ answers, drafts })
  const [version, publish] = effectsFor(procedure, '2026-11-13')
  assert.match(version.note, /2027-03-01/)
  assert.match(publish.title, /đến ngày hiệu lực/)
  assert.match(effectsFor({ ...procedure, effectiveFrom: null }, '2026-11-13')[0].note, /2026-11-13/)
})

test('a return reason needs 5 to 500 characters once trimmed', () => {
  assert.notEqual(reasonProblem(''), '')
  assert.notEqual(reasonProblem('  ab  '), '')
  assert.equal(reasonProblem('Thiếu căn cứ'), '')
  assert.equal(reasonProblem('x'.repeat(500)), '')
  assert.notEqual(reasonProblem('x'.repeat(501)), '')
})

test('a rule set is read as one row per rule with its results and its basis', () => {
  const rows = ruleRows({ rules: [{ id: 'ly-hon', when: {}, then: [{ op: 'add-doc', doc: { key: 'a', name: 'Bản án ly hôn' } }, { op: 'note', text: 'Nộp bản sao' }], basis: { article: 'nd-123-2015/dieu-22', quote: 'đã ly hôn' } }] })
  assert.deepEqual(rows, [{ id: 'ly-hon', when: '', results: ['Thêm giấy tờ: Bản án ly hôn', 'Ghi chú: Nộp bản sao'], article: 'nd-123-2015/dieu-22', quote: 'đã ly hôn', from: null }])
  assert.deepEqual(ruleRows(undefined), [])
})

test('a rule names its condition in the words of the question the citizen answers', () => {
  const facts = [
    { id: 'tinh-trang', question: 'Trước đây bạn đã từng kết hôn chưa?', options: [{ value: 'ly-hon', label: 'Đã ly hôn' }, { value: 'chet', label: 'Vợ/chồng đã mất' }] },
    { id: 'uy-quyen', question: 'Bạn tự đi nộp hay nhờ người khác?', options: [{ value: 'uy-quyen', label: 'Nhờ người khác nộp' }] },
  ]
  const [any] = ruleRows({ facts, rules: [{ id: 'a', when: { any: [{ fact: 'tinh-trang', in: ['ly-hon', 'chet'] }] }, then: [] }] })
  assert.equal(any.when, 'Trước đây bạn đã từng kết hôn chưa? Đã ly hôn hoặc Vợ/chồng đã mất')
  const [all] = ruleRows({ facts, rules: [{ id: 'b', when: { all: [{ fact: 'tinh-trang', in: ['ly-hon'] }, { fact: 'uy-quyen', in: ['uy-quyen'] }] }, then: [] }] })
  assert.equal(all.when, 'Trước đây bạn đã từng kết hôn chưa? Đã ly hôn; và Bạn tự đi nộp hay nhờ người khác? Nhờ người khác nộp')
  // A fact the set does not describe is still shown, by its id and raw values.
  const [unknown] = ruleRows({ rules: [{ id: 'c', when: { any: [{ fact: 'lạ', in: ['x'] }] }, then: [] }] })
  assert.equal(unknown.when, 'lạ: x')
})

test('answers come first by deadline, the most overdue first; drafts without one follow, the longest waiting first', () => {
  const items = approvalItems({
    answers: [
      { id: 'late', question: 'b', dueAt: '2026-11-20T00:00:00Z' },
      { id: 'soon', question: 'a', dueAt: '2026-11-10T00:00:00Z' },
    ],
    drafts: [
      { id: 'new', kind: 'quy-tac', ref: '1', updatedAt: '2026-11-15T00:00:00Z' },
      { id: 'old', kind: 'thu-tuc', ref: '2', updatedAt: '2026-11-01T00:00:00Z' },
    ],
  })
  assert.deepEqual(items.map((i) => i.id), ['soon', 'late', 'old', 'new'])
})

test('a procedure draft reads as name, code, fee, deadline and the day it takes effect', () => {
  const body = { name: 'Đăng ký khai sinh', identifier: '1.001193', offers: { price: 0, priceCurrency: 'VND' }, processingTime: 'P1D' }
  assert.deepEqual(procedureRows(body, '2027-03-01'), [
    { label: 'Tên thủ tục', value: 'Đăng ký khai sinh' },
    { label: 'Mã thủ tục', value: '1.001193' },
    { label: 'Lệ phí', value: 'Miễn phí' },
    { label: 'Thời hạn giải quyết', value: '1 ngày làm việc' },
    { label: 'Hiệu lực từ', value: '01/03/2027' },
  ])
  const bare = procedureRows({}, null)
  assert.deepEqual(bare.map((r) => r.value), ['Chưa ghi', 'Chưa ghi', 'Chưa ghi', 'Chưa ghi', 'Ngày duyệt'])
})

test('a sketched workflow draft is a workflow item titled by its procedure and filed under its own group', () => {
  const [item] = approvalItems({ drafts: [{ id: 'w1', kind: 'quy-trinh', ref: '2.000908', body: { lanes: [], steps: [] }, draftedBy: 'an' }] })
  assert.equal(item.kind, 'workflow')
  assert.equal(item.group, 'workflow')
  assert.equal(item.title, 'Quy trình của thủ tục 2.000908')
  assert.equal(item.path, '/drafts/w1')
  assert.equal(effectsFor(item, '2026-11-13')[0].title, 'Thành quy trình của thủ tục 2.000908')
})

const bundled = [
  { id: 'w1', kind: 'quy-trinh', ref: '1.004873', body: { steps: [] }, bundle: 'b1', draftedBy: 'binh', updatedAt: '2026-11-18T10:00:00Z' },
  { id: 'p1', kind: 'thu-tuc', ref: '1.004873', body: { name: 'Cấp giấy' }, bundle: 'b1', effectiveFrom: '2027-03-01', draftedBy: 'binh', updatedAt: '2026-11-17T10:00:00Z' },
  { id: 'r1', kind: 'quy-tac', ref: '1.004873', body: { rules: [] }, bundle: 'b1', draftedBy: 'binh', updatedAt: '2026-11-19T10:00:00Z' },
]

test('approvalItems folds the drafts of one bundle into one item ordered thủ tục, quy tắc, quy trình', () => {
  const items = approvalItems({ drafts: bundled })
  assert.equal(items.length, 1)
  const [item] = items
  assert.deepEqual([item.key, item.kind, item.group, item.id, item.path], ['b:b1', 'bundle', 'procedure', 'b1', '/bundles/b1'])
  assert.deepEqual(item.parts.map((p) => p.kind), ['thu-tuc', 'quy-tac', 'quy-trinh'])
  assert.equal(item.title, 'Cấp giấy (1.004873)')
  assert.deepEqual([item.ref, item.effectiveFrom, item.draftedBy, item.updatedAt], ['1.004873', '2027-03-01', 'binh', '2026-11-19T10:00:00Z'])
  assert.equal(approvalItems({ drafts: bundled.slice(0, 1).concat(bundled[2]) })[0].title, 'Gói thủ tục 1.004873')
})

test('a draft without a bundle stays its own item', () => {
  const items = approvalItems({ drafts: [...bundled, { ...drafts[0], bundle: null }] })
  assert.deepEqual(items.map((i) => i.kind).sort(), ['bundle', 'rule'])
})

test('effectsFor a bundle names one effective day for all parts', () => {
  const [item] = approvalItems({ drafts: bundled })
  const [day, citizen, ledger] = effectsFor(item, '2026-11-20')
  assert.match(day.title, /Cả gói có hiệu lực cùng ngày/)
  assert.match(day.note, /2027-03-01/)
  assert.match(citizen.title, /thủ tục, quy tắc và quy trình mới cùng lúc/)
  assert.equal(ledger.title, 'Ghi sổ duyệt chỉ thêm')
  assert.match(effectsFor({ ...item, effectiveFrom: null }, null)[0].note, /từ ngày duyệt/)
})

test('a bundle lists every drafter of its parts and none of them may approve it', () => {
  const [item] = approvalItems({ drafts: [{ ...bundled[0], draftedBy: 'lan' }, bundled[1], bundled[2]] })
  assert.deepEqual([...item.drafters].sort(), ['binh', 'lan'])
  assert.equal(item.draftedBy, item.drafters.join(', '))
  assert.equal(canApprove(item, 'lan'), false)
  assert.equal(canApprove(item, 'binh'), false)
  assert.equal(canApprove(item, 'nhung'), true)
})

test('coverOf takes the parts of the bundle and the rest from what is in use', () => {
  const item = { kind: 'bundle', parts: [{ kind: 'thu-tuc', body: { name: 'N' } }, { kind: 'quy-tac', body: { rules: [] } }] }
  const cur = { service: { name: 'old' }, ruleSet: { rules: [1] }, workflow: { steps: [] } }
  const c = coverOf(item, cur)
  assert.deepEqual(c.service, { name: 'N' })
  assert.deepEqual(c.ruleSet, { rules: [] })
  assert.deepEqual(c.workflow, { steps: [] })
  assert.deepEqual(c.changed, { 'to-khai': true, 'giay-to': true, 'quy-trinh': false, 'quy-tac': true })
  assert.equal(coverOf(item).workflow, undefined)
})

test('coverOf of a procedure draft marks only the form and the papers as changed', () => {
  const c = coverOf({ kind: 'procedure', body: { name: 'N' } }, { ruleSet: 1 })
  assert.deepEqual(c.service, { name: 'N' })
  assert.equal(c.ruleSet, 1)
  assert.deepEqual(c.changed, { 'to-khai': true, 'giay-to': true, 'quy-trinh': false, 'quy-tac': false })
  assert.deepEqual(RETURN_PARTS.map((p) => p.id), [null, 'to-khai', 'giay-to', 'quy-trinh', 'quy-tac'])
})

test('ruleRows reads the label of an option that came from an answer', () => {
  const body = { facts: [{ id: 'f', question: 'Tình trạng', options: [{ value: 'a', label: 'Đã ly hôn', from: 'HD-1' }] }], rules: [{ id: 'r', when: { any: [{ fact: 'f', in: ['a'] }] }, then: [], basis: {} }] }
  assert.equal(ruleRows(body)[0].when, 'Tình trạng: Đã ly hôn')
})

test('a rule row names the answer its option came from, and none for the other rules', () => {
  const facts = [null, { id: 'f', question: 'Tình trạng', options: [{ value: 'a', label: 'Đã ly hôn' }, { value: 'b', label: 'Hoàn cảnh mới', from: 'HD-4873' }] }]
  const rules = [
    { id: 'any', when: { any: [{ fact: 'f', in: ['b'] }] }, then: [] },
    { id: 'all', when: { all: [null, { fact: 'f', in: ['a', 'b'] }] }, then: [] },
    { id: 'old', when: { any: [{ fact: 'f', in: ['a'] }] }, then: [] },
    { id: 'bare', then: [] },
    null,
  ]
  assert.deepEqual(ruleRows({ facts, rules }, { 'HD-4873': 'HD-4873' }).map((r) => r.from), ['HD-4873', 'HD-4873', null, null, null])
})

test('the leader sees the HD code, never a uuid', () => {
  const id = '3f2c1b8e-0000-4000-8000-000000000001'
  const body = { facts: [{ id: 'f', question: 'Tình trạng', options: [{ value: 'b', label: 'Hoàn cảnh mới', from: id }] }], rules: [{ id: 'r', when: { any: [{ fact: 'f', in: ['b'] }] }, then: [], basis: {} }] }
  const named = ruleRows(body, { [id]: 'HD-4873' })
  assert.equal(named[0].from, 'HD-4873')
  assert.equal(JSON.stringify(named).includes(id), false)
  // Before the names have loaded, or when they cannot be read, the card has no chip.
  assert.equal(ruleRows(body)[0].from, null)
  assert.equal(JSON.stringify(ruleRows(body)).includes(id), false)
})

test('coverRings marks a tab the item changes and says the others stay', () => {
  const r = coverRings({ 'to-khai': true, 'quy-tac': false })
  assert.deepEqual(r['to-khai'], { done: 1, total: 1, tone: 'done', text: 'Có thay đổi', dot: false })
  assert.equal(r['quy-tac'].text, 'Không đổi')
})
