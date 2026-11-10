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
import { readFileSync } from 'node:fs'
import { sign } from 'node:crypto'
import { createNonces, signRelease, verifyRelease } from './releaseRequest.js'

const fx = (name) => readFileSync(new URL(`./fixtures/pki/${name}.pem`, import.meta.url), 'utf8')
const signerOf = (leaf, ca) => ({ sign: (bytes) => sign('sha256', bytes, fx(`${leaf}.key`)).toString('base64'), chainPem: fx(leaf) + fx(ca) })
const HCM = signerOf('nha-phat-hanh-hcm', 'tinh-hcm')
const NOW = new Date('2026-11-10T03:00:00.000Z')
const minutes = (n) => () => new Date(NOW.getTime() + n * 60_000)
const BODY = { code: '2.000635', version: '2.0.0', effectiveFrom: '2027-03-01', overrides: {}, request: { approvedBy: 'quantri.bo' } }
const OK_CRL = { check: async () => ({ state: 'ok' }) }

const verify = (signed, extra = {}) => verifyRelease({
  payload: Buffer.from(signed.payload), headers: signed.headers, rootPems: [fx('goc')], crl: OK_CRL, publishers: ['hcm', 'dong-nai'],
  nonces: createNonces(), now: () => NOW, ...extra,
})

test('a release signed by a listed province publisher is accepted with its publisher id and body', async () => {
  const signed = await signRelease(BODY, { signer: HCM, now: () => NOW, nonce: 'n-0001-abcdefgh' })
  const body = JSON.parse(signed.payload)
  assert.deepEqual(body, { ...BODY, request: { nonce: 'n-0001-abcdefgh', at: NOW.toISOString(), approvedBy: 'quantri.bo' } })
  assert.equal(signed.headers['Content-Type'], 'application/json')
  assert.equal(Buffer.from(signed.headers['X-Chain'], 'base64').toString(), HCM.chainPem)
  const res = await verify(signed)
  assert.deepEqual(res, { ok: true, publisherId: 'hcm', body })
})

test('a request whose at is 6 minutes off either way is refused', async () => {
  for (const off of [-6, 6]) {
    const signed = await signRelease(BODY, { signer: HCM, now: minutes(off), nonce: `n-off-${off}-abcdef` })
    const res = await verify(signed)
    assert.equal(res.ok, false, String(off))
    assert.equal(res.reason, 'Yêu cầu quá cũ hoặc giờ máy lệch quá 5 phút')
  }
  const near = await signRelease(BODY, { signer: HCM, now: minutes(4), nonce: 'n-near-abcdefgh' })
  assert.equal((await verify(near)).ok, true)
  // Within the skew but signed before the source started: a process that just restarted has no record of its nonce.
  const early = await signRelease(BODY, { signer: HCM, now: minutes(-1), nonce: 'n-early-abcdefg' })
  assert.equal((await verify(early, { notBefore: NOW.getTime() })).reason, 'Yêu cầu quá cũ hoặc giờ máy lệch quá 5 phút')
  assert.equal((await verify(early)).ok, true)
})

test('a replayed nonce is refused, a new nonce passes', async () => {
  const nonces = createNonces()
  const signed = await signRelease(BODY, { signer: HCM, now: () => NOW, nonce: 'n-replay-abcdefg' })
  assert.equal((await verify(signed, { nonces })).ok, true)
  const again = await verify(signed, { nonces })
  assert.deepEqual([again.ok, again.reason], [false, 'Yêu cầu này đã được gửi trước đó'])
  const other = await signRelease(BODY, { signer: HCM, now: () => NOW, nonce: 'n-other-abcdefgh' })
  assert.equal((await verify(other, { nonces })).ok, true)
})

test('a chain of a foreign root, a publisher not in the list and a body changed by one byte are refused without key details', async () => {
  const foreign = await signRelease(BODY, { signer: signerOf('la-ngoai-cay', 'goc-la'), now: () => NOW, nonce: 'n-foreign-abcdef' })
  const dongNai = await signRelease(BODY, { signer: signerOf('nha-phat-hanh-dong-nai', 'tinh-dong-nai'), now: () => NOW, nonce: 'n-dn-abcdefghij' })
  const changed = await signRelease(BODY, { signer: HCM, now: () => NOW, nonce: 'n-changed-abcdef' })
  changed.payload = changed.payload.replace('2.0.0', '3.0.0')
  const cases = [
    [foreign, {}, 'Chữ ký hoặc chuỗi chứng thư của yêu cầu không hợp lệ'],
    [dongNai, { publishers: ['hcm'] }, 'Nhà phát hành này không được phép phát hành lớp quốc gia'],
    [changed, {}, 'Chữ ký hoặc chuỗi chứng thư của yêu cầu không hợp lệ'],
  ]
  for (const [signed, extra, reason] of cases) {
    const res = await verify(signed, extra)
    assert.deepEqual([res.ok, res.reason], [false, reason])
    assert.doesNotMatch(res.reason, /Sở|CA|Gốc|BEGIN/)
  }
})

test('a revoked certificate or one whose revocation cannot be read is refused; the list is read only for a verified chain', async () => {
  for (const state of ['revoked', 'unknown']) {
    const signed = await signRelease(BODY, { signer: HCM, now: () => NOW, nonce: `n-crl-${state}-abc` })
    const res = await verify(signed, { crl: { check: async () => ({ state }) } })
    assert.deepEqual([res.ok, res.reason], [false, 'Chứng thư của nhà phát hành đã bị thu hồi hoặc chưa kiểm được việc thu hồi'])
  }
  let asked = 0
  const foreign = await signRelease(BODY, { signer: signerOf('la-ngoai-cay', 'goc-la'), now: () => NOW, nonce: 'n-crl-foreign-ab' })
  await verify(foreign, { crl: { check: async () => { asked++; return { state: 'ok' } } } })
  assert.equal(asked, 0)
})

test('a refused request does not use up its nonce', async () => {
  const nonces = createNonces()
  const signed = await signRelease(BODY, { signer: HCM, now: () => NOW, nonce: 'n-keep-abcdefghi' })
  assert.equal((await verify(signed, { nonces, publishers: [] })).ok, false)
  assert.equal((await verify(signed, { nonces })).ok, true)
})

test('missing or malformed headers and bodies are refused', async () => {
  const signed = await signRelease(BODY, { signer: HCM, now: () => NOW, nonce: 'n-headers-abcdef' })
  for (const headers of [{}, { 'X-Chain': signed.headers['X-Chain'] }, { 'X-Signature': signed.headers['X-Signature'] }, { ...signed.headers, 'X-Chain': 'không phải base64' }]) {
    assert.equal((await verify({ ...signed, headers })).ok, false, JSON.stringify(Object.keys(headers)))
  }
  const lower = Object.fromEntries(Object.entries(signed.headers).map(([k, v]) => [k.toLowerCase(), v]))
  assert.equal((await verify({ ...signed, headers: lower })).ok, true)
  for (const request of [{ nonce: 'ngắn', at: NOW.toISOString() }, { nonce: 'n-bad-at-abcdefg', at: '10/11/2026' }]) {
    const bad = await signRelease({ ...BODY, request: {} }, { signer: HCM, now: () => NOW, nonce: 'x' })
    const payload = JSON.stringify({ ...BODY, request: { ...request, approvedBy: 'a' } })
    const resigned = { payload, headers: { ...bad.headers, 'X-Signature': HCM.sign(Buffer.from(payload)) } }
    assert.equal((await verify(resigned)).ok, false, JSON.stringify(request))
  }
})

test('the nonce set keeps every entry for 10 minutes and refuses once full, then makes room as entries age', () => {
  const nonces = createNonces({ max: 2 })
  const t0 = NOW.getTime()
  assert.equal(nonces.claim('a', t0), 'ok')
  assert.equal(nonces.claim('b', t0 + 1000), 'ok')
  assert.equal(nonces.claim('c', t0 + 2000), 'full')
  assert.equal(nonces.claim('a', t0 + 9 * 60_000), 'seen')
  // At exactly 10 minutes 'a' could still be replayed within the skew, so it is kept; a moment later it goes.
  assert.equal(nonces.claim('a', t0 + 10 * 60_000), 'seen')
  assert.equal(nonces.claim('c', t0 + 10 * 60_000 + 1), 'ok')
  assert.equal(nonces.claim('b', t0 + 10 * 60_000 + 1), 'seen')
})
