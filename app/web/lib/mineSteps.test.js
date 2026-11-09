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
import { STATUS_LABEL, STATUS_SENTENCE, orderRequests } from './mineSteps.js'

const row = (id, status, created_at) => ({ id, status, created_at })

test('a case that needs the citizen comes first, then newest first within each group', () => {
  const list = [row(1, 'dang-xu-ly', '2026-11-05'), row(2, 'da-duyet', '2026-11-08'), row(3, 'can-bo-sung', '2026-11-01'), row(4, 'dang-xu-ly', '2026-11-07'), row(5, 'can-bo-sung', '2026-11-03')]
  assert.deepEqual(orderRequests(list).map((r) => r.id), [5, 3, 2, 4, 1])
})

test('ordering leaves the original list alone and copes with nothing', () => {
  const list = [row(1, 'dang-xu-ly', '2026-11-05'), row(2, 'can-bo-sung', '2026-11-01')]
  const copy = [...list]
  orderRequests(list)
  assert.deepEqual(list, copy)
  assert.deepEqual(orderRequests([]), [])
})

test('every status the page knows has a label and a sentence a person can read', () => {
  for (const status of ['dang-xu-ly', 'can-bo-sung', 'da-duyet', 'tu-choi']) {
    assert.ok(STATUS_LABEL[status], status)
    assert.ok(STATUS_SENTENCE[status].endsWith('.'), status)
  }
  assert.equal(STATUS_SENTENCE['can-bo-sung'], 'Hồ sơ cần bạn bổ sung thêm.')
  assert.equal(STATUS_LABEL['dang-xu-ly'], 'Đang xử lý')
})
