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
import { readFileSync } from 'node:fs'
import { get } from 'node:http'
import { sign } from 'node:crypto'
import { readPackage, verifyPackage } from './package.js'
import { readData } from './seed.js'
import { createHash } from 'node:crypto'
import { verifyChainSigned } from './trust.js'
import { buildNationalSource, loadReleases, nationalServer } from './nationalSource.js'

const fx = (name) => readFileSync(new URL(`./fixtures/pki/${name}.pem`, import.meta.url), 'utf8')
const boKey = fx('bo.key')
const signer = { sign: (bytes) => sign('sha256', bytes, boKey).toString('base64'), chainPem: fx('bo') }
const publisher = { id: 'quoc-gia', name: 'Bộ Tư pháp (mô phỏng)' }
const releases = [{ code: '2.000815', version: '1.0.0', effectiveFrom: '2026-11-01', overrides: {} }]
const build = (r = releases) => buildNationalSource({ releases: r, readData, signer, publisher })

test('national source packages verify against the root with the Bộ certificate', async () => {
  const pkg = readPackage((await build()).archives.get('2.000815-quoc-gia-1.0.0.tar.gz'))
  const noKey = () => { throw new Error('a chain-signed package needs no pinned key') }
  const signed = await verifyPackage(pkg, { rootPems: [fx('goc')], trustedKey: noKey })
  assert.deepEqual([signed.path, signed.cn, signed.chain], ['chung-thu', 'Bộ Tư pháp (mô phỏng)', ['Bộ Tư pháp (mô phỏng)', 'Gốc VNeGov (mô phỏng)']])
  assert.equal(pkg.chainPem, fx('bo'))
})

test('national source builds a signed package from a release', async () => {
  const { archives } = await build()
  const pkg = readPackage(archives.get('2.000815-quoc-gia-1.0.0.tar.gz'))
  assert.equal(pkg.manifest.lop, 'quoc-gia')
  assert.equal(pkg.manifest.nha_phat_hanh, 'quoc-gia')
  assert.equal(pkg.manifest.tham_dinh, false)
  assert.equal(pkg.manifest.hieu_luc_tu, '2026-11-01')
  assert.equal(pkg.data['thu-tuc.yaml'].processingTime, 'P1D')
  assert.ok(pkg.data['thu-tuc.yaml'].legislation[0].trich.length > 0)
})

test('catalog describes the built packages', async () => {
  const { signedCatalog, archives } = await build()
  const { catalog } = await signedCatalog()
  assert.equal(catalog['x:publicKey'], undefined, 'the national publisher is trusted through its certificate, not a key')
  assert.equal(catalog['x:publisherId'], 'quoc-gia')
  const d = catalog['dcat:dataset'][0]
  assert.equal(d['x:ref'], '2.000815/quoc-gia@1.0.0')
  assert.equal(d['x:layer'], 'quoc-gia')
  assert.equal(d['x:reviewed'], false)
  assert.deepEqual(d['x:basedOn'], { quoc_gia: null, tinh: null })
  const file = d['dcat:distribution']['dcat:downloadURL']
  assert.ok(archives.has(file))
  assert.equal(d['x:sha256'], readPackage(archives.get(file)).sha256)
})

test('national source serves a signed catalog', async () => {
  const source = await build()
  const server = nationalServer(source)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  try {
    const base = `http://127.0.0.1:${server.address().port}/packages/catalog.jsonld`
    const bytes = Buffer.from(await (await fetch(base)).arrayBuffer())
    const sig = await (await fetch(`${base}.sig`)).json()
    assert.equal(sig.sha256, createHash('sha256').update(bytes).digest('hex'))
    verifyChainSigned({ bytes, signature: sig.signature, chainPem: sig.chain, publisherId: 'quoc-gia', rootPems: [fx('goc')], what: 'Danh mục' })
    const catalog = JSON.parse(bytes)
    assert.match(catalog['dcterms:modified'], /^\d{4}-/)
    assert.match(catalog['dcat:dataset'][0]['x:manifestSha256'], /^sha256:/)
    assert.equal(catalog['dcat:dataset'][0]['x:chain'], fx('bo'))
  } finally {
    server.close()
  }
})

test('the national catalog is signed again, with a new modified date, once the Vietnam day changes', async () => {
  let now = new Date('2026-11-07T10:00:00Z')
  let signs = 0
  const counting = { ...signer, sign: (bytes) => { signs += 1; return signer.sign(bytes) } }
  const source = await buildNationalSource({ releases, readData, signer: counting, publisher, now: () => now })
  const first = await source.signedCatalog()
  assert.equal(first.catalog['dcterms:modified'], '2026-11-06T17:00:00.000Z')
  now = new Date('2026-11-07T16:59:00Z')
  assert.equal(await source.signedCatalog(), first)
  now = new Date('2026-11-14T18:00:00Z')
  const next = await source.signedCatalog()
  assert.equal(next.catalog['dcterms:modified'], '2026-11-14T17:00:00.000Z')
  const sig = JSON.parse(next.sig)
  assert.equal(sig.sha256, createHash('sha256').update(next.bytes).digest('hex'))
  verifyChainSigned({ bytes: next.bytes, signature: sig.signature, chainPem: sig.chain, publisherId: 'quoc-gia', rootPems: [fx('goc')], what: 'Danh mục' })
  assert.equal(signs - releases.length, 2, 'one catalog signature per day')
})

test('overrides change a release', async () => {
  const { archives } = await build([{ code: '2.000815', version: '2.0.0', effectiveFrom: '2027-03-01', overrides: { processingTime: 'PT4H' } }])
  assert.equal(readPackage(archives.get('2.000815-quoc-gia-2.0.0.tar.gz')).data['thu-tuc.yaml'].processingTime, 'PT4H')
})

test('a release for an unknown code or a repeated version is a startup error', async () => {
  await assert.rejects(build([{ ...releases[0], code: '9.999999' }]), /9\.999999/)
  await assert.rejects(build([releases[0], releases[0]]), /1\.0\.0/)
})

test('the shipped releases file builds', async () => {
  const { catalog } = await (await build(loadReleases('data/national/releases.json'))).signedCatalog()
  assert.equal(catalog['dcat:dataset'][0]['x:ref'], '2.000815/quoc-gia@1.0.0')
})

test('the server answers from memory only', async () => {
  const source = await build()
  const { archives } = source
  const server = nationalServer(source)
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

test('the server hands out the root certificate it was given', async () => {
  const rootPem = readFileSync(new URL('./fixtures/pki/goc.pem', import.meta.url), 'utf8')
  const server = nationalServer({ ...(await build()), rootPem })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  try {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/pki/goc.crt`)
    assert.equal(res.status, 200)
    assert.equal(res.headers.get('content-type'), 'application/x-pem-file')
    assert.equal(await res.text(), rootPem)
  } finally {
    server.close()
  }
})

test('the server hands out the root list it is given and answers 503 when OpenBao cannot', async () => {
  const lists = [async () => Buffer.from([7, 8, 9]), async () => { throw new Error('OpenBao is down') }]
  for (const [i, rootCrl] of lists.entries()) {
    const server = nationalServer({ ...(await build()), rootCrl })
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    try {
      const res = await fetch(`http://127.0.0.1:${server.address().port}/pki/crl/goc.crl`)
      assert.equal(res.status, i === 0 ? 200 : 503)
      if (i === 0) {
        assert.equal(res.headers.get('content-type'), 'application/pkix-crl')
        assert.deepEqual([...Buffer.from(await res.arrayBuffer())], [7, 8, 9])
      }
    } finally {
      server.close()
    }
  }
})

test('the shipped releases build, including the national-only procedure 2.000635, and read back', async () => {
  const shipped = loadReleases('data/national/releases.json')
  const { archives, signedCatalog } = await build(shipped)
  const file = '2.000635-quoc-gia-1.0.0.tar.gz'
  assert.ok(archives.has(file), `no ${file} among ${[...archives.keys()].join(', ')}`)
  const pkg = readPackage(archives.get(file))
  assert.equal(pkg.manifest.ma, '2.000635')
  assert.equal(pkg.manifest.tham_dinh, false)
  assert.equal(pkg.manifest.hieu_luc_tu, '2026-11-01')
  const thuTuc = pkg.data['thu-tuc.yaml']
  assert.equal(thuTuc.offers.price, 8000)
  assert.equal(thuTuc['x:jurisdiction'], 'noi-cu-tru')
  assert.ok(thuTuc.legislation.every((c) => c.trich.length > 0))
  const { catalog } = await signedCatalog()
  const refs = catalog['dcat:dataset'].map((d) => d['x:ref'])
  assert.ok(refs.includes('2.000635/quoc-gia@1.0.0'), refs.join(', '))
  assert.ok(refs.includes('2.000815/quoc-gia@1.0.0'), refs.join(', '))
})
