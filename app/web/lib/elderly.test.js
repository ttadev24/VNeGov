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
import { ELDERLY_KEY, ELDERLY_PATHS, bigTextPath, isElderlyPath, isElderly, setElderly, readElderlyParam, withoutElderlyParam } from './elderly.js'

const storage = (init = {}) => {
  const data = { ...init }
  return { getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = String(v) }, removeItem: (k) => { delete data[k] }, data }
}
const broken = { getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') }, removeItem() { throw new Error('blocked') } }

test('the flag is the key the 3D character reads, set to 1 or absent', () => {
  assert.equal(ELDERLY_KEY, 'vnegov.elderly')
  const s = storage()
  assert.equal(isElderly(s), false)
  setElderly(true, s)
  assert.equal(s.data[ELDERLY_KEY], '1')
  assert.equal(isElderly(s), true)
  setElderly(false, s)
  assert.equal(ELDERLY_KEY in s.data, false)
  assert.equal(isElderly(storage({ [ELDERLY_KEY]: '0' })), false)
})

test('blocked storage means off and never throws', () => {
  assert.equal(isElderly(broken), false)
  setElderly(true, broken)
  setElderly(false, broken)
  assert.equal(isElderly(undefined), false)
})

test('?cao-tuoi=1 turns on, =0 turns off, anything else is ignored', () => {
  assert.equal(readElderlyParam('?cao-tuoi=1'), true)
  assert.equal(readElderlyParam('?x=1&cao-tuoi=0'), false)
  for (const none of ['', '?', '?cao-tuoi=yes', '?cao-tuoi=', '?cao-tuoi=2', '?x=1']) assert.equal(readElderlyParam(none), null, none)
})

test('the parameter is removed from the address, other parameters and the hash stay', () => {
  assert.equal(withoutElderlyParam('/?a=1&cao-tuoi=1#top'), '/?a=1#top')
  assert.equal(withoutElderlyParam('/?cao-tuoi=1'), '/')
  assert.equal(withoutElderlyParam('/thu-tuc?cao-tuoi=0&b=2'), '/thu-tuc?b=2')
  assert.equal(withoutElderlyParam('/ho-so#x'), '/ho-so#x')
  assert.equal(withoutElderlyParam('http://localhost:8000/?cao-tuoi=1'), 'http://localhost:8000/')
})

test('only the three citizen pages are older-user pages', () => {
  assert.deepEqual(ELDERLY_PATHS, ['/hoi-dap', '/thu-tuc', '/ho-so'])
  for (const p of ELDERLY_PATHS) assert.equal(isElderlyPath(p), true, p)
  for (const p of ['/', '/can-bo', '/thiet-ke', '/kho', '/do-thi', '/v', '/id']) assert.equal(isElderlyPath(p), false, p)
  for (const p of ['/', ...ELDERLY_PATHS]) assert.equal(bigTextPath(p), true, p)
  for (const p of ['/can-bo', '/thiet-ke', '/kho', '/v']) assert.equal(bigTextPath(p), false, p)
})
