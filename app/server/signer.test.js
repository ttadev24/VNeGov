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
import { verify } from 'node:crypto'
import { baoSerial, createBao } from './bao.js'
import { RENEW_DAYS, ensureSigner, listSigners, revokeSigner, signManifest, wardSigner } from './signer.js'
import { issueCert, makeTree } from './testPki.js'
import { parseChain, subjectOf } from './trust.js'

const DAY = 86400000
const NOW = new Date('2026-11-07T00:00:00Z')
const t = await makeTree({ now: NOW })
const CAS_TEXT = 'check-and-set parameter did not match the current version'
const json = (status, body) => new Response(JSON.stringify(body), { status })
const REVOKED_AT = 1794014272
const colon = (serial) => serial.toLowerCase().match(/../g).join(':')

// An OpenBao that issues from the hcm CA of the test tree, keeps KV with cas, and records every call.
function fakeOpenBao() {
  const calls = []
  const kv = new Map()
  const revoked = new Set()
  const state = { beforePut: null, rotateFails: false }
  const mint = (role, body) => {
    const leaf = issueCert({
      issuer: t.hcm.ca,
      subject: { cn: body.common_name, o: 'VNeGov (mô phỏng)', ou: ['nha-phat-hanh:hcm', `vai-tro:${role}`], serialNumber: body.serial_number },
    })
    return { certificate: leaf.pem, private_key: leaf.key.export({ type: 'pkcs8', format: 'pem' }), ca_chain: [t.hcm.ca.pem], serial_number: colon(leaf.cert.serialNumber) }
  }
  const fetch = async (url, init = {}) => {
    const path = new URL(url).pathname.replace('/v1/', '')
    const body = init.body ? JSON.parse(init.body) : undefined
    calls.push({ method: init.method, path, body })
    if (path.startsWith('pki/issue/')) return json(200, { data: mint(path.slice('pki/issue/'.length), body) })
    if (path === 'pki/revoke') {
      revoked.add(body.serial_number)
      return json(200, { data: { revocation_time: REVOKED_AT } })
    }
    if (path === 'pki/crl/rotate') return state.rotateFails ? json(500, { errors: ['boom'] }) : json(200, { data: { success: true } })
    if (path === 'kv/metadata/signers/giay') return json(200, { data: { keys: [...kv.keys()].filter((k) => k.startsWith('signers/giay/')).map((k) => k.slice('signers/giay/'.length)).sort() } })
    if (path.startsWith('pki/cert/')) {
      const serial = path.slice('pki/cert/'.length)
      // Like the real server: only colon or hyphen pairs are known, plain hex is a 404.
      if (!/^([0-9a-f]{2}[:-])+[0-9a-f]{2}$/.test(serial)) return json(404, { errors: [] })
      return json(200, { data: { revocation_time: revoked.has(serial.replaceAll(':', '-')) ? REVOKED_AT : 0 } })
    }
    const key = path.replace('kv/data/', '')
    if (init.method === 'GET') {
      return kv.has(key) ? json(200, { data: { data: kv.get(key).data, metadata: { version: kv.get(key).version } } }) : json(404, { errors: [] })
    }
    state.beforePut?.(key)
    state.beforePut = null
    const version = kv.get(key)?.version ?? 0
    if (body.options?.cas !== undefined && body.options.cas !== version) return json(400, { errors: [CAS_TEXT] })
    kv.set(key, { data: body.data, version: version + 1 })
    return json(200, { data: { version: version + 1 } })
  }
  return {
    bao: createBao({ addr: 'http://bao:8200', token: () => 't', fetch }),
    calls,
    kv,
    state,
    // A record as an earlier process would have stored it.
    stored: (role, cn) => {
      const issued = mint(role, { common_name: cn })
      return { key: issued.private_key, cert: issued.certificate, chain: issued.certificate + issued.ca_chain.join('') }
    },
    revoke: (serial) => revoked.add(baoSerial(serial)),
    issued: () => calls.filter((c) => c.path.startsWith('pki/issue/')).map(({ path, body }) => ({ path, body })),
    kvWrites: () => calls.filter((c) => c.method === 'POST' && c.path.startsWith('kv/data/')).map(({ path, body }) => ({ path, ...body })),
  }
}

const goi = { role: 'goi', kvPath: 'signers/goi', commonName: 'Sở TP.HCM', now: () => NOW }
const daysLeft = (signer, days) => () => new Date(signer.notAfter.getTime() - days * DAY)

test('the first call issues and stores key, cert and chain with cas 0', async () => {
  const f = fakeOpenBao()
  const s = await ensureSigner(f.bao, goi)
  assert.deepEqual(f.issued(), [{ path: 'pki/issue/goi', body: { common_name: 'Sở TP.HCM', exclude_cn_from_sans: true, private_key_format: 'pkcs8' } }])
  const writes = f.kvWrites()
  assert.equal(writes.length, 1)
  assert.deepEqual([writes[0].path, writes[0].options.cas], ['kv/data/signers/goi', 0])
  assert.deepEqual(Object.keys(writes[0].data).sort(), ['cert', 'chain', 'key'])
  assert.equal(parseChain(s.chainPem).length, 2)
  assert.deepEqual(s.path.map((c) => c.raw), parseChain(s.chainPem).map((c) => c.raw))
  assert.equal(s.serial, s.cert.serialNumber)
  assert.equal(s.notAfter.getTime(), new Date(s.cert.validTo).getTime())
  assert.equal(subjectOf(s.cert).cn, 'Sở TP.HCM')
})

test('a later process reads the stored signer and issues nothing, so package bytes stay stable', async () => {
  const f = fakeOpenBao()
  const first = await ensureSigner(f.bao, goi)
  const second = await ensureSigner(f.bao, goi)
  assert.equal(f.issued().length, 1)
  assert.equal(f.kvWrites().length, 1)
  assert.deepEqual([second.serial, second.certPem, second.chainPem], [first.serial, first.certPem, first.chainPem])
  const bytes = Buffer.from('manifest')
  assert.equal(second.sign(bytes), first.sign(bytes))
})

test('a signer with less than 30 days left is reissued, one with exactly 30 days is kept', async () => {
  assert.equal(RENEW_DAYS, 30)
  const f = fakeOpenBao()
  const first = await ensureSigner(f.bao, goi)
  const kept = await ensureSigner(f.bao, { ...goi, now: daysLeft(first, 30) })
  assert.equal(kept.serial, first.serial)
  assert.equal(f.issued().length, 1)
  const renewed = await ensureSigner(f.bao, { ...goi, now: () => new Date(daysLeft(first, 30)().getTime() + 1000) })
  assert.notEqual(renewed.serial, first.serial)
  assert.equal(f.issued().length, 2)
  // The replacement overwrites the old record, so cas is the version it was read at.
  assert.equal(f.kvWrites()[1].options.cas, 1)
  assert.equal((await ensureSigner(f.bao, goi)).serial, renewed.serial)
})

test('a revoked signer is reissued', async () => {
  const f = fakeOpenBao()
  const first = await ensureSigner(f.bao, goi)
  f.revoke(first.serial)
  const second = await ensureSigner(f.bao, goi)
  assert.notEqual(second.serial, first.serial)
  const lookups = f.calls.filter((c) => c.path.startsWith('pki/cert/')).map((c) => c.path)
  assert.deepEqual(lookups, [`pki/cert/${baoSerial(first.serial)}`])
  assert.match(lookups[0], /^pki\/cert\/([0-9a-f]{2}-)+[0-9a-f]{2}$/)
})

test('two calls at once in one process issue once', async () => {
  const f = fakeOpenBao()
  const ward = { code: '26068', name: 'Phường Thử' }
  const [a, b] = await Promise.all([wardSigner(f.bao, ward), wardSigner(f.bao, ward)])
  assert.equal(a.serial, b.serial)
  assert.equal(f.issued().length, 1)
  assert.deepEqual(f.issued()[0], {
    path: 'pki/issue/giay',
    body: { common_name: 'UBND Phường Thử', exclude_cn_from_sans: true, private_key_format: 'pkcs8', serial_number: 'phuong:26068' },
  })
  assert.deepEqual(f.kvWrites().map((w) => w.path), ['kv/data/signers/giay/26068'])
  assert.deepEqual([subjectOf(a.cert).ward, subjectOf(a.cert).role], ['26068', 'giay'])
})

test('a failed call does not poison the next one', async () => {
  const down = createBao({ addr: 'http://bao:8200', token: () => 't', fetch: async () => { throw new TypeError('fetch failed') } })
  await assert.rejects(ensureSigner(down, goi), { message: 'fetch failed' })
  assert.ok((await ensureSigner(fakeOpenBao().bao, goi)).serial)
})

test('losing the cas race returns the certificate the other process stored', async () => {
  const f = fakeOpenBao()
  const other = f.stored('goi', 'Sở TP.HCM')
  f.state.beforePut = (key) => f.kv.set(key, { data: other, version: 1 })
  const s = await ensureSigner(f.bao, goi)
  assert.equal(s.certPem, other.cert)
  // Ours was issued and refused by cas; the other process's record was minted outside the call log.
  assert.equal(f.issued().length, 1)
  assert.equal(f.kvWrites().length, 1)
  assert.equal(f.kv.get('signers/goi').data, other)
})

test('losing the cas race while replacing a stale signer also returns the stored one', async () => {
  const f = fakeOpenBao()
  const first = await ensureSigner(f.bao, goi)
  const other = f.stored('goi', 'Sở TP.HCM')
  f.state.beforePut = (key) => f.kv.set(key, { data: other, version: 2 })
  const s = await ensureSigner(f.bao, { ...goi, now: daysLeft(first, 29) })
  assert.equal(s.certPem, other.cert)
})

test('another KV error is not mistaken for a lost race', async () => {
  const f = fakeOpenBao()
  f.state.beforePut = () => { throw new Error('boom') }
  await assert.rejects(ensureSigner(f.bao, goi), { message: 'boom' })
})

test('signManifest verifies with the certificate key', async () => {
  const s = await ensureSigner(fakeOpenBao().bao, goi)
  const bytes = Buffer.from('{"files":[]}')
  const signature = signManifest(bytes, s)
  assert.equal(verify('sha256', bytes, s.cert.publicKey, Buffer.from(signature, 'base64')), true)
  assert.equal(verify('sha256', Buffer.from('{"files":[1]}'), s.cert.publicKey, Buffer.from(signature, 'base64')), false)
})

test('a ward code that is not five digits is refused before any call', async () => {
  const f = fakeOpenBao()
  for (const code of ['2606', '260680', '2606a', '', '../x', undefined]) {
    await assert.rejects(wardSigner(f.bao, { code, name: 'X' }), /Mã phường/)
  }
  assert.equal(f.calls.length, 0)
})

test('OpenBao down rejects instead of returning a signer', async () => {
  const down = createBao({ addr: 'http://bao:8200', token: () => 't', fetch: async () => { throw new TypeError('fetch failed') } })
  await assert.rejects(ensureSigner(down, goi), { message: 'fetch failed' })
  await assert.rejects(wardSigner(down, { code: '26068', name: 'X' }), { message: 'fetch failed' })
})

test('a stored key that does not belong to its certificate is refused', async () => {
  const f = fakeOpenBao()
  f.kv.set('signers/goi', { data: { ...f.stored('goi', 'Sở TP.HCM'), key: f.stored('goi', 'Khác').key }, version: 1 })
  await assert.rejects(ensureSigner(f.bao, goi), /không khớp/)
})

const ward = { code: '26068', name: 'Phường Thử' }

test('listSigners lists the package signer and every ward signer with its status', async () => {
  const f = fakeOpenBao()
  const package_ = await ensureSigner(f.bao, goi)
  const a = await wardSigner(f.bao, ward)
  const b = await wardSigner(f.bao, { code: '26069', name: 'Phường Khác' })
  f.revoke(b.serial)
  const at = (days) => () => new Date(package_.notAfter.getTime() + days * DAY)
  const rows = (now) => listSigners(f.bao, { now })
  assert.deepEqual(await rows(() => NOW), [
    { kind: 'goi', name: 'Sở TP.HCM', ward: null, serial: package_.serial, notAfter: package_.notAfter.toISOString(), status: 'hieu-luc', revokedAt: null },
    { kind: 'giay', name: 'UBND Phường Thử', ward: '26068', serial: a.serial, notAfter: a.notAfter.toISOString(), status: 'hieu-luc', revokedAt: null },
    { kind: 'giay', name: 'UBND Phường Khác', ward: '26069', serial: b.serial, notAfter: b.notAfter.toISOString(), status: 'da-thu-hoi', revokedAt: new Date(REVOKED_AT * 1000).toISOString() },
  ])
  // 30 days left is still fine, 29 is the renewal window, and a revoked signer stays revoked after it expires.
  assert.deepEqual((await rows(at(-30))).map((r) => r.status), ['hieu-luc', 'hieu-luc', 'da-thu-hoi'])
  assert.deepEqual((await rows(at(-29))).map((r) => r.status), ['sap-het-han', 'sap-het-han', 'da-thu-hoi'])
  assert.deepEqual((await rows(at(1))).map((r) => r.status), ['het-han', 'het-han', 'da-thu-hoi'])
})

test('listSigners lists no package signer before one is issued', async () => {
  assert.deepEqual(await listSigners(fakeOpenBao().bao, { now: () => NOW }), [])
})

test('revokeSigner revokes a ward signer, rotates the CRL after it, and returns when', async () => {
  const f = fakeOpenBao()
  const a = await wardSigner(f.bao, ward)
  assert.deepEqual(await revokeSigner(f.bao, a.serial), { revokedAt: new Date(REVOKED_AT * 1000).toISOString(), crlRotated: true })
  const sent = f.calls.filter((c) => c.path === 'pki/revoke' || c.path === 'pki/crl/rotate').map(({ method, path, body }) => ({ method, path, body }))
  assert.deepEqual(sent, [
    { method: 'POST', path: 'pki/revoke', body: { serial_number: baoSerial(a.serial) } },
    { method: 'GET', path: 'pki/crl/rotate', body: undefined },
  ])
})

test('a rotation that fails after the revoke leaves the revoke standing, says so, and logs it', async () => {
  const f = fakeOpenBao()
  const a = await wardSigner(f.bao, ward)
  f.state.rotateFails = true
  const warned = []
  const result = await revokeSigner(f.bao, a.serial, { log: { warn: (...args) => warned.push(args) } })
  assert.deepEqual(result, { revokedAt: new Date(REVOKED_AT * 1000).toISOString(), crlRotated: false })
  assert.equal(warned.length, 1)
  assert.equal(f.calls.filter((c) => c.path === 'pki/revoke').length, 1)
  assert.equal((await listSigners(f.bao, { now: () => NOW })).find((r) => r.ward === '26068').status, 'da-thu-hoi')
})

test('revokeSigner refuses the package signer (400), a serial this instance does not hold (404) and a malformed one (400)', async () => {
  const f = fakeOpenBao()
  const package_ = await ensureSigner(f.bao, goi)
  await wardSigner(f.bao, ward)
  await assert.rejects(revokeSigner(f.bao, package_.serial), { status: 400, message: 'Chứng thư ký gói chỉ thu hồi được bằng scripts/pki-revoke.sh' })
  await assert.rejects(revokeSigner(f.bao, 'ABCDEF'), { status: 404 })
  for (const bad of ['', 'ab-cd', 'xyz', undefined, 12]) await assert.rejects(revokeSigner(f.bao, bad), { status: 400 })
  assert.equal(f.calls.some((c) => c.path === 'pki/revoke'), false)
})

test('after revocation the next certificate of that ward comes from a new signer', async () => {
  const f = fakeOpenBao()
  const first = await wardSigner(f.bao, ward)
  await revokeSigner(f.bao, first.serial)
  const second = await wardSigner(f.bao, ward)
  assert.notEqual(second.serial, first.serial)
  assert.equal(f.issued().length, 2)
})
