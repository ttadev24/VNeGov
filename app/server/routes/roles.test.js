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
import { BO_ONLY, BO_READ_ONLY, boOnly, designerAny, designerOnly } from '../designer.js'

const NO_ROLE = 'Chỉ người thiết kế thủ tục được dùng chức năng này'
const GUARDED = ['/api/designer', '/api/packages', '/api/sources', '/api/publishers', '/api/law-impact', '/api/law-updates', '/api/mcp/']

// The first row of the table in docs/design/2026-11-10-xuong-ban-do-design.md, section 5.
const READ_ROUTES = [
  'GET /api/designer/services',
  'GET /api/designer/articles',
  'GET /api/designer/lookup/:code',
  'POST /api/designer/flow-check',
  'POST /api/designer/certificate-preview',
  'GET /api/designer/services/:code/readings',
  'GET /api/packages',
  'GET /api/packages/signer',
  'GET /api/packages/installed',
  'GET /api/packages/updates',
  'GET /api/packages/preview',
  'GET /api/packages/compare',
  'GET /api/packages/versions',
  'GET /api/sources',
  'GET /api/law-impact',
  'GET /api/law-updates',
  'GET /api/law-updates/:id',
  'GET /api/mcp/status',
  'GET /api/mcp/access',
  'GET /api/mcp/events',
]

// The only routes the Bộ writes (M07 D13), and the Sở cannot.
const BO_ROUTES = [
  'POST /api/law-updates',
  'POST /api/law-updates/:id/resume',
  'POST /api/law-updates/:id/items/:old/decision',
  'PUT /api/law-updates/:id/notes/:code',
  'POST /api/law-updates/:id/approve',
  'POST /api/law-updates/:id/publish',
]

// Same as app/web/lib/roles.test.js: change both together.
const ACCESS_CASES = [[['designer'], 'so'], [['designer-bo'], 'bo'], [['designer', 'designer-bo'], 'so'], [['citizen'], null], [[], null]]

async function start(t, roles) {
  const routes = []
  const app = await buildApp({
    logger: false,
    verifyUser: async (header) => { if (!header) throw new HttpError(401, 'Chưa đăng nhập'); return { username: 'quantri.bo', roles, token: 'user' } },
    bffToken: async () => 's',
    gw: async () => [],
    onRoute: (r) => routes.push(r),
  })
  t.after(() => app.close())
  const call = (key) => {
    const [method, url] = key.split(' ')
    const path = url.replace(':code', '9.000001').replace(':id', '00000000-0000-0000-0000-000000000000').replace(':old', 'luat-a%2Fdieu-5')
    return app.inject({ method, url: path, headers: { authorization: 'Bearer x' }, ...(method === 'GET' ? {} : { payload: {} }) })
  }
  return { routes, call }
}

const uses = (r, guard) => r.preHandler === guard.preHandler || (Array.isArray(r.preHandler) && r.preHandler.includes(guard.preHandler))
const keys = (routes, guard) => routes.filter((r) => r.method !== 'HEAD' && uses(r, guard)).map((r) => `${r.method} ${r.url}`)

test('every workshop, store and law update route uses one of the three guards', async (t) => {
  const { routes } = await start(t, ['designer'])
  assert.ok(routes.length > 0)
  const unguarded = routes.filter((r) => GUARDED.some((p) => r.url.startsWith(p)) && ![designerOnly, designerAny, boOnly].some((g) => uses(r, g)))
  assert.deepEqual(unguarded.map((r) => `${r.method} ${r.url}`), [])
})

test('the read and try routes are exactly the designerAny ones', async (t) => {
  const { routes } = await start(t, ['designer'])
  assert.deepEqual(new Set(keys(routes, designerAny)), new Set(READ_ROUTES))
})

test('the Bộ-only routes are exactly the boOnly ones', async (t) => {
  const { routes } = await start(t, ['designer-bo'])
  assert.deepEqual(new Set(keys(routes, boOnly)), new Set(BO_ROUTES))
})

test('a Sở designer and a citizen are refused every Bộ-only route; the Bộ passes the guard', async (t) => {
  for (const roles of [['designer'], ['citizen'], []]) {
    const { call } = await start(t, roles)
    for (const key of BO_ROUTES) {
      const res = await call(key)
      assert.equal(res.statusCode, 403, `${roles} ${key}`)
      assert.equal(res.json().message, BO_ONLY, `${roles} ${key}`)
    }
  }
  const { call } = await start(t, ['designer-bo'])
  for (const key of BO_ROUTES) {
    const { statusCode } = await call(key)
    // An empty body or an unknown update is refused by the route itself, never by the guard.
    assert.ok([400, 404, 409].includes(statusCode), `${key} answered ${statusCode}`)
  }
})

test('a Bộ designer is refused every write route with its own sentence', async (t) => {
  const { routes, call } = await start(t, ['designer-bo'])
  const writes = keys(routes, designerOnly)
  assert.ok(writes.length > 0)
  for (const key of writes) {
    const res = await call(key)
    assert.equal(res.statusCode, 403, key)
    assert.equal(res.json().message, BO_READ_ONLY, key)
  }
})

test('a Bộ designer reaches every read route', async (t) => {
  const { call } = await start(t, ['designer-bo'])
  for (const key of READ_ROUTES) {
    const { statusCode } = await call(key)
    assert.ok(statusCode !== 403 && statusCode !== 401, `${key} answered ${statusCode}`)
  }
})

test('ACCESS_CASES: designerAny lets Sở and Bộ in, designerOnly only Sở', async () => {
  const passes = async (guard, roles) => {
    try {
      await guard.preHandler({ user: { roles } })
      return { ok: true }
    } catch (e) {
      assert.equal(e.status, 403)
      return { ok: false, message: e.message }
    }
  }
  for (const [roles, access] of ACCESS_CASES) {
    const any = await passes(designerAny, roles)
    const only = await passes(designerOnly, roles)
    assert.equal(any.ok, access !== null, `designerAny ${roles}`)
    assert.equal(only.ok, access === 'so', `designerOnly ${roles}`)
    if (access === null) {
      assert.equal(any.message, NO_ROLE)
      assert.equal(only.message, NO_ROLE)
    }
    if (access === 'bo') assert.equal(only.message, BO_READ_ONLY)
    const bo = await passes(boOnly, roles)
    assert.equal(bo.ok, roles.includes('designer-bo'), `boOnly ${roles}`)
    if (!bo.ok) assert.equal(bo.message, BO_ONLY)
  }
})
