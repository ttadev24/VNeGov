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
import { addFiles, guessLabel, relabel, movedSentence } from './docLabels.js'

const fake = (name, size = 1000, type = '') => ({ name, size, type })
const MB = 1024 * 1024

test('guessLabel reads the file name without accents or case', () => {
  assert.equal(guessLabel('To-khai mau.docx'), 'to-khai')
  assert.equal(guessLabel('Mẫu đơn.pdf'), 'to-khai')
  assert.equal(guessLabel('QT-cap-ban-sao.docx'), 'quy-trinh')
  assert.equal(guessLabel('Quy trình nội bộ.pdf'), 'quy-trinh')
  assert.equal(guessLabel('QD-1234-UBND.pdf'), 'quyet-dinh')
})
test('relabel keeps one form and moves the older one back to its guess', () => {
  const files = [{ name: 'to-khai-a.docx', label: 'to-khai' }, { name: 'b.pdf', label: 'quyet-dinh' }]
  const r = relabel(files, 1, 'to-khai')
  assert.deepEqual(r.files.map((f) => f.label), ['quyet-dinh', 'to-khai']) // 'to-khai-a' guesses to-khai, so it falls to quyet-dinh, never stays a second form
  assert.equal(r.moved, 'to-khai-a.docx')
  assert.equal(relabel(files, 1, 'quy-trinh').moved, null)
})
test('relabel sends a displaced form back to its own guess when that is not to-khai', () => {
  const files = [{ name: 'quy-trinh-a.docx', label: 'to-khai' }, { name: 'b.pdf', label: 'quyet-dinh' }]
  const r = relabel(files, 1, 'to-khai')
  assert.deepEqual(r.files.map((f) => f.label), ['quy-trinh', 'to-khai'])
  assert.equal(r.moved, 'quy-trinh-a.docx')
})
test('addFiles keeps each file with its name and guessed label', () => {
  const form = fake('mau-don.docx')
  const pdf = fake('QD-1.bin', 10 * MB, 'application/pdf')
  const held = []
  const r = addFiles(held, [form, pdf])
  assert.deepEqual(r.files, [{ file: form, name: 'mau-don.docx', label: 'to-khai' }, { file: pdf, name: 'QD-1.bin', label: 'quyet-dinh' }])
  assert.deepEqual(r.refused, [])
  assert.deepEqual(held, [])
})
test('addFiles refuses a sixth file, a .txt and an 11 MB file with one sentence each', () => {
  const four = addFiles([], [1, 2, 3, 4].map((n) => fake(`${n}.pdf`))).files
  const r = addFiles(four, [fake('ghi-chu.txt', 10, 'text/plain'), fake('lon.pdf', 11 * MB), fake('5.pdf'), fake('6.pdf'), fake('7.pdf')])
  assert.deepEqual(r.files.map((f) => f.name), ['1.pdf', '2.pdf', '3.pdf', '4.pdf', '5.pdf'])
  assert.deepEqual(r.refused, ['Chỉ nhận tệp PDF hoặc Word (.docx).', 'Tệp lớn hơn 10 MB. Hãy nén hoặc tách tài liệu.', 'Tối đa 5 tệp.'])
})
test('addFiles still names a bad file picked after the limit was reached', () => {
  const five = addFiles([], [1, 2, 3, 4, 5].map((n) => fake(`${n}.pdf`))).files
  assert.deepEqual(addFiles(five, [fake('6.pdf'), fake('ghi-chu.txt')]).refused, ['Chỉ nhận tệp PDF hoặc Word (.docx).', 'Tối đa 5 tệp.'])
})
test('addFiles names the file that stopped being the form, also within one pick', () => {
  assert.deepEqual(addFiles([], [fake('to-khai-a.docx'), fake('to-khai-b.docx')]).moved, ['to-khai-a.docx'])
  assert.deepEqual(addFiles([], [fake('to-khai-a.docx')]).moved, [])
  assert.equal(movedSentence('to-khai-a.docx'), '«to-khai-a.docx» không còn là «Mẫu tờ khai»: chỉ một tệp là mẫu tờ khai.')
})
test('a second to-khai falls back to its guess', () => {
  const held = [{ file: fake('quy-trinh-a.docx'), name: 'quy-trinh-a.docx', label: 'to-khai' }]
  const r = addFiles(held, [fake('mau-don.docx')])
  assert.deepEqual(r.files.map((f) => f.label), ['quy-trinh', 'to-khai'])
  // Two forms by name in one pick: the earlier one cannot fall back to 'to-khai' again.
  assert.deepEqual(addFiles([], [fake('to-khai-a.docx'), fake('to-khai-b.docx')]).files.map((f) => f.label), ['quyet-dinh', 'to-khai'])
})
