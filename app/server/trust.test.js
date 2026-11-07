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
import { X509Certificate, sign } from 'node:crypto'
import { HttpError } from './forms.js'
import { verifyChainSigned, chainStatus, isOutside, formatDateVN, formatDateTimeVN, keyUsageSigns } from './trust.js'

const fx = (name) => readFileSync(new URL(`./fixtures/pki/${name}.pem`, import.meta.url), 'utf8')
const ROOT = fx('goc')
const CA = fx('tinh-hcm')
const BYTES = Buffer.from('ma: khai-sinh\nnha_phat_hanh: hcm\n')
const sig = (name, bytes = BYTES) => sign('sha256', bytes, fx(`${name}.key`)).toString('base64')

// Signs BYTES with the leaf's fake key and verifies it under ROOT, the leaf followed by `intermediates`.
const run = (name, publisherId, intermediates = [CA], opts = {}) => verifyChainSigned({
  bytes: BYTES, signature: sig(name), chainPem: [fx(name), ...intermediates].join(''), publisherId, rootPems: [ROOT], ...opts,
})
const refused = (fn, message) => assert.throws(fn, (e) => e instanceof HttpError && e.status === 400 && e.message === message)

test('a Sở certificate under its province CA verifies and names the chain', () => {
  const r = run('nha-phat-hanh-hcm', 'hcm')
  assert.deepEqual(r, {
    path: 'chung-thu',
    cn: 'Sở Tư pháp TP.HCM',
    chain: ['Sở Tư pháp TP.HCM', 'CA TP.HCM (mô phỏng)', 'Gốc VNeGov (mô phỏng)'],
    notAfter: new Date(new X509Certificate(fx('nha-phat-hanh-hcm')).validTo).toISOString(),
  })
})

test('the national publisher must be issued by the root itself', () => {
  const r = run('bo', 'quoc-gia', [])
  assert.deepEqual(r.chain, ['Bộ Tư pháp (mô phỏng)', 'Gốc VNeGov (mô phỏng)'])
  refused(() => run('hcm-gia-bo', 'quoc-gia'), 'Bộ giả không có quyền phát hành gói của quoc-gia.')
})

test('a province CA cannot vouch for another province', () => {
  refused(() => run('hcm-gia-dong-nai', 'dong-nai'), 'Sở giả Đồng Nai không có quyền phát hành gói của dong-nai.')
})

test('one changed byte is reported as a change after signing', () => {
  const changed = Buffer.from(BYTES)
  changed[0] ^= 1
  const args = { bytes: changed, signature: sig('nha-phat-hanh-hcm'), chainPem: fx('nha-phat-hanh-hcm') + CA, publisherId: 'hcm', rootPems: [ROOT] }
  refused(() => verifyChainSigned(args), 'Gói đã bị thay đổi sau khi Sở Tư pháp TP.HCM ký.')
  refused(() => verifyChainSigned({ ...args, signature: 'not a signature' }), 'Gói đã bị thay đổi sau khi Sở Tư pháp TP.HCM ký.')
})

test('what=Danh mục changes the subject of the message', () => {
  const args = { bytes: Buffer.from('x'), signature: sig('nha-phat-hanh-hcm'), chainPem: fx('nha-phat-hanh-hcm') + CA, publisherId: 'hcm', rootPems: [ROOT] }
  refused(() => verifyChainSigned({ ...args, what: 'Danh mục' }), 'Danh mục đã bị thay đổi sau khi Sở Tư pháp TP.HCM ký.')
})

test('a chain to an unknown root is refused', () => {
  refused(() => run('la-ngoai-cay', 'hcm', []), 'Chứng thư của Sở lạ không do gốc tin cậy nào của instance này cấp.')
  // Its own root shipped in the chain does not help: only rootPems are trusted.
  refused(() => run('la-ngoai-cay', 'hcm', [fx('goc-la')]), 'Chứng thư của Sở lạ không do gốc tin cậy nào của instance này cấp.')
  // A Sở certificate without its province CA has no path either.
  refused(() => run('nha-phat-hanh-hcm', 'hcm', []), 'Chứng thư của Sở Tư pháp TP.HCM không do gốc tin cậy nào của instance này cấp.')
})

test('an issuer that is not a CA breaks the chain', () => {
  const args = { bytes: BYTES, signature: 'AA==', chainPem: fx('cap-boi-la') + fx('la-khong-ca'), publisherId: 'hcm', rootPems: [fx('goc-2')] }
  refused(() => verifyChainSigned(args), 'Chứng thư của Cấp bởi lá (mô phỏng) không do gốc tin cậy nào của instance này cấp.')
})

test('expired and not-yet-valid use the Vietnamese date', () => {
  const leaf = new X509Certificate(fx('nha-phat-hanh-hcm'))
  refused(() => run('nha-phat-hanh-hcm', 'hcm', [CA], { now: new Date('2100-01-01') }),
    `Chứng thư của Sở Tư pháp TP.HCM đã hết hạn ngày ${formatDateVN(leaf.validTo)}.`)
  refused(() => run('nha-phat-hanh-hcm', 'hcm', [CA], { now: new Date('2000-01-01') }),
    `Chứng thư của Sở Tư pháp TP.HCM chưa có hiệu lực đến ngày ${formatDateVN(leaf.validFrom)}.`)
  assert.match(formatDateVN(leaf.validTo), /^\d{2}\/\d{2}\/\d{4}$/)
})

test('formatDateVN and formatDateTimeVN use Asia/Ho_Chi_Minh', () => {
  // 17:30 UTC is 00:30 the next day in Hồ Chí Minh (UTC+7).
  assert.equal(formatDateVN('2026-11-07T17:30:00Z'), '08/11/2026')
  assert.equal(formatDateTimeVN('2026-11-07T17:30:00Z'), '08/11/2026 00:30')
  assert.equal(formatDateTimeVN('2026-01-02T03:04:00Z'), '02/01/2026 10:04')
})

test('checkExpiry=false accepts an expired chain but still checks the signature', () => {
  const late = { now: new Date('2100-01-01'), checkExpiry: false }
  assert.equal(run('nha-phat-hanh-hcm', 'hcm', [CA], late).cn, 'Sở Tư pháp TP.HCM')
  const args = { bytes: Buffer.from('khác'), signature: sig('nha-phat-hanh-hcm'), chainPem: fx('nha-phat-hanh-hcm') + CA, publisherId: 'hcm', rootPems: [ROOT], ...late }
  refused(() => verifyChainSigned(args), 'Gói đã bị thay đổi sau khi Sở Tư pháp TP.HCM ký.')
})

test('a leaf without digitalSignature is refused', () => {
  assert.throws(() => run('hcm-khong-ky', 'hcm'), (e) => e instanceof HttpError && e.status === 400 && e.message === 'Chứng thư của Không có digitalSignature không được dùng để ký (thiếu keyUsage digitalSignature).')
})

test('keyUsage is read from an extension after the public key, never from bytes that only look like it', () => {
  const OID = [0x06, 0x03, 0x55, 0x1d, 0x0f]
  const signs = [0x04, 0x04, 0x03, 0x02, 0x07, 0x80]
  const agrees = [0x04, 0x04, 0x03, 0x02, 0x03, 0x08]
  const ext = (usage) => [0x30, 0x0c, ...OID, ...usage]
  // A subject that holds an extension-shaped run before the key does not count.
  const fake = Buffer.from([0x30, 0x0c, ...OID, ...signs, 0xee, ...ext(agrees)])
  assert.equal(keyUsageSigns(fake, 14), false)
  assert.equal(keyUsageSigns(Buffer.from([...ext(signs)]), 0), true)
  // The OID bytes alone, not opening an extension SEQUENCE, are skipped.
  assert.equal(keyUsageSigns(Buffer.from([0x13, 0x0c, ...OID, ...signs]), 0), false)
  assert.equal(keyUsageSigns(Buffer.from([0x13, 0x0c, ...OID, ...signs, ...ext(agrees)]), 0), false)
  assert.equal(keyUsageSigns(Buffer.from([0x13, 0x0c, ...OID, ...agrees, ...ext(signs)]), 0), true)
})

test('a CA certificate cannot sign as a publisher', () => {
  const status = chainStatus({ chainPem: fx('la-la-ca'), publisherId: 'quoc-gia', rootPems: [fx('goc-3')] })
  assert.deepEqual([status.ok, status.reason], [false, 'Lá là CA (mô phỏng) không có quyền phát hành gói của quoc-gia.'])
})

test('a URI SAN that differs from the manifest publisher is refused', () => {
  refused(() => run('nha-phat-hanh-hcm', 'dong-nai'), 'Sở Tư pháp TP.HCM không có quyền phát hành gói của dong-nai.')
})

test('a ngoai- publisher cannot use the chain path', () => {
  refused(() => run('hcm-ngoai', 'ngoai-x'), 'Mã «ngoai-x» dành cho nhà phát hành ngoài gốc, không ký bằng chứng thư.')
  assert.equal(isOutside('ngoai-x'), true)
  assert.equal(isOutside('hcm'), false)
  assert.equal(isOutside('quoc-gia'), false)
})

test('a root inside the chain is ignored, junk around PEM blocks is ignored', () => {
  const chainPem = `nhãn\n${fx('nha-phat-hanh-hcm')}\n-- rác --\n${CA}${ROOT}cuối`
  const r = verifyChainSigned({ bytes: BYTES, signature: sig('nha-phat-hanh-hcm'), chainPem, publisherId: 'hcm', rootPems: [ROOT] })
  assert.deepEqual(r.chain, ['Sở Tư pháp TP.HCM', 'CA TP.HCM (mô phỏng)', 'Gốc VNeGov (mô phỏng)'])
})

test('more than four certificates and broken PEM are refused with HttpError', () => {
  const base = { bytes: BYTES, signature: sig('nha-phat-hanh-hcm'), publisherId: 'hcm', rootPems: [ROOT] }
  const leaf = fx('nha-phat-hanh-hcm')
  const isRefusal = (e) => e instanceof HttpError && e.status === 400
  refused(() => verifyChainSigned({ ...base, chainPem: leaf + CA + CA + CA + CA }), 'Chuỗi chứng thư quá dài: 5 chứng thư, tối đa 4.')
  assert.throws(() => verifyChainSigned({ ...base, chainPem: '-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----\n' }), isRefusal)
  assert.throws(() => verifyChainSigned({ ...base, chainPem: 'không có chứng thư' }), isRefusal)
  assert.throws(() => verifyChainSigned({ ...base, chainPem: ROOT }), isRefusal)
  assert.throws(() => verifyChainSigned({ ...base, chainPem: undefined }), isRefusal)
})

test('chainStatus never throws and gives a short reason', () => {
  const ok = chainStatus({ chainPem: fx('nha-phat-hanh-hcm') + CA, publisherId: 'hcm', rootPems: [ROOT] })
  assert.equal(ok.ok, true)
  assert.equal(ok.cn, 'Sở Tư pháp TP.HCM')
  assert.equal(ok.chain.length, 3)
  assert.equal(ok.notAfter, new Date(new X509Certificate(fx('nha-phat-hanh-hcm')).validTo).toISOString())
  assert.deepEqual(chainStatus({ chainPem: fx('hcm-gia-bo') + CA, publisherId: 'quoc-gia', rootPems: [ROOT] }),
    { ok: false, reason: 'Bộ giả không có quyền phát hành gói của quoc-gia.' })
  const late = chainStatus({ chainPem: fx('nha-phat-hanh-hcm') + CA, publisherId: 'hcm', rootPems: [ROOT], now: new Date('2100-01-01') })
  assert.equal(late.ok, false)
  assert.match(late.reason, /đã hết hạn ngày/)
  for (const chainPem of [undefined, '', 'rác', null]) {
    const r = chainStatus({ chainPem, publisherId: 'hcm', rootPems: [ROOT] })
    assert.equal(r.ok, false)
    assert.equal(typeof r.reason, 'string')
  }
  assert.equal(chainStatus({ chainPem: fx('nha-phat-hanh-hcm') + CA, publisherId: undefined, rootPems: undefined }).ok, false)
})
