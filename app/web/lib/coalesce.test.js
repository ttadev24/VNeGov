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
import { coalesce } from './coalesce.js'

// A task whose runs end when the test says so; `calls` holds the parts each run was given.
function paced() {
  const calls = []
  const ends = []
  const task = (parts) => {
    calls.push(parts)
    return new Promise((resolve, reject) => ends.push({ resolve, reject }))
  }
  return { calls, task, end: (i, value) => ends[i].resolve(value), fail: (i, err) => ends[i].reject(err) }
}
const tick = () => new Promise((resolve) => setImmediate(resolve))

test('a call with nothing in flight runs at once with its parts', async () => {
  const { calls, task, end } = paced()
  const read = coalesce(task)
  const done = read(['thong-tin'])
  assert.deepEqual(calls, [['thong-tin']])
  end(0, 'a')
  assert.equal(await done, 'a')
})

test('the calls of a burst cost one run in flight and one after it, for the union of their parts', async () => {
  const { calls, task, end } = paced()
  const read = coalesce(task)
  const first = read(['thong-tin', 'giay-to'])
  const later = [read(['giay-to']), read([]), read(['thong-tin'])]
  assert.equal(calls.length, 1)
  assert.equal(read.queued(), true)
  end(0, 'a')
  assert.equal(await first, 'a')
  await tick()
  assert.deepEqual(calls, [['thong-tin', 'giay-to'], ['giay-to', 'thong-tin']])
  assert.equal(read.queued(), false)
  end(1, 'b')
  assert.deepEqual(await Promise.all(later), ['b', 'b', 'b'])
  // Once all is over, the next call runs at once again.
  read(['giay-to'])
  assert.equal(calls.length, 3)
})

test('a call with no parts still runs once more after the one in flight', async () => {
  const { calls, task, end } = paced()
  const read = coalesce(task)
  read()
  const again = read()
  end(0)
  await tick()
  assert.deepEqual(calls, [[], []])
  end(1, 'x')
  assert.equal(await again, 'x')
})

test('a failed run fails its own callers, and the run after it still goes', async () => {
  const { calls, task, end, fail } = paced()
  const read = coalesce(task)
  const first = read(['a'])
  const later = read(['b'])
  fail(0, new Error('lost'))
  await assert.rejects(first, /lost/)
  await tick()
  assert.deepEqual(calls, [['a'], ['b']])
  end(1, 'ok')
  assert.equal(await later, 'ok')
})

test('drop() gives up the run waiting after the one in flight, and its callers resolve with nothing', async () => {
  const { calls, task, end } = paced()
  const read = coalesce(task)
  read(['a'])
  const later = read(['b'])
  read.drop()
  assert.equal(read.queued(), false)
  assert.equal(await later, undefined)
  end(0)
  await tick()
  assert.equal(calls.length, 1)
})

test('busy() says a run is in flight or waits after it', async () => {
  const { task, end } = paced()
  const read = coalesce(task)
  assert.equal(read.busy(), false)
  read(['a'])
  assert.equal(read.busy(), true)
  read(['b'])
  end(0)
  await tick()
  // The run that waited is the one in flight now.
  assert.equal(read.busy(), true)
  end(1)
  await tick()
  assert.equal(read.busy(), false)
})
