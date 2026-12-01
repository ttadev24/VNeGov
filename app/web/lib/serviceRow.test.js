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
import { serviceLine, documentsLine, fee, days } from './serviceRow.js'

// These strings are what /thu-tuc showed before the helpers moved out of its page: they must not change.
const LINE_CASES = [
  [{ code: '1.001193', price: 0, processingTime: 'P5D' }, 'Mã 1.001193 · Miễn phí · giải quyết trong 5 ngày'],
  [{ code: '1.001193', price: null, processingTime: 'PT8H' }, 'Mã 1.001193 · Chưa rõ lệ phí'],
  [{ code: '1.001193', price: 1500000, processingTime: null }, 'Mã 1.001193 · 1.500.000 đồng'],
  [{ code: '1.001193', price: 0, processingTime: undefined }, 'Mã 1.001193 · Miễn phí'],
  [{ code: '1.001193', price: 50000, processingTime: 'P30D' }, 'Mã 1.001193 · 50.000 đồng · giải quyết trong 30 ngày'],
  [{ code: '1.001193', price: 0, processingTime: 'P1M' }, 'Mã 1.001193 · Miễn phí'],
]

test('serviceLine: the code, the fee and the days, as the citizen page has always shown them', () => {
  for (const [summary, expected] of LINE_CASES) assert.equal(serviceLine(summary), expected)
})

test('documentsLine: the names joined by a semicolon, or null with none', () => {
  assert.equal(documentsLine({ documentsRequired: [{ name: 'Tờ khai' }, { name: 'CCCD' }] }), 'Giấy tờ: Tờ khai; CCCD')
  assert.equal(documentsLine({ documentsRequired: [] }), null)
  assert.equal(documentsLine({ documentsRequired: [{ name: 'Tờ khai' }, { name: 'Không được ủy quyền', 'x:kind': 'note' }] }), 'Giấy tờ: Tờ khai')
  assert.equal(documentsLine({ documentsRequired: [{ name: 'Không được ủy quyền', 'x:kind': 'note' }] }), null)
})

test('fee and days: the older-user list reads them directly', () => {
  assert.equal(fee({ price: 0 }), 'Miễn phí')
  assert.equal(days('P5D'), '5')
  assert.equal(days('PT8H'), undefined)
})
