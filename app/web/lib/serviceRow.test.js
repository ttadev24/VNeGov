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
import { serviceTail, fee, days } from './serviceRow.js'

// These strings are what /thu-tuc showed before the helpers moved out of its page: they must not change.
const TAIL_CASES = [
  [{ price: 0, processingTime: 'P5D' }, 'Miễn phí · giải quyết trong 5 ngày'],
  [{ price: null, processingTime: 'PT8H' }, 'Chưa rõ lệ phí'],
  [{ price: 1500000, processingTime: null }, '1.500.000 đồng'],
  [{ price: 0, processingTime: undefined }, 'Miễn phí'],
  [{ price: 50000, processingTime: 'P30D' }, '50.000 đồng · giải quyết trong 30 ngày'],
  [{ price: 0, processingTime: 'P1M' }, 'Miễn phí'],
]

test('serviceTail: the fee and the days, as the citizen page has always shown them', () => {
  for (const [summary, expected] of TAIL_CASES) assert.equal(serviceTail(summary), expected)
})

test('fee and days: the older-user list reads them directly', () => {
  assert.equal(fee({ price: 0 }), 'Miễn phí')
  assert.equal(days('P5D'), '5')
  assert.equal(days('PT8H'), undefined)
})
