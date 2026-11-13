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
import { createStatus, SERVICES, defaultProbes, mcpOn, offFromEnv } from './status.js'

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
  assert.deepEqual([...offFromEnv({ MCP_ENABLED: 'true' })], [])
  assert.deepEqual([...offFromEnv({ LLM_ENABLED: 'false', VOICE_ENABLED: 'false', MCP_ENABLED: 'true' })].sort(), ['asr', 'assistant', 'tts'])
  assert.deepEqual([...offFromEnv({ LLM_ENABLED: 'true', MCP_ENABLED: 'true' })], [])
})

test('test_mcp_is_off_when_not_enabled', async () => {
  assert.ok(offFromEnv({}).has('mcp'))
  assert.ok(offFromEnv({ MCP_ENABLED: 'false' }).has('mcp'))
  assert.ok(!offFromEnv({ MCP_ENABLED: 'true' }).has('mcp'))
  let probed = false
  const probes = { ...allUp(), mcp: async () => { probed = true; return true } }
  const { services } = await createStatus({ probes, sources: noSources, off: offFromEnv({}) }).read()
  assert.equal(services.find((s) => s.id === 'mcp').state, 'off')
  assert.equal(probed, false)
})

test('mcpOn is true only when MCP_ENABLED is exactly true', () => {
  assert.equal(mcpOn({ MCP_ENABLED: 'true' }), true)
  for (const env of [{}, { MCP_ENABLED: 'false' }, { MCP_ENABLED: 'TRUE' }, { MCP_ENABLED: '1' }]) assert.equal(mcpOn(env), false, JSON.stringify(env))
})

test('test_mcp_probes_healthz_when_enabled', async () => {
  const seen = []
  const fetch = async (url, opts) => { seen.push({ url, signal: opts.signal }); return { ok: url.endsWith('/healthz') } }
  const noop = async () => true
  const make = (env) => defaultProbes({ gw: noop, bffToken: noop, asr: { available: noop }, tts: { available: noop }, fetch, env })
  assert.equal(await make({ MCP_ENABLED: 'true' }).mcp(), true)
  assert.equal(seen[0].url, 'http://mcp:3100/healthz')
  assert.ok(seen[0].signal instanceof AbortSignal)
  assert.equal(await make({ MCP_URL: 'http://m:9' }).mcp(), true)
  assert.equal(seen[1].url, 'http://m:9/healthz')
})

test('test_ocr_probes_health_and_is_off_when_disabled', async () => {
  const seen = []
  const fetch = async (url) => { seen.push(url); return { ok: true } }
  const noop = async () => true
  const make = (env) => defaultProbes({ gw: noop, bffToken: noop, asr: { available: noop }, tts: { available: noop }, fetch, env })
  assert.equal(await make({}).ocr(), true)
  assert.equal(await make({ OCR_URL: 'http://o:9' }).ocr(), true)
  assert.deepEqual(seen, ['http://ocr:8000/health', 'http://o:9/health'])
  assert.ok(offFromEnv({ OCR_ENABLED: 'false' }).has('ocr'))
  assert.ok(!offFromEnv({ OCR_ENABLED: 'true' }).has('ocr'))
})

test('readOne probes only the named service, within the timeout, and keeps the answer for the cache time', async () => {
  let at = 0
  const probed = []
  const probes = Object.fromEntries(SERVICES.map(({ id }) => [id, async () => { probed.push(id); return true }]))
  probes.mcp = async () => { probed.push('mcp'); return new Promise(() => {}) }
  const status = createStatus({ probes, sources: noSources, now: () => at, timeoutMs: 20, ttlMs: 30_000 })
  assert.deepEqual(await status.readOne('mcp'), { id: 'mcp', name: 'Cổng MCP cho AI ngoài', state: 'down' })
  assert.deepEqual(probed, ['mcp'])
  at = 29_000
  await status.readOne('mcp')
  assert.deepEqual(probed, ['mcp'])
  at = 31_000
  await status.readOne('mcp')
  assert.deepEqual(probed, ['mcp', 'mcp'])
  const off = createStatus({ probes, sources: noSources, off: new Set(['mcp']) })
  assert.equal((await off.readOne('mcp')).state, 'off')
  assert.deepEqual(probed, ['mcp', 'mcp'])
})
