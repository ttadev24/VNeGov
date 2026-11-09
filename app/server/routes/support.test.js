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
import { HttpError } from '../forms.js'
import { buildApp } from '../index.js'
import { TRACK_CODE } from '../support.js'

// An in-memory stand-in for the data gateway: only what these routes ask of it.
function fakeGateway({ ownRequests = [] } = {}) {
  const rows = []
  const calls = []
  const gw = async (token, path, opts = {}) => {
    calls.push({ token, path, ...opts })
    if (path.startsWith('/data/areas')) return path.includes('code=eq.26740') ? [{ code: '26740', name: 'Phường Sài Gòn' }] : []
    if (path.startsWith('/data/requests?')) return ownRequests.filter((id) => path.includes(`id=eq.${id}&`))
    if (path === '/data/support_requests' && opts.method === 'POST') { rows.push({ status: 'moi', created_at: '2026-11-09T10:00:00Z', accepted_at: null, done_at: null, ...opts.body }); return [] }
    if (path.startsWith('/data/support_requests?track_code=eq.')) {
      const code = decodeURIComponent(path.match(/track_code=eq\.([^&]*)/)[1])
      return rows.filter((r) => r.track_code === code)
    }
    throw new Error(`unexpected ${path}`)
  }
  return { rows, calls, gw }
}

const verifyUser = async (header) => {
  if (header === 'Bearer ok') return { username: 'dan.an', token: 'citizen-token', roles: ['citizen'], wardCode: null }
  throw new HttpError(401, 'Phiên đăng nhập không hợp lệ')
}

async function app(options = {}, deps = {}) {
  const fake = fakeGateway(options)
  const instance = await buildApp({ logger: false, bffToken: async () => 'service', gw: fake.gw, verifyUser, ...deps })
  return { instance, ...fake }
}
const send = (a, payload, headers) => a.instance.inject({ method: 'POST', url: '/public/support', payload, headers })

test('an anonymous request is stored with the service token and no owner', async () => {
  const a = await app()
  const r = await send(a, { conversation: 'Tôi cần giúp', phone: '+84 912.345.678', wardCode: '26740' })
  assert.equal(r.statusCode, 200)
  const { trackCode } = r.json()
  assert.match(trackCode, TRACK_CODE)
  const write = a.calls.find((c) => c.path === '/data/support_requests')
  assert.equal(write.token, 'service')
  assert.deepEqual(write.body, { track_code: trackCode, owner: null, ward_code: '26740', conversation: 'Tôi cần giúp', phone: '0912345678', request_id: null })
  await a.instance.close()
})

test('a request longer than 2000 characters keeps the last 2000', async () => {
  const a = await app()
  await send(a, { conversation: 'x'.repeat(2600) + 'cuối' })
  assert.equal(a.rows[0].conversation.length, 2000)
  assert.ok(a.rows[0].conversation.endsWith('cuối'))
  await a.instance.close()
})

test('a valid token makes the sender the owner; a bad token is anonymous, not an error', async () => {
  const a = await app()
  assert.equal((await send(a, { conversation: 'a' }, { authorization: 'Bearer ok' })).statusCode, 200)
  assert.equal((await send(a, { conversation: 'b' }, { authorization: 'Bearer bad' })).statusCode, 200)
  assert.deepEqual(a.rows.map((r) => r.owner), ['dan.an', null])
  await a.instance.close()
})

test('a ward outside the instance, a bad phone or a stray request id is refused with 400', async () => {
  const a = await app({ ownRequests: [5] })
  for (const bad of [{ wardCode: '123' }, { wardCode: '99999' }, { phone: '12345' }, { requestId: 5 }]) {
    assert.equal((await send(a, { conversation: 'a', ...bad })).statusCode, 400, JSON.stringify(bad))
  }
  const auth = { authorization: 'Bearer ok' }
  assert.equal((await send(a, { conversation: 'a', requestId: 9 }, auth)).statusCode, 400, 'a request that is not the sender\'s')
  assert.equal((await send(a, { conversation: 'a', requestId: 'x' }, auth)).statusCode, 400, 'not a number')
  assert.equal((await send(a, { conversation: 'a', requestId: 5 }, auth)).statusCode, 200)
  assert.equal(a.rows.at(-1).request_id, 5)
  assert.equal(a.calls.find((c) => c.path.startsWith('/data/requests?')).token, 'citizen-token', 'ownership is read with the sender\'s own token')
  assert.equal(a.rows.length, 1, 'nothing was stored for the refused ones')
  await a.instance.close()
})

test('the third request within the hour is refused when the limit is two', async () => {
  const a = await app({}, { supportLimits: { perIpHour: 2 } })
  const codes = []
  for (let i = 0; i < 3; i++) codes.push((await send(a, { conversation: 'a' })).statusCode)
  assert.deepEqual(codes, [200, 200, 429])
  await a.instance.close()
})

test('anyone with the code sees the status and the ward, and nothing private', async () => {
  const a = await app()
  const { trackCode } = (await send(a, { conversation: 'riêng tư', phone: '0912345678', wardCode: '26740' }, { authorization: 'Bearer ok' })).json()
  const r = await a.instance.inject({ url: `/public/support/${trackCode}` })
  assert.equal(r.statusCode, 200)
  assert.deepEqual(r.json(), { status: 'moi', wardName: 'Phường Sài Gòn', createdAt: '2026-11-09T10:00:00Z', acceptedAt: null, doneAt: null })
  assert.equal(r.headers['cache-control'], 'no-store')
  await a.instance.close()
})

test('a code that is malformed or has no row is 404, never 500', async () => {
  const a = await app()
  for (const code of ['x', 'a'.repeat(40), '..%2Fetc', 'ABCDEFGHIJKLMNOP', 'aaaaaaaaaaaaaaaa']) {
    assert.equal((await a.instance.inject({ url: `/public/support/${code}` })).statusCode, 404, code)
  }
  await a.instance.close()
})

test('looking a code up is rate limited', async () => {
  const a = await app()
  const codes = []
  for (let i = 0; i < 61; i++) codes.push((await a.instance.inject({ url: '/public/support/aaaaaaaaaaaaaaaa' })).statusCode)
  assert.equal(codes.at(-1), 429)
  await a.instance.close()
})
