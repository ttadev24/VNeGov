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
import { lanesOf } from './queue.js'

const row = (id, status) => ({ id, status })

test('questions go to the lane of their status; waiting for the citizen stays in Đang soạn', () => {
  const lanes = lanesOf([row('a', 'moi'), row('b', 'dang-soan'), row('c', 'cho-dan'), row('d', 'cho-duyet'), row('e', 'moi')])
  assert.deepEqual(lanes.map((l) => [l.key, l.rows.map((r) => r.id)]), [['moi', ['a', 'e']], ['soan', ['b', 'c']], ['duyet', ['d']]])
})

test('a status no lane knows is dropped, not shown in the wrong lane', () => {
  assert.deepEqual(lanesOf([row('x', 'da-tra-loi')]).flatMap((l) => l.rows), [])
})
