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
import { api, apiStream, kc, publicApi } from './api.js'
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
