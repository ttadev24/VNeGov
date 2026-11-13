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
import { buildApp } from '../index.js'
import { HttpError } from '../forms.js'
import { staffAny, cvOnly, ldOnly } from '../roles.js'

const NO_ROLE = 'Tài khoản không có quyền này'
const GUARDED = ['/api/designer', '/api/mcp/']

// Workshop reads: both department roles. Workshop writes: chuyên viên. MCP access: lãnh đạo.
const STAFF_ROUTES = [
  'GET /api/designer/services',
  'GET /api/designer/articles',
  'GET /api/designer/lookup/:code',
  'GET /api/designer/services/:code/readings',
]
const CV_ROUTES = [
  'PUT /api/designer/services/:code',
  'POST /api/designer/services/:code/publish',
  'POST /api/designer/services/:code/readings',
  'POST /api/designer/services/:code/readings/:id/apply',
]
const LD_ROUTES = [
  'GET /api/mcp/status',
  'GET /api/mcp/access',
  'GET /api/mcp/events',
  'POST /api/mcp/access',
  'POST /api/mcp/access/:id/grant',
  'POST /api/mcp/access/:id/revoke',
]

async function start(t, roles) {
  const routes = []
  const app = await buildApp({
    logger: false,
    verifyUser: async (header) => { if (!header) throw new HttpError(401, 'Chưa đăng nhập'); return { username: 'chuyenvien.an', roles, token: 'user' } },
    bffToken: async () => 's',
    gw: async () => [],
    onRoute: (r) => routes.push(r),
  })
  t.after(() => app.close())
  const call = (key) => {
    const [method, url] = key.split(' ')
    const path = url.replace(':code', '9.000001').replace(':id', 'u1')
    return app.inject({ method, url: path, headers: { authorization: 'Bearer x' }, ...(method === 'GET' ? {} : { payload: {} }) })
  }
  return { routes, call }
}

const uses = (r, guard) => r.preHandler === guard || (Array.isArray(r.preHandler) && r.preHandler.includes(guard))
const keys = (routes, guard) => routes.filter((r) => r.method !== 'HEAD' && uses(r, guard)).map((r) => `${r.method} ${r.url}`)

test('every workshop and MCP access route uses one of the three guards', async (t) => {
  const { routes } = await start(t, [])
  assert.ok(routes.length > 0)
  const unguarded = routes.filter((r) => GUARDED.some((p) => r.url.startsWith(p)) && ![staffAny, cvOnly, ldOnly].some((g) => uses(r, g)))
  assert.deepEqual(unguarded.map((r) => `${r.method} ${r.url}`), [])
})

test('the route table matches the guards', async (t) => {
  const { routes } = await start(t, [])
  assert.deepEqual(new Set(keys(routes, staffAny)), new Set(STAFF_ROUTES))
  assert.deepEqual(new Set(keys(routes, cvOnly)), new Set(CV_ROUTES))
  assert.deepEqual(new Set(keys(routes, ldOnly)), new Set(LD_ROUTES))
})

test('a token without a department role is refused every guarded route', async (t) => {
  const { call } = await start(t, [])
  for (const key of [...STAFF_ROUTES, ...CV_ROUTES, ...LD_ROUTES]) {
    const res = await call(key)
    assert.equal(res.statusCode, 403, key)
    assert.equal(res.json().message, NO_ROLE, key)
  }
})

test('chuyen-vien-so reaches the workshop reads and writes and is refused the MCP routes', async (t) => {
  const { call } = await start(t, ['chuyen-vien-so'])
  for (const key of [...STAFF_ROUTES, ...CV_ROUTES]) assert.notEqual((await call(key)).statusCode, 403, key)
  for (const key of LD_ROUTES) assert.equal((await call(key)).statusCode, 403, key)
})

test('lanh-dao-so reads the workshop, is refused its writes and reaches the MCP routes', async (t) => {
  const { call } = await start(t, ['lanh-dao-so'])
  for (const key of STAFF_ROUTES) assert.notEqual((await call(key)).statusCode, 403, key)
  for (const key of CV_ROUTES) assert.equal((await call(key)).statusCode, 403, key)
  for (const key of LD_ROUTES) assert.notEqual((await call(key)).statusCode, 403, key)
})
