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
import { mock, test } from 'node:test'
import assert from 'node:assert/strict'
import { followRun, isRefusal, splitFrames, troubleOf } from './agentEvents.js'
import { REVISE_25_11, RUN_25_11, ev } from './agentFixtures.js'

const frameOf = (event) => ({ id: String(event.seq), event: event.type, data: JSON.stringify(event) })
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i)

// Each open plays the next script: the events it sends, then the error it ends with, if any. The last script repeats.
function server(...scripts) {
  const calls = []
  const open = async (after, onFrame) => {
    const { events = [], error } = scripts[Math.min(calls.length, scripts.length - 1)]
    calls.push(after)
    events.forEach((event) => onFrame(frameOf(event)))
    if (error) throw error
  }
  return { open, calls }
}

async function followed(options) {
  const seen = []
  const result = await followRun({ delays: [1, 1], onEvent: (event) => seen.push(event.seq), ...options })
  return { result, seen }
}

const offline = () => new TypeError('network')
const refused = (status) => Object.assign(new Error('no'), { status })

test('the fixtures hold every seq of the two passes', () => {
  assert.deepEqual(RUN_25_11.map((e) => e.seq), range(1, 46))
  assert.deepEqual(REVISE_25_11.map((e) => e.seq), range(47, 62))
})

test('splitFrames parses id, event and data and keeps an unfinished frame', () => {
  const { frames, rest } = splitFrames('id: 1\nevent: say\ndata: {"seq":1}\n\n: ping\n\nid: 2\ndata: {"se')
  assert.deepEqual(frames, [{ id: '1', event: 'say', data: '{"seq":1}' }])
  assert.equal(rest, 'id: 2\ndata: {"se')
})

test('splitFrames joins several data lines and skips a ping inside a frame', () => {
  assert.deepEqual(splitFrames('data: a\n: ping\ndata: b\n\n').frames, [{ id: null, event: null, data: 'a\nb' }])
})

test('followRun replays then stops on run.done', async () => {
  const { open, calls } = server({ events: RUN_25_11 })
  const { result, seen } = await followed({ open })
  assert.deepEqual(seen, range(1, 46))
  assert.deepEqual(result, { last: 46, end: 'run.done' })
  assert.deepEqual(calls, [0])
})

test('a stream that drops reopens after the last seq without duplicates', async () => {
  const { open, calls } = server({ events: RUN_25_11.slice(0, 10), error: offline() }, { events: RUN_25_11.slice(8) })
  const { result, seen } = await followed({ open })
  assert.deepEqual(seen, range(1, 46))
  assert.deepEqual(result, { last: 46, end: 'run.done' })
  assert.deepEqual(calls, [0, 10])
})

test('a close that is not quiet reopens, and any new event restarts the count', async () => {
  const { open, calls } = server(
    { events: RUN_25_11.slice(0, 3) }, {}, { error: offline() },
    { events: RUN_25_11.slice(3, 5), error: offline() }, {}, { events: RUN_25_11.slice(5) },
  )
  const { result } = await followed({ open })
  assert.deepEqual(result, { last: 46, end: 'run.done' })
  assert.deepEqual(calls, [0, 3, 3, 3, 5, 5])
})

test('lost after the last delay', async () => {
  const { open, calls } = server({ error: offline() })
  await assert.rejects(followed({ open }), (e) => e.code === 'lost' && e.cause.message === 'network')
  assert.equal(calls.length, 3)
})

test('closes that bring nothing new and are not quiet end as lost too', async () => {
  const { open, calls } = server({})
  await assert.rejects(followed({ open, after: 3, lastType: 'step.start' }), (e) => e.code === 'lost')
  assert.deepEqual(calls, [3, 3, 3])
})

test('a refusal is thrown at once, but a 429 is tried again', async () => {
  const gone = server({ error: refused(404) })
  await assert.rejects(followed({ open: gone.open }), (e) => e.status === 404)
  assert.equal(gone.calls.length, 1)
  const busy = server({ error: refused(429) }, { events: RUN_25_11 })
  assert.deepEqual((await followed({ open: busy.open })).result, { last: 46, end: 'run.done' })
  assert.equal(busy.calls.length, 2)
})

test('ask closes the stream until wake', async () => {
  const ask = ev(3, 'ask', { id: 'mode', question: 'q', choices: [] })
  const first = server({ events: [...RUN_25_11.slice(0, 2), ask] })
  assert.deepEqual((await followed({ open: first.open })).result, { last: 3, end: 'ask' })
  assert.equal(first.calls.length, 1)
  const answered = [ev(4, 'answer', { id: 'mode', choice: 'full' }), ev(5, 'run.done', { todo: [] })]
  const next = server({}, { events: answered })
  const { result, seen } = await followed({ open: next.open, after: 3, lastType: 'ask', wake: true })
  assert.deepEqual(result, { last: 5, end: 'run.done' })
  assert.deepEqual(seen, [4, 5])
  assert.deepEqual(next.calls, [3, 3])
})

test('wake reopens when the stream ends on the old run.done', async () => {
  const { open, calls } = server({}, { events: REVISE_25_11 })
  const { result, seen } = await followed({ open, after: 46, lastType: 'run.done', wake: true })
  assert.deepEqual(result, { last: 62, end: 'run.done' })
  assert.deepEqual(seen, range(47, 62))
  assert.deepEqual(calls, [46, 46])
})

test('wake gives up after five reopens and reports the old end', async () => {
  const { open, calls } = server({})
  const { result } = await followed({ open, after: 46, lastType: 'run.done', wake: true })
  assert.deepEqual(result, { last: 46, end: 'run.done' })
  assert.equal(calls.length, 6)
})

test('without wake, an old quiet event ends the follow at the first close', async () => {
  const { open, calls } = server({})
  const { result } = await followed({ open, after: 46, lastType: 'run.done' })
  assert.deepEqual(result, { last: 46, end: 'run.done' })
  assert.equal(calls.length, 1)
})

test('an error from onEvent is thrown at once, so no event is handed over twice', async () => {
  const { open, calls } = server({ events: RUN_25_11.slice(0, 3) })
  const bug = new TypeError('page bug')
  const seen = []
  const onEvent = (event) => {
    seen.push(event.seq)
    if (event.seq === 2) throw bug
  }
  await assert.rejects(followed({ open, onEvent }), (e) => e === bug)
  assert.deepEqual(seen, [1, 2])
  assert.equal(calls.length, 1)
})

test('a frame that is not an event is thrown at once, even when open does not pass the error on', async () => {
  let calls = 0
  const open = async (after, onFrame) => {
    calls += 1
    try {
      onFrame({ id: '1', event: 'say', data: 'not json' })
    } catch {
      // This reader keeps the error to itself.
    }
  }
  await assert.rejects(followed({ open }), (e) => e.name === 'SyntaxError')
  assert.equal(calls, 1)
})

test('aborting while it waits to reopen rejects like an aborted fetch and opens no more', async () => {
  const controller = new AbortController()
  const { open, calls } = server({ error: offline() })
  const pending = followed({ open, signal: controller.signal, delays: [60_000] })
  setImmediate(() => controller.abort())
  await assert.rejects(pending, (e) => e.name === 'AbortError')
  assert.equal(calls.length, 1)
})

test('an open that fails because of the abort is not retried', async () => {
  const controller = new AbortController()
  let calls = 0
  const open = async () => {
    calls += 1
    controller.abort()
    throw controller.signal.reason
  }
  await assert.rejects(followed({ open, signal: controller.signal }), (e) => e.name === 'AbortError')
  assert.equal(calls, 1)
})

test('a refusal is a 4xx answer other than 429, not a fault of the page or of the line', () => {
  assert.deepEqual([400, 403, 404, 409].map((status) => isRefusal({ status })), [true, true, true, true])
  assert.deepEqual([{ status: 429 }, { status: 503 }, new TypeError('x'), { code: 'lost' }].map(isRefusal), [false, false, false, false])
})

test('a failed read of a run is a refusal, a lost connection, or a fault of the page that is logged and never thrown', (t) => {
  const logged = mock.method(console, 'error', () => {})
  t.after(() => logged.mock.restore())
  assert.deepEqual(troubleOf(Object.assign(new Error('Không tìm thấy lượt chạy'), { status: 404 })), { error: 'Không tìm thấy lượt chạy' })
  assert.deepEqual(troubleOf(Object.assign(new Error('Mất kết nối'), { code: 'lost' })), { lost: true })
  assert.equal(logged.mock.callCount(), 0)
  const bug = new TypeError('page bug')
  assert.deepEqual(troubleOf(bug), { fault: true })
  assert.equal(logged.mock.callCount(), 1)
  assert.equal(logged.mock.calls[0].arguments.at(-1), bug)
})
