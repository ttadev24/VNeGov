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
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { BaoError, baoSerial, createBao, isCasConflict, waitForBao } from './bao.js'
import { issueCert } from './testPki.js'

const CAS_TEXT = 'check-and-set parameter did not match the current version'
const reply = (status, body) => new Response(body === undefined ? null : JSON.stringify(body), { status })

// A fetch that records every call and answers from `answer(call)`.
function fakeFetch(answer) {
  const calls = []
  const fetch = async (url, init = {}) => {
    const call = { url, method: init.method, headers: init.headers ?? {}, body: init.body ? JSON.parse(init.body) : undefined }
    calls.push(call)
    return answer(call)
  }
  return { fetch, calls }
}

test('bao sends the token read at call time and maps 404 to null', async () => {
  let token = 'tok-1'
  const { fetch, calls } = fakeFetch((c) => (c.url.endsWith('/v1/pki/cert/zz') ? reply(404, { errors: [] }) : reply(200, { data: { ok: true } })))
  const bao = createBao({ addr: 'http://bao:8200', token: () => token, fetch })
  assert.deepEqual(await bao.read('pki/cert/aa'), { ok: true })
  token = 'tok-2'
  assert.equal(await bao.read('pki/cert/zz'), null)
  assert.deepEqual(calls.map((c) => [c.method, c.url, c.headers['X-Vault-Token']]), [
    ['GET', 'http://bao:8200/v1/pki/cert/aa', 'tok-1'],
    ['GET', 'http://bao:8200/v1/pki/cert/zz', 'tok-2'],
  ])
})

test('the default token is OPENBAO_TOKEN, else the token file read again on every call', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'bao-'))
  const file = join(dir, 'app-token')
  const saved = { OPENBAO_TOKEN: process.env.OPENBAO_TOKEN, OPENBAO_TOKEN_FILE: process.env.OPENBAO_TOKEN_FILE, OPENBAO_ADDR: process.env.OPENBAO_ADDR }
  try {
    delete process.env.OPENBAO_TOKEN
    delete process.env.OPENBAO_ADDR
    process.env.OPENBAO_TOKEN_FILE = file
    const { fetch, calls } = fakeFetch(() => reply(200, { data: {} }))
    const bao = createBao({ fetch })
    writeFileSync(file, 'from-file-1\n')
    await bao.read('x')
    writeFileSync(file, 'from-file-2\n')
    await bao.read('x')
    process.env.OPENBAO_TOKEN = 'from-env'
    await bao.read('x')
    assert.deepEqual(calls.map((c) => c.headers['X-Vault-Token']), ['from-file-1', 'from-file-2', 'from-env'])
    assert.equal(calls[0].url, 'http://openbao:8200/v1/x')
  } finally {
    for (const [name, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
    }
    rmSync(dir, { recursive: true })
  }
})

test('kv paths get kv/data, a version comes back, cas goes in options and list is a 404-safe GET', async () => {
  const { fetch, calls } = fakeFetch((c) => {
    if (c.url.endsWith('kv/data/signers/goi') && c.method === 'GET') return reply(200, { data: { data: { key: 'k' }, metadata: { version: 3 } } })
    if (c.url.endsWith('kv/data/signers/goi')) return reply(200, { data: { version: 4 } })
    if (c.url.includes('kv/metadata/packages')) return reply(200, { data: { keys: ['a.tar.gz'] } })
    return reply(404, { errors: [] })
  })
  const bao = createBao({ addr: 'http://bao:8200', token: () => 't', fetch })
  assert.deepEqual(await bao.kvGet('signers/goi'), { data: { key: 'k' }, version: 3 })
  assert.equal(await bao.kvGet('signers/none'), null)
  assert.equal(await bao.kvPut('signers/goi', { key: 'k' }, { cas: 0 }), 4)
  assert.deepEqual(await bao.list('kv/metadata/packages'), ['a.tar.gz'])
  assert.deepEqual(await bao.list('kv/metadata/signers/giay'), [])
  assert.deepEqual(calls[2].body, { options: { cas: 0 }, data: { key: 'k' } })
  assert.equal(calls[2].method, 'POST')
  assert.equal(calls[3].url, 'http://bao:8200/v1/kv/metadata/packages?list=true')
})

test('write posts the body and returns the data, a 204 gives null, renewSelf posts to renew-self', async () => {
  const { fetch, calls } = fakeFetch((c) => (c.url.endsWith('/issue/goi') ? reply(200, { data: { certificate: 'pem' } }) : reply(204)))
  const bao = createBao({ addr: 'http://bao:8200', token: () => 't', fetch })
  assert.deepEqual(await bao.write('pki/issue/goi', { common_name: 'x' }), { certificate: 'pem' })
  assert.equal(await bao.write('pki/revoke', { serial_number: 'aa' }), null)
  assert.deepEqual(calls[0].body, { common_name: 'x' })
  await bao.renewSelf()
  assert.deepEqual([calls[2].method, calls[2].url], ['POST', 'http://bao:8200/v1/auth/token/renew-self'])
})

test('bao errors carry the status and the OpenBao errors but never the token', async () => {
  const { fetch } = fakeFetch((c) => (c.url.endsWith('/html') ? new Response('<html>bad gateway</html>', { status: 502 }) : reply(403, { errors: ['permission denied'] })))
  const bao = createBao({ addr: 'http://bao:8200', token: () => 's.very-secret-token', fetch })
  const err = await bao.read('pki/x').then(() => null, (e) => e)
  assert.ok(err instanceof BaoError)
  assert.equal(err.status, 403)
  assert.deepEqual(err.errors, ['permission denied'])
  assert.ok(!JSON.stringify([err.message, err.errors, err.status]).includes('very-secret-token'))
  const html = await bao.read('html').then(() => null, (e) => e)
  assert.deepEqual([html.status, html.errors], [502, []])
})

test('isCasConflict matches the text OpenBao returned, and nothing else', () => {
  assert.equal(isCasConflict(new BaoError(400, [CAS_TEXT])), true)
  assert.equal(isCasConflict(new BaoError(400, ['permission denied'])), false)
  assert.equal(isCasConflict(new BaoError(403, [CAS_TEXT])), false)
  assert.equal(isCasConflict(new Error(CAS_TEXT)), false)
})

test('raw reads an unauthenticated path without a token', async () => {
  const { fetch, calls } = fakeFetch((c) => (c.url.endsWith('ca/pem') ? new Response(Buffer.from('-----BEGIN CERTIFICATE-----')) : reply(404, { errors: [] })))
  const bao = createBao({ addr: 'http://bao:8200', token: () => { throw new Error('token must not be read') }, fetch })
  assert.deepEqual(await bao.raw('pki/ca/pem'), Buffer.from('-----BEGIN CERTIFICATE-----'))
  assert.equal(await bao.raw('pki/none'), null)
  assert.ok(calls.every((c) => !('X-Vault-Token' in c.headers)))
})

test('health needs no token and reports initialized and sealed', async () => {
  const { fetch, calls } = fakeFetch(() => reply(200, { initialized: true, sealed: true, version: '2.7.2' }))
  const bao = createBao({ addr: 'http://bao:8200', token: () => { throw new Error('token must not be read') }, fetch })
  assert.deepEqual(await bao.health(), { initialized: true, sealed: true })
  assert.ok(calls[0].url.startsWith('http://bao:8200/v1/sys/health?'))
})

test('waitForBao gives up with the message after the bounded wait', async () => {
  const downBao = { health: async () => { throw new TypeError('fetch failed') } }
  await assert.rejects(waitForBao(downBao, { seconds: 1, intervalMs: 10, sleep: async () => {} }), { message: 'OpenBao chưa sẵn sàng sau 1 giây, app dừng' })
})

test('waitForBao waits through a down, uninitialized or sealed OpenBao and returns once it is ready', async () => {
  const states = [new TypeError('fetch failed'), { initialized: false, sealed: true }, { initialized: true, sealed: true }, { initialized: true, sealed: false }]
  const sleeps = []
  const bao = { health: async () => { const s = states.shift(); if (s instanceof Error) throw s; return s } }
  await waitForBao(bao, { seconds: 120, intervalMs: 2000, sleep: async (ms) => { sleeps.push(ms) } })
  assert.deepEqual(sleeps, [2000, 2000, 2000])
})

test('baoSerial turns a Node serial into the lowercase pairs OpenBao accepts', () => {
  assert.equal(baoSerial('469BEC756243688A45167FDF13AFEF21573FD1BD'), '46-9b-ec-75-62-43-68-8a-45-16-7f-df-13-af-ef-21-57-3f-d1-bd')
  assert.equal(baoSerial('01'), '01')
})

// OpenBao prints serial_number from Go's big.Int.Bytes(): the magnitude, so no sign byte and no leading zero byte.
test('baoSerial of a certificate whose DER serial starts with 00 matches the magnitude OpenBao prints', () => {
  const dates = { notBefore: new Date(), notAfter: new Date(Date.now() + 86400000), bits: 1024 }
  const high = issueCert({ subject: { cn: 'x' }, serial: '008f1e2d3c4b5a69', ...dates })
  assert.equal(baoSerial(high.cert.serialNumber), '8f-1e-2d-3c-4b-5a-69')
  const short = issueCert({ subject: { cn: 'x' }, serial: '0a1e2d3c4b5a69', ...dates })
  assert.equal(baoSerial(short.cert.serialNumber), '0a-1e-2d-3c-4b-5a-69')
})
