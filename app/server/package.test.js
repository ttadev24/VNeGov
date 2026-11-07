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
import { createHash, sign } from 'node:crypto'
import { packTar, unpackTar } from './tar.js'
import {
  LIMITS, keyFromSeed, fingerprintOf, buildPackage, readPackage, verifySignature,
  refOf, parseRef, fileNameOf, compareVersions, bumpMinor, resignPackage, verifyPackage,
} from './package.js'

const key = keyFromSeed(Buffer.alloc(32, 7).toString('base64'))
const manifest = { dinh_dang: 1, ma: '2.000815', ten: 'Chứng thực bản sao', phien_ban: '1.0.0', lop: 'quoc-gia', nha_phat_hanh: 'quoc-gia', hieu_luc_tu: '2026-11-01', tham_dinh: false, dua_tren: { quoc_gia: null, tinh: null } }
const pack = (over = {}, files = new Map([['thu-tuc.yaml', Buffer.from('processingTime: P1D\n')]])) => buildPackage({ ...manifest, ...over }, files, key)

// buildPackage does not validate, so these helpers can produce what readPackage must refuse.
const unpack = (gz) => unpackTar(gz, { maxBytes: 1e6 })
function withFile(gz, name, data) {
  const files = unpack(gz)
  files.set(name, data)
  return packTar(files)
}
function withoutFile(gz, name) {
  const files = unpack(gz)
  files.delete(name)
  return packTar(files)
}
const withManifestEdit = (gz, edit) => withFile(gz, 'manifest.yaml', Buffer.from(edit(unpack(gz).get('manifest.yaml').toString())))
const signedWith = (make, name) => make({}, new Map([['thu-tuc.yaml', Buffer.from('a: 1\n')], [name, Buffer.from('b: 1\n')]]))

test('a signed package reads back and verifies', async () => {
  const pkg = readPackage(await pack())
  assert.equal(refOf(pkg.manifest), '2.000815/quoc-gia@1.0.0')
  assert.equal(pkg.data['thu-tuc.yaml'].processingTime, 'P1D')
  assert.deepEqual([...pkg.files.keys()], ['thu-tuc.yaml'])
  assert.match(pkg.sha256, /^sha256:[0-9a-f]{64}$/)
  verifySignature(pkg, key.publicKey)
})
test('manifest.yaml and manifest.sig are not listed in tep', async () => {
  assert.deepEqual(Object.keys(readPackage(await pack()).manifest.tep), ['thu-tuc.yaml'])
})
test('the key is a raw 32 byte Ed25519 key with a grouped fingerprint', async () => {
  assert.equal(Buffer.from(key.publicKey, 'base64').length, 32)
  assert.match(key.fingerprint, /^[0-9a-f]{4}(:[0-9a-f]{4}){3}$/)
  assert.equal(fingerprintOf(key.publicKey), key.fingerprint)
})
test('hieu_luc_tu must be a real calendar date', async () => {
  for (const date of ['2026-13-45', '2026-02-30']) {
    await assert.rejects(async () => readPackage(await pack({ hieu_luc_tu: date })), (e) => e.status === 400 && e.message.includes('hieu_luc_tu'), date)
  }
  assert.equal(readPackage(await pack({ hieu_luc_tu: '2028-02-29' })).manifest.hieu_luc_tu, '2028-02-29')
})
test('a seed that is not 32 bytes is refused', async () => {
  assert.throws(() => keyFromSeed(Buffer.alloc(16).toString('base64')), /32/)
})
test('changing one byte of any file names that file', async () => {
  const gz = withFile(await pack(), 'thu-tuc.yaml', Buffer.from('processingTime: P2D\n'))
  assert.throws(() => readPackage(gz), (e) => e.status === 400 && e.message.includes('thu-tuc.yaml'))
})
test('changing the manifest breaks the signature', async () => {
  const pkg = readPackage(withManifestEdit(await pack(), (m) => m.replace('1.0.0', '9.0.0')))
  assert.throws(() => verifySignature(pkg, key.publicKey), { status: 400 })
})
test('a signature from another key fails', async () => {
  const other = keyFromSeed(Buffer.alloc(32, 8).toString('base64'))
  await assert.rejects(async () => verifySignature(readPackage(await pack()), other.publicKey), { status: 400 })
})
test('rejects a file not listed in the manifest', async () => { await assert.rejects(async () => readPackage(withFile(await pack(), 'luong.yaml', Buffer.from('buoc: []\n'))), { status: 400 }) })
test('rejects a listed file that is missing', async () => { await assert.rejects(async () => readPackage(withoutFile(await pack(), 'thu-tuc.yaml')), { status: 400 }) })
test('rejects a name outside the allowed list', async () => { await assert.rejects(async () => readPackage(await signedWith(pack, 'to-khai.exe')), { status: 400 }) })
test('rejects a name that is a file and a directory at once', async () => { await assert.rejects(async () => readPackage(await signedWith(pack, 'thu-tuc.yaml/x')), { status: 400 }) })
test('rejects a pdf outside nguon/', async () => { await assert.rejects(async () => readPackage(await signedWith(pack, 'x.pdf')), { status: 400 }) })
test('keeps nguon/*.pdf', async () => { assert.ok(readPackage(await signedWith(pack, 'nguon/nd-23.pdf')).files.has('nguon/nd-23.pdf')) })
test('rejects province files in a quoc-gia package', async () => { await assert.rejects(async () => readPackage(await signedWith(pack, 'luong.yaml')), { status: 400 }) })
test('rejects thu-tuc.jsonld in a quoc-gia package but keeps it in a tinh package', async () => {
  await assert.rejects(async () => readPackage(await signedWith(pack, 'thu-tuc.jsonld')), { status: 400 })
  const files = new Map([['luong.yaml', Buffer.from('buoc: []\n')], ['thu-tuc.jsonld', Buffer.from('{}')]])
  assert.ok(readPackage(await pack({ lop: 'tinh', nha_phat_hanh: 'hcm' }, files)).files.has('thu-tuc.jsonld'))
})
test('rejects thu-tuc.yaml in a tinh package that has a national base', async () => {
  await assert.rejects(async () => readPackage(await pack({ lop: 'tinh', nha_phat_hanh: 'hcm', dua_tren: { quoc_gia: '2.000815/quoc-gia@1.0.0', tinh: null } })), { status: 400 })
})
test('keeps thu-tuc.yaml in a tinh package without a national base', async () => {
  assert.ok(readPackage(await pack({ lop: 'tinh', nha_phat_hanh: 'hcm' })).files.has('thu-tuc.yaml'))
})
for (const over of [{ ma: '../x' }, { phien_ban: '1.0' }, { nha_phat_hanh: 'A/B' }, { hieu_luc_tu: 'mai' }, { lop: 'huyen' }, { dinh_dang: 2 }, { tham_dinh: 'no' }, { dua_tren: { quoc_gia: '../x', tinh: null } }]) {
  test(`rejects the unsafe manifest ${JSON.stringify(over)}`, async () => { await assert.rejects(async () => readPackage(await pack(over)), { status: 400 }) })
}
test('rejects a manifest that lists itself', async () => {
  const gz = withManifestEdit(await pack(), (m) => m.replace('tep:', 'tep:\n  manifest.yaml: sha256:00'))
  assert.throws(() => readPackage(gz), { status: 400 })
})
test('rejects a YAML with too many aliases', async () => {
  const bomb = 'a: &a [x]\n' + Array.from({ length: 12 }, (_, i) => `k${i}: *a`).join('\n') + '\n'
  await assert.rejects(async () => readPackage(await pack({}, new Map([['thu-tuc.yaml', Buffer.from(bomb)]]))), (e) => e.status === 400 && e.message.includes('thu-tuc.yaml'))
})
test('rejects malformed YAML and names the file', async () => {
  const gz = await pack({}, new Map([['thu-tuc.yaml', Buffer.from('a: [\n')]]))
  assert.throws(() => readPackage(gz), (e) => e.status === 400 && e.message.includes('thu-tuc.yaml'))
})
test('rejects an archive over the size limit before unpacking', async () => {
  assert.throws(() => readPackage(Buffer.alloc(LIMITS.archive + 1)), (e) => e.status === 400 && /lớn/.test(e.message))
})
test('rejects bytes that are not a package', async () => { assert.throws(() => readPackage(Buffer.from('hello')), { status: 400 }) })
test('a package without manifest.yaml or manifest.sig is refused', async () => {
  await assert.rejects(async () => readPackage(withoutFile(await pack(), 'manifest.sig')), { status: 400 })
  await assert.rejects(async () => readPackage(withoutFile(await pack(), 'manifest.yaml')), { status: 400 })
})
test('compareVersions orders numerically', async () => {
  assert.ok(compareVersions('1.10.0', '1.9.0') > 0)
  assert.equal(compareVersions('1.0.0', '1.0.0'), 0)
  assert.ok(compareVersions('0.9.9', '1.0.0') < 0)
  assert.equal(bumpMinor('1.2.3'), '1.3.0')
})
test('parseRef round trips, fileNameOf has no slash', async () => {
  assert.deepEqual(parseRef('2.000815/hcm@1.0.0'), { code: '2.000815', publisher: 'hcm', version: '1.0.0' })
  assert.equal(fileNameOf('2.000815/hcm@1.0.0'), '2.000815-hcm-1.0.0.tar.gz')
  assert.throws(() => parseRef('../x/hcm@1.0.0'), { status: 400 })
})

const fx = (name) => readFileSync(new URL(`./fixtures/pki/${name}.pem`, import.meta.url), 'utf8')
const ROOTS = [fx('goc')]
const leafKey = fx('nha-phat-hanh-hcm.key')
const chainSigner = { sign: (bytes) => sign('sha256', bytes, leafKey).toString('base64'), chainPem: fx('nha-phat-hanh-hcm') + fx('tinh-hcm') }
const hcm = { lop: 'tinh', nha_phat_hanh: 'hcm' }
const noKey = () => { throw new Error('trustedKey must not be called') }
const refusal = (message) => (e) => e.status === 400 && e.message.includes(message)

test('a chain-signed package carries manifest.chain.pem and verifies', async () => {
  const gz = await buildPackage({ ...manifest, ...hcm }, new Map([['thu-tuc.yaml', Buffer.from('a: 1\n')]]), chainSigner)
  assert.ok(unpack(gz).has('manifest.chain.pem'))
  const pkg = readPackage(gz)
  assert.equal(pkg.chainPem, chainSigner.chainPem)
  assert.deepEqual([...pkg.files.keys()], ['thu-tuc.yaml'])
  assert.deepEqual(Object.keys(pkg.manifest.tep), ['thu-tuc.yaml'])
  const r = await verifyPackage(pkg, { rootPems: ROOTS, trustedKey: noKey })
  assert.equal(r.path, 'chung-thu')
  assert.equal(r.cn, 'Sở Tư pháp TP.HCM')
})
test('an Ed25519 package for a province id is refused before any key lookup', async () => {
  const pkg = readPackage(await pack(hcm))
  await assert.rejects(verifyPackage(pkg, { rootPems: ROOTS, trustedKey: noKey }), refusal('Mã «hcm» thuộc cây chứng thư'))
})
test('an Ed25519 package for ngoai- verifies with the pinned key', async () => {
  const pkg = readPackage(await pack({ nha_phat_hanh: 'ngoai-abc', lop: 'tinh' }))
  const r = await verifyPackage(pkg, { rootPems: ROOTS, trustedKey: async () => key.publicKey })
  assert.deepEqual(r, { path: 'dau-van-tay', publicKey: key.publicKey, fingerprint: key.fingerprint })
  const other = keyFromSeed(Buffer.alloc(32, 8).toString('base64'))
  await assert.rejects(verifyPackage(pkg, { rootPems: ROOTS, trustedKey: async () => other.publicKey }), { status: 400 })
})
test('an unpinned ngoai- publisher is refused with the fingerprint hint', async () => {
  const pkg = readPackage(await pack({ nha_phat_hanh: 'ngoai-abc', lop: 'tinh' }))
  await assert.rejects(
    verifyPackage(pkg, { rootPems: ROOTS, trustedKey: async () => null }),
    refusal('Nhà phát hành "ngoai-abc" chưa được tin cậy. Hãy đối chiếu dấu vân tay của nhà phát hành này rồi cài lại'),
  )
})
test('resignPackage keeps manifestSha256 and changes the archive hash', async () => {
  const before = readPackage(await pack(hcm))
  const gz = await resignPackage(await pack(hcm), chainSigner)
  const after = readPackage(gz)
  assert.equal(after.manifestSha256, before.manifestSha256)
  assert.notEqual(after.sha256, before.sha256)
  assert.deepEqual([...after.files], [...before.files])
  assert.equal(after.chainPem, chainSigner.chainPem)
  assert.equal((await verifyPackage(after, { rootPems: ROOTS, trustedKey: noKey })).path, 'chung-thu')
})
test('manifestSha256 is the hash of the manifest bytes', async () => {
  const pkg = readPackage(await pack())
  assert.equal(pkg.manifestSha256, `sha256:${createHash('sha256').update(pkg.manifestBytes).digest('hex')}`)
})
