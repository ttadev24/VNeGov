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
import { lanesOf, reasonText, waitLabel } from './queue.js'

const row = (id, status) => ({ id, status })

test('questions go to the lane of their status; waiting for the citizen stays in Đang soạn', () => {
  const lanes = lanesOf([row('a', 'moi'), row('b', 'dang-soan'), row('c', 'cho-dan'), row('d', 'cho-duyet'), row('e', 'moi')])
  assert.deepEqual(lanes.map((l) => [l.key, l.rows.map((r) => r.id)]), [['moi', ['a', 'e']], ['soan', ['b', 'c']], ['duyet', ['d']]])
})

test('a status no lane knows is dropped, not shown in the wrong lane', () => {
  assert.deepEqual(lanesOf([row('x', 'da-tra-loi')]).flatMap((l) => l.rows), [])
})

test('the reason a question was handed up is shown in words, never as a raw code', () => {
  assert.equal(reasonText('no-basis'), 'Trợ lý chưa có căn cứ để trả lời')
  assert.equal(reasonText('Người dân muốn hỏi cán bộ sau câu trả lời'), 'Người dân muốn hỏi cán bộ sau câu trả lời')
  assert.equal(reasonText('some-new-code'), '')
  assert.equal(reasonText(''), '')
  assert.equal(reasonText(undefined), '')
})

test('the waiting time counts from when the question came, in hours then days', () => {
  const now = new Date('2026-11-14T10:00:00Z')
  assert.equal(waitLabel('2026-11-14T09:30:00Z', now), 'Chờ dưới 1 giờ')
  assert.equal(waitLabel('2026-11-14T07:00:00Z', now), 'Chờ 3 giờ')
  assert.equal(waitLabel('2026-11-12T09:00:00Z', now), 'Chờ 2 ngày')
  assert.equal(waitLabel(undefined, now), '')
  assert.equal(waitLabel('không phải ngày', now), '')
})
