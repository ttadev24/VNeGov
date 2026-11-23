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
// ============================================================================
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { canStart, guessLabel, jobLines, relabel, sketchArticles, withReview } from './sketchStart.js'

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
test('sketchArticles keeps articles in force, in the legislation order, at most three', () => {
  const c = [{ id: 'a', status: 'ok' }, { id: 'b', status: 'pending' }, { id: 'c', status: 'ok' }, { id: 'd', status: 'missing' }, { id: 'e', status: 'ok' }, { id: 'f', status: 'ok' }, { id: 'g', status: 'replaced' }, { id: 'h', status: 'expired' }]
  assert.deepEqual(sketchArticles(c, ['f', 'a', 'b', 'c', 'd', 'e', 'g', 'h']), ['f', 'a', 'c'])
  assert.deepEqual(sketchArticles(c, ['a'], 3), ['a'])
  assert.deepEqual(sketchArticles(c, ['x'], 3), []) // a citation the draft dropped is not used
})
test('jobLines lists the four jobs in order and treats a missing one as idle', () => {
  assert.deepEqual(jobLines({ 'quy-tac': { status: 'error', text: 'Hệ thống đang bận' } }).map((l) => [l.id, l.status]),
    [['thong-tin', 'idle'], ['to-khai', 'idle'], ['quy-trinh', 'idle'], ['quy-tac', 'error']])
})
test('canStart refuses a job that is running or waiting', () => {
  assert.equal(canStart({ 'to-khai': { status: 'busy' } }, 'to-khai'), false)
  assert.equal(canStart({ 'thong-tin': { status: 'wait' } }, 'thong-tin'), false)
  assert.equal(canStart({ 'to-khai': { status: 'error' } }, 'to-khai'), true)
})
test('withReview marks a filled step not seen yet, and warn wins', () => {
  const s = withReview({ 'thong-tin': 'done', 'giay-to': 'todo', 'quy-tac': 'warn' }, new Set(['thong-tin', 'giay-to', 'quy-tac']), new Set(['giay-to']))
  assert.deepEqual(s, { 'thong-tin': 'review', 'giay-to': 'todo', 'quy-tac': 'warn' })
})
