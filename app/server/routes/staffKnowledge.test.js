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

const ARTICLE = 'luat-ho-tich-2014/dieu-5'
const crosswalk = { from: 'luat-ho-tich-2014', to: 'luat-ho-tich-2026', rows: [{ from: { article: 5 }, to: [{ article: 3 }], change: 'giu-nguyen', confidence: 'cao' }] }
const tables = {
  laws: [
    { slug: 'luat-ho-tich-2014', number: '60/2014/QH13', title: 'Luật Hộ tịch', effective_from: '2016-01-01', effective_to: '2027-02-28' },
    { slug: 'luat-ho-tich-2026', number: '01/2026/QH16', title: 'Luật Hộ tịch', effective_from: '2027-03-01', effective_to: null },
  ],
  services: [{ code: '1.004873', name: 'Xác nhận tình trạng hôn nhân' }],
  knowledge_items: [{ id: 'KT-0001', title: 'Hỏi', answer: 'Đáp', citations: [{ kind: 'law', id: ARTICLE }], service_code: '1.004873', drafted_by: 'a', approved_by: 'b', approved_at: '2026-10-01T00:00:00Z', replaced_by: null }],
}

async function start(t, { roles = ['chuyen-vien-so'], ...deps } = {}) {
  const calls = []
  const app = await buildApp({
    logger: false,
    verifyUser: async (header) => { if (!header) throw new HttpError(401, 'Chưa đăng nhập'); return { username: 'u', roles, token: 'user' } },
    bffToken: async () => 's',
    crosswalk,
    now: () => new Date('2026-11-30T18:00:00Z'),
    gw: async (_token, path) => {
      calls.push(path)
      return tables[/^\/data\/(\w+)/.exec(path)[1]] ?? []
    },
    ...deps,
  })
  t.after(() => app.close())
  const get = (url, headers = { authorization: 'Bearer x' }) => app.inject({ method: 'GET', url, headers })
  return { get, calls }
}

test('the graph is read for today in Vietnam, once per table, and never cached', async (t) => {
  const { get, calls } = await start(t)
  const res = await get('/api/knowledge/graph')
  assert.equal(res.statusCode, 200)
  assert.equal(res.headers['cache-control'], 'no-store')
  const body = res.json()
  assert.deepEqual([body.asOf, body.today, body.crosswalkFailed], ['2026-12-01', '2026-12-01', false])
  assert.deepEqual([body.items[0].id, body.items[0].status, body.crosswalk], ['KT-0001', 'sap-het', []])
  assert.deepEqual(calls.sort(), [
    '/data/knowledge_items?select=id,title,citations,service_code,replaced_by',
    '/data/laws?select=slug,number,title,effective_from,effective_to',
    '/data/services?select=code,name',
  ])
})

test('the graph of a later day shows what the article became', async (t) => {
  const { get, calls } = await start(t, { roles: ['lanh-dao-so'] })
  const body = (await get('/api/knowledge/graph?asOf=2027-03-01')).json()
  assert.deepEqual([body.asOf, body.today], ['2027-03-01', '2026-12-01'])
  assert.deepEqual(body.crosswalk, [{ from: ARTICLE, to: ['luat-ho-tich-2026/dieu-3'], changes: ['giu-nguyen'], confidence: 'cao' }])
  assert.ok(!calls.some((path) => path.includes('2027')), 'the day never enters a gateway path')
})

test('the table of the repository is read when none is given', async (t) => {
  const { get } = await start(t, { crosswalk: undefined })
  const body = (await get('/api/knowledge/graph?asOf=2027-03-01')).json()
  assert.equal(body.crosswalkFailed, false)
  assert.ok(body.crosswalk[0].to.length)
})

test('a table that cannot be read leaves the map without it and is tried again', async (t) => {
  let reads = 0
  const readCrosswalk = () => { reads += 1; if (reads === 1) throw new Error('broken'); return crosswalk }
  const { get } = await start(t, { crosswalk: undefined, readCrosswalk })
  const first = (await get('/api/knowledge/graph?asOf=2027-03-01')).json()
  assert.deepEqual([first.crosswalkFailed, first.crosswalk, first.items.length], [true, [], 1])
  for (let i = 0; i < 2; i += 1) assert.equal((await get('/api/knowledge/graph?asOf=2027-03-01')).json().crosswalk.length, 1)
  assert.equal(reads, 2)
})

test('a malformed day is 400', async (t) => {
  const { get, calls } = await start(t)
  for (const query of ['asOf=mai', 'asOf=2027-02-30', 'asOf=1999-01-01', 'asOf=2027-03-01&asOf=2027-03-02', 'asOf=2027-03-01%26select%3D*']) {
    assert.equal((await get(`/api/knowledge/graph?${query}`)).statusCode, 400, query)
  }
  assert.deepEqual(calls, [])
})

test('a citizen is refused', async (t) => {
  for (const roles of [['citizen'], []]) {
    const { get, calls } = await start(t, { roles })
    assert.equal((await get('/api/knowledge/graph')).statusCode, 403, roles.join() || 'no role')
    assert.equal((await get('/api/knowledge/graph', {})).statusCode, 401)
    assert.deepEqual(calls, [])
  }
})

test('GET /api/knowledge/KT-0001 still reads one entry', async (t) => {
  const { get } = await start(t)
  const res = await get('/api/knowledge/KT-0001')
  assert.equal(res.statusCode, 200)
  assert.deepEqual([res.json().id, res.json().answer, res.json().status], ['KT-0001', 'Đáp', 'gan-co'])
})
