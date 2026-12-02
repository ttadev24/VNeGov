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
import { api, apiEvents, apiStream, kc, publicApi } from './api.js'
import { chooseDay } from './viewDay.js'

test('apiStream hands the caller signal to fetch, so closing the screen stops the request', async (t) => {
  const seen = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    seen.push(options.signal)
    return new Response('{"t":"done"}\n', { status: 200 })
  })
  kc.authenticated = true
  t.mock.method(kc, 'updateToken', async () => true)
  t.after(() => { kc.authenticated = false })
  const controller = new AbortController()
  const lines = []
  await apiStream('/x', { body: new Blob(['a']), signal: controller.signal }, (l) => lines.push(l))
  assert.equal(seen[0], controller.signal)
  assert.deepEqual(lines, [{ t: 'done' }])
})

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const memory = () => ({ getItem: () => null, setItem() {}, removeItem() {} })

test('api and publicApi carry the viewed day on the calls that depend on it, and only those', async (t) => {
  const seen = []
  t.mock.method(globalThis, 'fetch', async (url, options) => { seen.push({ url, body: options.body, signal: options.signal }); return json({}) })
  kc.authenticated = true
  t.mock.method(kc, 'updateToken', async () => true)
  chooseDay('2027-03-01', memory())
  t.after(() => { kc.authenticated = false; chooseDay(null, memory()) })
  await api('/designer/articles?q=a')
  await api('/designer/services')
  await publicApi('/ask', { method: 'POST', body: { question: 'q' } })
  await publicApi('/areas')
  assert.equal(seen[0].url, '/api/designer/articles?q=a&asOf=2027-03-01')
  assert.equal(seen[1].url, '/api/designer/services')
  assert.equal(seen[2].url, '/public/ask')
  assert.deepEqual(JSON.parse(seen[2].body), { question: 'q', asOf: '2027-03-01' })
  assert.equal(seen[3].url, '/public/areas')
})

test('with no viewed day nothing is added', async (t) => {
  const seen = []
  t.mock.method(globalThis, 'fetch', async (url, options) => { seen.push({ url, body: options.body }); return json({}) })
  chooseDay(null, memory())
  await publicApi('/ask', { method: 'POST', body: { question: 'q' } })
  assert.deepEqual(JSON.parse(seen[0].body), { question: 'q' })
})

test('changing the day while a dated call is on its way stops it, and its late answer never reaches the caller', async (t) => {
  let release
  t.mock.method(globalThis, 'fetch', (url, options) => new Promise((resolve, reject) => {
    release = () => resolve(json({ answer: 'old day' }))
    options.signal.addEventListener('abort', () => reject(options.signal.reason ?? new DOMException('aborted', 'AbortError')))
  }))
  chooseDay(null, memory())
  t.after(() => chooseDay(null, memory()))
  const pending = publicApi('/ask', { method: 'POST', body: { question: 'q' } })
  chooseDay('2027-03-01', memory())
  await assert.rejects(pending, (e) => e.superseded === true)
  release()
})

test('a late answer that had already arrived when the day changed is dropped too', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => { chooseDay('2027-03-01', memory()); return json({ answer: 'old day' }) })
  chooseDay(null, memory())
  t.after(() => chooseDay(null, memory()))
  await assert.rejects(publicApi('/ask', { method: 'POST', body: { question: 'q' } }), (e) => e.superseded === true)
})

test('a call that does not depend on the day survives a change of day', async (t) => {
  let release
  t.mock.method(globalThis, 'fetch', () => new Promise((resolve) => { release = () => resolve(json({ ok: true })) }))
  chooseDay(null, memory())
  t.after(() => chooseDay(null, memory()))
  const pending = publicApi('/areas')
  chooseDay('2027-03-01', memory())
  release()
  assert.deepEqual(await pending, { ok: true })
})

test('a 429 with the message the server wrote for it is shown as written', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => json({ message: 'Hôm nay chưa gửi thư được, hãy in phiếu hoặc lưu mã.' }, 429))
  await assert.rejects(publicApi('/checklists/PCB-AAAA-BB/email', { method: 'POST', body: { email: 'a@b.vn' } }), (e) => e.status === 429 && e.message === 'Hôm nay chưa gửi thư được, hãy in phiếu hoặc lưu mã.')
})

test('the rate limiter 429, or one with no message, keeps the "too fast" text', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => json({ message: 'Rate limit exceeded, retry in 1 minute' }, 429))
  await assert.rejects(publicApi('/ask', { method: 'POST', body: { question: 'q' } }), (e) => e.status === 429 && e.message === 'Bạn hỏi hơi nhanh, vui lòng đợi một phút.')
  t.mock.method(globalThis, 'fetch', async () => new Response('slow down', { status: 429 }))
  await assert.rejects(publicApi('/ask', { method: 'POST', body: { question: 'q' } }), (e) => e.message === 'Bạn hỏi hơi nhanh, vui lòng đợi một phút.')
})

test('publicApi sends PATCH with a JSON body', async (t) => {
  const seen = []
  t.mock.method(globalThis, 'fetch', async (url, options) => { seen.push({ url, method: options.method, body: options.body }); return json({ code: 'PCB-AAAA-BB' }) })
  chooseDay(null, memory())
  await publicApi('/checklists/PCB-AAAA-BB', { method: 'PATCH', body: { seen: true } })
  assert.deepEqual(seen[0], { url: '/public/checklists/PCB-AAAA-BB', method: 'PATCH', body: '{"seen":true}' })
})

test('apiEvents sends Last-Event-ID and the Bearer token', async (t) => {
  const seen = []
  const bytes = new TextEncoder().encode('id: 8\nevent: say\ndata: {"text":"Đã xong"}\n\n: ping\n\nid: 9\ndata: {"se')
  // Cut inside a Vietnamese letter, as a network chunk may be.
  const cut = bytes.indexOf(0xc4) + 1
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    seen.push({ url, headers: options.headers, signal: options.signal })
    return new Response(new ReadableStream({
      start(stream) {
        stream.enqueue(bytes.slice(0, cut))
        stream.enqueue(bytes.slice(cut))
        stream.close()
      },
    }))
  })
  kc.authenticated = true
  kc.token = 'tok'
  t.mock.method(kc, 'updateToken', async () => true)
  t.after(() => { kc.authenticated = false; kc.token = undefined })
  const controller = new AbortController()
  const frames = []
  await apiEvents('/designer/agent/runs/r1/events', { after: 7, signal: controller.signal }, (f) => frames.push(f))
  await apiEvents('/designer/agent/runs/r1/events', {}, () => {})
  assert.equal(seen[0].url, '/api/designer/agent/runs/r1/events')
  assert.deepEqual(seen[0].headers, { Authorization: 'Bearer tok', 'Last-Event-ID': '7' })
  assert.equal(seen[0].signal, controller.signal)
  assert.deepEqual(seen[1].headers, { Authorization: 'Bearer tok' })
  // The half frame at the end is dropped: the reopened stream sends it whole.
  assert.deepEqual(frames, [{ id: '8', event: 'say', data: '{"text":"Đã xong"}' }])
})

test('apiEvents throws the server answer of a refused stream, as api() does', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => json({ message: 'Không tìm thấy lượt chạy' }, 404))
  kc.authenticated = true
  t.mock.method(kc, 'updateToken', async () => true)
  t.after(() => { kc.authenticated = false })
  await assert.rejects(apiEvents('/x', {}, () => {}), (e) => e.status === 404 && e.message === 'Không tìm thấy lượt chạy')
})

// A stream that sends the text and then stays open, as a live run does; cancelled says whether the reader let go of it.
function openStream(t, text) {
  const state = { cancelled: false }
  t.mock.method(globalThis, 'fetch', async () => new Response(new ReadableStream({
    start(stream) { stream.enqueue(new TextEncoder().encode(text)) },
    cancel() { state.cancelled = true },
  })))
  kc.authenticated = true
  t.mock.method(kc, 'updateToken', async () => true)
  t.after(() => { kc.authenticated = false })
  return state
}

test('apiEvents closes the stream when onFrame throws', async (t) => {
  const state = openStream(t, 'data: {}\n\n')
  const bug = new Error('page bug')
  await assert.rejects(apiEvents('/x', {}, () => { throw bug }), (e) => e === bug)
  assert.equal(state.cancelled, true)
})

test('apiStream closes the stream when onLine throws', async (t) => {
  const state = openStream(t, '{}\n')
  const bug = new Error('page bug')
  await assert.rejects(apiStream('/x', {}, () => { throw bug }), (e) => e === bug)
  assert.equal(state.cancelled, true)
})

test('a stream that breaks is reported with its own error', async (t) => {
  const drop = new TypeError('network')
  t.mock.method(globalThis, 'fetch', async () => new Response(new ReadableStream({ pull(stream) { stream.error(drop) } })))
  kc.authenticated = true
  t.mock.method(kc, 'updateToken', async () => true)
  t.after(() => { kc.authenticated = false })
  await assert.rejects(apiEvents('/x', {}, () => {}), (e) => e === drop)
})

test('apiStream still reads a last line that has no newline', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response('{"n":1}\n{"n":2}'))
  kc.authenticated = true
  t.mock.method(kc, 'updateToken', async () => true)
  t.after(() => { kc.authenticated = false })
  const lines = []
  await apiStream('/x', {}, (line) => lines.push(line))
  assert.deepEqual(lines, [{ n: 1 }, { n: 2 }])
})
