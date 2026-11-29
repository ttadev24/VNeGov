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
import test from 'node:test'
import assert from 'node:assert/strict'
import { appliedList, listCells, progress, firstOpen, afterDecision, allDecided, editedValue, listApplyBody } from './suggestionList.js'

const paper = (key, name) => ({ key, kind: 'paper', value: { name, required: true }, quote: 'q', flags: [] })
const items = [paper('p1', 'Căn cước'), paper('p2', 'Ảnh'), paper('p3', 'Đơn')]

test('a dropped item stays in the list without a mark, an edited one shows its new value', () => {
  const d = { p1: { action: 'keep' }, p2: { action: 'reject' }, p3: { action: 'edit', value: { name: 'Đơn đề nghị', required: false } } }
  const cells = listCells(items, d)
  assert.deepEqual(cells.map((c) => c.mark), ['kept', null, 'kept'])
  assert.equal(cells[2].value.name, 'Đơn đề nghị')
  assert.equal(cells[2].edited, true)
  assert.equal(listCells(items, {})[0].mark, 'ai')
})

test('progress and the next open item count papers like form cells', () => {
  const d = { p1: { action: 'keep' } }
  assert.equal(progress(items, d).text, 'Còn 2/3')
  assert.equal(firstOpen(items, d), 'p2')
  assert.equal(afterDecision(items, { ...d, p2: { action: 'reject' } }, 'p2'), 'p3')
  assert.equal(allDecided(items, { p1: {}, p2: {}, p3: {} }), true)
})

test('the apply body carries each decision and the context, and refuses an undecided item', () => {
  const d = { p1: { action: 'accept' }, p2: { action: 'reject' }, p3: { action: 'edit', value: { name: 'Đơn', required: false } } }
  assert.deepEqual(listApplyBody({ items, decisions: d, context: { documentsRequired: [] } }), {
    items: [{ key: 'p1', action: 'accept' }, { key: 'p2', action: 'reject' }, { key: 'p3', action: 'edit', value: { name: 'Đơn', required: false } }],
    context: { documentsRequired: [] },
  })
  assert.throws(() => listApplyBody({ items, decisions: {}, context: {} }), /no decision/)
})

test('an emptied field is sent as an empty string, a field that was never there stays out', () => {
  const fields = [{ key: 'title' }, { key: 'note' }]
  assert.deepEqual(editedValue({ title: 'A', note: 'x' }, fields, { title: ' B ', note: '  ' }), { title: 'B', note: '' })
  assert.deepEqual(editedValue({ title: 'A' }, fields, { title: 'A', note: '' }), { title: 'A' })
  assert.deepEqual(editedValue({ title: 'A' }, fields, { title: 'A', note: 'n' }), { title: 'A', note: 'n' })
})

const pap = (name) => ({ name, required: true })
test('appliedList counts only the papers added', () => {
  const sent = { documentsRequired: [pap('A')] }
  const result = { documentsRequired: [pap('A'), pap('B'), pap('C')] }
  const r = appliedList({ kind: 'papers', current: sent.documentsRequired, sent, result })
  assert.deepEqual(r, { list: result.documentsRequired, count: 2, changed: false })
})

test('appliedList adds the new papers to a stack edited meanwhile, once each', () => {
  const sent = { documentsRequired: [pap('A')] }
  const result = { documentsRequired: [pap('A'), pap('Đơn'), pap('X')] }
  const current = [pap('A edited'), pap('don'.replace('don', 'đơn'))]
  const r = appliedList({ kind: 'papers', current, sent, result })
  assert.deepEqual(r.list.map((p) => p.name), ['A edited', 'đơn', 'X'])
  assert.equal(r.changed, true)
  assert.equal(r.count, 2)
})

test('appliedList keeps citizen steps edited meanwhile', () => {
  const sent = { steps: [{ text: 'a' }] }
  const result = { steps: [{ text: 'b' }, { text: 'c' }] }
  assert.deepEqual(appliedList({ kind: 'steps', current: sent.steps, sent, result }), { list: result.steps, count: 2, changed: false })
  const edited = [{ text: 'mine' }]
  assert.deepEqual(appliedList({ kind: 'steps', current: edited, sent, result }), { list: edited, count: 0, changed: true })
})
