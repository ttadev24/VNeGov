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
import { createMcpEvents } from './mcpEvents.js'

function fake(reply = []) {
  const calls = []
  const gw = async (token, path, opts = {}) => { calls.push({ token, path, ...opts }); return reply }
  return { calls, events: createMcpEvents({ gw, bffToken: async () => 'svc' }) }
}

test('record keeps only the fields of api.mcp_events', async () => {
  const { calls, events } = fake()
  await events.record({ kind: 'call', username: 'mcp.a@x.vn', tool: 'tra_cuu', ok: true, status: 200, ms: 12, client: 'mcp-claude', question: 'bí mật', params: { q: 1 }, sub: 'u1' })
  assert.equal(calls.length, 1)
  assert.equal(calls[0].path, '/data/mcp_events')
  assert.equal(calls[0].method, 'POST')
  assert.equal(calls[0].token, 'svc')
  assert.deepEqual(calls[0].body, { kind: 'call', username: 'mcp.a@x.vn', tool: 'tra_cuu', ok: true, status: 200, ms: 12, client: 'mcp-claude' })
})

test('record keeps the actor of a grant and refuses an unknown kind', async () => {
  const { calls, events } = fake()
  await events.record({ kind: 'grant', username: 'mcp.a@x.vn', actor: 'so.an' })
  assert.deepEqual(calls[0].body, { kind: 'grant', username: 'mcp.a@x.vn', actor: 'so.an' })
  await assert.rejects(events.record({ kind: 'xoa' }), /kind/)
  assert.equal(calls.length, 1)
})

test('record keeps the ref of a draft and accepts level and draft kinds', async () => {
  const { calls, events } = fake()
  await events.record({ kind: 'draft', username: 'mcp.a@x.vn', ref: 'TT-0001', params: { x: 1 } })
  await events.record({ kind: 'level', username: 'mcp.a@x.vn', actor: 'so.an' })
  assert.deepEqual(calls[0].body, { kind: 'draft', username: 'mcp.a@x.vn', ref: 'TT-0001' })
  assert.deepEqual(calls[1].body, { kind: 'level', username: 'mcp.a@x.vn', actor: 'so.an' })
})

test('recent shows the ref column', async () => {
  const { calls, events } = fake([])
  await events.recent(5)
  assert.match(calls[0].path, /select=[^&]*\bref\b/)
})

test('recent asks for the newest first and clamps the limit', async () => {
  const { calls, events } = fake([{ kind: 'call' }])
  assert.deepEqual(await events.recent(50), [{ kind: 'call' }])
  assert.match(calls[0].path, /order=at\.desc,id\.desc/)
  assert.match(calls[0].path, /limit=50(&|$)/)
  assert.doesNotMatch(calls[0].path, /select=[^&]*(question|params)/)
  await events.recent(9999)
  assert.match(calls[1].path, /limit=200(&|$)/)
  await events.recent('x')
  assert.match(calls[2].path, /limit=100(&|$)/)
})

test('counts24h groups the calls of the last day by username', async () => {
  const { calls, events } = fake([
    { username: 'mcp.a@x.vn', at: '2026-11-11T10:00:00Z' },
    { username: 'mcp.a@x.vn', at: '2026-11-11T12:00:00Z' },
    { username: 'mcp.b@x.vn', at: '2026-11-11T09:00:00Z' },
  ])
  assert.deepEqual(await events.counts24h(new Date('2026-11-11T13:00:00Z')), {
    'mcp.a@x.vn': { calls: 2, lastAt: '2026-11-11T12:00:00Z' },
    'mcp.b@x.vn': { calls: 1, lastAt: '2026-11-11T09:00:00Z' },
  })
  assert.match(calls[0].path, /kind=eq\.call/)
  assert.match(calls[0].path, /at=gte\.2026-11-10T13%3A00%3A00\.000Z/)
})

test('counts24h reads the newest rows first and with an explicit limit, so a busy day keeps the latest calls', async () => {
  const { calls, events } = fake([])
  await events.counts24h(new Date('2026-11-11T13:00:00Z'))
  assert.match(calls[0].path, /order=at\.desc(&|$)/)
  assert.match(calls[0].path, /limit=\d{5,}(&|$)/)
})
