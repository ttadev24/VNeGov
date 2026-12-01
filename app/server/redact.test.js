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
import { redact } from './redact.js'

test('identity numbers, phone numbers and e-mail addresses are hidden', () => {
  const text = redact('Số CCCD 079123456789, gọi 0901234567, mail a@b.vn')
  for (const secret of ['079123456789', '0901234567', 'a@b.vn']) assert.ok(!text.includes(secret), text)
  assert.match(text, /\[đã ẩn\]/)
  assert.equal(text, 'Số CCCD [đã ẩn], gọi [đã ẩn], mail [đã ẩn]')
})

test('spaced, dotted and +84 forms are hidden too', () => {
  for (const secret of ['0901 234 567', '090.123.4567', '+84 901 234 567', '+84901234567', '028 3829 1234', '079 123 456 789', '123456789', 'nguyen.van.binh@gmail.com']) {
    const text = redact(`Của tôi: ${secret}.`)
    assert.equal(text, 'Của tôi: [đã ẩn].', secret)
  }
})

test('numbers written next to each other are hidden together, never let through for being too long', () => {
  for (const text of ['CCCD 079123456789 0901234567', 'gọi 0901234567 0912345678', 'năm 1990 079123456789', 'thủ tục 2.000528 0901234567', 'số 0791234567890', 'phí 100.000 0901234567']) {
    const out = redact(text)
    assert.ok(!/\d/.test(out) && out.endsWith('[đã ẩn]'), `${text} -> ${out}`)
  }
})

test('numbers split by dots, parentheses, underscores or several spaces are hidden', () => {
  for (const [text, out] of [
    ['CMND 271.234.567', 'CMND [đã ẩn]'],
    ['gọi (028) 3829 1234', 'gọi [đã ẩn]'],
    ['gọi 0901  234 567', 'gọi [đã ẩn]'],
    ['gọi 0901_234_567', 'gọi [đã ẩn]'],
  ]) assert.equal(redact(text), out, text)
})

test('a dotted amount stays only when a currency word follows it', () => {
  for (const text of ['Phạt 100.000.000 đồng', 'Phạt 100.000.000đ', 'Phạt 100.000.000 VNĐ', 'Phạt 100.000.000 vnd']) assert.equal(redact(text), text)
  assert.equal(redact('Phạt 100.000.000 đi'), 'Phạt [đã ẩn] đi')
  assert.equal(redact('Số 100.000.000'), 'Số [đã ẩn]')
})

test('codes, articles, amounts and dates of public legal text stay', () => {
  for (const text of ['Thủ tục 1.004873', 'Mục KT-0012', 'Điều 18 Luật Hộ tịch', 'Lệ phí 100.000 đồng', 'Phạt 100.000.000 đồng', 'QĐ 3424/QĐ-UBND', 'ngày 05.10.2026', 'năm 2014', '2 bản sao', '12345678']) {
    assert.equal(redact(text), text)
  }
})
