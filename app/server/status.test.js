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
import { createStatus, SERVICES } from './status.js'

const allUp = () => Object.fromEntries(SERVICES.map(({ id }) => [id, async () => true]))
const noSources = { list: async () => [] }

test('each service is up, down or off, in a fixed order, with its name', async () => {
  const probes = { ...allUp(), files: async () => false, workflow: async () => { throw new Error('ECONNREFUSED flowable:8080') } }
  const status = createStatus({ probes, sources: noSources, off: new Set(['tts']) })
  const { services } = await status.read()
  assert.deepEqual(services.map((s) => s.id), SERVICES.map((s) => s.id))
  const state = Object.fromEntries(services.map((s) => [s.id, s.state]))
  assert.equal(state.database, 'up')
  assert.equal(state.files, 'down')
  assert.equal(state.workflow, 'down')
  assert.equal(state.tts, 'off')
  assert.ok(services.every((s) => typeof s.name === 'string' && s.name))
  // No error text, address or version leaves the server.
  assert.doesNotMatch(JSON.stringify(services), /ECONNREFUSED|flowable:8080/)
})

test('a service switched off is never probed', async () => {
  let called = false
  const status = createStatus({ probes: { ...allUp(), assistant: async () => { called = true; return true } }, sources: noSources, off: new Set(['assistant']) })
  await status.read()
  assert.equal(called, false)
})

test('a probe that hangs counts as down after the timeout', async () => {
  const status = createStatus({ probes: { ...allUp(), signing: () => new Promise(() => {}) }, sources: noSources, timeoutMs: 20 })
  const { services } = await status.read()
  assert.equal(services.find((s) => s.id === 'signing').state, 'down')
})

test('the result is kept for the cache time and probes run once for callers that arrive together', async () => {
  let calls = 0
  let at = 1_000
  const probes = { ...allUp(), database: async () => { calls++; return true } }
  const status = createStatus({ probes, sources: noSources, now: () => at, ttlMs: 30_000 })
  await Promise.all([status.read(), status.read()])
  assert.equal(calls, 1)
  at += 29_999
  await status.read()
  assert.equal(calls, 1)
  at += 1
  await status.read()
  assert.equal(calls, 2)
})

test('federated sources show only enabled ones, with name, last read and signature, never the url or error', async () => {
  const sources = { list: async () => [
    { id: 1, name: 'Nguồn quốc gia', url: 'http://source:8300', publisher_id: 'quoc-gia', enabled: true, last_ok_at: '2026-11-10T12:52:00Z', last_error: null, catalog_signed: true },
    { id: 2, name: 'Đồng Nai', url: 'http://dn:8000', publisher_id: 'dn', enabled: true, last_ok_at: '2026-11-10T12:00:00Z', last_error: 'Không kết nối được tới nguồn', catalog_signed: true },
    { id: 3, name: 'Tắt', url: 'http://x', publisher_id: 'x', enabled: false, last_ok_at: null, last_error: null, catalog_signed: false },
  ] }
  const { sources: out } = await createStatus({ probes: allUp(), sources }).read()
  assert.deepEqual(out, [
    { name: 'Nguồn quốc gia', publisherId: 'quoc-gia', state: 'up', lastReadAt: '2026-11-10T12:52:00Z', signed: true },
    { name: 'Đồng Nai', publisherId: 'dn', state: 'down', lastReadAt: '2026-11-10T12:00:00Z', signed: true },
  ])
  assert.doesNotMatch(JSON.stringify(out), /http:|Không kết nối/)
})

test('sources that cannot be read are null, and the services still answer', async () => {
  const { services, sources } = await createStatus({ probes: allUp(), sources: { list: async () => { throw new Error('gateway down') } } }).read()
  assert.equal(sources, null)
  assert.equal(services.length, SERVICES.length)
})

test('optional services are off from the environment flags', async () => {
  const { offFromEnv } = await import('./status.js')
  assert.deepEqual([...offFromEnv({})], [])
  assert.deepEqual([...offFromEnv({ LLM_ENABLED: 'false', VOICE_ENABLED: 'false' })].sort(), ['asr', 'assistant', 'tts'])
  assert.deepEqual([...offFromEnv({ LLM_ENABLED: 'true' })], [])
})
