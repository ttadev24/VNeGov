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
import { BaoError, baoSerial } from '../bao.js'
import { GENERIC_ERROR, HttpError } from '../forms.js'
import { buildApp } from '../index.js'
import { pkiPublic } from '../pkiPublic.js'
import { issueCert, makeTree } from '../testPki.js'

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

test('pkiPublic keeps an answer for 30 seconds and reads OpenBao again after that', async (t) => {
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

const tree = await makeTree()

// Two ward signers and the package signer as a stored chain, with the OpenBao calls the signature API makes.
function signerBao(revoked = [], { rotateFails = false } = {}) {
  const wards = ['26068', '26069'].map((code) => ({ code, ...issueCert({ issuer: tree.hcm.ca, subject: { cn: `UBND ${code}`, o: 'VNeGov', ou: ['nha-phat-hanh:hcm', 'vai-tro:giay'], serialNumber: `phuong:${code}` } }) }))
  const goi = issueCert({ issuer: tree.hcm.ca, subject: { cn: 'Sở TP.HCM', o: 'VNeGov', ou: ['nha-phat-hanh:hcm', 'vai-tro:goi'] } })
  const chains = new Map([['signers/goi', goi.pem + tree.hcm.ca.pem], ...wards.map((w) => [`signers/giay/${w.code}`, w.pem + tree.hcm.ca.pem])])
  const writes = []
  return {
    wards,
    goi,
    writes,
    list: async () => wards.map((w) => w.code),
    kvGet: async (path) => ({ data: { chain: chains.get(path) }, version: 1 }),
    read: async (path) => {
      if (path === 'pki/crl/rotate' && rotateFails) throw new Error('rotate down')
      return path.startsWith('pki/cert/') ? { revocation_time: revoked.includes(path) ? 1794014272 : 0 } : { success: true }
    },
    write: async (path, body) => (writes.push({ path, body }), { revocation_time: 1794014272 }),
  }
}

async function signerApp(t, { roles = ['designer'], bao, crl } = {}) {
  const app = await buildApp({
    logger: false,
    verifyUser: async () => ({ username: 'quantri', roles, token: 'user' }),
    bffToken: async () => 'service',
    gw: async () => [],
    bao,
    crl,
  })
  t.after(() => app.close())
  return (method, url, payload) => app.inject({ method, url, headers: { authorization: 'Bearer x' }, payload })
}

test('a citizen gets 403 on the signature API', async (t) => {
  const bao = signerBao()
  const call = await signerApp(t, { roles: ['citizen'], bao })
  for (const [method, url] of [['GET', '/api/pki/signers'], ['POST', '/api/pki/revoke']]) assert.equal((await call(method, url, method === 'POST' ? {} : undefined)).statusCode, 403, url)
  assert.deepEqual(bao.writes, [])
})

test('signers lists the package signer and every ward signer with its status', async (t) => {
  const call = await signerApp(t, { bao: signerBao() })
  const res = await call('GET', '/api/pki/signers')
  assert.equal(res.statusCode, 200)
  assert.deepEqual(res.json().map((s) => [s.kind, s.name, s.ward, s.status]), [
    ['goi', 'Sở TP.HCM', null, 'hieu-luc'], ['giay', 'UBND 26068', '26068', 'hieu-luc'], ['giay', 'UBND 26069', '26069', 'hieu-luc'],
  ])
})

test('revoke asks OpenBao, then makes the CRL cache read the new list', async (t) => {
  const bao = signerBao()
  const order = []
  const call = await signerApp(t, { bao, crl: { refresh: async () => { order.push('refresh'); return [] } } })
  const res = await call('POST', '/api/pki/revoke', { serial: bao.wards[0].cert.serialNumber })
  assert.deepEqual([res.statusCode, res.json()], [200, { revokedAt: '2026-11-07T01:17:52.000Z', crlRotated: true }])
  assert.equal(bao.writes.length, 1)
  assert.deepEqual(order, ['refresh'])
})

test('a rotation that fails after the revoke still refreshes the cache and answers 200 with crlRotated false', async (t) => {
  const bao = signerBao([], { rotateFails: true })
  const refreshed = []
  const call = await signerApp(t, { bao, crl: { refresh: async () => { refreshed.push(true); return [] } } })
  const res = await call('POST', '/api/pki/revoke', { serial: bao.wards[0].cert.serialNumber })
  assert.deepEqual([res.statusCode, res.json()], [200, { revokedAt: '2026-11-07T01:17:52.000Z', crlRotated: false }])
  assert.equal(bao.writes.length, 1)
  assert.equal(refreshed.length, 1)
})

test('a revoke that went through is not undone by a CRL refresh that fails', async (t) => {
  const bao = signerBao()
  const call = await signerApp(t, { bao, crl: { refresh: async () => { throw new HttpError(502, 'gateway') } } })
  assert.equal((await call('POST', '/api/pki/revoke', { serial: bao.wards[0].cert.serialNumber })).statusCode, 200)
})

test('revoke refuses a serial this instance does not hold (404) and the package signer (400)', async (t) => {
  const bao = signerBao()
  const call = await signerApp(t, { bao })
  assert.equal((await call('POST', '/api/pki/revoke', { serial: 'ABCDEF' })).statusCode, 404)
  const refused = await call('POST', '/api/pki/revoke', { serial: bao.goi.cert.serialNumber })
  assert.deepEqual([refused.statusCode, refused.json().message], [400, 'Chứng thư ký gói chỉ thu hồi được bằng scripts/pki-revoke.sh'])
  assert.equal((await call('POST', '/api/pki/revoke', {})).statusCode, 400)
  assert.deepEqual(bao.writes, [])
})

test('an OpenBao error on the signature API answers 502 with the generic message, whatever status OpenBao gave', async (t) => {
  for (const status of [400, 403]) {
    const bao = { ...signerBao(), list: async () => { throw new BaoError(status, ['permission denied on kv/metadata']) } }
    const call = await signerApp(t, { bao })
    const res = await call('GET', '/api/pki/signers')
    assert.deepEqual([res.statusCode, res.json().message], [502, GENERIC_ERROR], String(status))
  }
  const bao = { ...signerBao(), write: async () => { throw new BaoError(400, ['serial not found']) } }
  const call = await signerApp(t, { bao, crl: { refresh: async () => [] } })
  const res = await call('POST', '/api/pki/revoke', { serial: bao.wards[0].cert.serialNumber })
  assert.equal(res.statusCode, 502)
  assert.doesNotMatch(res.body, /serial not found|OpenBao/)
})

// Checked on the hcm stack: OpenBao answers a second pki/revoke of a serial with the first revocation time, so a repeat is not an error.
test('a ward signer already revoked can be revoked again, which rotates the CRL once more', async (t) => {
  const first = signerBao()
  const bao = signerBao([`pki/cert/${baoSerial(first.wards[0].cert.serialNumber)}`])
  const call = await signerApp(t, { bao: { ...bao, wards: first.wards, kvGet: first.kvGet }, crl: { refresh: async () => [] } })
  const res = await call('POST', '/api/pki/revoke', { serial: first.wards[0].cert.serialNumber })
  assert.deepEqual([res.statusCode, res.json()], [200, { revokedAt: '2026-11-07T01:17:52.000Z', crlRotated: true }])
})
