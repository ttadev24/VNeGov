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
import { once } from 'node:events'
import { get } from 'node:http'
import { readPackage } from './package.js'
import { pkiPublic } from './pkiPublic.js'
import { readData } from './seed.js'
import { buildNationalSource, loadReleases, nationalServer } from './nationalSource.js'
import { issueCert, makeTree, signerOf } from './testPki.js'

const t = await makeTree({ now: new Date() })
const root = t.root.cert
const signer = signerOf(t.national.goi, t.national.ca)
const publisher = { id: 'quoc-gia', name: 'Bộ Tư pháp (mô phỏng)' }
const issueNationalSigner = () => issueCert({
  issuer: t.national.ca, subject: { cn: 'Bộ Tư pháp (mô phỏng)', o: 'VNeGov (mô phỏng)', ou: ['nha-phat-hanh:quoc-gia', 'vai-tro:goi'] },
})
const releases = [{ code: '2.000815', version: '1.0.0', effectiveFrom: '2026-11-01', overrides: {} }]
const build = (r = releases, held = new Map()) => buildNationalSource({ releases: r, readData, signer, publisher, root, held })

test('national source builds a signed package from a release', () => {
  const { archives } = build()
  const pkg = readPackage(archives.get('2.000815-quoc-gia-1.0.0.tar.gz'), { root, at: new Date() })
  assert.equal(pkg.signer.name, publisher.name)
  assert.equal(pkg.manifest.dinh_dang, 2)
  assert.equal(pkg.manifest.lop, 'quoc-gia')
  assert.equal(pkg.manifest.nha_phat_hanh, 'quoc-gia')
  assert.equal(pkg.manifest.tham_dinh, false)
  assert.equal(pkg.manifest.hieu_luc_tu, '2026-11-01')
  assert.equal(pkg.data['thu-tuc.yaml'].processingTime, 'P1D')
  assert.ok(pkg.data['thu-tuc.yaml'].legislation[0].trich.length > 0)
})

test('catalog describes the built packages', () => {
  const { catalog, archives } = build()
  assert.equal('x:publicKey' in catalog, false)
  assert.equal(catalog['x:publisherId'], 'quoc-gia')
  const d = catalog['dcat:dataset'][0]
  assert.equal(d['x:ref'], '2.000815/quoc-gia@1.0.0')
  assert.equal(d['x:layer'], 'quoc-gia')
  assert.equal(d['x:reviewed'], false)
  assert.deepEqual(d['x:basedOn'], { quoc_gia: null, tinh: null })
  const file = d['dcat:distribution']['dcat:downloadURL']
  assert.ok(archives.has(file))
  assert.equal(d['x:sha256'], readPackage(archives.get(file), { root }).sha256)
})

test('a release already held is served byte for byte and not rebuilt', () => {
  const file = '2.000815-quoc-gia-1.0.0.tar.gz'
  const first = build().archives.get(file)
  // Signed by someone else, so a rebuild could not give these bytes back.
  const other = buildNationalSource({ releases, readData, signer: signerOf(issueNationalSigner(), t.national.ca), publisher, root, held: new Map() }).archives.get(file)
  assert.notDeepEqual(other, first)
  const { archives, built, catalog } = build(releases, new Map([[file, other]]))
  assert.deepEqual(archives.get(file), other)
  assert.deepEqual(built, [])
  assert.equal(catalog['dcat:dataset'][0]['x:sha256'], readPackage(other, { root }).sha256)
})

test('only missing releases are built and reported for storing', () => {
  const later = { code: '2.000815', version: '1.1.0', effectiveFrom: '2027-01-01', overrides: {} }
  const held = new Map([['2.000815-quoc-gia-1.0.0.tar.gz', build().archives.get('2.000815-quoc-gia-1.0.0.tar.gz')]])
  const { archives, built } = build([...releases, later], held)
  assert.deepEqual(built, ['2.000815-quoc-gia-1.1.0.tar.gz'])
  assert.equal(archives.size, 2)
  assert.deepEqual(build().built, ['2.000815-quoc-gia-1.0.0.tar.gz'])
})

test('a held release that no longer verifies stops the start', () => {
  const held = new Map([['2.000815-quoc-gia-1.0.0.tar.gz', Buffer.from('hỏng')]])
  assert.throws(() => build(releases, held), { status: 400 })
})

test('overrides change a release', () => {
  const { archives } = build([{ code: '2.000815', version: '2.0.0', effectiveFrom: '2027-03-01', overrides: { processingTime: 'PT4H' } }])
  assert.equal(readPackage(archives.get('2.000815-quoc-gia-2.0.0.tar.gz'), { root }).data['thu-tuc.yaml'].processingTime, 'PT4H')
})

test('a release for an unknown code or a repeated version is a startup error', () => {
  assert.throws(() => build([{ ...releases[0], code: '9.999999' }]), /9\.999999/)
  assert.throws(() => build([releases[0], releases[0]]), /1\.0\.0/)
})

test('the shipped releases file builds', () => {
  const { catalog } = build(loadReleases('data/national/releases.json'))
  assert.equal(catalog['dcat:dataset'][0]['x:ref'], '2.000815/quoc-gia@1.0.0')
})

test('the server answers from memory only', async () => {
  const { catalog, archives } = build()
  const server = nationalServer({ catalog, archives })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const base = `http://127.0.0.1:${server.address().port}`
  try {
    const res = await fetch(`${base}/packages/catalog.jsonld`)
    assert.equal(res.status, 200)
    assert.match(res.headers.get('content-type'), /application\/ld\+json/)
    assert.equal((await res.json())['@type'], 'dcat:Catalog')
    const file = '2.000815-quoc-gia-1.0.0.tar.gz'
    const tar = await fetch(`${base}/packages/${file}`)
    assert.equal(tar.status, 200)
    assert.deepEqual(Buffer.from(await tar.arrayBuffer()), archives.get(file))
    for (const path of ['/packages/nope.tar.gz', '/packages/package.json', '/packages/%2e%2e%2fpackage.json', '/', '/etc/passwd']) {
      assert.equal((await fetch(base + path)).status, 404, path)
    }
    assert.equal((await fetch(`${base}/packages/catalog.jsonld`, { method: 'POST' })).status, 405)
    // fetch normalises the URL, so a request URL that does not parse has to be sent raw.
    for (const path of ['//', '//[']) {
      const status = await new Promise((resolve, reject) => {
        get({ host: '127.0.0.1', port: server.address().port, path }, (res) => { res.resume(); resolve(res.statusCode) }).on('error', reject)
      })
      assert.equal(status, 400, path)
    }
    assert.equal((await fetch(`${base}/packages/catalog.jsonld`)).status, 200)
  } finally {
    server.close()
  }
})

test('the national source serves /pki/root/crl and /pki/quoc-gia/crl', async () => {
  const der = Buffer.from([0x30, 0x03])
  const bao = { raw: async (path) => (path.endsWith('/crl') ? der : Buffer.from(`pem of ${path}`)) }
  const { catalog, archives } = build()
  const server = nationalServer({ catalog, archives, pki: pkiPublic(bao, { id: 'quoc-gia', mode: 'goc' }) })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const base = `http://127.0.0.1:${server.address().port}`
  try {
    for (const name of ['root', 'quoc-gia']) {
      const res = await fetch(`${base}/pki/${name}/crl`)
      assert.equal(res.status, 200, name)
      assert.equal(res.headers.get('content-type'), 'application/pkix-crl')
      assert.deepEqual(Buffer.from(await res.arrayBuffer()), der)
    }
    const pem = await fetch(`${base}/pki/root/ca.pem`)
    assert.equal(pem.headers.get('content-type'), 'application/x-pem-file')
    assert.equal(await pem.text(), 'pem of pki-root/ca/pem')
    for (const path of ['/pki/hcm/crl', '/pki/root/khac', '/pki/']) assert.equal((await fetch(base + path)).status, 404, path)
  } finally {
    server.close()
  }
})

test('an OpenBao failure answers 502 and leaves the source running', async (t) => {
  t.mock.method(console, 'error', () => {})
  const bao = { raw: async () => { throw new Error('openbao down') } }
  const { catalog, archives } = build()
  const server = nationalServer({ catalog, archives, pki: pkiPublic(bao, { id: 'quoc-gia', mode: 'goc' }) })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const base = `http://127.0.0.1:${server.address().port}`
  try {
    assert.equal((await fetch(`${base}/pki/root/crl`)).status, 502)
    assert.equal((await fetch(`${base}/packages/catalog.jsonld`)).status, 200)
  } finally {
    server.close()
  }
})
