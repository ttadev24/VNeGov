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
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { STEP_CODE, RESERVED_STEPS, RESERVED_PREFIX } from './flow.js'
import { FIELD_ID, RESERVED } from './designer.js'
import { cleanText, fieldIds, hasExpression, noBars, normText, quoteSpan, stepCodes } from './readerChecks.js'

const mk = (...texts) => texts.map((text, i) => ({ n: i + 1, p: 1, text }))

test('normText and noBars', () => {
  assert.equal(normText('  a \n\t b  '), 'a b')
  assert.equal(normText('é'), 'é')
  assert.equal(noBars('a | b'), 'a b')
  assert.equal(noBars('a|b'), 'a|b')
})

test('quoteSpan: verbatim on one line, ignoring spacing', () => {
  const lines = mk('Điều 1', 'Công chức   nhận hồ sơ', 'Điều 2')
  assert.deepEqual(quoteSpan('nhận hồ sơ', lines), { status: 'verbatim', span: { from: 2, to: 2 } })
})

test('quoteSpan: a quote with a cell bar is still verbatim', () => {
  const lines = mk('B1 Nhận hồ sơ | Công chức | 0,5 giờ')
  assert.equal(quoteSpan('Nhận hồ sơ | Công chức', lines).status, 'verbatim')
  assert.equal(quoteSpan('Nhận hồ sơ Công chức', lines).status, 'verbatim')
})

test('quoteSpan: a quote across two lines gives both line numbers', () => {
  const lines = mk('x', 'Nhận hồ sơ và', 'viết phiếu', 'y')
  assert.deepEqual(quoteSpan('hồ sơ và viết phiếu', lines), { status: 'verbatim', span: { from: 2, to: 3 } })
})

test('quoteSpan: words interleaved by a wrapped table cell are rebuilt', () => {
  const lines = mk('B1 Nhận hồ sơ, viết Phiếu tiếp nhận và | Công chức Bộ phận | 0,5 giờ làm', 'trả kết quả | Một cửa | việc')
  const r = quoteSpan('Nhận hồ sơ, viết Phiếu tiếp nhận và trả kết quả', lines)
  assert.deepEqual(r, { status: 'rebuilt', span: { from: 1, to: 2 } })
})

test('quoteSpan: different case is rebuilt, swapped words and far-apart words are missing', () => {
  const lines = mk('Nhận hồ sơ của công dân')
  assert.equal(quoteSpan('NHẬN HỒ SƠ', lines).status, 'rebuilt')
  assert.deepEqual(quoteSpan('sơ hồ nhận', lines), { status: 'missing', span: null })
  const far = mk(`alpha ${'x '.repeat(20)}beta`)
  assert.equal(quoteSpan('alpha beta', far).status, 'missing')
  const near = mk(`alpha ${'x '.repeat(12)}beta`)
  assert.equal(quoteSpan('alpha beta', near).status, 'rebuilt')
})

test('quoteSpan: empty or punctuation-only is missing', () => {
  const lines = mk('abc ... def')
  assert.deepEqual(quoteSpan('', lines), { status: 'missing', span: null })
  assert.deepEqual(quoteSpan(' ... ; ', lines), { status: 'missing', span: null })
  assert.deepEqual(quoteSpan(undefined, lines), { status: 'missing', span: null })
})

test('quoteSpan: first match from fromLine, else from the top', () => {
  const lines = mk('đóng dấu', 'giữa', 'đóng dấu', 'cuối')
  assert.equal(quoteSpan('đóng dấu', lines).span.from, 1)
  assert.equal(quoteSpan('đóng dấu', lines, 2).span.from, 3)
  assert.equal(quoteSpan('đóng dấu', lines, 4).span.from, 1)
  assert.equal(quoteSpan('ĐÓNG DẤU', lines, 2).span.from, 3)
})

test('stepCodes', () => {
  const codes = stepCodes(['Tiếp nhận hồ sơ', 'Tiếp nhận hồ sơ', 'Xác minh', '123', 'Đăng ký', 'SVC thử', 'x'.repeat(60)])
  assert.equal(codes[0], 'tiep-nhan-ho-so')
  assert.equal(codes[1], 'tiep-nhan-ho-so-2')
  assert.equal(codes[3], 'buoc')
  assert.equal(codes[4], 'dang-ky')
  assert.equal(new Set(codes).size, codes.length)
  for (const c of codes) {
    assert.match(c, STEP_CODE)
    assert.ok(!RESERVED_STEPS.includes(c), c)
    assert.ok(!c.startsWith(RESERVED_PREFIX), c)
    assert.ok(c.length <= 40)
  }
  assert.notEqual(codes[2], 'xac-minh')
})

test('stepCodes: a suffix keeps the code within 40 characters and unique', () => {
  const codes = stepCodes(['x'.repeat(60), 'x'.repeat(60), 'x'.repeat(60)])
  assert.equal(new Set(codes).size, 3)
  for (const c of codes) assert.ok(c.length <= 40 && STEP_CODE.test(c), c)
})

test('fieldIds', () => {
  assert.deepEqual(fieldIds(['Họ, chữ đệm, tên (Bên nữ)', 'Họ, chữ đệm, tên (Bên nam)']), ['hoChuDemTenBenNu', 'hoChuDemTenBenNam'])
  const [long] = fieldIds([`${'Nơi cư trú hiện tại của công dân '.repeat(2)}(Bên nữ)`])
  assert.ok(long.endsWith('BenNu') && long.length <= 31, long)
  assert.deepEqual(fieldIds(['Ghi chú'], ['ghiChu']), ['ghiChu2'])
  assert.deepEqual(fieldIds(['Ghi chú', 'Ghi chú']), ['ghiChu', 'ghiChu2'])
})

test('fieldIds: valid, never reserved, fallbacks', () => {
  const ids = fieldIds(['holder name', 'Initiator', 'a', '', '2024 năm', '!!!', 'Đ'.repeat(80)])
  for (const id of ids) {
    assert.match(id, /^[a-zA-Z][a-zA-Z0-9_]{1,30}$/)
    assert.ok(!RESERVED.includes(id), id)
  }
  assert.equal(ids[0], 'holderName2')
  assert.equal(ids[2], 'truong')
  assert.equal(ids[3], 'truong2')
  assert.equal(ids[4], 'truong2024Nam')
  assert.equal(new Set(ids).size, ids.length)
})

test('cleanText and hasExpression', () => {
  assert.deepEqual(cleanText('a\u0007b', 80), { text: 'ab', cut: false })
  assert.deepEqual(cleanText('  Tên   bước ', 80), { text: 'Tên bước', cut: false })
  const r = cleanText('x'.repeat(100), 80)
  assert.equal(r.text.length, 80)
  assert.equal(r.cut, true)
  assert.equal(hasExpression('Đặt tên ${process.exit()}'), true)
  assert.equal(hasExpression('Đặt #{x}'), true)
  assert.equal(hasExpression('$\u0001{x}'), true)
  assert.equal(hasExpression('$ {'), false)
})

const weird = ['', ' ', '123', 'đ', '\u0301\u0302', '😀😀', 'x'.repeat(200), 'svc', 'SVC thử', 'svc-svc-svc', 'issue', 'start', 'xac-minh', 'Xác minh', 'supplement', 'end-approved',
  'Ghi chú', 'Ghi chú', 'Ghi chú (' + 'b'.repeat(40) + ')', 'Ghi chú (' + 'b'.repeat(40) + ')', `${'a'.repeat(60)} (Bên nữ)`, '(Bên nữ)', '()', 'a', '9', 'holder name', 'result', 'Quá trình (2)', '$%^&*', 'a_b']

test('svc names never come back as svc- codes', () => {
  for (const names of [['svc', 'svc'], ['svc-svc-svc', 'svc'], ['svc', 'svc', 'svc']]) {
    const codes = stepCodes(names)
    assert.equal(new Set(codes).size, codes.length)
    for (const c of codes) assert.ok(STEP_CODE.test(c) && !c.startsWith(RESERVED_PREFIX), c)
  }
})

test('stepCodes and fieldIds: every output is valid, free, unique for odd input', () => {
  for (const names of [weird, [...weird].reverse(), [...weird, ...weird]]) {
    const codes = stepCodes(names)
    assert.equal(codes.length, names.length)
    assert.equal(new Set(codes).size, codes.length)
    for (const c of codes) assert.ok(STEP_CODE.test(c) && !RESERVED_STEPS.includes(c) && !c.startsWith(RESERVED_PREFIX), c)
    const ids = fieldIds(names)
    assert.equal(ids.length, names.length)
    assert.equal(new Set(ids).size, ids.length)
    for (const id of ids) assert.ok(FIELD_ID.test(id) && !RESERVED.includes(id), id)
  }
  assert.ok(fieldIds(['Ghi chú (' + 'b'.repeat(40) + ')'])[0].length <= 31)
})

test('cleanText removes invisible and invalid characters', () => {
  for (const [name, bad] of [['format', 'a\u200Bb\u202Ec\u00ADd\u2066e'], ['noncharacter', 'a\uFFFEb\uFFFFc'], ['lone surrogate', 'a\uD800b\uDC00c'], ['control', 'a\u0000b\u007Fc\u0085d']]) {
    const t = cleanText(bad, 80).text
    assert.match(t, /^[a-e]+$/, name)
  }
  assert.equal(cleanText('Nguyễn 😀 Văn', 80).text, 'Nguyễn 😀 Văn')
})

test('hasExpression sees through hidden characters', () => {
  assert.equal(hasExpression('$\u200B{x}'), true)
  assert.equal(hasExpression('#\u202E{x}'), true)
  assert.equal(hasExpression('$\uFFFF{x}'), true)
})
