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
import { packTar, unpackTar } from './tar.js'
import { issueCert, makeTree, signerOf } from './testPki.js'
import {
  LIMITS, buildPackage, readPackage, verifySignature,
  refOf, parseRef, fileNameOf, compareVersions, bumpMinor,
} from './package.js'

const NOW = new Date('2026-11-07T00:00:00Z')
const DAY = 86400000
const t = await makeTree({ now: NOW })
const hcm = signerOf(t.hcm.goi, t.hcm.ca)
const national = signerOf(t.national.goi, t.national.ca)
const trust = { root: t.root.cert, at: NOW }
const manifest = { dinh_dang: 2, ma: '2.000815', ten: 'Chứng thực bản sao', phien_ban: '1.0.0', lop: 'tinh', nha_phat_hanh: 'hcm', hieu_luc_tu: '2026-11-01', tham_dinh: false, dua_tren: { quoc_gia: null, tinh: null } }
const THU_TUC = new Map([['thu-tuc.yaml', Buffer.from('processingTime: P1D\n')]])
const pack = (over = {}, signer = hcm, files = THU_TUC) => buildPackage({ ...manifest, ...over }, files, signer)
const packNational = (files) => pack({ lop: 'quoc-gia', nha_phat_hanh: 'quoc-gia' }, national, files)
const SIG = 'Chữ ký không hợp lệ: gói đã bị thay đổi sau khi Sở TP.HCM ký'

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
// The edit passes the signature, so what it shows is the check behind it.
function resigned(gz, edit) {
  const files = unpack(gz)
  const bytes = Buffer.from(edit(files.get('manifest.yaml').toString()))
  files.set('manifest.yaml', bytes)
  files.set('manifest.sig', Buffer.from(`${hcm.sign(bytes)}\n`))
  return packTar(files)
}
const twoFiles = (name) => new Map([['thu-tuc.yaml', Buffer.from('a: 1\n')], [name, Buffer.from('b: 1\n')]])
const signedWith = (name) => pack({}, hcm, twoFiles(name))
// A package as M02 built it: an Ed25519 signature and no certificate chain.
const formatOne = () => packTar([
  ['manifest.yaml', Buffer.from('dinh_dang: 1\nma: "2.000815"\n')],
  ['manifest.sig', Buffer.from('AAAA\n')],
  ['thu-tuc.yaml', Buffer.from('a: 1\n')],
])
const signerValid = (fromDay, toDay) => signerOf(issueCert({
  issuer: t.hcm.ca,
  subject: { cn: 'Sở TP.HCM', o: 'VNeGov (mô phỏng)', ou: ['nha-phat-hanh:hcm', 'vai-tro:goi'] },
  notBefore: new Date(NOW.getTime() + fromDay * DAY),
  notAfter: new Date(NOW.getTime() + toDay * DAY),
}), t.hcm.ca)

test('a format 2 package reads back with its signer and keeps the chain out of files', () => {
  const pkg = readPackage(pack(), trust)
  assert.deepEqual([pkg.signer.name, pkg.signer.publisher], ['Sở TP.HCM', 'hcm'])
  assert.equal(pkg.files.has('manifest.chain.pem'), false)
  assert.equal(refOf(pkg.manifest), '2.000815/hcm@1.0.0')
  assert.equal(pkg.data['thu-tuc.yaml'].processingTime, 'P1D')
  assert.deepEqual([...pkg.files.keys()], ['thu-tuc.yaml'])
  assert.match(pkg.sha256, /^sha256:[0-9a-f]{64}$/)
  assert.equal(pkg.chainPem, hcm.chainPem)
  assert.deepEqual(pkg.path.map((c) => c.serialNumber), [t.hcm.goi.cert.serialNumber, t.hcm.ca.cert.serialNumber])
})
test('the signer carries the serial, the fingerprint, the end date as text and the chain', () => {
  const { signer } = readPackage(pack(), trust)
  assert.equal(signer.serial, t.hcm.goi.cert.serialNumber)
  assert.match(signer.fingerprint, /^[0-9a-f]{4}(:[0-9a-f]{4}){3}$/)
  assert.equal(signer.notAfter, new Date(t.hcm.goi.cert.validTo).toISOString())
  assert.equal(signer.chainPem, hcm.chainPem)
})
test('verifySignature answers with the signer and the path it checked', () => {
  const pkg = readPackage(pack(), trust)
  const { signer, path } = verifySignature(pkg, trust)
  assert.deepEqual(signer, pkg.signer)
  assert.equal(path.length, 2)
})
test('manifest.yaml, manifest.sig and manifest.chain.pem are not listed in tep', () => {
  assert.deepEqual(Object.keys(readPackage(pack(), trust).manifest.tep), ['thu-tuc.yaml'])
})
test('one byte changed in the manifest names the signer', () => {
  assert.throws(() => readPackage(withManifestEdit(pack(), (m) => m.replace('1.0.0', '1.0.1')), trust), { status: 400, message: SIG })
})
test('a manifest edit that breaks the YAML still reports the signature, not the YAML', () => {
  assert.throws(() => readPackage(withManifestEdit(pack(), (m) => m.replace('ma:', 'm\u0000:')), trust), { message: SIG })
})
test('one byte changed in manifest.sig names the signer', () => {
  const gz = pack()
  const sig = unpack(gz).get('manifest.sig').toString()
  for (const spoilt of [(sig[0] === 'A' ? 'B' : 'A') + sig.slice(1), `!${sig.slice(1)}`, sig.slice(1), '\n']) {
    assert.throws(() => readPackage(withFile(gz, 'manifest.sig', Buffer.from(spoilt)), trust), { status: 400, message: SIG }, spoilt)
  }
})
test('one byte changed in a file names the file', () => {
  assert.throws(() => readPackage(withFile(pack(), 'thu-tuc.yaml', Buffer.from('processingTime: P2D\n')), trust), { message: 'Tệp "thu-tuc.yaml" đã bị sửa: băm không khớp manifest' })
})
test('a chain under another root is refused', () => {
  assert.throws(() => readPackage(pack({}, signerOf(t.foreign.goi, t.foreign.ca)), trust), { message: 'Chứng thư của Sở TP.HCM không thuộc gốc tin cậy (mô phỏng) của instance này' })
})
test('an expired or not yet valid signer is refused on receipt and read when at is null', () => {
  const expired = pack({}, signerValid(-400, -10))
  const early = pack({}, signerValid(10, 400))
  assert.throws(() => readPackage(expired, trust), { status: 400, message: 'Chứng thư của Sở TP.HCM đã hết hạn' })
  assert.throws(() => readPackage(early, trust), { status: 400, message: 'Chứng thư của Sở TP.HCM chưa có hiệu lực' })
  assert.equal(readPackage(expired, { root: t.root.cert }).signer.name, 'Sở TP.HCM')
  assert.equal(readPackage(early, { root: t.root.cert, at: null }).signer.name, 'Sở TP.HCM')
})
test('a tampered package whose signer also expired reports the tampering', () => {
  assert.throws(() => readPackage(withManifestEdit(pack({}, signerValid(-400, -10)), (m) => m.replace('1.0.0', '1.0.1')), trust), { message: SIG })
})
test('a package claiming another publisher names both', () => {
  assert.throws(() => readPackage(pack({ nha_phat_hanh: 'dong-nai' }), trust), { message: 'Gói tự nhận là dong-nai nhưng được ký bởi hcm' })
})
test('a quoc-gia package signed by a province names both', () => {
  assert.throws(() => readPackage(pack({ lop: 'quoc-gia', nha_phat_hanh: 'quoc-gia' }), trust), { message: 'Gói tự nhận là quoc-gia nhưng được ký bởi hcm' })
})
test('the quoc-gia layer belongs to the quoc-gia publisher only', () => {
  assert.throws(() => readPackage(pack({ lop: 'quoc-gia' }), trust), { message: 'manifest.yaml không hợp lệ: lop quoc-gia chỉ dành cho nhà phát hành quoc-gia' })
})
test('the quoc-gia publisher signs nothing but the quoc-gia layer', () => {
  assert.throws(() => readPackage(pack({ nha_phat_hanh: 'quoc-gia' }, national), trust), { message: 'manifest.yaml không hợp lệ: nhà phát hành quoc-gia chỉ phát hành lop quoc-gia' })
})
test('a format 1 package is refused before anything else', () => {
  assert.throws(() => readPackage(formatOne(), trust), { status: 400, message: 'Gói theo định dạng cũ, hãy ký lại bằng chứng thư mới' })
})
test('a giay certificate cannot sign a package', () => {
  assert.throws(() => readPackage(pack({}, signerOf(t.ward('hcm', '26740', 'Phường Sài Gòn'), t.hcm.ca)), trust), { message: 'Chứng thư của UBND Phường Sài Gòn không dùng để ký gói' })
})
test('a chain file that is not PEM or holds three certificates is refused', () => {
  const chain = (pem) => withFile(pack(), 'manifest.chain.pem', Buffer.from(pem))
  for (const pem of ['không phải PEM', '', t.hcm.goi.pem, hcm.chainPem + t.dongNai.ca.pem, hcm.chainPem + t.foreign.root.pem]) {
    assert.throws(() => readPackage(chain(pem), trust), (e) => e.status === 400 && /không thuộc gốc tin cậy/.test(e.message), pem.slice(0, 40))
  }
})
test('the chain may end in a copy of the root, as OpenBao issues it', () => {
  assert.equal(readPackage(withFile(pack(), 'manifest.chain.pem', Buffer.from(hcm.chainPem + t.root.pem)), trust).signer.publisher, 'hcm')
})
test('hieu_luc_tu must be a real calendar date', () => {
  for (const date of ['2026-13-45', '2026-02-30']) {
    assert.throws(() => readPackage(pack({ hieu_luc_tu: date }), trust), (e) => e.status === 400 && e.message.includes('hieu_luc_tu'), date)
  }
  assert.equal(readPackage(pack({ hieu_luc_tu: '2028-02-29' }), trust).manifest.hieu_luc_tu, '2028-02-29')
})
test('rejects a file not listed in the manifest', () => { assert.throws(() => readPackage(withFile(pack(), 'luong.yaml', Buffer.from('buoc: []\n')), trust), { status: 400 }) })
test('rejects a listed file that is missing', () => { assert.throws(() => readPackage(withoutFile(pack(), 'thu-tuc.yaml'), trust), { status: 400 }) })
test('rejects a name outside the allowed list', () => { assert.throws(() => readPackage(signedWith('to-khai.exe'), trust), { status: 400 }) })
test('rejects a name that is a file and a directory at once', () => { assert.throws(() => readPackage(signedWith('thu-tuc.yaml/x'), trust), { status: 400 }) })
test('rejects a pdf outside nguon/', () => { assert.throws(() => readPackage(signedWith('x.pdf'), trust), { status: 400 }) })
test('keeps nguon/*.pdf', () => { assert.ok(readPackage(signedWith('nguon/nd-23.pdf'), trust).files.has('nguon/nd-23.pdf')) })
test('rejects province files in a quoc-gia package', () => { assert.throws(() => readPackage(packNational(twoFiles('luong.yaml')), trust), { status: 400 }) })
test('rejects thu-tuc.jsonld in a quoc-gia package but keeps it in a tinh package', () => {
  assert.throws(() => readPackage(packNational(twoFiles('thu-tuc.jsonld')), trust), { status: 400 })
  const files = new Map([['luong.yaml', Buffer.from('buoc: []\n')], ['thu-tuc.jsonld', Buffer.from('{}')]])
  assert.ok(readPackage(pack({}, hcm, files), trust).files.has('thu-tuc.jsonld'))
})
test('rejects thu-tuc.yaml in a tinh package that has a national base', () => {
  assert.throws(() => readPackage(pack({ dua_tren: { quoc_gia: '2.000815/quoc-gia@1.0.0', tinh: null } }), trust), { status: 400 })
})
test('keeps thu-tuc.yaml in a tinh package without a national base', () => {
  assert.ok(readPackage(pack(), trust).files.has('thu-tuc.yaml'))
})
for (const over of [{ ma: '../x' }, { phien_ban: '1.0' }, { nha_phat_hanh: 'A/B' }, { hieu_luc_tu: 'mai' }, { lop: 'huyen' }, { dinh_dang: 1 }, { tham_dinh: 'no' }, { dua_tren: { quoc_gia: '../x', tinh: null } }]) {
  test(`rejects the unsafe manifest ${JSON.stringify(over)}`, () => { assert.throws(() => readPackage(pack(over), trust), { status: 400 }) })
}
test('rejects a manifest that lists itself', () => {
  const gz = resigned(pack(), (m) => m.replace('tep:', 'tep:\n  manifest.yaml: sha256:00'))
  assert.throws(() => readPackage(gz, trust), { status: 400, message: 'Tệp "manifest.yaml" có trong manifest nhưng thiếu trong gói' })
})
test('rejects a YAML with too many aliases', () => {
  const bomb = 'a: &a [x]\n' + Array.from({ length: 12 }, (_, i) => `k${i}: *a`).join('\n') + '\n'
  assert.throws(() => readPackage(pack({}, hcm, new Map([['thu-tuc.yaml', Buffer.from(bomb)]])), trust), (e) => e.status === 400 && e.message.includes('thu-tuc.yaml'))
})
test('rejects malformed YAML and names the file', () => {
  const gz = pack({}, hcm, new Map([['thu-tuc.yaml', Buffer.from('a: [\n')]]))
  assert.throws(() => readPackage(gz, trust), (e) => e.status === 400 && e.message.includes('thu-tuc.yaml'))
})
test('rejects an archive over the size limit before unpacking', () => {
  assert.throws(() => readPackage(Buffer.alloc(LIMITS.archive + 1), trust), (e) => e.status === 400 && /lớn/.test(e.message))
})
test('rejects bytes that are not a package', () => { assert.throws(() => readPackage(Buffer.from('hello'), trust), { status: 400 }) })
test('a package without manifest.yaml or manifest.sig is refused', () => {
  assert.throws(() => readPackage(withoutFile(pack(), 'manifest.sig'), trust), { status: 400, message: 'Gói thiếu manifest.sig' })
  assert.throws(() => readPackage(withoutFile(pack(), 'manifest.yaml'), trust), { status: 400, message: 'Gói thiếu manifest.yaml' })
})
test('compareVersions orders numerically', () => {
  assert.ok(compareVersions('1.10.0', '1.9.0') > 0)
  assert.equal(compareVersions('1.0.0', '1.0.0'), 0)
  assert.ok(compareVersions('0.9.9', '1.0.0') < 0)
  assert.equal(bumpMinor('1.2.3'), '1.3.0')
})
test('parseRef round trips, fileNameOf has no slash', () => {
  assert.deepEqual(parseRef('2.000815/hcm@1.0.0'), { code: '2.000815', publisher: 'hcm', version: '1.0.0' })
  assert.equal(fileNameOf('2.000815/hcm@1.0.0'), '2.000815-hcm-1.0.0.tar.gz')
  assert.throws(() => parseRef('../x/hcm@1.0.0'), { status: 400 })
})
