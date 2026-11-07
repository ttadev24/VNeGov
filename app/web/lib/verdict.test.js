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
import { overall } from './verdict.js'

test('overall takes the worse of ledger and signature', () => {
  assert.deepEqual(overall('hop-le', 'canh-bao'), { level: 1, label: 'CẦN LƯU Ý' })
  assert.deepEqual(overall('da-thu-hoi', 'hop-le'), { level: 2, label: 'KHÔNG HỢP LỆ' })
  assert.deepEqual(overall('het-han', 'hop-le'), { level: 2, label: 'KHÔNG HỢP LỆ' })
  assert.deepEqual(overall('hop-le', 'khong-hop-le'), { level: 2, label: 'KHÔNG HỢP LỆ' })
  assert.deepEqual(overall('hop-le', 'hop-le'), { level: 0, label: 'HỢP LỆ' })
  assert.deepEqual(overall(null, 'hop-le'), { level: 0, label: 'HỢP LỆ' })
  assert.deepEqual(overall('hop-le', null), { level: 1, label: 'CẦN LƯU Ý' })
})

test('a value this page does not know never reads as valid', () => {
  assert.equal(overall('khong-ton-tai', 'hop-le').level, 2)
  assert.equal(overall(null, 'la').level, 2)
})

test('a signature that was not checked is never green', () => {
  assert.equal(overall(null, null).level, 1)
  assert.equal(overall('hop-le', undefined).level, 1)
  assert.equal(overall('da-thu-hoi', null).level, 2)
})
