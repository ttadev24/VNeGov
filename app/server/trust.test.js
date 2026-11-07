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
import { canonicalChain, fingerprintOf, loadRoot, noRevocationData, parseChain, subjectOf, TrustError, verifyChain } from './trust.js'
import { issueCert, makeTree, signerOf } from './testPki.js'

const NOW = new Date('2026-11-07T00:00:00Z')
const t = await makeTree({ now: NOW })
const chainOf = (leaf, ca) => [leaf.cert, ca.cert]
const goiSubject = (ou) => ({ cn: 'Giả', o: 'VNeGov (mô phỏng)', ou: [ou, 'vai-tro:goi'] })

test('a package signer under the province CA chains to the root', () => {
  const r = verifyChain(chainOf(t.hcm.goi, t.hcm.ca), t.root.cert, { role: 'goi', at: NOW })
  assert.deepEqual([r.publisher, r.subject.cn, r.subject.role, r.validity], ['hcm', 'Sở TP.HCM', 'goi', null])
  assert.deepEqual(r.path, [t.hcm.goi.cert, t.hcm.ca.cert])
})

test('a chain from another root is refused', () => {
  assert.throws(() => verifyChain(chainOf(t.foreign.goi, t.foreign.ca), t.root.cert, { role: 'goi' }), { code: 'ngoai-goc' })
})

test('a trailing copy of the configured root is dropped, another self-signed top is refused', () => {
  verifyChain([...chainOf(t.hcm.goi, t.hcm.ca), t.root.cert], t.root.cert, { role: 'goi' })
  assert.throws(() => verifyChain([...chainOf(t.hcm.goi, t.hcm.ca), t.foreign.root.cert], t.root.cert, { role: 'goi' }), { code: 'ngoai-goc' })
})

test('the hcm CA cannot issue for dong-nai or for quoc-gia', () => {
  for (const ou of ['nha-phat-hanh:dong-nai', 'nha-phat-hanh:quoc-gia']) {
    const leaf = issueCert({ issuer: t.hcm.ca, subject: goiSubject(ou) })
    assert.throws(() => verifyChain(chainOf(leaf, t.hcm.ca), t.root.cert, { role: 'goi' }), { code: 'sai-nha-phat-hanh' })
  }
})

test('a leaf with two publishers is refused, not read as its first one', () => {
  const leaf = issueCert({ issuer: t.hcm.ca, subject: { cn: 'Giả', o: 'VNeGov (mô phỏng)', ou: ['nha-phat-hanh:hcm', 'nha-phat-hanh:dong-nai', 'vai-tro:goi'] } })
  assert.throws(() => verifyChain(chainOf(leaf, t.hcm.ca), t.root.cert, { role: 'goi' }), { code: 'sai-nha-phat-hanh' })
})

test('a leaf carrying the right issuer name but signed by another key is refused', () => {
  const forged = issueCert({ issuer: { ...t.hcm.ca, key: t.foreign.ca.key }, subject: goiSubject('nha-phat-hanh:hcm') })
  assert.throws(() => verifyChain(chainOf(forged, t.hcm.ca), t.root.cert, { role: 'goi' }), { code: 'ngoai-goc' })
})

test('a giay certificate cannot sign a package and the reverse', () => {
  assert.throws(() => verifyChain(chainOf(t.ward('hcm', '26740', 'Phường Sài Gòn'), t.hcm.ca), t.root.cert, { role: 'goi' }), { code: 'sai-vai-tro', name: 'UBND Phường Sài Gòn' })
  assert.throws(() => verifyChain(chainOf(t.hcm.goi, t.hcm.ca), t.root.cert, { role: 'giay' }), { code: 'sai-vai-tro' })
})

test('a CA as leaf, a non-CA as issuer, a leaf straight under the root, or three certificates are refused', () => {
  const caAsLeaf = issueCert({ issuer: t.hcm.ca, ca: true, subject: goiSubject('nha-phat-hanh:hcm') })
  const underSigner = issueCert({ issuer: t.hcm.goi, subject: goiSubject('nha-phat-hanh:hcm') })
  const underRoot = issueCert({ issuer: t.root, subject: goiSubject('nha-phat-hanh:hcm') })
  const refused = (chain) => assert.throws(() => verifyChain(chain, t.root.cert, { role: 'goi' }), { code: 'ngoai-goc' })
  refused(chainOf(caAsLeaf, t.hcm.ca))
  refused(chainOf(underSigner, t.hcm.goi))
  refused([underRoot.cert])
  refused([underRoot.cert, t.root.cert])
  refused([t.hcm.goi.cert, t.hcm.ca.cert, t.national.ca.cert])
  refused([])
})

test('validity is checked at the instant given, notAfter included, and skipped when at is null', () => {
  const leaf = t.hcm.goi.cert
  assert.equal(verifyChain(chainOf(t.hcm.goi, t.hcm.ca), t.root.cert, { role: 'goi', at: new Date(leaf.validTo) }).validity, null)
  const late = verifyChain(chainOf(t.hcm.goi, t.hcm.ca), t.root.cert, { role: 'goi', at: new Date(Date.parse(leaf.validTo) + 1000) })
  assert.deepEqual([late.validity.reason, late.validity.cert.serialNumber], ['het-han', leaf.serialNumber])
  assert.equal(verifyChain(chainOf(t.hcm.goi, t.hcm.ca), t.root.cert, { role: 'goi', at: null }).validity, null)
})

test('a time that is not a valid Date throws instead of passing the validity check', () => {
  for (const at of [new Date('x'), '2026-11-07', Date.now(), '']) {
    assert.throws(() => verifyChain(chainOf(t.hcm.goi, t.hcm.ca), t.root.cert, { role: 'goi', at }), TypeError, String(at))
  }
})

test('a certificate seen before its notBefore is not yet valid, not expired', () => {
  const early = new Date(Date.parse(t.hcm.goi.cert.validFrom) - 60000)
  assert.equal(verifyChain(chainOf(t.hcm.goi, t.hcm.ca), t.root.cert, { role: 'goi', at: early }).validity.reason, 'chua-hieu-luc')
})

test('an expired CA is reported as the failing certificate, not the leaf', () => {
  const ca = issueCert({ issuer: t.root, ca: true, subject: { cn: 'CA cũ', o: 'VNeGov (mô phỏng)', ou: 'nha-phat-hanh:hcm' }, notBefore: new Date('2020-01-01T00:00:00Z'), notAfter: new Date('2026-06-01T00:00:00Z') })
  const leaf = issueCert({ issuer: ca, subject: goiSubject('nha-phat-hanh:hcm'), notBefore: new Date('2025-01-01T00:00:00Z'), notAfter: new Date('2027-01-01T00:00:00Z') })
  const r = verifyChain(chainOf(leaf, ca), t.root.cert, { role: 'goi', at: NOW })
  assert.deepEqual([r.validity.reason, r.validity.cert.serialNumber], ['het-han', ca.cert.serialNumber])
})

test('subjectOf reads Vietnamese, escaped commas and plus signs, and the ward code', () => {
  const leaf = issueCert({ issuer: t.hcm.ca, subject: { cn: 'UBND Phường Bình Hưng Hòa A, Khu 1+2', o: 'VNeGov (mô phỏng)', ou: ['nha-phat-hanh:hcm', 'vai-tro:giay'], serialNumber: 'phuong:26740' } })
  assert.deepEqual(subjectOf(leaf.cert), { org: 'VNeGov (mô phỏng)', units: ['nha-phat-hanh:hcm', 'vai-tro:giay'], cn: 'UBND Phường Bình Hưng Hòa A, Khu 1+2', serialNumber: 'phuong:26740', publisher: 'hcm', role: 'giay', ward: '26740' })
})

test('subjectOf reads the subject line OpenBao prints, both OU in one multi-valued RDN', () => {
  const printed = 'O=VNeGov (mô phỏng)\nOU=vai-tro:giay + OU=nha-phat-hanh:dong-nai\nCN=UBND Phường Thử\\, Khu 1\\+2\nserialNumber=phuong:26068'
  assert.deepEqual(subjectOf({ subject: printed }), { org: 'VNeGov (mô phỏng)', units: ['nha-phat-hanh:dong-nai', 'vai-tro:giay'], cn: 'UBND Phường Thử, Khu 1+2', serialNumber: 'phuong:26068', publisher: 'dong-nai', role: 'giay', ward: '26068' })
  const ca = 'O=VNeGov (mô phỏng)\nOU=nha-phat-hanh:dong-nai\nCN=Tỉnh Đồng Nai (mô phỏng)'
  assert.deepEqual(subjectOf({ subject: ca }), { org: 'VNeGov (mô phỏng)', units: ['nha-phat-hanh:dong-nai'], cn: 'Tỉnh Đồng Nai (mô phỏng)', serialNumber: null, publisher: 'dong-nai', role: null, ward: null })
})

test('the test tree prints a signer subject in the same multi-valued shape', () => {
  assert.match(t.hcm.goi.cert.subject, /\nOU=[^\n]+ \+ OU=[^\n]+\n/)
  assert.match(t.hcm.ca.cert.subject, /\nOU=nha-phat-hanh:hcm\n/)
})

test('a backslash at the end of a value does not hide the next separator', () => {
  const cn = subjectOf({ subject: 'O=A\nOU=vai-tro:goi + OU=nha-phat-hanh:hcm\nCN=Sở \\\\' }).cn
  assert.equal(cn, 'Sở \\')
})

test('parseChain reads up to three PEM blocks and refuses anything else', () => {
  assert.deepEqual(parseChain(t.hcm.goi.pem + t.hcm.ca.pem).map((c) => c.fingerprint256), [t.hcm.goi.cert.fingerprint256, t.hcm.ca.cert.fingerprint256])
  const broken = '-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----\n'
  for (const pem of ['', 'not a certificate', broken, t.hcm.goi.pem + broken, t.hcm.goi.pem + t.hcm.ca.pem + t.root.pem + t.root.pem]) {
    assert.throws(() => parseChain(pem), { code: 'ngoai-goc' })
  }
})

test('canonicalChain gives one spelling of a chain, whatever surrounded its blocks', () => {
  const plain = canonicalChain(t.hcm.goi.pem + t.hcm.ca.pem)
  assert.equal(plain.match(/-----BEGIN CERTIFICATE-----/g).length, 2)
  assert.equal(plain.includes('\r'), false)
  assert.ok(plain.endsWith('-----END CERTIFICATE-----\n'))
  for (const pem of [`x${plain}y`, plain.replaceAll('\n', '\r\n'), plain.replace('-----END CERTIFICATE-----\n', '-----END CERTIFICATE-----\n\n')]) {
    assert.equal(canonicalChain(pem), plain)
  }
  assert.equal(canonicalChain(plain), plain)
  assert.deepEqual(parseChain(plain).map((c) => c.raw), [t.hcm.goi.cert.raw, t.hcm.ca.cert.raw])
})

test('loadRoot prefers the content, then the file, then /pki/root.pem, and refuses a leaf', () => {
  assert.throws(() => loadRoot({ NATIONAL_ROOT_CERT: t.hcm.goi.pem }), { message: 'NATIONAL_ROOT_CERT không phải chứng thư gốc hợp lệ' })
  assert.equal(loadRoot({ NATIONAL_ROOT_CERT: t.root.pem.replaceAll('\n', '\\n') }).fingerprint256, t.root.cert.fingerprint256)
  assert.equal(loadRoot({}, { readFile: (p) => (p === '/pki/root.pem' ? t.root.pem : '') }).fingerprint256, t.root.cert.fingerprint256)
  const read = (p) => (p === 'root-a.pem' ? t.root.pem : t.foreign.root.pem)
  assert.equal(loadRoot({ NATIONAL_ROOT_CERT_FILE: 'root-a.pem' }, { readFile: read }).fingerprint256, t.root.cert.fingerprint256)
  assert.equal(loadRoot({ NATIONAL_ROOT_CERT: t.root.pem, NATIONAL_ROOT_CERT_FILE: 'other.pem' }, { readFile: read }).fingerprint256, t.root.cert.fingerprint256)
})

test('loadRoot refuses a CA that is not self-signed, a self-signed leaf-like text, and garbage', () => {
  assert.throws(() => loadRoot({ NATIONAL_ROOT_CERT: t.hcm.ca.pem }), { message: 'NATIONAL_ROOT_CERT không phải chứng thư gốc hợp lệ' })
  assert.throws(() => loadRoot({ NATIONAL_ROOT_CERT_FILE: 'x.pem' }, { readFile: () => 'garbage' }), { message: 'NATIONAL_ROOT_CERT_FILE không phải chứng thư gốc hợp lệ' })
})

test('fingerprintOf gives four groups of four hex digits', () => {
  assert.match(fingerprintOf(t.root.cert), /^[0-9a-f]{4}(:[0-9a-f]{4}){3}$/)
})

test('TrustError carries the code and shows the common name as its name', () => {
  const e = new TrustError('sai-vai-tro', 'UBND Phường Sài Gòn')
  assert.deepEqual([e instanceof Error, e.code, e.name], [true, 'sai-vai-tro', 'UBND Phường Sài Gòn'])
})

test('noRevocationData answers that nothing was checked', async () => {
  assert.deepEqual(await noRevocationData([], { fetch: true }), { status: 'chua-kiem' })
})

test('the test PKI: crlUrl lands in the certificate, and signerOf signs with the leaf key', async () => {
  const url = 'http://app-hcm:8000/pki/hcm/crl'
  assert.ok(issueCert({ issuer: t.hcm.ca, subject: goiSubject('nha-phat-hanh:hcm'), crlUrl: url }).cert.raw.includes(url))
  const s = signerOf(t.hcm.goi, t.hcm.ca)
  assert.equal(s.chainPem, t.hcm.goi.pem + t.hcm.ca.pem)
  const { verify } = await import('node:crypto')
  assert.ok(verify('sha256', Buffer.from('x'), t.hcm.goi.cert.publicKey, Buffer.from(s.sign(Buffer.from('x')), 'base64')))
})
