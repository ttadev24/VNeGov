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
import { forgetCodes, recentCodes, rememberCode, RECENT_KEY } from './recentCodes.js'

// An in-memory stand-in for localStorage.
function memory() {
  const data = new Map()
  return { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k), raw: data }
}
const broken = { getItem() { throw new Error('denied') }, setItem() { throw new Error('denied') }, removeItem() { throw new Error('denied') } }
const day = (n) => `2026-11-${String(n).padStart(2, '0')}T08:00:00.000Z`

test('the codes are kept under vnegov.hoi-ma', () => {
  assert.equal(RECENT_KEY, 'vnegov.hoi-ma')
  const s = memory()
  rememberCode('HD-AAAA-BBBB', day(1), s)
  assert.ok(s.raw.has('vnegov.hoi-ma'))
})

test('recentCodes keeps the 5 newest codes, newest first', () => {
  const s = memory()
  for (let n = 1; n <= 7; n++) rememberCode(`HD-AAAA-000${n}`, day(n), s)
  assert.deepEqual(recentCodes(s), [7, 6, 5, 4, 3].map((n) => ({ code: `HD-AAAA-000${n}`, at: day(n) })))
})

test('a code remembered again moves to the front and is not listed twice', () => {
  const s = memory()
  rememberCode('HD-AAAA-0001', day(1), s)
  rememberCode('HD-AAAA-0002', day(2), s)
  rememberCode('HD-AAAA-0001', day(1), s)
  assert.deepEqual(recentCodes(s), [{ code: 'HD-AAAA-0001', at: day(1) }, { code: 'HD-AAAA-0002', at: day(2) }])
})

test('only the code and the day are stored, nothing else', () => {
  const s = memory()
  rememberCode('HD-AAAA-0001', day(1), s)
  assert.deepEqual(JSON.parse(s.raw.get(RECENT_KEY)), [{ code: 'HD-AAAA-0001', at: day(1) }])
  // A stored list with more in it reads back as codes and days only.
  s.setItem(RECENT_KEY, JSON.stringify([{ code: 'HD-AAAA-0002', at: day(2), question: 'Tôi tên là…' }, { at: day(3) }, 'HD-X', null]))
  assert.deepEqual(recentCodes(s), [{ code: 'HD-AAAA-0002', at: day(2) }])
  rememberCode('HD-AAAA-0003', day(3), s)
  assert.doesNotMatch(s.raw.get(RECENT_KEY), /question|Tôi tên/)
})

test('a missing or unreadable date becomes the time it was remembered', () => {
  const s = memory()
  const before = Date.now()
  rememberCode('HD-AAAA-0001', 'not a date', s)
  const [{ at }] = recentCodes(s)
  assert.ok(Date.parse(at) >= before)
})

test('an empty or non-text code is not remembered', () => {
  const s = memory()
  rememberCode('', day(1), s)
  rememberCode('   ', day(1), s)
  rememberCode(undefined, day(1), s)
  assert.deepEqual(recentCodes(s), [])
})

test('a broken, missing or garbled storage gives an empty list and never throws', () => {
  assert.deepEqual(recentCodes(broken), [])
  assert.doesNotThrow(() => rememberCode('HD-AAAA-0001', day(1), broken))
  assert.doesNotThrow(() => forgetCodes(broken))
  assert.deepEqual(recentCodes(undefined), [])
  assert.doesNotThrow(() => rememberCode('HD-AAAA-0001', day(1), undefined))
  const s = memory()
  s.setItem(RECENT_KEY, '{not json')
  assert.deepEqual(recentCodes(s), [])
  s.setItem(RECENT_KEY, JSON.stringify({ code: 'HD-AAAA-0001' }))
  assert.deepEqual(recentCodes(s), [])
})

test('forgetCodes clears the list from this device', () => {
  const s = memory()
  rememberCode('HD-AAAA-0001', day(1), s)
  forgetCodes(s)
  assert.deepEqual(recentCodes(s), [])
})
