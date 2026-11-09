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

function fakeAdmin({ count = 0, signIn } = {}) {
  const made = []
  const removed = []
  return {
    made, removed,
    count: async () => count,
    create: async (user) => { made.push(user); return 'u1' },
    signIn: signIn ?? (async () => ({ token: 'a', refreshToken: 'r', idToken: 'i' })),
    list: async () => [],
    remove: async (id) => { removed.push(id) },
  }
}

async function appWith(guestAdmin, guestLimits = { perIpHour: 60, maxActive: 500, maxCases: 3 }) {
  const { buildApp } = await import('../index.js')
  return buildApp({ logger: false, bffToken: async () => 'service', gw: async () => [], guestAdmin, guestLimits })
}
const post = (app) => app.inject({ method: 'POST', url: '/public/guest' })

test('GET /public/guest says whether guests can be made', async () => {
  for (const [admin, available] of [[null, false], [fakeAdmin(), true]]) {
    const app = await appWith(admin)
    assert.deepEqual((await app.inject('/public/guest')).json(), { available })
    await app.close()
  }
})

test('POST /public/guest makes a guest for a day and hands back its tokens only', async () => {
  const admin = fakeAdmin()
  const app = await appWith(admin)
  const r = await post(app)
  assert.equal(r.statusCode, 200)
  const body = r.json()
  assert.deepEqual(Object.keys(body).sort(), ['expiresAt', 'idToken', 'refreshToken', 'token'])
  assert.deepEqual([body.token, body.refreshToken, body.idToken], ['a', 'r', 'i'])
  const [user] = admin.made
  assert.match(user.username, /^khach-[a-z0-9]{8}$/)
  assert.ok(user.password.length >= 24)
  assert.equal(user.expiresAt, body.expiresAt)
  assert.ok(Math.abs(Date.parse(body.expiresAt) - Date.now() - 24 * 3600e3) < 5000)
  assert.equal(r.headers['cache-control'], 'no-store')
  assert.ok(!r.body.includes(user.password))
  await app.close()
})

test('POST /public/guest answers 503 when guests are off or the hall is full', async () => {
  for (const admin of [null, fakeAdmin({ count: 500 })]) {
    const app = await appWith(admin)
    const r = await post(app)
    assert.equal(r.statusCode, 503)
    if (admin) assert.equal(r.json().message, 'Hệ thống đang đông, vui lòng thử lại sau ít phút')
    await app.close()
  }
})

test('a failed sign-in removes the user it created', async () => {
  const admin = fakeAdmin({ signIn: async () => { throw new Error('guest sign-in: HTTP 401') } })
  const app = await appWith(admin)
  assert.equal((await post(app)).statusCode, 502)
  assert.deepEqual(admin.removed, ['u1'])
  await app.close()
})

test('POST /public/guest is limited per IP each hour', async () => {
  const app = await appWith(fakeAdmin(), { perIpHour: 2, maxActive: 500, maxCases: 3 })
  assert.deepEqual([(await post(app)).statusCode, (await post(app)).statusCode, (await post(app)).statusCode], [200, 200, 429])
  await app.close()
})
