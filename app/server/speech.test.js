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
import { readFileSync } from 'node:fs'
import { spokenText, splitSentences, spokenSentences } from './speech.js'

const cases = JSON.parse(readFileSync(new URL('../eval/speech-cases.json', import.meta.url), 'utf8'))

test('spokenText matches every golden case', () => {
  for (const { text, spoken } of cases) assert.equal(spokenText(text), spoken, text)
})

test('spokenText is idempotent', () => {
  for (const { text } of cases) assert.equal(spokenText(spokenText(text)), spokenText(text), text)
})

test('spokenText reads decomposed Vietnamese the same as composed', () => {
  const text = 'Căn cứ Nghị định 123/2015/NĐ-CP.'
  assert.equal(spokenText(text.normalize('NFD')), spokenText(text))
})

const pieces = (text) => splitSentences(text).map(({ start, end }) => text.slice(start, end))

test('splits at full stops and keeps offsets', () => {
  const text = 'Bạn đang hỏi về Phường Sài Gòn. Lệ phí là 50.000 đồng.'
  assert.deepEqual(pieces(text), ['Bạn đang hỏi về Phường Sài Gòn.', 'Lệ phí là 50.000 đồng.'])
})

test('keeps offsets for decomposed Vietnamese', () => {
  const text = 'Bạn đang hỏi về Phường Sài Gòn. Lệ phí là 50.000 đồng.'.normalize('NFD')
  assert.deepEqual(pieces(text), ['Bạn đang hỏi về Phường Sài Gòn.'.normalize('NFD'), 'Lệ phí là 50.000 đồng.'.normalize('NFD')])
})

test('splits a long first sentence at a comma', () => {
  const text = `${'a'.repeat(57)}, ${'b'.repeat(60)}.`
  assert.deepEqual(pieces(text), [`${'a'.repeat(57)},`, `${'b'.repeat(60)}.`])
  assert.equal(splitSentences(text)[0].end, 58)
})

test('leaves a short first sentence whole, and does not split at a comma inside a number', () => {
  assert.deepEqual(pieces('Lệ phí là 1,5 triệu, miễn cho hộ nghèo.'), ['Lệ phí là 1,5 triệu, miễn cho hộ nghèo.'])
})

test('caps a sentence at 256 characters', () => {
  const text = `${Array.from({ length: 40 }, (_, i) => `mục số ${i}`).join(', ')}.`
  const got = pieces(text)
  assert.ok(got.length > 1)
  for (const p of got) assert.ok(p.length <= 256, p.length)
  assert.equal(got.join(' ').replace(/\s+/g, ' '), text)
})

test('caps at 10 sentences and never reads past the tenth', () => {
  const text = Array.from({ length: 15 }, (_, i) => `Câu thứ ${i + 1} có nội dung dài khoảng sáu mươi ký tự cho đủ.`).join(' ')
  const got = pieces(text)
  assert.equal(got.length, 10)
  assert.ok(got.every((p) => p.length <= 256))
  assert.ok(!got.join(' ').includes('Câu thứ 15'))
})

test('ignores bracketed markers when splitting', () => {
  assert.deepEqual(pieces('Cần tờ khai [1]. Nộp tại phường [2].'), ['Cần tờ khai [1].', 'Nộp tại phường [2].'])
})

test('does not split after TP. and drops pieces without words', () => {
  assert.deepEqual(pieces('Nộp tại TP. Hồ Chí Minh. ... !'), ['Nộp tại TP. Hồ Chí Minh.'])
  assert.deepEqual(splitSentences('  \n '), [])
})

test('splits at line breaks', () => {
  assert.deepEqual(pieces('Một\nHai'), ['Một', 'Hai'])
})

test('a piece whose spelled-out words are long is cut again, so the speech service can take every piece', () => {
  const text = `${Array.from({ length: 17 }, () => '1/2020/NQ-HĐND').join(' ')}.` // 255 characters, 800 once spelled out
  const got = spokenSentences(text)
  assert.ok(got.length > 1)
  let at = 0
  for (const { start, end, spoken } of got) {
    assert.ok(spoken.length <= 380, spoken.length)
    assert.ok(start >= at && end > start && end <= text.length)
    at = end
  }
})
