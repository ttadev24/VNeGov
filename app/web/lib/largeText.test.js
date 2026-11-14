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
import { LARGE_KEY, LARGE_PATHS, bigTextPath, isLargePath, isLarge, setLarge, readLargeParam, withoutLargeParam } from './largeText.js'

const storage = (init = {}) => {
  const data = { ...init }
  return { getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = String(v) }, removeItem: (k) => { delete data[k] }, data }
}
const broken = { getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') }, removeItem() { throw new Error('blocked') } }

test('the flag is stored under one key, set to 1 or absent', () => {
  assert.equal(LARGE_KEY, 'vnegov.chu-lon')
  const s = storage()
  assert.equal(isLarge(s), false)
  setLarge(true, s)
  assert.equal(s.data[LARGE_KEY], '1')
  assert.equal(isLarge(s), true)
  setLarge(false, s)
  assert.equal(LARGE_KEY in s.data, false)
  assert.equal(isLarge(storage({ [LARGE_KEY]: '0' })), false)
})

test('blocked storage means off and never throws', () => {
  assert.equal(isLarge(broken), false)
  setLarge(true, broken)
  setLarge(false, broken)
  assert.equal(isLarge(undefined), false)
})

test('?chu-lon=1 turns on, =0 turns off, anything else is ignored', () => {
  assert.equal(readLargeParam('?chu-lon=1'), true)
  assert.equal(readLargeParam('?x=1&chu-lon=0'), false)
  for (const none of ['', '?', '?chu-lon=yes', '?chu-lon=', '?chu-lon=2', '?x=1']) assert.equal(readLargeParam(none), null, none)
})

test('old cao-tuoi param still turns it on', () => {
  assert.equal(readLargeParam('?cao-tuoi=1'), true)
  assert.equal(readLargeParam('?cao-tuoi=0'), false)
  assert.equal(readLargeParam('?cao-tuoi=yes'), null)
  assert.equal(readLargeParam('?cao-tuoi=1&chu-lon=0'), false) // the new name wins when both are there
})

test('both parameters are removed from the address, other parameters and the hash stay', () => {
  assert.equal(withoutLargeParam('/?a=1&chu-lon=1#top'), '/?a=1#top')
  assert.equal(withoutLargeParam('/?cao-tuoi=1'), '/')
  assert.equal(withoutLargeParam('/hoi-dap?cao-tuoi=0&b=2&chu-lon=1'), '/hoi-dap?b=2')
  assert.equal(withoutLargeParam('/hoi-dap#x'), '/hoi-dap#x')
  assert.equal(withoutLargeParam('http://localhost:8000/?chu-lon=1'), 'http://localhost:8000/')
})

test('the citizen pages, the open data pages and the law pages have the mode; the home page only carries the button', () => {
  assert.deepEqual(LARGE_PATHS, ['/hoi-dap', '/thu-tuc', '/doc-giay', '/phieu', '/theo-doi', '/nguon', '/do-thi'])
  for (const p of [...LARGE_PATHS, '/id/law/nd-123-2015', '/id/service/1.004873']) assert.equal(isLargePath(p), true, p)
  for (const p of ['/', '/thiet-ke', '/id', '/so/duyet']) assert.equal(isLargePath(p), false, p)
  for (const p of ['/', ...LARGE_PATHS, '/id/law/nd-123-2015']) assert.equal(bigTextPath(p), true, p)
  for (const p of ['/thiet-ke', '/so/duyet', '/id']) assert.equal(bigTextPath(p), false, p)
})
