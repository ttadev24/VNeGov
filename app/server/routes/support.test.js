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

// An in-memory stand-in for the data gateway: only what these routes ask of it, with PostgREST's eq, is.null and or filters.
function fakeGateway({ ownRequests = [] } = {}) {
  const rows = []
  const calls = []
  let nextId = 1
  const matches = (row, params) => [...params].every(([key, value]) => {
    if (['select', 'order', 'limit'].includes(key)) return true
    const test = (col, cond) => (cond === 'is.null' ? row[col] == null : cond.startsWith('eq.') && String(row[col]) === cond.slice(3))
    if (key === 'or') return value.slice(1, -1).split(',').some((part) => { const [col, ...cond] = part.split('.'); return test(col, cond.join('.')) })
    return test(key, value)
  })
  const gw = async (token, path, opts = {}) => {
    calls.push({ token, path, ...opts })
    if (path.startsWith('/data/areas')) return path.includes('code=eq.26740') ? [{ code: '26740', name: 'Phường Sài Gòn' }] : []
    if (path.startsWith('/data/requests?')) return ownRequests.filter((id) => path.includes(`id=eq.${id}&`))
    if (path === '/data/support_requests' && opts.method === 'POST') { rows.push({ id: nextId++, status: 'moi', created_at: '2026-11-09T10:00:00Z', accepted_at: null, done_at: null, accepted_by: null, ...opts.body }); return [] }
    if (path.startsWith('/data/support_requests?')) {
      const params = new URLSearchParams(path.split('?')[1])
      let found = rows.filter((r) => matches(r, params))
      if (params.get('order')) found = ordered(found, params.get('order'))
      if (params.get('limit')) found = found.slice(0, Number(params.get('limit')))
      if (opts.method === 'PATCH') { found.forEach((r) => Object.assign(r, opts.body)); return opts.prefer === 'return=representation' ? found : [] }
      return found
    }
    throw new Error(`unexpected ${path}`)
  }
  return { rows, calls, gw }
}

// PostgREST's order=col.dir[.nullsfirst|nullslast],...; without it Postgres puts nulls last for asc and first for desc.
function ordered(list, spec) {
  const keys = spec.split(',').map((k) => { const [col, dir = 'asc', nulls] = k.split('.'); return { col, desc: dir === 'desc', nullsFirst: nulls ? nulls === 'nullsfirst' : dir === 'desc' } })
  return [...list].sort((a, b) => {
    for (const { col, desc, nullsFirst } of keys) {
      const [x, y] = [a[col], b[col]]
      if (x == null || y == null) { if (x == null && y == null) continue; return (x == null) === nullsFirst ? -1 : 1 }
      if (x !== y) return (x < y ? -1 : 1) * (desc ? -1 : 1)
    }
    return 0
  })
}

const USERS = {
  'Bearer ok': { username: 'dan.an', token: 'citizen-token', roles: ['citizen'], wardCode: null },
  'Bearer desk': { username: 'motcua.saigon', token: 'desk-token', roles: ['mot-cua'], wardCode: '26740' },
  'Bearer desk-b': { username: 'motcua.saigon2', token: 'desk-token', roles: ['mot-cua'], wardCode: '26740' },
  'Bearer desk-far': { username: 'motcua.xa', token: 'desk-token', roles: ['mot-cua'], wardCode: '25747' },
  'Bearer desk-none': { username: 'motcua.khong', token: 'desk-token', roles: ['mot-cua'], wardCode: null },
}
const verifyUser = async (header) => {
  if (USERS[header]) return USERS[header]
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

test('a body of 2,500 emoji (10 KB) is accepted and cut to the last 2000', async () => {
  const a = await app()
  const r = await send(a, { conversation: '😀'.repeat(2500), phone: '0912345678', wardCode: '26740' })
  assert.equal(r.statusCode, 200)
  assert.equal(Array.from(a.rows[0].conversation).length, 2000)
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

// Staff side. Rows are put straight into the stand-in, as the BFF would have stored them.
const row = (a, extra) => { a.rows.push({ id: a.rows.length + 1, track_code: `code${a.rows.length}`.padEnd(16, 'x'), owner: null, ward_code: '26740', conversation: 'Cần giúp', phone: '0912345678', request_id: null, status: 'moi', created_at: '2026-11-09T10:00:00Z', accepted_at: null, accepted_by: null, done_at: null, ...extra }) }
const staff = (a, method, url, who) => a.instance.inject({ method, url, headers: { authorization: `Bearer ${who}` } })

test('a citizen cannot list, take or close support requests', async () => {
  const a = await app()
  row(a)
  for (const [method, url] of [['GET', '/api/support-requests'], ['POST', '/api/support-requests/1/accept'], ['POST', '/api/support-requests/1/done']]) {
    assert.equal((await staff(a, method, url, 'ok')).statusCode, 403, url)
  }
  assert.equal(a.rows[0].status, 'moi')
  await a.instance.close()
})

test('a desk sees its own ward and the requests without a ward, never another ward', async () => {
  const a = await app()
  row(a, { ward_code: '26740', conversation: 'của phường' })
  row(a, { ward_code: null, conversation: 'chưa chọn phường' })
  row(a, { ward_code: '25747', conversation: 'phường khác' })
  row(a, { ward_code: '26740', owner: 'khach-ab12cd34', conversation: 'của khách', status: 'xong', done_at: '2026-11-09T11:00:00Z' })
  const list = (await staff(a, 'GET', '/api/support-requests', 'desk')).json()
  assert.deepEqual(list.map((r) => r.conversation), ['của phường', 'chưa chọn phường', 'của khách'], 'finished ones last')
  assert.equal(list.find((r) => r.conversation === 'của khách').trial, true)
  assert.equal(list[0].trial, false)
  assert.deepEqual(Object.keys(list[0]).sort(), ['acceptedBy', 'conversation', 'createdAt', 'id', 'phone', 'requestId', 'status', 'trial', 'wardCode'])
  const nowhere = (await staff(a, 'GET', '/api/support-requests', 'desk-none')).json()
  assert.deepEqual(nowhere.map((r) => r.conversation), ['chưa chọn phường'], 'a desk with no ward sees only the unassigned')
  await a.instance.close()
})

test('an old open request is not pushed off the list by a hundred newer finished ones', async () => {
  const a = await app()
  row(a, { conversation: 'cũ mà chưa ai nhận', created_at: '2026-10-01T08:00:00Z' })
  for (let i = 0; i < 100; i++) row(a, { conversation: `xong ${i}`, status: 'xong', created_at: `2026-11-0${1 + (i % 8)}T10:${String(i % 60).padStart(2, '0')}:00Z`, done_at: '2026-11-09T09:00:00Z' })
  const list = (await staff(a, 'GET', '/api/support-requests', 'desk')).json()
  assert.equal(list.length, 100)
  assert.equal(list[0].conversation, 'cũ mà chưa ai nhận', 'open requests come first, whatever their age')
  await a.instance.close()
})

test('accepting moves moi to da-nhan once; the second try is 409', async () => {
  const a = await app()
  row(a)
  const first = await staff(a, 'POST', '/api/support-requests/1/accept', 'desk')
  assert.equal(first.statusCode, 200)
  assert.deepEqual([a.rows[0].status, a.rows[0].accepted_by], ['da-nhan', 'motcua.saigon'])
  assert.ok(a.rows[0].accepted_at)
  const second = await staff(a, 'POST', '/api/support-requests/1/accept', 'desk-b')
  assert.equal(second.statusCode, 409)
  assert.equal(second.json().message, 'Đã có người nhận')
  assert.equal(a.rows[0].accepted_by, 'motcua.saigon', 'the first desk keeps it')
  await a.instance.close()
})

test('two desks accepting at the same moment: exactly one wins', async () => {
  const a = await app()
  row(a)
  const results = await Promise.all([staff(a, 'POST', '/api/support-requests/1/accept', 'desk'), staff(a, 'POST', '/api/support-requests/1/accept', 'desk-b')])
  assert.deepEqual(results.map((r) => r.statusCode).sort(), [200, 409])
  await a.instance.close()
})

test('another ward, a missing id or a non-numeric id is 404', async () => {
  const a = await app()
  row(a, { ward_code: '25747' })
  for (const [id, who] of [['1', 'desk'], ['99', 'desk'], ['1;drop', 'desk'], ['1', 'desk-none']]) {
    assert.equal((await staff(a, 'POST', `/api/support-requests/${id}/accept`, who)).statusCode, 404, `${id} ${who}`)
    assert.equal((await staff(a, 'POST', `/api/support-requests/${id}/done`, who)).statusCode, 404, `${id} ${who}`)
  }
  assert.equal(a.rows[0].status, 'moi')
  await a.instance.close()
})

test('done needs an accepted request, then clears the phone number', async () => {
  const a = await app()
  row(a)
  assert.equal((await staff(a, 'POST', '/api/support-requests/1/done', 'desk')).statusCode, 409, 'not taken yet')
  await staff(a, 'POST', '/api/support-requests/1/accept', 'desk')
  assert.equal((await staff(a, 'POST', '/api/support-requests/1/done', 'desk-b')).statusCode, 200, 'a desk of the same ward may close it')
  assert.deepEqual([a.rows[0].status, a.rows[0].phone], ['xong', null])
  assert.ok(a.rows[0].done_at)
  assert.equal((await staff(a, 'POST', '/api/support-requests/1/done', 'desk')).statusCode, 409, 'already done')
  await a.instance.close()
})
