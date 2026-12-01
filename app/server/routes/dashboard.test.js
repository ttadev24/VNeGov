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

const NO_ROLE = 'Tài khoản không có quyền này'
const crosswalk = { from: 'luat-ho-tich-2014', to: 'luat-ho-tich-2026', rows: [{ id: 'ht-5-1', from: { article: 5 }, to: [{ article: 3 }], change: 'giu-nguyen' }] }
const tables = {
  laws: [
    { slug: 'luat-ho-tich-2014', effective_from: '2016-01-01', effective_to: '2027-02-28' },
    { slug: 'luat-ho-tich-2026', effective_from: '2027-03-01', effective_to: null },
  ],
  services: [
    { code: '1.004873', name: 'Xác nhận tình trạng hôn nhân', jsonld: { legislation: ['luat-ho-tich-2014/dieu-5'] } },
    { code: '2.000815', name: 'Chứng thực bản sao', jsonld: { legislation: ['nd-23-2015/dieu-5'] } },
  ],
  service_rules: [{ service_code: '1.004873', body: { rules: [{ id: 'ly-hon', basis: { article: 'luat-ho-tich-2014/dieu-11' } }] } }],
  knowledge_items: [{ id: 'KT-0001', citations: [{ kind: 'law', id: 'luat-ho-tich-2014/dieu-5' }] }],
}
const STATS = { days: 7, asked: 10, by_day: [], outcomes: {}, pending: { count: 2, overdue: 1 }, checklists: {}, top_services: [], top_wards: [] }

async function start(t, { roles = ['lanh-dao-so'], verify = { ok: true, events: 3, first_broken_seq: null } } = {}) {
  const calls = []
  const app = await buildApp({
    logger: false,
    verifyUser: async (header) => { if (!header) throw new HttpError(401, 'Chưa đăng nhập'); return { username: 'u', roles, token: 'user' } },
    bffToken: async () => 's',
    crosswalk,
    now: () => new Date('2026-11-13T05:00:00Z'),
    gw: async (_token, path, { method = 'GET', body } = {}) => {
      calls.push({ method, path, body })
      if (path === '/data/rpc/dashboard_stats') return STATS
      if (path === '/data/rpc/verify_ledger') return verify
      return tables[/^\/data\/(\w+)/.exec(path)[1]] ?? []
    },
  })
  t.after(() => app.close())
  const call = (method, url) => app.inject({ method, url, headers: { authorization: 'Bearer x' } })
  return { call, calls }
}

test('verify needs lanh-dao-so', async (t) => {
  for (const [roles, status] of [[['lanh-dao-so'], 200], [['chuyen-vien-so'], 403], [['citizen'], 403], [[], 403]]) {
    const { call, calls } = await start(t, { roles })
    const res = await call('POST', '/api/ledger/verify')
    assert.equal(res.statusCode, status, roles.join() || 'no role')
    if (status === 403) {
      assert.equal(res.json().message, NO_ROLE)
      assert.ok(!calls.some((c) => c.path === '/data/rpc/verify_ledger'), 'the ledger is not read for a refused caller')
    }
  }
})

test('verify returns the result of rpc/verify_ledger unchanged', async (t) => {
  const broken = { ok: false, events: 5, first_broken_seq: 4 }
  const { call } = await start(t, { verify: broken })
  assert.deepEqual((await call('POST', '/api/ledger/verify')).json(), broken)
})

test('the dashboard answers both staff roles and refuses others', async (t) => {
  for (const [roles, status] of [[['chuyen-vien-so'], 200], [['lanh-dao-so'], 200], [['citizen'], 403]]) {
    const { call } = await start(t, { roles })
    assert.equal((await call('GET', '/api/dashboard?days=7')).statusCode, status, roles.join())
    assert.equal((await call('GET', '/api/dashboard/law-changes')).statusCode, status, roles.join())
  }
})

test('GET /api/dashboard passes the window to dashboard_stats and adds the rule coverage', async (t) => {
  const { call, calls } = await start(t)
  const body = (await call('GET', '/api/dashboard?days=30')).json()
  assert.deepEqual(calls.find((c) => c.path === '/data/rpc/dashboard_stats').body, { days: 30 })
  assert.equal(body.asked, 10)
  assert.deepEqual([body.coverage.services, body.coverage.withRules, body.coverage.missing.map((s) => s.code)], [2, 1, ['2.000815']])
})

test('days defaults to 7 and any other window is refused', async (t) => {
  const { call, calls } = await start(t)
  assert.equal((await call('GET', '/api/dashboard')).statusCode, 200)
  assert.equal(calls.find((c) => c.path === '/data/rpc/dashboard_stats').body.days, 7)
  for (const days of ['0', '14', '91', 'x', '7.5']) assert.equal((await call('GET', `/api/dashboard?days=${days}`)).statusCode, 400, days)
})

test('GET /api/dashboard/law-changes counts procedures, rules and items citing the old law as of today', async (t) => {
  const { call } = await start(t)
  const [change] = (await call('GET', '/api/dashboard/law-changes')).json()
  assert.equal(change.toLaw, 'luat-ho-tich-2026')
  assert.equal(change.daysLeft, 108)
  assert.deepEqual([change.services, change.rules, change.items], [['1.004873'], ['1.004873/ly-hon'], ['KT-0001']])
})

test('a gateway failure is an error response, never an empty dashboard', async (t) => {
  const app = await buildApp({
    logger: false,
    verifyUser: async () => ({ username: 'u', roles: ['lanh-dao-so'], token: 'user' }),
    bffToken: async () => 's',
    gw: async () => { throw new HttpError(502, 'Nền tảng từ chối yêu cầu') },
  })
  t.after(() => app.close())
  const res = await app.inject({ method: 'GET', url: '/api/dashboard', headers: { authorization: 'Bearer x' } })
  assert.equal(res.statusCode, 502)
})
