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
import { RUN_IDLE, runReducer } from './agentRun.js'
import { REVISE_25_11, RUN_25_11, S7, S7end, S8 } from './agentFixtures.js'
import { baselineFor, diffLines, diffSteps } from './stepDiff.js'

const patch = (steps, id, fields) => steps.map((s) => (s.id === id ? { ...s, ...fields } : s))

test('the revise of 25/11 added one step', () => {
  assert.deepEqual(diffLines(diffSteps(S7end, S8)), ['Thêm: Lãnh đạo ký duyệt', 'Không đổi: 7 bước'])
})

test('the auto-fix changed the kind of the last step', () => {
  const diff = diffSteps(S7, S7end)
  assert.deepEqual(diff.changed, [{ step: S7end[6], fields: ['loại bước'] }])
  assert.equal(diff.same, 6)
})

test('a removed and a renamed step', () => {
  const after = patch(S7end.filter((s) => s.id !== 'b2'), 'b3', { title: 'Thẩm định hồ sơ' })
  assert.deepEqual(diffLines(diffSteps(S7end, after)), [
    'Sửa: Thẩm định hồ sơ (tên)', 'Bỏ: Phân công giải quyết hồ sơ', 'Không đổi: 5 bước',
  ])
})

test('every compared field is named, in the same order', () => {
  const before = [{ id: 'b1', kind: 'task', title: 'A', lane: 'l1', time: { text: '1 ngày' }, next: [{ to: 'b2' }] }]
  const after = [{ id: 'b1', kind: 'gate', title: 'B', lane: 'l2', time: { text: '2 ngày' }, next: [{ to: 'b3' }] }]
  assert.deepEqual(diffSteps(before, after).changed[0].fields, ['tên', 'loại bước', 'vai', 'thời gian', 'bước kế'])
})

test('a new label or a new order of the next steps is a change', () => {
  const next = [{ to: 'b5', label: 'Đạt' }, { to: 'b6', label: 'Chưa đạt' }]
  for (const other of [[next[1], next[0]], [{ to: 'b5', label: 'Duyệt' }, next[1]], [{ to: 'b5' }, next[1]]]) {
    assert.deepEqual(diffSteps(S8, patch(S8, 'b8', { next: other })).changed.map((c) => c.fields), [['bước kế']])
  }
})

test('a time without a sentence is the same as no time', () => {
  const timed = patch(S7end, 'b1', { time: { text: null, hours: null, days: null } })
  assert.equal(diffSteps(S7end, timed).same, 7)
})

test('the unchanged line is left out when no step stayed', () => {
  assert.deepEqual(diffLines(diffSteps([], S7end.slice(0, 2))), [`Thêm: ${S7end[0].title}, ${S7end[1].title}`])
})

test('refused lines come last', () => {
  const refused = 'Bước «Trả kết quả» đã được giữ, không sửa hoặc bỏ được.'
  assert.deepEqual(diffLines(diffSteps(S7end, S7end), [refused]), ['Không đổi: 7 bước', `Không làm được: ${refused}`])
})

test('baselineFor the revise of 25/11 is the auto-fixed steps', () => {
  const state = [...RUN_25_11, ...REVISE_25_11].reduce(runReducer, RUN_IDLE)
  const stepItem = (id) => state.items.find((item) => item.kind === 'step' && item.step === id)
  assert.deepEqual(baselineFor(state, stepItem('sua_quy_trinh')), S7end)
  assert.equal(baselineFor(state, stepItem('phac_quy_trinh')), null)
})
