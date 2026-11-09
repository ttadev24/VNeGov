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
import { isGuest, guestUsername, guestLimits, expired, createGuestAdmin, GUEST_TTL_MS } from './guests.js'

test('isGuest knows guest names only', () => {
  assert.equal(isGuest('khach-ab12cd34'), true)
  for (const name of ['dan.an', '', undefined, null, 'xkhach-1', 42]) assert.equal(isGuest(name), false)
})

test('guestUsername is khach- and eight lower-case letters or digits', () => {
  for (let i = 0; i < 50; i++) assert.match(guestUsername(), /^khach-[a-z0-9]{8}$/)
})

test('guestLimits takes positive integers from the environment, else the defaults', () => {
  assert.deepEqual(guestLimits({}), { perIpHour: 60, maxActive: 500, maxCases: 3 })
  assert.deepEqual(guestLimits({ GUEST_MAX_CASES: '5', GUEST_PER_IP_HOUR: 'x', GUEST_MAX_ACTIVE: '-1' }), { perIpHour: 60, maxActive: 500, maxCases: 5 })
})

test('expired uses expires_at when the user has it', () => {
  const now = new Date('2026-11-10T00:00:00Z')
  assert.equal(expired({ expiresAt: '2026-11-09T23:59:00Z', createdTimestamp: now.getTime() }, now), true)
  assert.equal(expired({ expiresAt: '2026-11-10T00:01:00Z', createdTimestamp: 0 }, now), false)
})

test('expired falls back to createdTimestamp', () => {
  const now = new Date('2026-11-10T00:00:00Z')
  assert.equal(expired({ expiresAt: null, createdTimestamp: now.getTime() - GUEST_TTL_MS - 1 }, now), true)
  assert.equal(expired({ expiresAt: null, createdTimestamp: now.getTime() - GUEST_TTL_MS + 60_000 }, now), false)
})

// A fake Keycloak that records every call.
function fakeKeycloak(routes = {}) {
  const calls = []
  const fetch = async (url, init = {}) => {
    const { pathname, search } = new URL(url)
    const call = { method: init.method ?? 'GET', path: pathname, search, body: init.body, headers: init.headers ?? {} }
    calls.push(call)
    const key = `${call.method} ${pathname}`
    const hit = Object.entries(routes).find(([k]) => key.startsWith(k))
    const reply = hit ? hit[1](call) : { status: 200, json: {} }
    return new Response(reply.json === undefined ? null : JSON.stringify(reply.json), { status: reply.status ?? 200, headers: reply.headers })
  }
  return { calls, fetch }
}
const TOKEN_PATH = '/realms/vnegov/protocol/openid-connect/token'
const ADMIN = '/admin/realms/vnegov'
const serviceToken = { [`POST ${TOKEN_PATH}`]: (c) => (String(c.body).includes('grant_type=client_credentials') ? { json: { access_token: 'svc', expires_in: 300 } } : { json: { access_token: 'a', refresh_token: 'r', id_token: 'i' } }) }

test('the admin client signs in as vnegov-guest once and reuses the token', async () => {
  const kc = fakeKeycloak({ ...serviceToken, [`GET ${ADMIN}/users/count`]: () => ({ json: 7 }) })
  const admin = createGuestAdmin({ secret: 's3cret', fetch: kc.fetch, keycloak: 'http://kc' })
  assert.equal(await admin.count(), 7)
  await admin.count()
  const grants = kc.calls.filter((c) => c.path === TOKEN_PATH)
  assert.equal(grants.length, 1)
  assert.match(String(grants[0].body), /client_id=vnegov-guest/)
  const counts = kc.calls.filter((c) => c.path === `${ADMIN}/users/count`)
  assert.equal(counts[0].search, '?search=khach-')
  assert.equal(counts[0].headers.Authorization, 'Bearer svc')
})

test('create makes the user with its expiry and password, then gives it the citizen role', async () => {
  const kc = fakeKeycloak({
    ...serviceToken,
    [`POST ${ADMIN}/users/u1/role-mappings/realm`]: () => ({ status: 204 }),
    [`POST ${ADMIN}/users`]: () => ({ status: 201, headers: { Location: `http://kc${ADMIN}/users/u1` } }),
    [`GET ${ADMIN}/roles/citizen`]: () => ({ json: { id: 'r1', name: 'citizen' } }),
  })
  const admin = createGuestAdmin({ secret: 's', fetch: kc.fetch, keycloak: 'http://kc' })
  assert.equal(await admin.create({ username: 'khach-ab12cd34', password: 'pw', expiresAt: '2026-11-10T00:00:00.000Z' }), 'u1')
  const made = JSON.parse(kc.calls.find((c) => c.method === 'POST' && c.path === `${ADMIN}/users`).body)
  assert.deepEqual(made, { username: 'khach-ab12cd34', enabled: true, attributes: { expires_at: ['2026-11-10T00:00:00.000Z'] }, credentials: [{ type: 'password', value: 'pw', temporary: false }] })
  const mapped = JSON.parse(kc.calls.find((c) => c.path === `${ADMIN}/users/u1/role-mappings/realm`).body)
  assert.deepEqual(mapped, [{ id: 'r1', name: 'citizen' }])
})

test('signIn uses the password grant of vnegov-web with offline access', async () => {
  const kc = fakeKeycloak(serviceToken)
  const admin = createGuestAdmin({ secret: 's', fetch: kc.fetch, keycloak: 'http://kc' })
  assert.deepEqual(await admin.signIn('khach-ab12cd34', 'pw'), { token: 'a', refreshToken: 'r', idToken: 'i' })
  const body = new URLSearchParams(String(kc.calls.at(-1).body))
  assert.deepEqual([body.get('grant_type'), body.get('client_id'), body.get('scope'), body.get('username')], ['password', 'vnegov-web', 'openid offline_access', 'khach-ab12cd34'])
})

test('list returns guests only, with their expiry or null', async () => {
  const kc = fakeKeycloak({
    ...serviceToken,
    [`GET ${ADMIN}/users`]: () => ({ json: [
      { id: 'u1', username: 'khach-ab12cd34', createdTimestamp: 5, attributes: { expires_at: ['2026-11-10T00:00:00Z'] } },
      { id: 'u2', username: 'khach-zz99zz99', createdTimestamp: 6 },
      { id: 'u3', username: 'dan.khach-1', createdTimestamp: 7 },
    ] }),
  })
  const admin = createGuestAdmin({ secret: 's', fetch: kc.fetch, keycloak: 'http://kc' })
  assert.deepEqual(await admin.list(), [
    { id: 'u1', username: 'khach-ab12cd34', expiresAt: '2026-11-10T00:00:00Z', createdTimestamp: 5 },
    { id: 'u2', username: 'khach-zz99zz99', expiresAt: null, createdTimestamp: 6 },
  ])
  const listed = kc.calls.find((c) => c.path === `${ADMIN}/users`)
  assert.equal(new URLSearchParams(listed.search).get('search'), 'khach-')
  assert.equal(new URLSearchParams(listed.search).get('max'), '500')
})

test('remove deletes the user and takes 404 as done', async () => {
  const kc = fakeKeycloak({ ...serviceToken, [`DELETE ${ADMIN}/users/gone`]: () => ({ status: 404 }), [`DELETE ${ADMIN}/users/u1`]: () => ({ status: 204 }) })
  const admin = createGuestAdmin({ secret: 's', fetch: kc.fetch, keycloak: 'http://kc' })
  await admin.remove('u1')
  await admin.remove('gone')
})

test('a Keycloak refusal never carries the password into the error', async () => {
  const kc = fakeKeycloak({ ...serviceToken, [`POST ${ADMIN}/users`]: () => ({ status: 409, json: { errorMessage: 'exists' } }) })
  const admin = createGuestAdmin({ secret: 's', fetch: kc.fetch, keycloak: 'http://kc' })
  await assert.rejects(admin.create({ username: 'khach-ab12cd34', password: 'topsecretpw', expiresAt: 'x' }), (e) => !String(e.message + (e.detail ?? '')).includes('topsecretpw'))
})
