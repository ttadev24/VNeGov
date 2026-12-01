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
import { readFolded, saveFolded } from './sessionFold.js'

const storage = (init = {}) => {
  const data = { ...init }
  return { getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = String(v) }, removeItem: (k) => { delete data[k] }, data }
}

test('the column is open until the person folds it', () => {
  globalThis.localStorage = storage()
  assert.equal(readFolded(), false)
})

test('a fold is kept under its key and an open column leaves no trace', () => {
  globalThis.localStorage = storage()
  saveFolded(true)
  assert.equal(globalThis.localStorage.data['vnegov.cotPhien'], 'gon')
  assert.equal(readFolded(), true)
  saveFolded(false)
  assert.equal('vnegov.cotPhien' in globalThis.localStorage.data, false)
  assert.equal(readFolded(), false)
})

test('a value nobody wrote leaves the column open', () => {
  globalThis.localStorage = storage({ 'vnegov.cotPhien': 'mo' })
  assert.equal(readFolded(), false)
})

test('browser storage that throws changes nothing', () => {
  globalThis.localStorage = { getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') }, removeItem() { throw new Error('blocked') } }
  assert.equal(readFolded(), false)
  assert.doesNotThrow(() => saveFolded(true))
  assert.doesNotThrow(() => saveFolded(false))
  delete globalThis.localStorage
  assert.equal(readFolded(), false)
  assert.doesNotThrow(() => saveFolded(true))
})
