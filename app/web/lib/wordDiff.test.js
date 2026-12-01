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
import { wordDiff } from './wordDiff.js'

test('equal texts are one unchanged run', () => {
  assert.deepEqual(wordDiff('Nộp trong 60 ngày.', 'Nộp  trong\n60 ngày.'), [{ op: 'same', text: 'Nộp trong 60 ngày.' }])
})

test('a changed word shows as removed then added, in place', () => {
  assert.deepEqual(wordDiff('Nộp trong 60 ngày.', 'Nộp trong 30 ngày làm việc.'), [
    { op: 'same', text: 'Nộp trong' },
    { op: 'del', text: '60 ngày.' },
    { op: 'add', text: '30 ngày làm việc.' },
  ])
})

test('words added at the start and removed at the end', () => {
  assert.deepEqual(wordDiff('Đăng ký khai sinh tại phường', 'Bạn đăng ký khai sinh'), [
    { op: 'del', text: 'Đăng' },
    { op: 'add', text: 'Bạn đăng' },
    { op: 'same', text: 'ký khai sinh' },
    { op: 'del', text: 'tại phường' },
  ])
})

test('an empty side is all added or all removed', () => {
  assert.deepEqual(wordDiff('', 'Câu tự viết'), [{ op: 'add', text: 'Câu tự viết' }])
  assert.deepEqual(wordDiff('Nháp AI', '   '), [{ op: 'del', text: 'Nháp AI' }])
  assert.deepEqual(wordDiff(null, undefined), [])
})

test('the unchanged words are kept in order across several edits', () => {
  const runs = wordDiff('a b c d e f', 'a x c d y f')
  assert.deepEqual(runs.filter((r) => r.op !== 'add').map((r) => r.text).join(' '), 'a b c d e f')
  assert.deepEqual(runs.filter((r) => r.op !== 'del').map((r) => r.text).join(' '), 'a x c d y f')
})
