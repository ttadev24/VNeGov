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
import test from 'node:test'
import assert from 'node:assert/strict'
import { crlUrlsOf, parseCrl } from './crl.js'
import { issueCert, makeCrl, makeTree } from './testPki.js'

const NOW = new Date('2026-11-07T00:00:00Z')
const LATER = new Date('2026-11-14T00:00:00Z')
const t = await makeTree({ now: NOW })
const ward = t.ward('hcm', '26740', 'Phường Sài Gòn')

test('parseCrl reads the dates and the revoked serials', () => {
  const crl = parseCrl(makeCrl({ issuer: t.hcm.ca, revoked: [{ serial: ward.cert.serialNumber, at: NOW }], thisUpdate: NOW, nextUpdate: LATER }), t.hcm.ca.cert)
  assert.deepEqual([crl.thisUpdate, crl.nextUpdate], [NOW, LATER])
  assert.deepEqual([...crl.revoked], [[ward.cert.serialNumber, NOW]])
})

test('a serial whose high bit is set keys the same way as X509Certificate.serialNumber', () => {
  const high = issueCert({ issuer: t.hcm.ca, subject: { cn: 'x' }, serial: '00ffaa0102030405' })
  assert.equal(high.cert.serialNumber, 'FFAA0102030405')
  const crl = parseCrl(makeCrl({ issuer: t.hcm.ca, revoked: [{ serial: high.cert.serialNumber, at: NOW }], thisUpdate: NOW }), t.hcm.ca.cert)
  assert.deepEqual([...crl.revoked.keys()], [high.cert.serialNumber])
})

test('a CRL with no entries and no nextUpdate', () => {
  const crl = parseCrl(makeCrl({ issuer: t.hcm.ca, revoked: [], thisUpdate: NOW }), t.hcm.ca.cert)
  assert.deepEqual([crl.nextUpdate, crl.revoked.size], [null, 0])
})

test('parseCrl refuses a CRL signed by another CA', () => {
  const der = makeCrl({ issuer: t.foreign.ca, revoked: [], thisUpdate: NOW, nextUpdate: LATER })
  assert.ok(t.foreign.ca.cert.subject === t.hcm.ca.cert.subject, 'same name, so only the signature tells them apart')
  assert.throws(() => parseCrl(der, t.hcm.ca.cert), /Chữ ký CRL không hợp lệ/)
})

test('parseCrl refuses a CRL issued under another name', () => {
  const der = makeCrl({ issuer: t.dongNai.ca, revoked: [], thisUpdate: NOW, nextUpdate: LATER })
  assert.throws(() => parseCrl(der, t.hcm.ca.cert), /CRL không do Tỉnh TP\.HCM \(mô phỏng\) phát/)
})

test('parseCrl refuses a changed CRL and bytes that are not a CRL', () => {
  const der = makeCrl({ issuer: t.hcm.ca, revoked: [], thisUpdate: NOW, nextUpdate: LATER })
  der[der.length - 1] ^= 1
  assert.throws(() => parseCrl(der, t.hcm.ca.cert), /Chữ ký CRL không hợp lệ/)
  assert.throws(() => parseCrl(Buffer.from('not a crl'), t.hcm.ca.cert))
})

test('crlUrlsOf reads the distribution point', () => {
  const url = 'http://app-hcm:8000/pki/hcm/crl'
  assert.deepEqual(crlUrlsOf(issueCert({ issuer: t.hcm.ca, subject: { cn: 'x' }, crlUrl: url }).cert), [url])
})

test('crlUrlsOf is empty without the extension', () => {
  assert.deepEqual(crlUrlsOf(ward.cert), [])
})
