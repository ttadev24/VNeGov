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
import { approvalItems, canApprove, effectsFor, reasonProblem, ruleRows } from './approvals.js'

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
  assert.deepEqual(rows, [{ id: 'ly-hon', results: ['Thêm giấy tờ: Bản án ly hôn', 'Ghi chú: Nộp bản sao'], article: 'nd-123-2015/dieu-22', quote: 'đã ly hôn' }])
  assert.deepEqual(ruleRows(undefined), [])
})
