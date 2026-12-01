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
import { bookCells, progress, firstOpen, afterDecision, allDecided, decisionBody, linkPath, bookMode, afterRemove } from './formBook.js'

const item = (key, label = key) => ({ key, kind: 'field', value: { id: key, label, type: 'text', required: false }, quote: 'q', flags: [] })
const items = [item('f1'), item('f2'), item('f3')]

test('rejected cells leave the citizen page and the count', () => {
  const d = { f2: { action: 'reject' } }
  const { original, citizen } = bookCells(items, d)
  assert.deepEqual(citizen.map((c) => c.id), ['f1', 'f3'])
  assert.equal(original[1].mark, null)
  assert.equal(original[0].mark, 'ai')
  assert.deepEqual(progress(items, d), { left: 2, total: 3, text: 'Còn 2/3' })
})

test('an edit gives its label and a kept mark; an accept is kept', () => {
  const d = { f1: { action: 'edit', value: { ...items[0].value, label: 'Mới' } }, f2: { action: 'accept' } }
  const { original } = bookCells(items, d)
  assert.equal(original[0].label, 'Mới')
  assert.equal(original[0].edited, true)
  assert.equal(original[0].mark, 'kept')
  assert.equal(original[1].mark, 'kept')
  assert.equal(original[1].edited, false)
})

test('the next cell wraps round to what is still open', () => {
  assert.equal(firstOpen(items, { f1: { action: 'accept' } }), 'f2')
  assert.equal(afterDecision(items, { f3: { action: 'accept' } }, 'f3'), 'f1')
  assert.equal(afterDecision(items, { f1: { action: 'accept' }, f2: { action: 'accept' }, f3: { action: 'accept' } }, 'f3'), null)
  assert.equal(allDecided([], {}), true)
  assert.equal(allDecided(items, {}), false)
})

test('the body of a decision drops was; no decision is null', () => {
  assert.deepEqual(decisionBody({ action: 'reject', was: { action: 'accept' } }), { action: 'reject' })
  assert.deepEqual(decisionBody(undefined), { action: null })
  assert.deepEqual(decisionBody({ action: 'edit', value: { a: 1 } }), { action: 'edit', value: { a: 1 } })
  assert.deepEqual(decisionBody({ action: 'accept', value: { a: 1 } }), { action: 'accept' })
})

test('the link runs from the right edge of a to the left edge of b', () => {
  const a = { left: 0, top: 0, width: 100, height: 20 }
  const b = { left: 300, top: 40, width: 100, height: 20 }
  assert.equal(linkPath(a, b, { left: 0, top: 0 }), 'M 100 10 C 200 10, 200 50, 300 50')
})

test('two pages unless the screen is narrow or the text big', () => {
  assert.equal(bookMode({ narrow: false, bigText: true }), 'one')
  assert.equal(bookMode({ narrow: true, bigText: false }), 'one')
  assert.equal(bookMode({ narrow: false, bigText: false }), 'two')
})

test('after a cell is removed the one that took its place is chosen, or the last, or none', () => {
  assert.equal(afterRemove(4, 1), 1)
  assert.equal(afterRemove(4, 3), 2)
  assert.equal(afterRemove(1, 0), null)
})
