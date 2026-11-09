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
import { isGuest, guestUsername, guestLimits, expired, createGuestAdmin, sweepGuests, GUEST_TTL_MS } from './guests.js'
import { startGuestSweeper } from './workers.js'
import { HttpError } from './forms.js'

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

test('create makes the user in the khach group, with its expiry and password, in one call', async () => {
  const kc = fakeKeycloak({
    ...serviceToken,
    [`POST ${ADMIN}/users`]: () => ({ status: 201, headers: { Location: `http://kc${ADMIN}/users/u1` } }),
  })
  const admin = createGuestAdmin({ secret: 's', fetch: kc.fetch, keycloak: 'http://kc' })
  assert.equal(await admin.create({ username: 'khach-ab12cd34', password: 'pw', expiresAt: '2026-11-10T00:00:00.000Z' }), 'u1')
  const made = JSON.parse(kc.calls.find((c) => c.method === 'POST' && c.path === `${ADMIN}/users`).body)
  assert.deepEqual(made, { username: 'khach-ab12cd34', enabled: true, groups: ['/khach'], attributes: { expires_at: ['2026-11-10T00:00:00.000Z'] }, credentials: [{ type: 'password', value: 'pw', temporary: false }] })
  // The citizen role comes with the group: reading a realm role needs view-realm, which vnegov-guest does not have.
  assert.ok(!kc.calls.some((c) => c.path.includes('/roles/') || c.path.includes('role-mappings')))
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

// A fake platform for the sweep: gw records every call and answers from `answers`.
function sweepWorld({ users, fail = {}, pids, supportFor = [] }) {
  const calls = []
  const removed = []
  const deleted = []
  const NOW = new Date('2026-11-10T12:00:00Z')
  const gw = async (token, path, { method = 'GET', body } = {}) => {
    calls.push(`${method} ${path}`)
    const key = `${method} ${path}`
    if (fail[key]) throw fail[key]
    if (path.startsWith('/data/documents?owner=eq.khach-old11111')) return [{ id: 'doc-1' }]
    if (path.startsWith('/data/documents')) return []
    if (path === '/data/rpc/revoke_document') return null
    if (path === '/data/rpc/guest_requests') return body.p.owner === 'khach-old11111' ? (pids ?? ['p1']) : []
    if (path.startsWith('/workflow/history/historic-variable-instances')) return { data: [
      { variable: { name: 'idCard', value: '1b4e28ba-2fa1-11d2-883f-0016d3cca427/cmnd.pdf' } },
      { variable: { name: 'holderName', value: 'Khách 1111' } },
      { variable: { name: 'documentId', value: 'doc-1' } },
      { variable: { name: 'initiator', value: path.includes('p-other') ? 'dan.an' : 'khach-old11111' } },
    ] }
    if (path === '/data/rpc/purge_guest_requests') return 1
    if (path.startsWith('/data/support_requests?owner=eq.') && method === 'GET') return supportFor.some((u) => path.includes(`owner=eq.${u}&`)) ? [{ id: 1 }] : []
    return null
  }
  const admin = { list: async () => users, remove: async (id) => { removed.push(id); calls.push(`remove ${id}`) } }
  const deleteFile = async (key) => { deleted.push(key); calls.push(`deleteFile ${key}`) }
  const run = () => sweepGuests({ admin, gw, bffToken: async () => 'svc', deleteFile, now: NOW, log: { error() {}, info() {} } })
  return { calls, removed, deleted, run, NOW }
}
const OLD = { id: 'u-old', username: 'khach-old11111', expiresAt: '2026-11-10T11:00:00Z', createdTimestamp: 0 }
const FRESH = { id: 'u-new', username: 'khach-new22222', expiresAt: '2026-11-11T11:30:00Z', createdTimestamp: Date.parse('2026-11-10T11:30:00Z') }

test('the sweep leaves guests that are still valid alone', async () => {
  const w = sweepWorld({ users: [FRESH] })
  assert.deepEqual(await w.run(), { removed: 0, failed: 0 })
  assert.deepEqual(w.calls, [])
})

test('an expired guest is swept in order: certificates, files, process, history, rows, user', async () => {
  const w = sweepWorld({ users: [OLD, FRESH] })
  assert.deepEqual(await w.run(), { removed: 1, failed: 0 })
  assert.deepEqual(w.calls, [
    'GET /data/documents?owner=eq.khach-old11111&select=id',
    'POST /data/rpc/revoke_document',
    'POST /data/rpc/guest_requests',
    'GET /workflow/history/historic-variable-instances?processInstanceId=p1&size=100',
    'deleteFile 1b4e28ba-2fa1-11d2-883f-0016d3cca427/cmnd.pdf',
    'deleteFile documents/doc-1.pdf',
    'DELETE /workflow/runtime/process-instances/p1',
    'DELETE /workflow/history/historic-process-instances/p1',
    'POST /data/rpc/purge_guest_requests',
    'DELETE /data/support_requests?owner=eq.khach-old11111',
    'remove u-old',
  ])
})

test('404 counts as done', async () => {
  const w = sweepWorld({ users: [OLD], fail: { 'DELETE /workflow/runtime/process-instances/p1': new HttpError(404, 'gone') } })
  assert.deepEqual(await w.run(), { removed: 1, failed: 0 })
  assert.deepEqual(w.removed, ['u-old'])
})

test('a certificate already revoked counts as done', async () => {
  const err = Object.assign(new HttpError(502, 'Nền tảng từ chối yêu cầu'), { detail: 'POST /data/rpc/revoke_document -> 400 Giấy doc-1 đã bị thu hồi' })
  const w = sweepWorld({ users: [OLD], fail: { 'POST /data/rpc/revoke_document': err } })
  assert.deepEqual(await w.run(), { removed: 1, failed: 0 })
})

test('a failure keeps the user for the next run', async () => {
  const other = { ...OLD, id: 'u-old2', username: 'khach-old33333' }
  const w = sweepWorld({ users: [OLD, other], fail: { 'DELETE /workflow/history/historic-process-instances/p1': new HttpError(502, 'down') } })
  assert.deepEqual(await w.run(), { removed: 1, failed: 1 })
  assert.deepEqual(w.removed, ['u-old2'])
})

test('startGuestSweeper runs again only after the last run ended', async () => {
  let running = 0
  let most = 0
  let runs = 0
  const sweeper = startGuestSweeper(async () => { running++; most = Math.max(most, running); runs++; await new Promise((r) => setTimeout(r, 15)); running-- }, { error() {} }, { intervalMs: 5 })
  await new Promise((r) => setTimeout(r, 80))
  sweeper.stop()
  assert.ok(runs >= 2, `ran ${runs} times`)
  assert.equal(most, 1)
})

test('the sweep leaves a process alone when the guest did not start it', async () => {
  const w = sweepWorld({ users: [OLD], pids: ['p-other'] })
  assert.deepEqual(await w.run(), { removed: 1, failed: 0 })
  assert.deepEqual(w.deleted, [])
  assert.ok(!w.calls.some((c) => c.startsWith('DELETE /workflow')), w.calls.join('\n'))
})

test('a guest that filed nothing within an hour is removed early, so idle guests do not hold the cap', async () => {
  const NOW = Date.parse('2026-11-10T12:00:00Z')
  const idle = { id: 'u-idle', username: 'khach-idle1111', expiresAt: '2026-11-11T09:00:00Z', createdTimestamp: NOW - 2 * 3600e3 }
  const busy = { id: 'u-busy', username: 'khach-old11111', expiresAt: '2026-11-11T09:00:00Z', createdTimestamp: NOW - 2 * 3600e3 }
  const young = { id: 'u-young', username: 'khach-young111', expiresAt: '2026-11-11T11:50:00Z', createdTimestamp: NOW - 10 * 60e3 }
  const w = sweepWorld({ users: [idle, busy, young] })
  assert.deepEqual(await w.run(), { removed: 1, failed: 0 })
  assert.deepEqual(w.removed, ['u-idle'])
})

test('a guest that only sent a support request is not idle, so the officers keep the request', async () => {
  const NOW = Date.parse('2026-11-10T12:00:00Z')
  const caller = { id: 'u-call', username: 'khach-call1111', expiresAt: '2026-11-11T09:00:00Z', createdTimestamp: NOW - 2 * 3600e3 }
  const idle = { id: 'u-idle', username: 'khach-idle1111', expiresAt: '2026-11-11T09:00:00Z', createdTimestamp: NOW - 2 * 3600e3 }
  const w = sweepWorld({ users: [caller, idle], supportFor: ['khach-call1111'] })
  assert.deepEqual(await w.run(), { removed: 1, failed: 0 })
  assert.deepEqual(w.removed, ['u-idle'])
})

test('the sweep never deletes support requests of a name that is not a guest', async () => {
  const w = sweepWorld({ users: [{ ...OLD, username: 'dan.an' }] })
  assert.deepEqual(await w.run(), { removed: 0, failed: 1 })
  assert.ok(!w.calls.some((c) => c.includes('support_requests')), w.calls.join('\n'))
  assert.deepEqual(w.removed, [])
})

test('startGuestSweeper names the failing sweep in its log line', async () => {
  const lines = []
  const sweeper = startGuestSweeper(async () => { throw new Error('boom') }, { error: (_o, msg) => lines.push(msg) }, { intervalMs: 1000, label: 'support sweep failed' })
  await new Promise((r) => setTimeout(r, 20))
  sweeper.stop()
  assert.deepEqual(lines, ['support sweep failed'])
})
