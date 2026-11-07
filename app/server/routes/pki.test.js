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
import { BaoError } from '../bao.js'
import { buildApp } from '../index.js'
import { pkiPublic } from '../pkiPublic.js'

const DER = Buffer.from([0x30, 0x82, 0x01, 0x02])
const PEM = Buffer.from('-----BEGIN CERTIFICATE-----\n')
const FILES = { 'pki/crl': DER, 'pki/ca/pem': PEM, 'pki-root/crl': DER, 'pki-root/ca/pem': PEM }

function fakeBao(files = FILES) {
  const reads = []
  return { reads, raw: async (path) => (reads.push(path), files[path] ?? null) }
}

async function setup(t, bao, { id = 'dong-nai', mode = 'tinh' } = {}) {
  const app = await buildApp({ logger: false, bffToken: async () => 'service', gw: async () => [], pki: pkiPublic(bao, { id, mode }) })
  t.after(() => app.close())
  return app
}

test('GET /pki/<own id>/crl forwards the DER from OpenBao as application/pkix-crl', async (t) => {
  const bao = fakeBao()
  const app = await setup(t, bao)
  const res = await app.inject({ url: '/pki/dong-nai/crl' })
  assert.equal(res.statusCode, 200)
  assert.equal(res.headers['content-type'], 'application/pkix-crl')
  assert.deepEqual(res.rawPayload, DER)
  assert.deepEqual(bao.reads, ['pki/crl'])
})

test('GET /pki/<own id>/ca.pem forwards the PEM, with no login', async (t) => {
  const app = await setup(t, fakeBao())
  const res = await app.inject({ url: '/pki/dong-nai/ca.pem' })
  assert.equal(res.statusCode, 200)
  assert.equal(res.headers['content-type'], 'application/x-pem-file')
  assert.deepEqual(res.rawPayload, PEM)
})

test('/pki/root/* answers only where the root lives and 404 in tinh mode; an unknown CA answers 404', async (t) => {
  const province = fakeBao()
  const tinh = await setup(t, province)
  for (const url of ['/pki/root/crl', '/pki/root/ca.pem', '/pki/hcm/crl', '/pki/dong-nai/khac', '/pki/dong-nai/..%2Fcrl']) {
    assert.equal((await tinh.inject({ url })).statusCode, 404, url)
  }
  assert.deepEqual(province.reads, [], 'a name outside the list never reaches OpenBao')

  for (const mode of ['goc', 'don']) {
    const bao = fakeBao()
    const app = await setup(t, bao, { id: 'quoc-gia', mode })
    assert.equal((await app.inject({ url: '/pki/root/crl' })).statusCode, 200)
    assert.equal((await app.inject({ url: '/pki/root/ca.pem' })).statusCode, 200)
    assert.equal((await app.inject({ url: '/pki/quoc-gia/crl' })).statusCode, 200)
    assert.deepEqual(bao.reads, ['pki-root/crl', 'pki-root/ca/pem', 'pki/crl'])
  }
})

test('nothing in OpenBao yet answers 404', async (t) => {
  const app = await setup(t, fakeBao({}))
  assert.equal((await app.inject({ url: '/pki/dong-nai/crl' })).statusCode, 404)
})

test('an OpenBao failure answers 502 and shows nothing of it', async (t) => {
  const bao = { raw: async () => { throw new BaoError(403, ['permission denied']) } }
  const app = await setup(t, bao)
  const res = await app.inject({ url: '/pki/dong-nai/crl' })
  assert.equal(res.statusCode, 502)
  assert.doesNotMatch(res.body, /permission denied|OpenBao/)
})

test('the route allows 60 requests a minute', async (t) => {
  const app = await setup(t, fakeBao())
  for (let i = 0; i < 60; i++) assert.equal((await app.inject({ url: '/pki/dong-nai/crl' })).statusCode, 200)
  assert.equal((await app.inject({ url: '/pki/dong-nai/crl' })).statusCode, 429)
})

test('pkiPublic keeps an answer for 30 seconds, so a revoked certificate is not green for longer', async (t) => {
  t.mock.timers.enable({ apis: ['Date'] })
  const bao = fakeBao()
  const read = pkiPublic(bao, { id: 'hcm', mode: 'tinh' })
  await read('hcm/crl')
  t.mock.timers.tick(29999)
  assert.deepEqual((await read('hcm/crl')).body, DER)
  assert.equal(bao.reads.length, 1)
  t.mock.timers.tick(1)
  await read('hcm/crl')
  assert.equal(bao.reads.length, 2)
})

test('fresh skips the kept copy and refills it, and a public request cannot ask for that', async (t) => {
  let body = Buffer.from('cu')
  const reads = []
  const bao = { raw: async (path) => (reads.push(path), body) }
  const read = pkiPublic(bao, { id: 'hcm', mode: 'tinh' })
  const app = await setup(t, bao, { id: 'hcm' })
  await read('hcm/crl')
  await app.inject({ url: '/pki/hcm/crl' })
  assert.equal(reads.length, 2, 'the app and this reader keep separate copies')

  body = Buffer.from('moi')
  assert.deepEqual((await app.inject({ url: '/pki/hcm/crl?fresh=true' })).rawPayload, Buffer.from('cu'))
  assert.equal(reads.length, 2)

  assert.deepEqual((await read('hcm/crl', { fresh: true })).body, body)
  assert.equal(reads.length, 3)
  assert.deepEqual((await read('hcm/crl')).body, body)
  assert.equal(reads.length, 3, 'the next public reader gets the new copy')
})

test('a fresh read that fails leaves the kept copy', async () => {
  let down = false
  const bao = { raw: async () => { if (down) throw new BaoError(503, []); return DER } }
  const read = pkiPublic(bao, { id: 'hcm', mode: 'tinh' })
  await read('hcm/crl')
  down = true
  await assert.rejects(read('hcm/crl', { fresh: true }), BaoError)
  assert.deepEqual((await read('hcm/crl')).body, DER)
})

test('pkiPublic does not keep a failure', async () => {
  let calls = 0
  const bao = { raw: async () => { calls += 1; if (calls === 1) throw new BaoError(503, []); return DER } }
  const read = pkiPublic(bao, { id: 'hcm', mode: 'tinh' })
  await assert.rejects(read('hcm/crl'), BaoError)
  assert.deepEqual((await read('hcm/crl')).body, DER)
})
