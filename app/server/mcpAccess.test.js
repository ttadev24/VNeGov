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
import { createMcpAdmin, usernameFor, validateGrant } from './mcpAccess.js'
import { HttpError } from './forms.js'

const TOKEN_PATH = '/realms/vnegov/protocol/openid-connect/token'
const ADMIN = '/admin/realms/vnegov'
const GID = 'g-1'

function fakeKeycloak(routes = {}) {
  const calls = []
  const fetch = async (url, init = {}) => {
    const { pathname, search } = new URL(url)
    const call = { method: init.method ?? 'GET', path: pathname, search, body: init.body, headers: init.headers ?? {} }
    calls.push(call)
    const key = `${call.method} ${pathname}`
    const hit = Object.entries(routes).find(([k]) => key === k)
    const reply = hit ? hit[1](call) : { status: 200, json: {} }
    return new Response(reply.json === undefined ? null : JSON.stringify(reply.json), { status: reply.status ?? 200, headers: reply.headers })
  }
  return { calls, fetch }
}
const base = {
  [`POST ${TOKEN_PATH}`]: () => ({ json: { access_token: 'svc', expires_in: 300 } }),
  [`GET ${ADMIN}/groups`]: () => ({ json: [{ id: GID, name: 'mcp-khach' }] }),
}
const admin = (kc) => createMcpAdmin({ secret: 's3cret', fetch: kc.fetch, keycloak: 'http://kc' })
const account = { id: 'u1', username: 'mcp.a@x.vn', firstName: 'An', email: 'a@x.vn', enabled: true, attributes: { donvi: ['Sở A'], mcp_account: ['true'] } }
const writes = (kc) => kc.calls.filter((c) => c.path.startsWith(ADMIN) && c.method !== 'GET').map((c) => `${c.method} ${c.path.slice(ADMIN.length)}`)

test('usernameFor prefixes the lower-cased email with mcp.', () => {
  assert.equal(usernameFor('An@Example.VN'), 'mcp.an@example.vn')
})

test('validateGrant returns the trimmed fields', () => {
  assert.deepEqual(validateGrant({ name: ' Nguyễn An ', email: 'An@X.vn', unit: ' Sở A ' }), { name: 'Nguyễn An', email: 'an@x.vn', unit: 'Sở A' })
})

test('validateGrant refuses empty, long, control-character, HTML and malformed input with a 400', () => {
  const ok = { name: 'An', email: 'a@x.vn', unit: 'Sở A' }
  const bad = [
    null, 'x', { ...ok, name: '' }, { ...ok, name: '   ' }, { ...ok, unit: '' }, { ...ok, name: 'a'.repeat(81) }, { ...ok, unit: 'b'.repeat(81) },
    { ...ok, name: 'An\u0000' }, { ...ok, unit: 'Sở\nA' }, { ...ok, name: '<b>An</b>' }, { ...ok, email: 'khong-hop-le' }, { ...ok, email: 'a b@x.vn' },
    { ...ok, email: 5 }, { ...ok, name: 7 },
    { ...ok, email: 'a\u0000@x.vn' }, { ...ok, email: 'a@x\u0007.vn' }, { ...ok, email: 'a\u200b@x.vn\u0085' },
  ]
  for (const body of bad) assert.throws(() => validateGrant(body), (e) => e instanceof HttpError && e.status === 400, JSON.stringify(body))
})

test('validateGrant caps the email at 96 characters so the account name fits the 100-character event username', () => {
  const longest = `${'a'.repeat(91)}@x.vn`
  assert.equal(longest.length, 96)
  assert.ok(usernameFor(validateGrant({ name: 'An', email: longest, unit: 'Sở A' }).email).length <= 100)
  assert.throws(() => validateGrant({ name: 'An', email: `a${longest}`, unit: 'Sở A' }), (e) => e instanceof HttpError && e.status === 400)
})

test('create makes the user in the fixed group with a temporary random password and never logs it', async () => {
  const kc = fakeKeycloak({ ...base, [`POST ${ADMIN}/users`]: () => ({ status: 201, headers: { Location: `http://kc${ADMIN}/users/u1` } }) })
  const logged = []
  const orig = { log: console.log, info: console.info, warn: console.warn, error: console.error }
  for (const k of Object.keys(orig)) console[k] = (...a) => logged.push(a.join(' '))
  let made
  try { made = await admin(kc).create({ name: 'An', email: 'a@x.vn', unit: 'Sở A' }) } finally { Object.assign(console, orig) }
  const body = JSON.parse(kc.calls.find((c) => c.method === 'POST' && c.path === `${ADMIN}/users`).body)
  assert.equal(made.id, 'u1')
  assert.equal(made.username, 'mcp.a@x.vn')
  assert.deepEqual(body.groups, ['mcp-khach'])
  assert.equal(body.username, 'mcp.a@x.vn')
  assert.equal(body.email, 'a@x.vn')
  assert.equal(body.enabled, true)
  // Keycloak's default user profile requires both names; a missing one sends the first login to «Update Account Information».
  assert.equal(body.firstName, 'An')
  assert.equal(body.lastName, '-')
  assert.deepEqual(body.attributes, { donvi: ['Sở A'], mcp_account: ['true'] })
  assert.equal(body.credentials[0].type, 'password')
  assert.equal(body.credentials[0].temporary, true)
  assert.ok(body.credentials[0].value.length >= 16)
  assert.equal(made.tempPassword, body.credentials[0].value)
  assert.ok(!logged.some((l) => l.includes(made.tempPassword)))
  const other = fakeKeycloak({ ...base, [`POST ${ADMIN}/users`]: () => ({ status: 201, headers: { Location: `http://kc${ADMIN}/users/u2` } }) })
  assert.notEqual((await admin(other).create({ name: 'An', email: 'b@x.vn', unit: 'Sở A' })).tempPassword, made.tempPassword)
})

test('create splits a Vietnamese full name: family name first, the rest as the given name', async () => {
  const kc = fakeKeycloak({ ...base, [`POST ${ADMIN}/users`]: () => ({ status: 201, headers: { Location: `http://kc${ADMIN}/users/u1` } }) })
  await admin(kc).create({ name: 'Nguyễn Văn An', email: 'a@x.vn', unit: 'Sở A' })
  const body = JSON.parse(kc.calls.find((c) => c.method === 'POST' && c.path === `${ADMIN}/users`).body)
  assert.equal(body.lastName, 'Nguyễn')
  assert.equal(body.firstName, 'Văn An')
})

test('list shows the name exactly as it was submitted to create', async () => {
  for (const name of ['Nguyễn Văn An', 'Trần Bình', 'An']) {
    let created
    const kc = fakeKeycloak({
      ...base,
      [`POST ${ADMIN}/users`]: (c) => { created = JSON.parse(c.body); return { status: 201, headers: { Location: `http://kc${ADMIN}/users/u1` } } },
      [`GET ${ADMIN}/users`]: () => ({ json: [{ ...created, id: 'u1' }] }),
      [`GET ${ADMIN}/groups/${GID}/members`]: () => ({ json: [] }),
    })
    const a = admin(kc)
    await a.create({ name, email: 'a@x.vn', unit: 'Sở A' })
    assert.equal((await a.list())[0].name, name)
  }
})

test('list still shows accounts made before lastName was set by their firstName', async () => {
  const kc = fakeKeycloak({ ...base, [`GET ${ADMIN}/users`]: () => ({ json: [account] }), [`GET ${ADMIN}/groups/${GID}/members`]: () => ({ json: [] }) })
  assert.equal((await admin(kc).list())[0].name, 'An')
})

test('create answers 409 for a duplicate and 502 without the secret for other Keycloak errors', async () => {
  const dup = fakeKeycloak({ ...base, [`POST ${ADMIN}/users`]: () => ({ status: 409, json: { errorMessage: 'exists' } }) })
  await assert.rejects(admin(dup).create({ name: 'An', email: 'a@x.vn', unit: 'Sở A' }), (e) => e instanceof HttpError && e.status === 409)
  const down = fakeKeycloak({ ...base, [`POST ${ADMIN}/users`]: () => ({ status: 500, json: { errorMessage: 'boom' } }) })
  await assert.rejects(admin(down).create({ name: 'An', email: 'a@x.vn', unit: 'Sở A' }), (e) => e.status === 502 && e.message === 'Không cập nhật được quyền, thử lại sau' && /500/.test(e.detail))
})

test('create decides a duplicate from the status Keycloak sent, not from the text of the error', async () => {
  const text = fakeKeycloak({ ...base, [`POST ${ADMIN}/users`]: () => ({ status: 500, json: { errorMessage: 'HTTP 409 conflict' } }) })
  await assert.rejects(admin(text).create({ name: 'An', email: 'a@x.vn', unit: 'Sở A' }), (e) => e.status === 502)
})

test('the group name is a constant: only the fixed name is looked up', async () => {
  const kc = fakeKeycloak({ ...base, [`GET ${ADMIN}/users/u1`]: () => ({ json: account }) })
  const a = admin(kc)
  assert.equal(a.group, 'mcp-khach')
  await a.grant('u1')
  const lookup = kc.calls.find((c) => c.path === `${ADMIN}/groups`)
  assert.equal(lookup.search, '?search=mcp-khach&exact=true')
})

test('grant adds the account to the group', async () => {
  const kc = fakeKeycloak({ ...base, [`GET ${ADMIN}/users/u1`]: () => ({ json: account }) })
  const item = await admin(kc).grant('u1')
  assert.deepEqual(writes(kc), [`PUT /users/u1/groups/${GID}`])
  assert.equal(item.granted, true)
  assert.equal(item.username, 'mcp.a@x.vn')
})

test('grant and revoke refuse a user that is not an MCP account', async () => {
  const kc = fakeKeycloak({ ...base, [`GET ${ADMIN}/users/u9`]: () => ({ json: { id: 'u9', username: 'so.an', attributes: {} } }) })
  await assert.rejects(admin(kc).grant('u9'), (e) => e.status === 404)
  await assert.rejects(admin(kc).revoke('u9'), (e) => e.status === 404)
  assert.deepEqual(writes(kc), [])
})

test('revoke leaves the group, deletes every consent, then logs the user out, in that order', async () => {
  const kc = fakeKeycloak({
    ...base,
    [`GET ${ADMIN}/users/u1`]: () => ({ json: account }),
    [`GET ${ADMIN}/users/u1/consents`]: () => ({ json: [{ clientId: 'mcp-claude' }, { clientId: 'other client' }] }),
  })
  const item = await admin(kc).revoke('u1')
  assert.deepEqual(writes(kc), [
    `DELETE /users/u1/groups/${GID}`,
    'DELETE /users/u1/consents/mcp-claude',
    'DELETE /users/u1/consents/other%20client',
    'POST /users/u1/logout',
  ])
  assert.equal(item.granted, false)
})

test('list merges the unit, the group state and enabled', async () => {
  const kc = fakeKeycloak({
    ...base,
    [`GET ${ADMIN}/users`]: () => ({ json: [account, { ...account, id: 'u2', username: 'mcp.b@x.vn', email: 'b@x.vn', firstName: 'Bình', enabled: false, attributes: { donvi: ['Sở B'], mcp_account: ['true'] } }] }),
    [`GET ${ADMIN}/groups/${GID}/members`]: () => ({ json: [{ id: 'u1' }] }),
  })
  assert.deepEqual(await admin(kc).list(), [
    { id: 'u1', username: 'mcp.a@x.vn', name: 'An', email: 'a@x.vn', unit: 'Sở A', enabled: true, granted: true },
    { id: 'u2', username: 'mcp.b@x.vn', name: 'Bình', email: 'b@x.vn', unit: 'Sở B', enabled: false, granted: false },
  ])
  const users = kc.calls.find((c) => c.path === `${ADMIN}/users`)
  assert.match(users.search, /q=mcp_account%3Atrue|q=mcp_account:true/)
})
