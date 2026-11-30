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
import { figuresOf } from './figures.js'

test('the figures of a draft are its numbers with their unit, without the closing punctuation', () => {
  assert.deepEqual(figuresOf('Phí 4.000 đồng, trong 3 ngày.'), ['4.000 đồng', '3 ngày'])
})

test('every unit is read, with or without a space before it', () => {
  assert.deepEqual(figuresOf('Sau 2 giờ, 6 tháng, 1 năm; giảm 50% hoặc 8.000đồng'), ['2 giờ', '6 tháng', '1 năm', '50%', '8.000đồng'])
})

test('a number with no unit stands alone, a decimal comma stays inside it', () => {
  assert.deepEqual(figuresOf('Điều 22, khoản 2. Mức 3,5, từ 2026.'), ['22', '2', '3,5', '2026'])
})

test('a figure said twice is listed once, where it first stood', () => {
  assert.deepEqual(figuresOf('3 ngày, 5 ngày, rồi 3 ngày.'), ['3 ngày', '5 ngày'])
})

test('a unit typed with its accent marks apart is still read', () => {
  assert.deepEqual(figuresOf('Trong 3 ngày'.normalize('NFD')), ['3 ngày'])
})

test('a text with no number, or no text, has no figure', () => {
  assert.deepEqual(figuresOf('Không mất phí.'), [])
  assert.deepEqual(figuresOf(''), [])
  assert.deepEqual(figuresOf(undefined), [])
})
