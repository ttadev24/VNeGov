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
import { cardKeys, mayTakeFocus, settlePane } from './deskPane.js'

const cluster = (rows) => ({ id: rows[0], rows })
const open = (...ids) => new Set(ids)

test('the pane follows its picked question when the oldest one leaves and the cluster changes its id', () => {
  const pane = { picked: 'q2', members: ['q1', 'q2', 'q3'] }
  const next = settlePane(pane, [cluster(['q2', 'q3'])], open('q2', 'q3'), false)
  assert.deepEqual(next, { close: false, cluster: cluster(['q2', 'q3']), picked: 'q2', members: ['q2', 'q3'], left: false })
})

test('when the questions are no longer grouped the pane keeps the picked one, not the representative', () => {
  const pane = { picked: 'q2', members: ['q1', 'q2'] }
  const next = settlePane(pane, [cluster(['q1']), cluster(['q2'])], open('q1', 'q2'), false)
  assert.equal(next.cluster.id, 'q2')
  assert.equal(next.picked, 'q2')
})

test('a picked question that left the queue stays picked while text is unsaved, and the next one is shown otherwise', () => {
  const pane = { picked: 'q1', members: ['q1', 'q2'] }
  const clusters = [cluster(['q2'])]
  assert.deepEqual(settlePane(pane, clusters, open('q2'), true), { close: false, cluster: cluster(['q2']), picked: 'q1', members: ['q2'], left: true })
  assert.deepEqual(settlePane(pane, clusters, open('q2'), false), { close: false, cluster: cluster(['q2']), picked: 'q2', members: ['q2'], left: false })
})

test('the pane closes only when none of its questions is open and nothing is unsaved', () => {
  const pane = { picked: 'q1', members: ['q1', 'q2'] }
  assert.equal(settlePane(pane, [cluster(['q9'])], open('q9'), false).close, true)
  assert.deepEqual(settlePane(pane, [cluster(['q9'])], open('q9'), true), { close: false, cluster: null, picked: 'q1', members: ['q1', 'q2'], left: true })
})

test('questions still open but in no cluster read keep the pane, as when the clusters are an older read', () => {
  const pane = { picked: 'q2', members: ['q1', 'q2'] }
  assert.deepEqual(settlePane(pane, [], open('q1', 'q2'), false), { close: false, cluster: null, picked: 'q2', members: ['q1', 'q2'], left: false })
})

test('a card keeps its key when its oldest question leaves and the cluster changes its id', () => {
  const first = cardKeys([cluster(['q1', 'q2']), cluster(['q5'])])
  assert.deepEqual([...first.keys], [['q1', 'q1'], ['q5', 'q5']])
  const next = cardKeys([cluster(['q2', 'q3']), cluster(['q5'])], first.next)
  assert.deepEqual([...next.keys], [['q2', 'q1'], ['q5', 'q5']])
  assert.equal(next.next.get('q3'), 'q1', 'a question that joined takes the key of its card')
  assert.equal(next.next.has('q1'), false, 'a question that left is forgotten')
})

test('a new card takes its own id, and a split never gives two cards one key', () => {
  const { next } = cardKeys([cluster(['q1', 'q2', 'q3'])])
  const split = cardKeys([cluster(['q2', 'q3']), cluster(['q1']), cluster(['q9'])], next)
  const keys = [...split.keys.values()]
  assert.equal(keys[0], 'q1', 'the first card keeps the key')
  assert.equal(new Set(keys).size, 3)
  assert.equal(split.keys.get('q9'), 'q9')
})

test('a key stays the same when the same clusters are read again', () => {
  const once = cardKeys([cluster(['q1', 'q2']), cluster(['q3'])])
  const twice = cardKeys([cluster(['q1', 'q2']), cluster(['q3'])], once.next)
  assert.deepEqual([...twice.keys], [...once.keys])
})

test('the pane title takes the focus only from the slip or from nowhere', () => {
  const body = { name: 'body' }
  const inside = { name: 'textbox' }
  const slip = { contains: (el) => el === inside }
  assert.equal(mayTakeFocus(null, body, slip), true)
  assert.equal(mayTakeFocus(body, body, slip), true)
  assert.equal(mayTakeFocus(inside, body, slip), true)
  assert.equal(mayTakeFocus({ name: 'search' }, body, slip), false)
  assert.equal(mayTakeFocus({ name: 'search' }, body, null), false)
})
