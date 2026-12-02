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
import test from 'node:test'
import assert from 'node:assert/strict'
import { normalize, locate, placeCells, citizenCopy, safeDocHtml, SAMPLE_PERSON } from './sheet.js'

test('normalize joins NFC and collapses whitespace', () => {
  assert.equal(normalize('  Họ,\n chữ đệm   tên '), 'Họ, chữ đệm tên')
  assert.equal(normalize('Ngày'), 'Ngày')
})
test('locate finds a quote across chunks and line breaks', () => {
  const chunks = ['TỜ KHAI', 'Họ, chữ đệm,', 'tên người yêu cầu:', '......']
  assert.deepEqual(locate('chữ đệm, tên người', chunks), { from: { chunk: 1, offset: 4 }, to: { chunk: 2, offset: 8 } })
})
test('locate finds NFD text and returns null for missing or empty quotes', () => {
  assert.ok(locate('Ngày sinh', ['Ngày sinh:']))
  const nfd = 'Nơi cư trú'.normalize('NFD')
  const hit = locate('Nơi cư trú', [nfd + ':'])
  assert.deepEqual(hit, { from: { chunk: 0, offset: 0 }, to: { chunk: 0, offset: nfd.length - 1 } })
  assert.equal(locate('Nơi cư trú', ['Họ tên']), null)
  assert.equal(locate('   ', ['Họ tên']), null)
})
test('placeCells splits placed and missing cells', () => {
  const out = placeCells([{ id: 'a', quote: 'Họ tên' }, { id: 'b', quote: 'Không có' }, { id: 'c' }], ['Họ tên:'])
  assert.deepEqual(out.placed.map((p) => p.id), ['a'])
  assert.deepEqual(out.missing, ['b', 'c'])
})
test('citizenCopy fills the sample person by type and label', () => {
  const rows = citizenCopy([
    { id: 'n', label: 'Họ, chữ đệm, tên', type: 'text', required: true },
    { id: 'd', label: 'Ngày sinh', type: 'date', required: true },
    { id: 'r', label: 'Nơi cư trú', type: 'text', required: false },
    { id: 'c', label: 'Giới tính', type: 'choice', required: true },
    { id: 'x', label: 'Ghi chú', type: 'text', required: false },
  ])
  assert.deepEqual(rows.map((r) => r.value), [SAMPLE_PERSON.name, SAMPLE_PERSON.birthDate, SAMPLE_PERSON.residence, '', ''])
  assert.deepEqual(citizenCopy([]), [])
})
test('citizenCopy handles choice options, number, file and id number', () => {
  const rows = citizenCopy([
    { id: 'a', label: 'Giới tính', type: 'choice', required: true, options: ['Nam', 'Nữ'] },
    { id: 'b', label: 'Số lượng', type: 'number', required: true },
    { id: 'c', label: 'Bản sao', type: 'file', required: true },
    { id: 'd', label: 'Số căn cước', type: 'text', required: true },
  ])
  assert.deepEqual(rows.map((r) => r.value), ['Nam', '1', '(tệp đính kèm)', SAMPLE_PERSON.idNumber])
})
test('safeDocHtml drops scripts, handlers and unsafe links', () => {
  const out = safeDocHtml('<p onclick="x()">A</p><a href="javascript:alert(1)">b</a><a href="https://x.vn">c</a><script>bad()</script><a href="data:text/html,x">d</a>')
  assert.ok(!/onclick|javascript:|<script|bad\(\)|data:text/.test(out), out)
  assert.ok(out.includes('href="https://x.vn"'))
})
test('locate finds a word split across two chunks', () => {
  assert.deepEqual(locate('chữ đệm', ['Họ, ch', 'ữ đệm']), { from: { chunk: 0, offset: 4 }, to: { chunk: 1, offset: 4 } })
})
test('citizenCopy takes a given value over the sample person', () => {
  const rows = citizenCopy([{ id: 'n', label: 'Họ tên', type: 'text' }, { id: 'd', label: 'Ngày sinh', type: 'date' }], { values: { n: 'Lê An', d: '' } })
  assert.deepEqual(rows.map((r) => r.value), ['Lê An', ''])
})
