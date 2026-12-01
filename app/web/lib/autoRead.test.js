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
import { readMode, saveReadMode, shouldAutoRead } from './autoRead.js'

const storage = (init = {}) => {
  const data = { ...init }
  return { getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = String(v) }, data }
}

test('the mode is "when asked by voice" until the person chooses', () => {
  globalThis.localStorage = storage()
  assert.equal(readMode(), 'voice')
})

test('a saved choice comes back, and a value nobody offered does not', () => {
  globalThis.localStorage = storage()
  saveReadMode('always')
  assert.equal(readMode(), 'always')
  globalThis.localStorage = storage({ 'vnegov.readMode': 'sometimes' })
  assert.equal(readMode(), 'voice')
})

test('browser storage that throws changes nothing', () => {
  globalThis.localStorage = { getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') } }
  assert.equal(readMode(), 'voice')
  assert.doesNotThrow(() => saveReadMode('off'))
  delete globalThis.localStorage
  assert.equal(readMode(), 'voice')
  assert.doesNotThrow(() => saveReadMode('off'))
})

test('shouldAutoRead follows the mode and how the question was asked', () => {
  assert.equal(shouldAutoRead('voice', true), true)
  assert.equal(shouldAutoRead('voice', false), false)
  assert.equal(shouldAutoRead('always', false), true)
  assert.equal(shouldAutoRead('off', true), false)
})

test('the fallback is used until the person chooses, and a saved choice always beats it', () => {
  globalThis.localStorage = storage()
  assert.equal(readMode('always'), 'always')
  assert.equal(readMode(), 'voice')
  saveReadMode('off')
  assert.equal(readMode('always'), 'off', 'a person who chose "Không" keeps it')
  globalThis.localStorage = { getItem() { throw new Error('blocked') } }
  assert.equal(readMode('always'), 'always')
})
