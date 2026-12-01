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
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { chooseDay, guarded, restoreDay, startCall, subscribeDay, viewedDay } from './viewDay.js'

const NOW = new Date('2026-11-10T05:00:00Z') // 10/11/2026 in Vietnam
const memory = (initial = null) => {
  const kept = new Map(initial ? [['vnegov.asOf', initial]] : [])
  return { kept, getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) }
}
const blocked = { getItem() { throw new DOMException('blocked', 'SecurityError') }, setItem() { throw new DOMException('blocked', 'SecurityError') }, removeItem() { throw new DOMException('blocked', 'SecurityError') } }

beforeEach(() => chooseDay(null, memory(), NOW))

test('choosing a day keeps it in the store and the storage, and choosing today clears both', () => {
  const storage = memory()
  chooseDay('2027-03-01', storage, NOW)
  assert.equal(viewedDay(), '2027-03-01')
  assert.equal(storage.kept.get('vnegov.asOf'), '2027-03-01')
  chooseDay('2026-11-10', storage, NOW)
  assert.equal(viewedDay(), null)
  assert.equal(storage.kept.has('vnegov.asOf'), false)
})

test('a day the server would refuse is never taken, and the day before stays', () => {
  const storage = memory()
  chooseDay('2027-03-01', storage, NOW)
  for (const bad of ['2027-02-30', '2041-01-01', 'abc', '']) {
    chooseDay(bad, storage, NOW)
    assert.equal(viewedDay(), '2027-03-01', bad)
    assert.equal(storage.kept.get('vnegov.asOf'), '2027-03-01', bad)
  }
})

test('restoreDay reads the stored day, and ignores a stored value that is not a valid day', () => {
  restoreDay(memory('2027-03-01'), NOW)
  assert.equal(viewedDay(), '2027-03-01')
  restoreDay(memory('2027-02-30'), NOW)
  assert.equal(viewedDay(), null)
  restoreDay(memory('2027-03-01'), NOW)
  restoreDay(memory(), NOW)
  assert.equal(viewedDay(), null)
})

test('with blocked storage the day still works for the visit', () => {
  restoreDay(blocked, NOW)
  assert.equal(viewedDay(), null)
  chooseDay('2027-03-01', blocked, NOW)
  assert.equal(viewedDay(), '2027-03-01')
  restoreDay(null, NOW)
  assert.equal(viewedDay(), null)
})

test('listeners hear a real change once, and no change when the day stays the same', () => {
  let heard = 0
  const stop = subscribeDay(() => { heard++ })
  chooseDay('2027-03-01', memory(), NOW)
  chooseDay('2027-03-01', memory(), NOW)
  chooseDay('2026-11-10', memory(), NOW)
  chooseDay(null, memory(), NOW)
  stop()
  chooseDay('2027-03-01', memory(), NOW)
  assert.equal(heard, 2)
})

test('startCall carries the day for a dated call and the call is cut when the day changes', async () => {
  chooseDay('2027-03-01', memory(), NOW)
  const call = startCall('/designer/articles', {})
  assert.equal(call.path, '/designer/articles?asOf=2027-03-01')
  assert.equal(call.options.signal.aborted, false)
  chooseDay('2027-04-01', memory(), NOW)
  assert.equal(call.options.signal.aborted, true)
  assert.equal(call.cut(), true)
})

test('a call that does not depend on the day is not cut by a change', () => {
  const other = startCall('/designer/services', {})
  chooseDay('2027-03-01', memory(), NOW)
  assert.equal(other.cut(), false)
  assert.equal(other.options.signal, undefined)
})

test('a call made while the day is today is cut when the person picks another day, and carries no day', () => {
  const question = startCall('/ask', { method: 'POST', body: { question: 'q' } })
  assert.deepEqual(question.options.body, { question: 'q' })
  chooseDay('2027-03-01', memory(), NOW)
  assert.equal(question.cut(), true)
  assert.equal(question.options.signal.aborted, true)
})

test('the caller signal still stops a dated call, and a stop that was already made is kept', () => {
  chooseDay('2027-03-01', memory(), NOW)
  const mine = new AbortController()
  const call = startCall('/designer/articles', { signal: mine.signal })
  mine.abort()
  assert.equal(call.options.signal.aborted, true)
  assert.equal(call.cut(), false, 'stopped by the caller, not by the day')
  const stopped = new AbortController()
  stopped.abort(new Error('gone'))
  assert.equal(startCall('/designer/articles', { signal: stopped.signal }).options.signal.aborted, true)
})

test('guarded gives the answer of a call the day did not cut', async () => {
  chooseDay('2027-03-01', memory(), NOW)
  const call = startCall('/designer/articles', {})
  assert.equal(await guarded(call, async () => 'answer'), 'answer')
})

test('guarded throws a superseded error when the day changes while the call is on its way, and never gives the late answer', async () => {
  chooseDay('2027-03-01', memory(), NOW)
  const call = startCall('/designer/articles', {})
  let finish
  const late = guarded(call, () => new Promise((resolve) => { finish = resolve }))
  chooseDay('2027-04-01', memory(), NOW)
  finish('answer for the old day')
  await assert.rejects(late, (e) => e.superseded === true && /đổi ngày/.test(e.message))
})

test('guarded throws superseded even when fetch fails with an ordinary abort error', async () => {
  chooseDay('2027-03-01', memory(), NOW)
  const call = startCall('/designer/articles', {})
  const late = guarded(call, async () => { chooseDay(null, memory(), NOW); throw new DOMException('aborted', 'AbortError') })
  await assert.rejects(late, (e) => e.superseded === true)
})

test('guarded passes any other error through unchanged', async () => {
  chooseDay('2027-03-01', memory(), NOW)
  const call = startCall('/designer/articles', {})
  const failure = Object.assign(new Error('Lỗi 500'), { status: 500 })
  await assert.rejects(guarded(call, async () => { throw failure }), (e) => e === failure && e.superseded === undefined)
})
