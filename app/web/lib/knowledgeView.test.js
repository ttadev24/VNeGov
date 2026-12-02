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
import { VIEW_KEY, readView, startView, writeView } from './knowledgeView.js'

const memory = (start = {}) => {
  const data = { ...start }
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v } }
}
const blocked = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } }

test('with nothing remembered a wide window opens the map and a narrow one the list', () => {
  assert.equal(startView({ stored: null, narrow: false }), 'map')
  assert.equal(startView({ stored: null, narrow: true }), 'list')
})

test('the remembered view wins over the width of the window', () => {
  assert.equal(startView({ stored: 'map', narrow: true }), 'map')
  assert.equal(startView({ stored: 'list', narrow: false }), 'list')
})

test('a link that names a status opens the list, whatever is remembered', () => {
  assert.equal(startView({ status: 'gan-co', stored: 'map', narrow: false }), 'list')
  assert.equal(startView({ status: 'khong-co', stored: null, narrow: false }), 'list')
})

test('the choice is kept on the device under its own key, and anything else kept there is ignored', () => {
  const storage = memory()
  assert.equal(writeView(storage, 'list'), true)
  assert.deepEqual(storage.data, { 'vnegov.knowledgeView': 'list' })
  assert.equal(readView(storage), 'list')
  assert.equal(readView(memory({ [VIEW_KEY]: 'grid' })), null)
})

test('a device that blocks its storage keeps working', () => {
  for (const storage of [blocked, null, undefined]) {
    assert.equal(readView(storage), null)
    assert.equal(writeView(storage, 'map'), false)
  }
})
