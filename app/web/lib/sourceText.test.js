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
import { idPath, ldText, markSegments } from './sourceText.js'

test('a citation id becomes the page of its source', () => {
  assert.equal(idPath('article:nd-123-2015/dieu-22'), '/id/law/nd-123-2015/dieu-22')
  assert.equal(idPath('service:1.004873'), '/id/service/1.004873')
  assert.equal(idPath('hoi-dap:KT-0142#p2'), '/id/hoi-dap/KT-0142')
  assert.equal(idPath('lạ:x'), null)
  assert.equal(idPath(undefined), null)
})

test('the text of a source is read from its JSON-LD', () => {
  assert.equal(ldText({ text: 'Điều 22' }), 'Điều 22')
  assert.equal(ldText({ acceptedAnswer: { text: 'Trả lời' } }), 'Trả lời')
  assert.equal(ldText({ '@id': 'x', name: 'Thủ tục A', fee: { description: '4.000 đồng' }, legislation: ['http://a/b'] }), 'Thủ tục A. 4.000 đồng')
})

const SOURCE = 'Thời hạn giải quyết là 03 ngày làm việc kể từ ngày nhận đủ hồ sơ hợp lệ. Cơ quan đăng ký hộ tịch có trách nhiệm ghi vào Sổ hộ tịch việc ly hôn đã được giải quyết ở nước ngoài.'

test('the part of the source the draft repeats is marked', () => {
  const segments = markSegments(SOURCE, 'Bạn cần ghi vào sổ hộ tịch việc ly hôn của mình.')
  const marked = segments.filter((s) => s.mark).map((s) => s.text)
  assert.deepEqual(marked, ['ghi vào Sổ hộ tịch việc ly hôn'])
})

test('a figure of the draft is marked with its unit, whatever its spelling', () => {
  const marked = markSegments(SOURCE, 'Thời gian là 3 ngày.').filter((s) => s.mark).map((s) => s.text)
  assert.deepEqual(marked, ['03 ngày'])
})

test('the segments put together are the source around the quotes, with … where it was cut', () => {
  const long = `${'Văn bản mở đầu dài. '.repeat(30)}Lệ phí là 4.000 đồng một bản. ${'Phần kết rất dài. '.repeat(30)}`
  const segments = markSegments(long, 'Lệ phí 4.000 đồng')
  assert.equal(segments[0].text.startsWith('…'), true)
  assert.equal(segments.at(-1).text, ' …')
  assert.deepEqual(segments.filter((s) => s.mark).map((s) => s.text), ['4.000 đồng'])
  assert.ok(segments.map((s) => s.text).join('').length < long.length)
})

test('a source the draft does not quote shows its start and marks nothing', () => {
  const segments = markSegments(SOURCE.repeat(3), 'Hoàn toàn khác.')
  assert.equal(segments.length, 1)
  assert.equal(segments[0].mark, false)
  assert.equal(segments[0].text.endsWith(' …'), true)
})

test('an empty source gives no marks and no crash', () => {
  assert.deepEqual(markSegments('', 'bất kỳ'), [{ text: '', mark: false }])
  assert.deepEqual(markSegments(undefined, undefined), [{ text: '', mark: false }])
})
