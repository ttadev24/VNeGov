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
import { get, request } from 'node:http'
import { sign } from 'node:crypto'
import { readPackage, verifyPackage } from './package.js'
import { articleId, readData } from './seed.js'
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

// Release requests (M07 D11): an instance's publisher signs, the national source checks and adds the package in memory.
const hcmSigner = { sign: (bytes) => sign('sha256', bytes, fx('nha-phat-hanh-hcm.key')).toString('base64'), chainPem: fx('nha-phat-hanh-hcm') + fx('tinh-hcm') }
const foreignSigner = { sign: (bytes) => sign('sha256', bytes, fx('la-ngoai-cay.key')).toString('base64'), chainPem: fx('la-ngoai-cay') + fx('goc-la') }
const dongNaiSigner = { sign: (bytes) => sign('sha256', bytes, fx('nha-phat-hanh-dong-nai.key')).toString('base64'), chainPem: fx('nha-phat-hanh-dong-nai') + fx('tinh-dong-nai') }
const RELEASE_NOW = new Date('2026-11-10T03:00:00.000Z')
const textOf = (id) => readData().laws.flatMap((l) => l.articles.map((a) => [articleId(l.slug, a), a.text])).find(([k]) => k === id)?.[1]
const CLAUSE = 'Đối với việc đăng ký hộ tịch mà pháp luật về hộ tịch không quy định thời hạn giải quyết thì phải được giải quyết trong 24 giờ kể từ thời điểm nhận đủ hồ sơ hợp lệ.'
const KEPT = ['nd-123-2015/dieu-3', 'nd-104-2022/dieu-14', 'tt-04-2020-btp/dieu-2', 'tt-281-2016-btc/dieu-4', 'tt-85-2019-btc/dieu-5']
const LEGISLATION = [{ id: 'luat-ho-tich-2026/dieu-3', trich: CLAUSE }, ...KEPT.map((id) => ({ id, trich: textOf(id).slice(0, 300) }))]
const NOTE = 'Trường hợp không quy định thời hạn thì giải quyết trong 24 giờ kể từ thời điểm nhận đủ hồ sơ hợp lệ.'
const RELEASE = { code: '2.000635', version: '2.0.0', effectiveFrom: '2027-03-01', overrides: { legislation: LEGISLATION, 'x:processingTimeNote': NOTE }, request: { approvedBy: 'quantri.bo' } }
let nonceCount = 0
const nonce = () => `test-nonce-${String(++nonceCount).padStart(6, '0')}`
// The same request with its payload edited as text and signed again, for keys an object literal cannot hold.
const resign = (s, edit) => {
  const payload = edit(s.payload)
  assert.notEqual(payload, s.payload)
  return { payload, headers: { ...s.headers, 'X-Signature': hcmSigner.sign(Buffer.from(payload)) } }
}
const signed = (body = RELEASE, { by = hcmSigner, at = RELEASE_NOW } = {}) => import('./releaseRequest.js').then(({ signRelease }) => signRelease(body, { signer: by, now: () => at, nonce: nonce() }))

async function releaseServer(t, { crl = { check: async () => ({ state: 'ok' }) }, publishers = ['hcm', 'dong-nai'] } = {}) {
  const source = await buildNationalSource({
    releases: loadReleases('data/national/releases.json'), readData, signer, publisher, now: () => RELEASE_NOW,
    rootPems: [fx('goc')], crl, publishers,
  })
  const server = nationalServer(source)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const base = `http://127.0.0.1:${server.address().port}`
  const post = ({ payload, headers }) => fetch(`${base}/releases`, { method: 'POST', headers, body: payload })
  const served = async () => [
    Buffer.from(await (await fetch(`${base}/packages/catalog.jsonld`)).arrayBuffer()).toString('base64'),
    await (await fetch(`${base}/packages/catalog.jsonld.sig`)).text(),
    [...source.archives.keys()].join(','),
  ]
  return { source, base, post, served }
}

test('a signed release of 2.000635 adds version 2.0.0 citing Điều 3 of Luật 2026 with the reviewed excerpt', async (t) => {
  const { base, post } = await releaseServer(t)
  const res = await post(await signed())
  assert.equal(res.status, 201, await res.clone().text())
  const answer = await res.json()
  assert.deepEqual(Object.keys(answer).sort(), ['effectiveFrom', 'ref', 'sha256', 'version'])
  assert.deepEqual([answer.ref, answer.version, answer.effectiveFrom], ['2.000635/quoc-gia@2.0.0', '2.0.0', '2027-03-01'])
  const catalog = await (await fetch(`${base}/packages/catalog.jsonld`)).json()
  const entry = catalog['dcat:dataset'].find((d) => d['x:ref'] === '2.000635/quoc-gia@2.0.0')
  assert.ok(entry, 'the catalog lists the new release')
  assert.equal(entry['x:sha256'], answer.sha256)
  const tar = await fetch(`${base}/packages/${entry['dcat:distribution']['dcat:downloadURL']}`)
  assert.equal(tar.status, 200)
  const pkg = readPackage(Buffer.from(await tar.arrayBuffer()))
  const noKey = () => { throw new Error('a chain-signed package needs no pinned key') }
  assert.equal((await verifyPackage(pkg, { rootPems: [fx('goc')], trustedKey: noKey })).cn, 'Bộ Tư pháp (mô phỏng)', 'signed by the national key, not the caller')
  assert.equal(pkg.manifest.hieu_luc_tu, '2027-03-01')
  assert.equal(pkg.manifest.nha_phat_hanh, 'quoc-gia')
  assert.equal(pkg.manifest.lop, 'quoc-gia')
  const thuTuc = pkg.data['thu-tuc.yaml']
  assert.deepEqual(thuTuc.legislation[0], { id: 'luat-ho-tich-2026/dieu-3', trich: CLAUSE })
  assert.equal(thuTuc['x:processingTimeNote'], NOTE)
  assert.equal(thuTuc.offers.price, 8000)
  const sig = await (await fetch(`${base}/packages/catalog.jsonld.sig`)).json()
  const bytes = Buffer.from(await (await fetch(`${base}/packages/catalog.jsonld`)).arrayBuffer())
  verifyChainSigned({ bytes, signature: sig.signature, chainPem: sig.chain, publisherId: 'quoc-gia', rootPems: [fx('goc')], what: 'Danh mục' })
  // The start of the Vietnam day, as before the release: a restarted source, which has lost the release, serves the same
  // date and never one older than an instance holds.
  assert.equal(catalog['dcterms:modified'], '2026-11-09T17:00:00.000Z')
  const restarted = await buildNationalSource({ releases: loadReleases('data/national/releases.json'), readData, signer, publisher, now: () => RELEASE_NOW })
  assert.equal((await restarted.signedCatalog()).catalog['dcterms:modified'], catalog['dcterms:modified'])
})

test('every refused release leaves the served catalog and the packages byte for byte as they were', async (t) => {
  const crlState = { state: 'ok' }
  const { post, served, base } = await releaseServer(t, { crl: { check: async () => crlState } })
  const before = await served()
  const minus = (min) => new Date(RELEASE_NOW.getTime() + min * 60_000)
  const replay = await signed()
  assert.equal((await post(replay)).status, 201)
  const afterValid = await served()
  const altered = await signed({ ...RELEASE, version: '3.0.0' })
  altered.payload = altered.payload.replace('"3.0.0"', '"4.0.0"')
  const over = (overrides) => ({ ...RELEASE, version: '3.0.0', overrides: { ...RELEASE.overrides, ...overrides } })
  const cases = [
    ['at 6 minutes old', await signed({ ...RELEASE, version: '3.0.0' }, { at: minus(-6) }), 400, /quá cũ/],
    ['at 6 minutes ahead', await signed({ ...RELEASE, version: '3.0.0' }, { at: minus(6) }), 400, /quá cũ/],
    ['replayed nonce', replay, 409, /đã được gửi trước đó/],
    ['unknown chain', await signed({ ...RELEASE, version: '3.0.0' }, { by: foreignSigner }), 401, /Chữ ký/],
    ['altered by one byte', altered, 401, /Chữ ký/],
    ['lower version', await signed({ ...RELEASE, version: '1.5.0' }), 409, /lớn hơn bản mới nhất 2\.0\.0/],
    ['same version, other content', await signed({ ...RELEASE, overrides: { ...RELEASE.overrides, 'offers.description': 'Phí 8.000 đồng.' } }), 409, /nội dung khác/],
    ['same version, other date', await signed({ ...RELEASE, effectiveFrom: '2027-04-01' }), 409, /ngày hiệu lực khác/],
    ['back-dated after 2.0.0', await signed({ ...over({ legislation: [{ id: 'luat-ho-tich-2014/dieu-5', trich: textOf('luat-ho-tich-2014/dieu-5').slice(0, 80) }, ...LEGISLATION.slice(1)], 'x:processingTimeNote': 'Giải quyết ngay trong ngày.' }), effectiveFrom: '2026-12-01' }), 409, /sớm hơn ngày 2027-03-01/],
    ['__proto__ override key', resign(await signed(over({})), (p) => p.replace('"overrides":{', '"overrides":{"__proto__":{"layer":"tinh"},')), 400, /__proto__/],
    ['constructor override key', resign(await signed(over({})), (p) => p.replace('"overrides":{', '"overrides":{"constructor":"x",')), 400, /constructor/],
    ['signed before the source started', await signed({ ...RELEASE, version: '3.0.0' }, { at: minus(-2) }), 400, /quá cũ/],
    ['unknown override key', await signed({ ...RELEASE, version: '3.0.0', overrides: { processingTime: 'PT4H' } }), 400, /processingTime/],
    ['caller sets the publisher', await signed({ ...RELEASE, version: '3.0.0', overrides: { nha_phat_hanh: 'hcm' } }), 400, /nha_phat_hanh/],
    ['fabricated excerpt', await signed(over({ legislation: [{ id: 'luat-ho-tich-2026/dieu-3', trich: 'giải quyết trong 2 giờ' }, ...LEGISLATION.slice(1)] })), 422, /nguyên văn/],
    ['unknown article', await signed(over({ legislation: [{ id: 'luat-ho-tich-2026/dieu-999', trich: CLAUSE }, ...LEGISLATION.slice(1)] })), 422, /không có trong kho luật/],
    ['old law ended before the date', await signed(over({ legislation: [...LEGISLATION, { id: 'luat-ho-tich-2014/dieu-5', trich: textOf('luat-ho-tich-2014/dieu-5').slice(0, 80) }] })), 422, /luat-ho-tich-2014.*2027-03-01/],
    ['date before 2.0.0', await signed({ ...over({}), effectiveFrom: '2027-02-01' }), 409, /sớm hơn ngày 2027-03-01/],
    ['bad date', await signed({ ...over({}), effectiveFrom: '2027-02-30' }), 400, /effectiveFrom/],
    ['number not in the citations', await signed(over({ 'x:processingTimeNote': 'Giải quyết trong 48 giờ.' })), 422, /48 giờ/],
    ['note too long', await signed(over({ 'offers.description': 'x'.repeat(2001) })), 400, /2000/],
    ['unknown code', await signed({ ...RELEASE, code: '1.000894' }), 404, /chưa có gói quốc gia/],
    ['unknown top-level key', resign(await signed({ ...RELEASE, version: '3.0.0' }), (p) => p.replace('{"code"', '{"layer":"tinh","code"')), 400, /layer/],
  ]
  for (const [what, request, status, error] of cases) {
    const res = await post(request)
    assert.equal(res.status, status, `${what}: ${await res.clone().text()}`)
    assert.match((await res.json()).error, error, what)
    assert.deepEqual(await served(), afterValid, what)
  }
  assert.notDeepEqual(afterValid, before)

  // Checked against a fresh source so the nonce of a first attempt is not the reason.
  const listed = await releaseServer(t, { publishers: ['dong-nai'], crl: { check: async () => crlState } })
  const fresh = await listed.served()
  for (const [what, state, by, status, error] of [['publisher not in the list', 'ok', hcmSigner, 403, /không được phép/], ['revocation unknown', 'unknown', dongNaiSigner, 403, /thu hồi/], ['revoked', 'revoked', dongNaiSigner, 403, /thu hồi/]]) {
    crlState.state = state
    const res = await listed.post(await signed(RELEASE, { by }))
    assert.equal(res.status, status, what)
    assert.match((await res.json()).error, error, what)
    assert.deepEqual(await listed.served(), fresh, what)
  }

  crlState.state = 'ok'
  const big = await signed({ ...RELEASE, version: '3.0.0', overrides: { ...RELEASE.overrides, pad: 'x'.repeat(70_000) } })
  const tooBig = await post(big)
  assert.equal(tooBig.status, 413)
  const chunked = await new Promise((resolve, reject) => {
    const req = request(`${base}/releases`, { method: 'POST', headers: { ...big.headers } }, (res) => { res.resume(); resolve(res.statusCode) })
    req.on('error', reject)
    for (let i = 0; i < 8; i++) req.write('x'.repeat(10_000))
    req.end()
  })
  assert.equal(chunked, 413)
  const plain = await signed({ ...RELEASE, version: '3.0.0' })
  const wrongType = await post({ ...plain, headers: { ...plain.headers, 'Content-Type': 'text/plain' } })
  assert.equal(wrongType.status, 415)
  assert.equal((await post(plain)).status, 201, 'the nonce of the refused content type was not used up')
  assert.equal((await fetch(`${base}/releases`)).status, 405)
})

test('two identical requests at once give one release, and both answer its ref', async (t) => {
  const { post, source } = await releaseServer(t)
  const answers = await Promise.all([post(await signed()), post(await signed())])
  assert.deepEqual(answers.map((r) => r.status).sort(), [200, 201])
  const refs = await Promise.all(answers.map(async (r) => (await r.json()).ref))
  assert.deepEqual(refs, ['2.000635/quoc-gia@2.0.0', '2.000635/quoc-gia@2.0.0'])
  assert.equal([...source.archives.keys()].filter((f) => f.startsWith('2.000635-quoc-gia-2')).length, 1)
})

test('a release dated before the new law takes effect is refused', async (t) => {
  const { post, served } = await releaseServer(t)
  const before = await served()
  const res = await post(await signed({ ...RELEASE, effectiveFrom: '2027-02-01' }))
  assert.equal(res.status, 422)
  assert.match((await res.json()).error, /luat-ho-tich-2026.*2027-02-01/)
  assert.deepEqual(await served(), before)
})

test('a release builds on the newest release of its code, and only its listed keys change', async (t) => {
  const { post, base } = await releaseServer(t)
  assert.equal((await post(await signed())).status, 201)
  const desc = 'Thông tư 281/2016/TT-BTC Điều 4 quy định mức phí 8.000 đồng/bản sao trích lục.'
  const res = await post(await signed({ ...RELEASE, version: '3.0.0', overrides: { 'offers.description': desc } }))
  assert.equal(res.status, 201, await res.clone().text())
  const tar = await fetch(`${base}/packages/2.000635-quoc-gia-3.0.0.tar.gz`)
  const thuTuc = readPackage(Buffer.from(await tar.arrayBuffer())).data['thu-tuc.yaml']
  assert.deepEqual(thuTuc.offers, { ...thuTuc.offers, description: desc, price: 8000 })
  assert.equal(thuTuc['x:processingTimeNote'], NOTE)
  assert.deepEqual(thuTuc.legislation[0], { id: 'luat-ho-tich-2026/dieu-3', trich: CLAUSE })
  assert.equal('offers.description' in thuTuc, false)
})

test('the same request again, from the same or another listed instance, answers 200 with the release already made', async (t) => {
  const { post, served, source } = await releaseServer(t)
  const first = await post(await signed())
  assert.equal(first.status, 201)
  const made = await first.json()
  const after = await served()
  for (const by of [hcmSigner, dongNaiSigner]) {
    const again = await post(await signed(RELEASE, { by }))
    assert.equal(again.status, 200)
    assert.deepEqual(await again.json(), made)
    assert.deepEqual(await served(), after)
  }
  assert.deepEqual([...source.archives.keys()].filter((f) => f.startsWith('2.000635')), ['2.000635-quoc-gia-1.0.0.tar.gz', '2.000635-quoc-gia-2.0.0.tar.gz'])
})
