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
import { dropInventedOptions, sampleQuestions, suggestFrom } from './suggestions.js'

const catalog = [
  { code: '1.004873', name: 'Cấp Giấy xác nhận tình trạng hôn nhân' },
  { code: '1.001193', name: 'Đăng ký khai sinh' },
  { code: '1.000894', name: 'Đăng ký kết hôn' },
  { code: '2.000815', name: 'Chứng thực bản sao từ bản chính giấy tờ, văn bản do cơ quan có thẩm quyền của Việt Nam cấp' },
  { code: '1.000656', name: 'Đăng ký khai tử' },
]

test('sample questions are built from published procedure names, each with its procedure as source', () => {
  const out = sampleQuestions(catalog)
  assert.equal(out.length, 4)
  for (const s of out) {
    const code = s.source.replace(/^service:/, '')
    const service = catalog.find((c) => c.code === code)
    assert.ok(service, s.source)
    assert.ok(s.question.startsWith(service.name), s.question)
    assert.match(s.question, /\?$/)
  }
  assert.equal(new Set(out.map((s) => s.question)).size, 4)
  assert.deepEqual(out.map((s) => s.question), ['Đăng ký khai tử cần giấy tờ gì?', 'Đăng ký kết hôn mất bao lâu?',
    'Đăng ký khai sinh nộp ở đâu?', 'Cấp Giấy xác nhận tình trạng hôn nhân tốn bao nhiêu tiền?'])
})

test('the shortest names are asked about first, so the questions read naturally', () => {
  assert.ok(!sampleQuestions(catalog).some((s) => s.source === 'service:2.000815'))
})

test('fewer procedures give fewer questions, and rows without a code or name are skipped', () => {
  assert.deepEqual(sampleQuestions([]), [])
  assert.deepEqual(sampleQuestions([{ code: '1.001193', name: 'Đăng ký khai sinh' }, { code: '1.1' }, { name: 'X' }, null]),
    [{ question: 'Đăng ký khai sinh cần giấy tờ gì?', source: 'service:1.001193' }])
})

const service = (code, part = '') => ({ source_kind: 'service', source_id: `${code}${part}`, text: `Thủ tục: x (mã ${code}).` })
const item = (id, title) => ({ source_kind: 'hoi-dap', source_id: id, text: `Hỏi đáp ${id}. ${title}\nTrả lời.` })
const article = { source_kind: 'article', source_id: 'luat-ho-tich-2014/dieu-16', text: '60/2014/QH13 Điều 16.' }
const area = { source_kind: 'area', source_id: '26740', text: 'Phường Sài Gòn được hình thành từ…' }

test('suggestions come from the retrieved procedures and knowledge items, each with its published source, once each', () => {
  const out = suggestFrom([article, service('1.001193'), service('1.001193', '#p2'), item('KT-0002', 'Nơi đăng ký khai sinh'), area,
    service('1.000894')], catalog, 'Xây nhà cần giấy phép gì?')
  assert.deepEqual(out, [
    { question: 'Đăng ký khai sinh cần giấy tờ gì?', source: 'service:1.001193' },
    { question: 'Cho tôi biết nơi đăng ký khai sinh?', source: 'KT-0002' },
    { question: 'Đăng ký kết hôn nộp ở đâu?', source: 'service:1.000894' },
  ])
})

test('a procedure not in the published list is never suggested, and a knowledge item part without its title is skipped', () => {
  const out = suggestFrom([service('9.999999'), { ...item('KT-0003', 'x'), source_id: 'KT-0003#p2', text: 'phần sau' }, service('1.001193')],
    catalog, 'abc')
  assert.ok(!out.some((s) => s.source === 'service:9.999999' || s.source === 'KT-0003'), JSON.stringify(out))
  assert.equal(out[0].source, 'service:1.001193')
})

test('the question just asked is not suggested back, with or without diacritics', () => {
  const out = suggestFrom([service('1.001193'), service('1.000894')], catalog, 'dang ky khai sinh can giay to gi')
  assert.ok(!out.some((s) => s.question === 'Đăng ký khai sinh cần giấy tờ gì?'), JSON.stringify(out))
  assert.ok(out.some((s) => s.source === 'service:1.000894'), JSON.stringify(out))
})

test('fewer than two from the retrieved parts are topped up with the sample questions, up to four, without repeats', () => {
  const out = suggestFrom([article, service('1.001193')], catalog, 'Xây nhà cần giấy phép gì?')
  assert.equal(out.length, 4)
  assert.deepEqual(out[0], { question: 'Đăng ký khai sinh cần giấy tờ gì?', source: 'service:1.001193' })
  assert.equal(new Set(out.map((s) => s.source)).size, 4)
  assert.equal(new Set(out.map((s) => s.question)).size, 4)
  assert.deepEqual(suggestFrom([], catalog, 'x'), sampleQuestions(catalog))
})

test('two to four suggestions, and no more than there are published sources when the list cannot be read', () => {
  const many = [...catalog.map((c) => service(c.code)), item('KT-0001', 'Điều kiện về độ tuổi kết hôn')]
  assert.equal(suggestFrom(many, catalog, 'x').length, 4)
  assert.deepEqual(suggestFrom([service('1.001193')], [], 'x'), [])
  assert.deepEqual(suggestFrom([item('KT-0001', 'Điều kiện về độ tuổi kết hôn?')], [], 'x'),
    [{ question: 'Điều kiện về độ tuổi kết hôn?', source: 'KT-0001' }])
})

test('an option that reads like a procedure name stays only when it is a published procedure', () => {
  assert.deepEqual(dropInventedOptions(['Cấp giấy chứng nhận vệ sinh', 'Đăng ký khai sinh'], catalog), ['Đăng ký khai sinh'])
  assert.deepEqual(dropInventedOptions(['Thủ tục đăng ký kết hôn', 'Xin giấy phép xây dựng', 'Chứng thực bản sao từ bản chính'], catalog),
    ['Thủ tục đăng ký kết hôn', 'Chứng thực bản sao từ bản chính'], 'a leading "Thủ tục" and a shortened long name still match')
  assert.deepEqual(dropInventedOptions(['Cấp giấy chứng nhận vệ sinh', 'Xin cấp giấy phép xây dựng', 'Chứng thực chữ ký'], catalog), [])
})

// The spec's procedure words only (Cấp, Đăng ký, Xin, Thủ tục) and Chứng thực; "Xin" only before a paper or a procedure word.
test('only the procedure words of the spec mark an option as a procedure; other phrases are kept', () => {
  const kept = ['Thay đổi hộ tịch', 'Xác nhận cư trú', 'Trích lục bản án', 'Xin việc', 'Xin visa', 'Xác nhận để vay vốn', 'Mua bán nhà đất']
  assert.deepEqual(dropInventedOptions(kept, catalog), kept)
})

test('a paper asked for or made out is matched by the paper: "Xin giấy …" and "Xác nhận …" find "Cấp Giấy …"', () => {
  assert.deepEqual(dropInventedOptions(['Xin giấy xác nhận tình trạng hôn nhân', 'Xác nhận tình trạng hôn nhân', 'Làm giấy xác nhận tình trạng hôn nhân'], catalog),
    ['Xin giấy xác nhận tình trạng hôn nhân', 'Xác nhận tình trạng hôn nhân', 'Làm giấy xác nhận tình trạng hôn nhân'])
  assert.deepEqual(dropInventedOptions(['Xin xác nhận độc thân', 'Cấp giấy xác nhận độc thân'], catalog), [])
})

test('a published name with a qualifier after it is kept; words before the name are not', () => {
  assert.deepEqual(dropInventedOptions(['Đăng ký khai sinh cho con', 'Đăng ký khai sinh quá hạn', 'Đăng ký kết hôn với người nước ngoài'], catalog),
    ['Đăng ký khai sinh cho con', 'Đăng ký khai sinh quá hạn', 'Đăng ký kết hôn với người nước ngoài'])
  assert.deepEqual(dropInventedOptions(['Đăng ký lại khai sinh', 'Đăng ký khai sinhh'], catalog), [])
})

test('short circumstance phrases are kept, and a word that only shares the letters of a procedure verb is no verb', () => {
  assert.deepEqual(dropInventedOptions(['Đã ly hôn', 'Có con chung', 'Chưa từng kết hôn'], catalog), ['Đã ly hôn', 'Có con chung', 'Chưa từng kết hôn'])
  assert.deepEqual(dropInventedOptions(['Cặp song sinh', 'Con mới sinh'], []), ['Cặp song sinh', 'Con mới sinh'])
})
