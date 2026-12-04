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
import { staffAny, cvOnly, ldOnly } from '../roles.js'

const NO_ROLE = 'Tài khoản không có quyền này'
const GUARDED = ['/api/designer', '/api/mcp/', '/api/questions', '/api/approvals', '/api/drafts', '/api/bundles', '/api/knowledge', '/api/readings', '/api/doc-types', '/api/rules', '/api/dashboard', '/api/ledger', '/api/agents']

// Reads (and the rule trials, which change nothing): both department roles. Writes and AI suggestions: chuyên viên.
// Approving, returning, the approvals queue, the ledger check and MCP access: lãnh đạo.
const STAFF_ROUTES = [
  'GET /api/questions',
  'GET /api/questions/clusters',
  'GET /api/questions/:id',
  'GET /api/drafts',
  'GET /api/knowledge',
  'GET /api/knowledge/:id',
  'GET /api/knowledge/graph',
  'GET /api/designer/services',
  'GET /api/designer/articles',
  'GET /api/designer/lookup/:code',
  'GET /api/designer/services/:code/readings',
  'GET /api/designer/services/:code/readings/:id',
  'GET /api/readings/:id/source',
  'GET /api/designer/services/:code/check',
  'GET /api/designer/workflow/sources/:sha256',
  'GET /api/designer/services/:code/workflow',
  'GET /api/doc-types',
  'GET /api/rules/:code',
  'GET /api/rules/:code/suggestions',
  'POST /api/rules/:code/try',
  'POST /api/rules/:code/check',
  'GET /api/dashboard',
  'GET /api/dashboard/law-changes',
  'GET /api/designer/trial-samples',
  'POST /api/designer/trial-files',
  'POST /api/designer/services/:code/trials',
  'GET /api/designer/trials/:id',
  'POST /api/designer/trials/:id/choose',
  'DELETE /api/designer/trials/:id',
  'GET /api/designer/services/:code/trials/latest',
  'GET /api/designer/services/:code/trials/source',
  'GET /api/agents',
  'GET /api/agents/skills/:name',
  'GET /api/designer/agent/runs/:id/events',
  'GET /api/designer/services/:code/agent/runs',
]
const CV_ROUTES = [
  'GET /api/questions/clusters/:id/attach',
  'POST /api/questions/attach',
  'POST /api/questions/:id/classify',
  'POST /api/questions/:id/draft-ai',
  'PUT /api/questions/:id/draft',
  'POST /api/questions/:id/ask-citizen',
  'POST /api/questions/:id/clarify',
  'POST /api/questions/:id/clear',
  'POST /api/questions/:id/close',
  'POST /api/questions/:id/suggest-ai',
  'PUT /api/questions/:id/service',
  'POST /api/questions/:id/submit',
  'POST /api/drafts',
  'PUT /api/drafts/:id',
  'POST /api/drafts/:id/submit',
  'POST /api/designer/services/:code/submit',
  'POST /api/designer/services/:code/reset',
  'POST /api/knowledge/:id/revise',
  'PUT /api/designer/services/:code',
  'PUT /api/designer/services/:code/readings/:id/decisions/:key',
  'POST /api/designer/services/:code/readings/:id/apply',
  'POST /api/designer/services/:code/readings/:id/dismiss',
  'POST /api/designer/services/:code/workflow/sources',
  'POST /api/rules/:code/suggest',
  'PUT /api/rules/:code/suggestions/:article',
  'POST /api/designer/agent/files',
  'POST /api/designer/services/:code/agent/runs',
  'POST /api/designer/agent/runs/:id/answer',
  'POST /api/designer/agent/runs/:id/retry',
  'POST /api/designer/agent/runs/:id/messages',
  'POST /api/designer/agent/runs/:id/cancel',
]
const LD_ROUTES = [
  'POST /api/questions/:id/approve',
  'POST /api/questions/:id/return',
  'GET /api/approvals',
  'POST /api/drafts/:id/approve',
  'POST /api/drafts/:id/return',
  'POST /api/bundles/:id/approve',
  'POST /api/bundles/:id/return',
  'POST /api/ledger/verify',
  'GET /api/mcp/status',
  'GET /api/mcp/access',
  'GET /api/mcp/events',
  'POST /api/mcp/access',
  'POST /api/mcp/access/:id/grant',
  'POST /api/mcp/access/:id/revoke',
  'POST /api/mcp/access/:id/level',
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

test('every department and MCP access route uses one of the three guards', async (t) => {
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

test('chuyen-vien-so reaches the reads and writes and is refused the lãnh đạo routes', async (t) => {
  const { call } = await start(t, ['chuyen-vien-so'])
  for (const key of [...STAFF_ROUTES, ...CV_ROUTES]) assert.notEqual((await call(key)).statusCode, 403, key)
  for (const key of LD_ROUTES) assert.equal((await call(key)).statusCode, 403, key)
})

test('lanh-dao-so reaches the reads, is refused the writes and reaches the lãnh đạo routes', async (t) => {
  const { call } = await start(t, ['lanh-dao-so'])
  for (const key of STAFF_ROUTES) assert.notEqual((await call(key)).statusCode, 403, key)
  for (const key of CV_ROUTES) assert.equal((await call(key)).statusCode, 403, key)
  for (const key of LD_ROUTES) assert.notEqual((await call(key)).statusCode, 403, key)
})
