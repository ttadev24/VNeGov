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
import { randomUUID } from 'node:crypto'
import { buildApp } from '../index.js'
import { HttpError } from '../forms.js'
import { publish } from '../designer.js'

const NOW = new Date('2026-11-20T05:00:00Z')
const MCP_USER = 'mcp.an@x.vn'
const READ_ONLY = 'Tài khoản này chỉ được đọc.'
const ARTICLE = 'luat-ho-tich-2014/dieu-16'
const SERVICE = {
  identifier: 'dv.1', name: 'Đăng ký khai sinh', documentsRequired: [{ key: 'to-khai', name: 'Tờ khai', required: true }],
  legislation: [ARTICLE], 'x:fields': [], 'x:steps': [{ title: 'Nộp hồ sơ' }], 'x:jurisdiction': 'bat-ky',
  processingTime: 'P3D', offers: { price: 0, description: 'Miễn lệ phí' },
}
const EDITED = { ...SERVICE, name: 'Đăng ký khai sinh (sửa)' }
const STATS = { days: 7, asked: 10, by_day: [], outcomes: {}, pending: { count: 2, overdue: 1 }, checklists: {}, top_services: [], top_wards: [] }
const CROSSWALK = { from: 'luat-ho-tich-2014', to: 'luat-ho-tich-2026', rows: [{ id: 'ht-16', from: { article: 16 }, to: [{ article: 3 }], change: 'giu-nguyen' }] }
const question = (n, status, extra = {}) => ({
  id: `q${n}`, code: `HD-0000-000${n}`, question: `Câu hỏi số ${n} về khai sinh`, context: { serviceCode: 'dv.1', facts: {} }, status,
  due_at: `2026-11-2${n % 10}T00:00:00Z`, created_at: NOW.toISOString(), drafted_by: null, notify_email: 'dan@x.vn', phone: '0900000000', ...extra,
})
const draftRow = (kind, extra = {}) => ({
  id: randomUUID(), kind, ref: 'dv.1', body: { rules: [] }, effective_from: null, status: 'nhap', drafted_by: 'chuyenvien.an', approved_by: null,
  return_reason: null, return_part: null, process_instance_id: null, bundle: null, created_at: NOW.toISOString(), updated_at: NOW.toISOString(), ...extra,
})

// What PostgREST does with a select list: only the named columns, `alias:column->>key` read from a json column.
function pick(rows, select) {
  if (!select) return rows
  return rows.map((r) => Object.fromEntries(select.split(',').map((c) => {
    const [alias, expr] = c.includes(':') ? c.split(':') : [c, c]
    const [column, key] = expr.split('->>')
    return [alias, key ? r[column]?.[key] ?? null : r[column]]
  })))
}

// The eq, in and is filters of a PostgREST path, applied to rows; order and limit are left to the rows' own order.
function query(rows, path) {
  let out = rows
  let select
  for (const part of (path.split('?')[1] ?? '').split('&')) {
    const at = part.indexOf('=')
    const key = part.slice(0, at)
    const value = decodeURIComponent(part.slice(at + 1))
    if (key === 'select') { select = value; continue }
    const [op, ...rest] = value.split('.')
    const arg = rest.join('.')
    if (op === 'eq') out = out.filter((r) => String(r[key]) === arg)
    if (op === 'in') { const set = arg.slice(1, -1).split(',').map((s) => s.replace(/^"|"$/g, '')); out = out.filter((r) => set.includes(r[key])) }
    if (op === 'is') out = out.filter((r) => r[key] == null)
  }
  return { rows: out, select }
}

// A stand-in for the platform: the tables the routes read and write, and Flowable's start of a process.
function platform({ services = [], drafts = [], questions = [] } = {}) {
  const tables = {
    services: structuredClone(services), drafts: structuredClone(drafts), questions: structuredClone(questions), service_rules: [], service_workflows: [],
    service_readings: [], rule_suggestions: [], agent_runs: [], service_versions: [], knowledge_items: [{ id: 'KT-0001', citations: [{ kind: 'law', id: ARTICLE }] }],
    laws: [{ slug: 'luat-ho-tich-2014', effective_from: '2016-01-01', effective_to: '2027-02-28' }, { slug: 'luat-ho-tich-2026', effective_from: '2027-03-01', effective_to: null }],
    law_articles: [{ id: ARTICLE, text: 'Điều 16. Thời hạn đăng ký khai sinh là 60 ngày.' }],
  }
  const calls = []
  const gw = async (_token, path, { method = 'GET', body } = {}) => {
    calls.push({ method, path, body })
    if (path === '/data/rpc/dashboard_stats') return { ...STATS, days: body.days }
    if (path === '/workflow/runtime/process-instances') return { id: `pi-${randomUUID()}` }
    const table = /^\/data\/(\w+)/.exec(path)?.[1]
    if (!tables[table]) throw new Error(`Unexpected gateway request: ${method} ${path}`)
    // An upsert of procedures (publish) merges into the row of the same code, as resolution=merge-duplicates does.
    if (method === 'POST' && table === 'services') {
      for (const r of body) {
        const found = tables.services.find((s) => s.code === r.code)
        if (found) Object.assign(found, structuredClone(r))
        else tables.services.push(structuredClone(r))
      }
      return null
    }
    if (method === 'POST') {
      const made = { ...draftRow(body.kind), ...structuredClone(body) }
      tables[table].push(made)
      return [structuredClone(made)]
    }
    const { rows, select } = query(tables[table], path)
    if (method === 'PATCH') { for (const r of rows) Object.assign(r, structuredClone(body)); return structuredClone(rows) }
    return structuredClone(pick(rows, select))
  }
  return { tables, calls, gw }
}

function fakeAdmin(level = 'sua') {
  const asked = []
  return { asked, levelOf: async (username) => { asked.push(username); return level } }
}

async function start(t, { level = 'sua', admin = fakeAdmin(level), azp = 'vnegov-mcp', ...data } = {}) {
  const recorded = []
  const store = platform(data)
  const app = await buildApp({
    logger: false,
    now: () => NOW,
    crosswalk: CROSSWALK,
    verifyUser: async (header) => { if (!header) throw new HttpError(401, 'Chưa đăng nhập'); return { username: 'lanhdao.so', roles: ['lanh-dao-so'], token: 'user' } },
    verifyClient: async (header, want) => {
      if (!header) throw new HttpError(401, 'Thiếu mã')
      if (azp !== want) throw new HttpError(403, 'Sai máy khách')
      return { azp }
    },
    bffToken: async () => 's',
    gw: store.gw,
    mcpAdmin: admin,
    mcpEvents: { record: async (e) => { recorded.push(e) } },
  })
  t.after(() => app.close())
  const call = (method, url, payload, token = 'Bearer svc') => app.inject({ method, url, headers: token ? { authorization: token } : {}, ...(payload === undefined ? {} : { payload }) })
  return { ...store, admin, recorded, call }
}

const writes = (calls) => calls.filter((c) => c.method !== 'GET')
const ROUTES = [
  ['GET', '/internal/mcp/dashboard'], ['GET', '/internal/mcp/queue'], ['GET', '/internal/mcp/approvals'], ['GET', '/internal/mcp/services/dv.1'],
  ['PUT', '/internal/mcp/services/dv.1', { username: MCP_USER, service: EDITED }], ['POST', '/internal/mcp/services/dv.1/submit', { username: MCP_USER }],
]

test('internal routes refuse a user token', async (t) => {
  const user = await start(t, { azp: 'vnegov-web', services: [{ code: 'dv.1', status: 'xuat-ban', jsonld: SERVICE, draft: null }] })
  const none = await start(t, { services: [{ code: 'dv.1', status: 'xuat-ban', jsonld: SERVICE, draft: null }] })
  for (const [method, url, payload] of ROUTES) {
    const refused = await user.call(method, url, payload, 'Bearer user')
    assert.equal(refused.statusCode, 403, url)
    assert.equal(refused.headers['cache-control'], 'no-store', url)
    assert.equal((await none.call(method, url, payload, null)).statusCode, 401, url)
  }
  for (const s of [user, none]) {
    assert.deepEqual(s.calls, [])
    assert.deepEqual(s.admin.asked, [])
    assert.deepEqual(s.recorded, [])
  }
})

test('dashboard returns the same stats as /api/dashboard', async (t) => {
  const { call, tables } = await start(t, { services: [{ code: 'dv.1', name: 'Đăng ký khai sinh', status: 'xuat-ban', jsonld: SERVICE, draft: null }] })
  tables.service_rules.push({ service_code: 'dv.1', body: { rules: [] } })
  const res = await call('GET', '/internal/mcp/dashboard?days=30')
  assert.equal(res.statusCode, 200)
  assert.equal(res.headers['cache-control'], 'no-store')
  const { lawChanges, ...stats } = res.json()
  const asStaff = async (url) => (await call('GET', url, undefined, 'Bearer user')).json()
  assert.deepEqual(stats, await asStaff('/api/dashboard?days=30'))
  assert.deepEqual(lawChanges, await asStaff('/api/dashboard/law-changes'))
  assert.equal(stats.days, 30)
  assert.deepEqual(lawChanges[0].services, ['dv.1'])
  assert.equal((await call('GET', '/internal/mcp/dashboard')).json().days, 7)
  assert.equal((await call('GET', '/internal/mcp/dashboard?days=14')).statusCode, 400)
})

test('queue never returns contact fields or the tracking code', async (t) => {
  const many = Array.from({ length: 55 }, (_, i) => question(i + 10, 'moi'))
  const long = question(1, 'cho-duyet', { question: 'x'.repeat(300), drafted_by: 'chuyenvien.an', context: {} })
  const { call, calls } = await start(t, {
    questions: [long, question(2, 'dang-soan'), question(3, 'da-tra-loi'), ...many],
    services: [{ code: 'dv.1', name: 'Đăng ký khai sinh', status: 'xuat-ban', jsonld: SERVICE, draft: null }],
  })
  const res = await call('GET', '/internal/mcp/queue')
  assert.equal(res.statusCode, 200)
  assert.equal(res.headers['cache-control'], 'no-store')
  const body = res.json()
  assert.deepEqual(body.counts, { moi: 55, 'dang-soan': 1, 'lam-ro': 0, 'cho-dan': 0, 'cho-duyet': 1 })
  assert.equal(body.items.length, 50)
  for (const item of body.items) assert.deepEqual(Object.keys(item).sort(), ['draftedBy', 'dueAt', 'excerpt', 'id', 'service', 'status'])
  assert.doesNotMatch(res.body, /HD-0000|dan@x\.vn|0900000000/)
  const first = body.items.find((i) => i.id === 'q1')
  assert.deepEqual(first, { id: 'q1', service: null, status: 'cho-duyet', dueAt: long.due_at, draftedBy: 'chuyenvien.an', excerpt: 'x'.repeat(200) })
  assert.deepEqual(body.items.find((i) => i.id === 'q2').service, { code: 'dv.1', name: 'Đăng ký khai sinh' })
  const asked = calls.filter((c) => c.path.startsWith('/data/questions'))
  assert.ok(asked.length > 0)
  for (const { path } of asked) {
    const columns = decodeURIComponent(/[?&]select=([^&]+)/.exec(path)[1]).split(',').map((c) => c.split(':').pop().split('->>')[0])
    for (const banned of ['code', 'notify_email', 'email', 'phone', '*']) assert.ok(!columns.includes(banned), `${banned} in ${path}`)
  }
  const waiting = (await call('GET', '/internal/mcp/queue?status=cho-duyet')).json()
  assert.deepEqual(waiting.items.map((i) => i.id), ['q1'])
  assert.equal(waiting.counts.moi, 55)
  assert.equal((await call('GET', '/internal/mcp/queue?status=da-tra-loi')).statusCode, 400)
})

test('the queue excerpt hides an address or a phone number the citizen typed', async (t) => {
  const typed = question(1, 'moi', { question: `Tôi là An, email an.nguyen@x.vn, số 0901 234 567, hỏi về khai sinh. ${'y'.repeat(300)}` })
  const { call } = await start(t, { questions: [typed] })
  const res = await call('GET', '/internal/mcp/queue')
  const [item] = res.json().items
  assert.doesNotMatch(item.excerpt, /an\.nguyen@x\.vn|0901 234 567/)
  assert.match(item.excerpt, /^Tôi là An, email \[đã ẩn\], số \[đã ẩn\], hỏi về khai sinh\./)
  assert.equal(item.excerpt.length, 200)
})

test('approvals lists the waiting drafts without their bodies and counts the waiting questions', async (t) => {
  const bundle = randomUUID()
  const waiting = draftRow('thu-tuc', { status: 'cho-duyet', bundle, body: EDITED, drafted_by: MCP_USER })
  const { call } = await start(t, { drafts: [waiting, draftRow('quy-tac')], questions: [question(1, 'cho-duyet'), question(2, 'cho-duyet'), question(3, 'moi')] })
  const res = await call('GET', '/internal/mcp/approvals')
  assert.equal(res.statusCode, 200)
  assert.equal(res.headers['cache-control'], 'no-store')
  assert.deepEqual(res.json(), { drafts: [{ kind: 'thu-tuc', ref: 'dv.1', draftedBy: MCP_USER, bundle, updatedAt: waiting.updated_at }], questions: 2 })
})

test('a full procedure shows the version in use and the draft with who saved it', async (t) => {
  const { call } = await start(t, {
    services: [
      { code: 'dv.1', status: 'xuat-ban', jsonld: SERVICE, draft: EDITED, updated_by: 'chuyenvien.an' },
      { code: 'dv.2', status: 'xuat-ban', jsonld: SERVICE, draft: null, updated_by: 'chuyenvien.an' },
      { code: 'dv.3', status: 'nhap', jsonld: EDITED, draft: EDITED, updated_by: 'chuyenvien.an' },
    ],
  })
  const res = await call('GET', '/internal/mcp/services/dv.1')
  assert.equal(res.statusCode, 200)
  assert.equal(res.headers['cache-control'], 'no-store')
  assert.deepEqual(res.json(), { code: 'dv.1', status: 'xuat-ban', live: SERVICE, draft: EDITED, draftBy: 'chuyenvien.an' })
  assert.deepEqual((await call('GET', '/internal/mcp/services/dv.2')).json(), { code: 'dv.2', status: 'xuat-ban', live: SERVICE, draft: null, draftBy: null })
  // A procedure never published has nothing in force, though its row was created with jsonld equal to the draft.
  assert.equal((await call('GET', '/internal/mcp/services/dv.3')).json().live, null)
  const missing = await call('GET', '/internal/mcp/services/dv.9')
  assert.equal(missing.statusCode, 404)
  assert.equal(missing.json().message, 'Không tìm thấy thủ tục')
})

test('write refused when level is doc at Keycloak', async (t) => {
  for (const level of ['doc', null]) {
    const { call, calls, recorded, admin } = await start(t, { level, services: [{ code: 'dv.1', status: 'xuat-ban', jsonld: SERVICE, draft: EDITED, updated_by: MCP_USER }] })
    for (const [method, url, payload] of ROUTES.slice(4)) {
      const res = await call(method, url, payload)
      assert.equal(res.statusCode, 403, `${level} ${url}`)
      assert.equal(res.json().message, READ_ONLY)
    }
    assert.deepEqual(admin.asked, [MCP_USER, MCP_USER])
    assert.deepEqual(calls, [], 'the level is checked before the platform is read')
    assert.deepEqual(recorded, [])
  }
})

test('save refuses an unknown code', async (t) => {
  const { call, calls, recorded } = await start(t)
  const res = await call('PUT', '/internal/mcp/services/dv.1', { username: MCP_USER, service: EDITED })
  assert.equal(res.statusCode, 404)
  assert.equal(res.json().message, 'Chưa có thủ tục mã này. Tạo thủ tục mới ở Xưởng.')
  assert.deepEqual(writes(calls), [])
  assert.deepEqual(recorded, [])
})

test('save refuses a draft someone else saved', async (t) => {
  const { call, calls, tables } = await start(t, { services: [{ code: 'dv.1', status: 'xuat-ban', jsonld: SERVICE, draft: SERVICE, updated_by: 'chuyenvien.an' }] })
  const res = await call('PUT', '/internal/mcp/services/dv.1', { username: MCP_USER, service: EDITED })
  assert.equal(res.statusCode, 409)
  assert.equal(res.json().message, 'Thủ tục đang được chuyenvien.an soạn ở Xưởng.')
  assert.deepEqual(writes(calls), [])
  assert.deepEqual(tables.services[0].draft, SERVICE)
})

test('save lets the same account continue', async (t) => {
  const { call, tables } = await start(t, { services: [
    { code: 'dv.1', status: 'xuat-ban', jsonld: SERVICE, draft: SERVICE, updated_by: MCP_USER },
    { code: 'dv.2', status: 'xuat-ban', jsonld: { ...SERVICE, identifier: 'dv.2' }, draft: null, updated_by: 'chuyenvien.an' },
  ] })
  const res = await call('PUT', '/internal/mcp/services/dv.1', { username: MCP_USER, service: EDITED })
  assert.equal(res.statusCode, 200)
  assert.equal(res.headers['cache-control'], 'no-store')
  assert.deepEqual(res.json(), { code: 'dv.1', saved: true })
  assert.deepEqual([tables.services[0].draft, tables.services[0].draft_by, tables.services[0].updated_by, tables.services[0].jsonld], [EDITED, MCP_USER, MCP_USER, SERVICE])
  // With no draft open, any edit account may start one.
  const fresh = { ...EDITED, identifier: 'dv.2' }
  assert.equal((await call('PUT', '/internal/mcp/services/dv.2', { username: MCP_USER, service: fresh })).statusCode, 200)
  assert.deepEqual([tables.services[1].draft, tables.services[1].updated_by], [fresh, MCP_USER])
})

test('save logs a draft event with the code', async (t) => {
  const { call, calls, recorded } = await start(t, { services: [{ code: 'dv.1', status: 'xuat-ban', jsonld: SERVICE, draft: null }] })
  assert.equal((await call('PUT', '/internal/mcp/services/dv.1', { username: MCP_USER, service: EDITED })).statusCode, 200)
  assert.deepEqual(recorded, [{ kind: 'draft', username: MCP_USER, ref: 'dv.1' }])
  // The Xưởng's checks refuse a body whose code, name or place of submission is wrong: nothing written, nothing logged.
  const bad = await call('PUT', '/internal/mcp/services/dv.1', { username: MCP_USER, service: { ...EDITED, identifier: 'dv.2', name: ' ', 'x:jurisdiction': 'x' } })
  assert.equal(bad.statusCode, 400)
  assert.deepEqual(bad.json().errors, ['Mã thủ tục không hợp lệ hoặc không khớp đường dẫn', 'Thiếu tên thủ tục', 'Nơi nộp phải là "noi-cu-tru" hoặc "bat-ky"'])
  assert.equal(writes(calls).length, 1)
  assert.equal(recorded.length, 1)
})

test('submit logs a draft event with the code, and a refused submit logs nothing', async (t) => {
  const { call, recorded } = await start(t, { services: [{ code: 'dv.1', status: 'xuat-ban', jsonld: SERVICE, draft: EDITED, updated_by: MCP_USER }] })
  assert.equal((await call('POST', '/internal/mcp/services/dv.1/submit', { username: MCP_USER })).statusCode, 200)
  assert.deepEqual(recorded, [{ kind: 'draft', username: MCP_USER, ref: 'dv.1' }])
  const other = await start(t, { services: [{ code: 'dv.1', status: 'xuat-ban', jsonld: SERVICE, draft: EDITED, updated_by: 'chuyenvien.an' }] })
  assert.equal((await other.call('POST', '/internal/mcp/services/dv.1/submit', { username: MCP_USER })).statusCode, 409)
  assert.deepEqual(other.recorded, [])
})

test('submit refuses when another part is open', async (t) => {
  for (const [kind, label] of [['quy-tac', 'Quy tắc'], ['quy-trinh', 'Quy trình']]) {
    const { call, calls } = await start(t, {
      services: [{ code: 'dv.1', status: 'xuat-ban', jsonld: SERVICE, draft: EDITED, updated_by: MCP_USER }],
      drafts: [draftRow(kind, { status: 'tra-ve' })],
    })
    const res = await call('POST', '/internal/mcp/services/dv.1/submit', { username: MCP_USER })
    assert.equal(res.statusCode, 409, kind)
    assert.equal(res.json().message, `Thủ tục còn phần ${label} đang soạn ở Xưởng; gửi duyệt ở Xưởng.`)
    assert.deepEqual(writes(calls), [])
  }
})

test('submit refuses a draft of another account', async (t) => {
  for (const service of [{ draft: EDITED, updated_by: 'chuyenvien.an' }, { draft: null, updated_by: MCP_USER }]) {
    const { call, calls } = await start(t, { services: [{ code: 'dv.1', status: 'xuat-ban', jsonld: SERVICE, ...service }] })
    const res = await call('POST', '/internal/mcp/services/dv.1/submit', { username: MCP_USER })
    assert.equal(res.statusCode, 409)
    assert.equal(res.json().message, 'Bản nháp này không phải của tài khoản này.')
    assert.deepEqual(writes(calls), [])
  }
  const missing = await start(t)
  assert.equal((await missing.call('POST', '/internal/mcp/services/dv.1/submit', { username: MCP_USER })).statusCode, 404)
})

test('submit sends a bundle with no effective date', async (t) => {
  const { call, tables } = await start(t, { services: [{ code: 'dv.1', status: 'xuat-ban', jsonld: SERVICE, draft: EDITED, updated_by: MCP_USER }] })
  const res = await call('POST', '/internal/mcp/services/dv.1/submit', { username: MCP_USER })
  assert.equal(res.statusCode, 200, res.body)
  assert.equal(res.headers['cache-control'], 'no-store')
  const { bundle, submitted } = res.json()
  assert.deepEqual(submitted, ['thu-tuc'])
  assert.deepEqual(tables.drafts.map((d) => [d.kind, d.ref, d.status, d.effective_from, d.drafted_by, d.bundle]), [['thu-tuc', 'dv.1', 'cho-duyet', null, MCP_USER, bundle]])
  assert.deepEqual(tables.drafts[0].body, EDITED)
  assert.ok(tables.drafts[0].process_instance_id)
})

test('an approver publishing does not take over the draft of the MCP account', async (t) => {
  const { call, gw, tables } = await start(t, { services: [{ code: 'dv.1', status: 'xuat-ban', jsonld: SERVICE, draft: null, updated_by: 'chuyenvien.an' }] })
  assert.equal((await call('PUT', '/internal/mcp/services/dv.1', { username: MCP_USER, service: EDITED })).statusCode, 200)
  // A Lãnh đạo publishes another body while the account's draft is open: the draft stays, updated_by names the approver.
  await publish('s', { ...SERVICE, name: 'Đăng ký khai sinh (bản duyệt)' }, 'lanhdao.so', { gw, sync: async () => {} })
  assert.deepEqual([tables.services[0].draft, tables.services[0].draft_by, tables.services[0].updated_by], [EDITED, MCP_USER, 'lanhdao.so'])
  assert.equal((await call('GET', '/internal/mcp/services/dv.1')).json().draftBy, MCP_USER)
  assert.equal((await call('PUT', '/internal/mcp/services/dv.1', { username: MCP_USER, service: EDITED })).statusCode, 200)
  const sent = await call('POST', '/internal/mcp/services/dv.1/submit', { username: MCP_USER })
  assert.equal(sent.statusCode, 200, sent.body)
  // And the account still may not write over a draft another officer saved, whoever published last.
  tables.services[0].draft_by = 'chuyenvien.an'
  const taken = await call('PUT', '/internal/mcp/services/dv.1', { username: MCP_USER, service: EDITED })
  assert.equal(taken.statusCode, 409)
  assert.equal(taken.json().message, 'Thủ tục đang được chuyenvien.an soạn ở Xưởng.')
})
