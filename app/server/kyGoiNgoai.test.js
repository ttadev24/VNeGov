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
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { outsideCatalog, readFolder, signOutsidePackage } from './kyGoiNgoai.js'
import { keyFromSeed, readPackage, verifyPackage } from './package.js'
import { createSources } from './sources.js'

const key = keyFromSeed(Buffer.alloc(32, 5).toString('base64'))
const ID = 'ngoai-thu-nghiem'
const NAME = 'Trường thử nghiệm'
const manifest = {
  dinh_dang: 1, ma: '1.000894', ten: 'Thủ tục thử', phien_ban: '1.0.0', lop: 'tinh', nha_phat_hanh: 'hcm',
  hieu_luc_tu: '2026-11-01', tham_dinh: false, dua_tren: { quoc_gia: null, tinh: null }, tep: { 'cu.yaml': 'sha256:00' },
}
const files = new Map([['thu-tuc.yaml', Buffer.from('legislation:\n  - id: luat-1\n')]])

test('an outside package is signed with the Ed25519 key and names the outside publisher', async () => {
  const { file, gz } = await signOutsidePackage({ manifest, files, id: ID, name: NAME, key })
  assert.equal(file, '1.000894-ngoai-thu-nghiem-1.0.0.tar.gz')
  const pkg = readPackage(gz)
  assert.equal(pkg.manifest.nha_phat_hanh, ID)
  assert.equal(pkg.chainPem, null)
  assert.deepEqual(Object.keys(pkg.manifest.tep), ['thu-tuc.yaml'])
  const signer = await verifyPackage(pkg, { rootPems: [], trustedKey: async (id) => (id === ID ? key.publicKey : null) })
  assert.deepEqual(signer, { path: 'dau-van-tay', publicKey: key.publicKey, fingerprint: key.fingerprint })
})

test('a publisher id outside the ngoai- namespace is refused', async () => {
  for (const id of ['hcm', 'quoc-gia', 'ngoai-X']) {
    await assert.rejects(signOutsidePackage({ manifest, files, id, name: NAME, key }), /ngoai-/)
    assert.throws(() => outsideCatalog({ archives: [], id, name: NAME, key }), /ngoai-/)
  }
})

test('the catalog reads back as a key-signed source with the fingerprint to compare', async () => {
  const { gz } = await signOutsidePackage({ manifest, files, id: ID, name: NAME, key })
  const { catalog, sig } = outsideCatalog({ archives: [gz], id: ID, name: NAME, key, now: new Date('2026-11-07T01:02:03Z') })
  const base = 'http://ngoai.test'
  const pages = { [`${base}/packages/catalog.jsonld`]: catalog, [`${base}/packages/catalog.jsonld.sig`]: Buffer.from(sig) }
  const fetch = async (url) => new Response(pages[url])
  const sources = createSources({ gw: async () => [], bffToken: async () => 't', fetch })
  assert.deepEqual(await sources.preview(base), {
    publisher: { id: ID, name: NAME }, path: 'dau-van-tay', fingerprint: key.fingerprint, packages: 1,
  })
  const json = JSON.parse(catalog)
  assert.equal(json['dcterms:modified'], '2026-11-07T01:02:03.000Z')
  assert.equal(JSON.parse(sig).chain, undefined)
  const [dataset] = json['dcat:dataset']
  assert.equal(dataset['x:publicKey'], key.publicKey)
  assert.equal(dataset['x:publisherName'], NAME)
  assert.deepEqual(dataset['x:legislation'], [{ id: 'luat-1' }])
})

test('a package of another publisher does not go into the catalog', async () => {
  const { gz } = await signOutsidePackage({ manifest, files, id: 'ngoai-khac', name: NAME, key })
  assert.throws(() => outsideCatalog({ archives: [gz], id: ID, name: NAME, key }), /không phải của ngoai-thu-nghiem/)
})

test('the folder is read without dotfiles or the files a signature adds', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'ky-goi-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  mkdirSync(join(dir, '.git'))
  mkdirSync(join(dir, 'mau'))
  for (const name of ['manifest.yaml', 'manifest.sig', 'luong.yaml', '.DS_Store', '.git/HEAD', 'mau/.an', 'mau/to-khai.yaml']) writeFileSync(join(dir, name), 'ma: x\n')
  assert.deepEqual([...readFolder(dir).files.keys()], ['luong.yaml', 'mau/to-khai.yaml'])
})
