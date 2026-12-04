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
import { buildApp } from '../index.js'
import { HttpError } from '../forms.js'
import { NO_BASIS } from '../assistant.js'

const GOOD = { name: 'Nguyễn An', email: 'an@x.vn', unit: 'Sở A' }
const ITEM = { id: 'u1', username: 'mcp.an@x.vn', name: 'Nguyễn An', email: 'an@x.vn', unit: 'Sở A', enabled: true, granted: true, level: 'sua' }

function fakeAdmin(over = {}) {
  const calls = []
  return {
    calls,
    list: async () => [{ ...ITEM, tempPassword: 'leak' }, { ...ITEM, id: 'u2', username: 'mcp.b@x.vn', granted: false }],
    create: async (body) => { calls.push(['create', body]); return { id: 'u1', username: 'mcp.an@x.vn', tempPassword: 'Tmp-Pass-1' } },
    grant: async (id) => { calls.push(['grant', id]); return ITEM },
    revoke: async (id) => { calls.push(['revoke', id]); return { ...ITEM, granted: false } },
    setLevel: async (id, level) => { calls.push(['setLevel', id, level]); return { id, username: 'mcp.an@x.vn', level } },
    ...over,
  }
}
function fakeEvents(over = {}) {
  const recorded = []
  return {
    recorded,
    record: async (e) => { recorded.push(e) },
    recent: async (limit) => [{ at: '2026-11-11T10:00:00Z', kind: 'call', limit }],
    counts24h: async () => ({ 'mcp.an@x.vn': { calls: 3, lastAt: '2026-11-11T09:00:00Z' } }),
    ...over,
  }
}

async function start(t, { roles = ['lanh-dao-so'], admin = fakeAdmin(), events = fakeEvents(), enabled = true, answerOpts = {}, status, azp = 'vnegov-mcp', gate } = {}) {
  const asked = []
  const app = await buildApp({
    logger: false,
    verifyUser: async (header) => { if (!header) throw new HttpError(401, 'Chưa đăng nhập'); return { username: 'so.an', roles, token: 'user' } },
    verifyClient: async (header, want) => {
      if (!header) throw new HttpError(401, 'Thiếu mã')
      if (azp !== want) throw new HttpError(403, 'Sai máy khách')
      return { azp }
    },
    bffToken: async () => 's',
    gw: async (_t, path) => (path.startsWith('/data/areas') ? [{ code: '26740', name: 'Phường Sài Gòn' }] : path.startsWith('/data/laws') ? [{ slug: 'x', number: '1/2000/QH10', title: 'Luật' }] : []),
    retrieve: async () => [],
    mcpAdmin: admin,
    mcpEvents: events,
    mcpEnabled: () => enabled,
    mcpGate: gate ?? ((fn) => fn()),
    status: status ?? { readOne: async (id) => ({ id, state: enabled ? 'up' : 'off' }) },
    chat: async (messages) => { asked.push(messages); return {} },
    ...answerOpts,
  })
  t.after(() => app.close())
  const user = { authorization: 'Bearer u' }
  return { app, admin, events, asked, user, api: (method, url, payload) => app.inject({ method, url, headers: user, ...(payload === undefined ? {} : { payload }) }) }
}

test('GET /api/mcp/status reports enabled, running and the client; off means running is null', async (t) => {
  const on = await start(t)
  const body = (await on.api('GET', '/api/mcp/status')).json()
  assert.deepEqual(Object.keys(body).sort(), ['clientId', 'enabled', 'publicUrl', 'running'])
  assert.equal(body.enabled, true)
  assert.equal(body.running, true)
  assert.equal(body.clientId, 'mcp-claude')
  const off = await start(t, { enabled: false })
  assert.deepEqual({ ...(await off.api('GET', '/api/mcp/status')).json(), publicUrl: null }, { enabled: false, running: null, publicUrl: null, clientId: 'mcp-claude' })
  const down = await start(t, { status: { readOne: async (id) => ({ id, state: 'down' }) } })
  assert.equal((await down.api('GET', '/api/mcp/status')).json().running, false)
})

test('GET /api/mcp/access lists accounts with 24 hour counts and never a password', async (t) => {
  const { api } = await start(t)
  const res = await api('GET', '/api/mcp/access')
  assert.equal(res.statusCode, 200)
  assert.deepEqual(res.json().items.map((i) => [i.username, i.calls24h, i.lastCallAt, i.granted]), [
    ['mcp.an@x.vn', 3, '2026-11-11T09:00:00Z', true],
    ['mcp.b@x.vn', 0, null, false],
  ])
  assert.doesNotMatch(res.body, /tempPassword|leak|password/i)
})

test('GET /api/mcp/access returns level', async (t) => {
  const { api } = await start(t)
  assert.deepEqual((await api('GET', '/api/mcp/access')).json().items.map((i) => i.level), ['sua', 'sua'])
})

test('POST /api/mcp/access/:id/level is ldOnly and logs a level event', async (t) => {
  const { api, admin, events } = await start(t)
  const res = await api('POST', '/api/mcp/access/u1/level', { level: 'doc' })
  assert.equal(res.statusCode, 200)
  assert.deepEqual(res.json(), { id: 'u1', username: 'mcp.an@x.vn', level: 'doc' })
  assert.deepEqual(admin.calls, [['setLevel', 'u1', 'doc']])
  assert.deepEqual(events.recorded, [{ kind: 'level', username: 'mcp.an@x.vn', actor: 'so.an' }])
  assert.equal((await api('POST', '/api/mcp/access/..%2Fusers/level', { level: 'doc' })).statusCode, 404)
  const staff = await start(t, { roles: ['chuyen-vien-so'] })
  assert.equal((await staff.api('POST', '/api/mcp/access/u1/level', { level: 'sua' })).statusCode, 403)
  assert.deepEqual(staff.admin.calls, [])
  const off = await start(t, { enabled: false })
  assert.equal((await off.api('POST', '/api/mcp/access/u1/level', { level: 'sua' })).statusCode, 409)
})

test('GET /api/mcp/access still lists when the event counts cannot be read', async (t) => {
  const { api } = await start(t, { events: fakeEvents({ counts24h: async () => { throw new Error('db down') } }) })
  const res = await api('GET', '/api/mcp/access')
  assert.equal(res.statusCode, 200)
  assert.equal(res.json().items[0].calls24h, 0)
})

test('POST /api/mcp/access returns the temporary password once and logs a create event with the actor', async (t) => {
  const { api, admin, events } = await start(t)
  const res = await api('POST', '/api/mcp/access', GOOD)
  assert.equal(res.statusCode, 201)
  assert.deepEqual(res.json(), { id: 'u1', username: 'mcp.an@x.vn', tempPassword: 'Tmp-Pass-1' })
  assert.deepEqual(admin.calls, [['create', GOOD]])
  assert.deepEqual(events.recorded, [{ kind: 'create', username: 'mcp.an@x.vn', actor: 'so.an' }])
  assert.doesNotMatch(JSON.stringify(events.recorded), /Tmp-Pass/)
  assert.doesNotMatch((await api('GET', '/api/mcp/access')).body, /Tmp-Pass/)
})

test('POST /api/mcp/access passes 400 and 409 through from the admin and a lost log line does not fail the request', async (t) => {
  const bad = await start(t, { admin: fakeAdmin({ create: async () => { throw new HttpError(400, 'Họ tên có ký tự không hợp lệ') } }) })
  const r400 = await bad.api('POST', '/api/mcp/access', { ...GOOD, name: '<b>x</b>' })
  assert.equal(r400.statusCode, 400)
  const dup = await start(t, { admin: fakeAdmin({ create: async () => { throw new HttpError(409, 'Tài khoản với email này đã tồn tại') } }) })
  assert.equal((await dup.api('POST', '/api/mcp/access', GOOD)).statusCode, 409)
  const lost = await start(t, { events: fakeEvents({ record: async () => { throw new Error('db down') } }) })
  const ok = await lost.api('POST', '/api/mcp/access', GOOD)
  assert.equal(ok.statusCode, 201)
  assert.equal(ok.json().tempPassword, 'Tmp-Pass-1')
})

test('grant and revoke return the updated item and log one event of their kind with the actor', async (t) => {
  const { api, admin, events } = await start(t)
  const granted = await api('POST', '/api/mcp/access/u1/grant')
  assert.equal(granted.statusCode, 200)
  assert.equal(granted.json().granted, true)
  const revoked = await api('POST', '/api/mcp/access/u1/revoke')
  assert.equal(revoked.json().granted, false)
  assert.deepEqual(admin.calls, [['grant', 'u1'], ['revoke', 'u1']])
  assert.deepEqual(events.recorded, [
    { kind: 'grant', username: 'mcp.an@x.vn', actor: 'so.an' },
    { kind: 'revoke', username: 'mcp.an@x.vn', actor: 'so.an' },
  ])
  assert.equal((await api('POST', '/api/mcp/access/..%2Fusers/grant')).statusCode, 404)
})

test('only lanh-dao-so reaches the MCP routes; chuyen-vien-so and a token without roles get 403', async (t) => {
  const all = [['POST', '/api/mcp/access', GOOD], ['POST', '/api/mcp/access/u1/grant'], ['POST', '/api/mcp/access/u1/revoke']]
  const reads = ['/api/mcp/status', '/api/mcp/access', '/api/mcp/events']
  const refused = []
  for (const roles of [['chuyen-vien-so'], []]) {
    const denied = await start(t, { roles })
    refused.push(denied)
    for (const [m, u, p] of all) {
      const res = await denied.api(m, u, p ?? {})
      assert.equal(res.statusCode, 403, u)
      assert.equal(res.json().message, 'Tài khoản không có quyền này')
    }
    for (const u of reads) assert.equal((await denied.api('GET', u)).statusCode, 403, u)
  }
  for (const denied of refused) assert.deepEqual(denied.admin.calls, [])
})

test('writes answer 409 when MCP is not enabled, and the list is empty instead of 404', async (t) => {
  const { api, admin } = await start(t, { enabled: false })
  for (const [u, p] of [['/api/mcp/access', GOOD], ['/api/mcp/access/u1/grant'], ['/api/mcp/access/u1/revoke']]) {
    const res = await api('POST', u, p ?? {})
    assert.equal(res.statusCode, 409, u)
    assert.equal(res.json().message, 'MCP chưa bật')
  }
  assert.deepEqual((await api('GET', '/api/mcp/access')).json(), { items: [] })
  assert.deepEqual(admin.calls, [])
})

test('GET /api/mcp/events returns the newest events and passes the limit on', async (t) => {
  const { api } = await start(t)
  const res = await api('GET', '/api/mcp/events?limit=7')
  assert.equal(res.statusCode, 200)
  assert.equal(res.json().items[0].limit, '7')
  assert.equal((await api('GET', '/api/mcp/events')).json().items[0].limit, undefined)
})

test('/api/mcp routes need a sign-in', async (t) => {
  const { app } = await start(t)
  assert.equal((await app.inject('/api/mcp/status')).statusCode, 401)
})

const EVENT = { sub: 'u1', username: 'mcp.an@x.vn', tool: 'hoi_tro_ly', ok: true, status: 200, ms: 120, client: 'mcp-claude' }
const post = (app, url, payload, token = 'Bearer svc') => app.inject({ method: 'POST', url, payload, headers: token ? { authorization: token } : {} })

test('POST /internal/mcp/events answers 204 and stores only the known fields, as a call', async (t) => {
  const { app, events } = await start(t)
  const res = await post(app, '/internal/mcp/events', { ...EVENT, question: 'hỏi gì đó', params: { q: 1 }, kind: 'grant', actor: 'x' })
  assert.equal(res.statusCode, 204)
  assert.deepEqual(events.recorded, [{ kind: 'call', username: 'mcp.an@x.vn', tool: 'hoi_tro_ly', ok: true, status: 200, ms: 120, client: 'mcp-claude' }])
})

test('/internal/mcp routes: 401 without a token, 403 for another client, nothing stored or answered', async (t) => {
  const none = await start(t)
  assert.equal((await post(none.app, '/internal/mcp/events', EVENT, null)).statusCode, 401)
  assert.equal((await post(none.app, '/internal/mcp/ask', { question: 'x' }, null)).statusCode, 401)
  const other = await start(t, { azp: 'vnegov-bff' })
  assert.equal((await post(other.app, '/internal/mcp/events', EVENT)).statusCode, 403)
  assert.equal((await post(other.app, '/internal/mcp/ask', { question: 'x' })).statusCode, 403)
  assert.deepEqual([...none.events.recorded, ...other.events.recorded], [])
  assert.deepEqual([...none.asked, ...other.asked], [])
})

test('/internal/mcp/events refuses wrongly typed or oversized values with 400 and stores nothing', async (t) => {
  const { app, events } = await start(t)
  const bad = [
    null, [], 'x', {}, { ...EVENT, ok: 'true' }, { ...EVENT, ok: undefined }, { ...EVENT, tool: 'drop_table' }, { ...EVENT, tool: undefined }, { ...EVENT, tool: 5 },
    { ...EVENT, status: '200' }, { ...EVENT, status: 20.5 }, { ...EVENT, status: 99 }, { ...EVENT, status: 600 },
    { ...EVENT, ms: -1 }, { ...EVENT, ms: 1e12 }, { ...EVENT, ms: 'x' },
    { ...EVENT, username: 'a'.repeat(101) }, { ...EVENT, username: 7 }, { ...EVENT, username: 'a\nb' }, { ...EVENT, client: 'c'.repeat(65) }, { ...EVENT, client: {} },
  ]
  for (const body of bad) {
    const res = await app.inject({ method: 'POST', url: '/internal/mcp/events', payload: JSON.stringify(body), headers: { authorization: 'Bearer svc', 'content-type': 'application/json' } })
    assert.equal(res.statusCode, 400, JSON.stringify(body))
  }
  assert.deepEqual(events.recorded, [])
  const other = await post(app, '/internal/mcp/events', { ...EVENT, tool: 'other' })
  assert.equal(other.statusCode, 204)
})

test('/internal/mcp/events accepts each tool and the minimal body', async (t) => {
  const { app, events } = await start(t)
  for (const tool of ['tra_phuong', 'tim_thu_tuc', 'xem_thu_tuc', 'tra_dieu_luat', 'hoi_tro_ly', 'xem_dieu_hanh', 'xem_hang_viec', 'xem_cho_duyet', 'xem_thu_tuc_day_du', 'soan_thu_tuc', 'gui_duyet_thu_tuc']) {
    assert.equal((await post(app, '/internal/mcp/events', { tool, ok: false })).statusCode, 204, tool)
  }
  assert.equal(events.recorded.length, 11)
})

test('/internal/mcp/ask answers like /public/ask without speech and goes through the MCP gate', async (t) => {
  let gated = 0
  const { app } = await start(t, { gate: (fn) => { gated++; return fn() } })
  const res = await post(app, '/internal/mcp/ask', { question: 'Làm giấy khai sinh cần gì?' })
  assert.equal(res.statusCode, 200)
  const body = res.json()
  assert.equal(body.kind, 'no-basis')
  assert.ok(body.text && body.asOf)
  assert.ok(!('speech' in body))
  assert.equal(gated, 1)
  assert.equal((await post(app, '/internal/mcp/ask', { question: '' })).statusCode, 400)
})

test('an MCP question with no basis gets the same no-basis answer as /public/ask, and nothing is stored', async (t) => {
  const paths = []
  const gw = async (_t, path) => { paths.push(path); return path.startsWith('/data/areas') ? [{ code: '26740', name: 'Phường Sài Gòn' }] : path.startsWith('/data/laws') ? [{ slug: 'x', number: '1/2000/QH10', title: 'Luật' }] : [] }
  const { app } = await start(t, { answerOpts: { gw } })
  const res = await post(app, '/internal/mcp/ask', { question: 'Làm giấy khai sinh cần gì?' })
  assert.equal(res.statusCode, 200)
  assert.equal(res.json().kind, 'no-basis')
  assert.equal(res.json().text, NO_BASIS)
  const citizen = await app.inject({ method: 'POST', url: '/public/ask', payload: { question: 'Làm giấy khai sinh cần gì?' } })
  assert.equal(citizen.json().kind, 'no-basis')
  assert.equal(citizen.json().text, NO_BASIS)
  assert.deepEqual(paths.filter((p) => p.startsWith('/data/referred_questions')), [])
})

test('/internal/mcp/ask returns 503 with the busy message when the gate is full, without speech', async (t) => {
  const busy = new HttpError(503, 'Hệ thống đang bận, vui lòng thử lại sau ít phút')
  const { app } = await start(t, { gate: () => Promise.reject(busy) })
  const res = await post(app, '/internal/mcp/ask', { question: 'xin chào' })
  assert.equal(res.statusCode, 503)
  assert.deepEqual(res.json(), { message: busy.message })
})

test('the internal routes never read X-Forwarded-For', async (t) => {
  const { app, events } = await start(t)
  for (const ip of ['1.2.3.4', '5.6.7.8']) {
    const res = await app.inject({ method: 'POST', url: '/internal/mcp/events', payload: EVENT, headers: { authorization: 'Bearer svc', 'x-forwarded-for': ip } })
    assert.equal(res.statusCode, 204)
  }
  assert.equal(events.recorded.length, 2)
})

test('/internal/mcp/ask carries the path of the answer, with nothing internal', async (t) => {
  const row = { id: 'KT-0007', title: 'Nộp ở đâu?', approved_at: '2026-01-01T00:00:00Z', citations: [], approved_by: 'lanh.dao', question_id: '3f2c1b8e-0000-4000-8000-000000000001' }
  const gw = async (_t, path) => {
    if (path.startsWith('/data/knowledge_items?id=in.')) return [row]
    if (path.startsWith('/data/areas')) return [{ code: '26740', name: 'Phường Sài Gòn' }]
    return path.startsWith('/data/laws') ? [{ slug: 'x', number: '1/2000/QH10', title: 'Luật' }] : []
  }
  const retrieve = async () => [{ source_kind: 'hoi-dap', source_id: 'KT-0007', text: 'Nộp ở đâu? Nộp tại phường.' }]
  const chat = async () => ({ tool_calls: [{ function: { name: 'answer', arguments: JSON.stringify({ text: 'Nộp tại phường.', citations: ['hoi-dap:KT-0007'] }) } }] })
  const { app } = await start(t, { answerOpts: { gw, retrieve, chat } })
  const payload = { question: 'Nộp hồ sơ ở đâu?' }
  const res = await post(app, '/internal/mcp/ask', payload)
  assert.equal(res.statusCode, 200)
  const body = res.json()
  assert.deepEqual(body.path.map((s) => [s.kind, s.id]), [['knowledge', 'KT-0007']])
  assert.equal(body.viaOffice, true)
  assert.doesNotMatch(res.body, /HD-|PCB-|[0-9a-f]{8}-[0-9a-f]{4}-|lanh\.dao/)
  const citizen = await app.inject({ method: 'POST', url: '/public/ask', payload })
  assert.deepEqual(citizen.json().path, body.path)
  // Only the web page reads aloud.
  assert.ok(!('pathSpeech' in body) && !('speech' in body))
  assert.ok(citizen.json().pathSpeech.length > 0)
})
