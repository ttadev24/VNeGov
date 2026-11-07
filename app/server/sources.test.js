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
import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createHash, sign } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { catalogLd } from './ld.js'
import { fingerprintOf, keyFromSeed, LIMITS } from './package.js'
import { createSources } from './sources.js'
import { formatDateTimeVN } from './trust.js'

const fx = (name) => readFileSync(new URL(`./fixtures/pki/${name}.pem`, import.meta.url), 'utf8')
const ROOTS = { rootPems: [fx('goc')] }
const outsideKey = keyFromSeed(Buffer.alloc(32, 1).toString('base64'))
const otherKey = keyFromSeed(Buffer.alloc(32, 3).toString('base64'))
const REF = '2.000815/hcm@1.0.0'
const NAT_REF = '2.000815/quoc-gia@1.0.0'
const OUT = 'ngoai-truong'
const HOUR = 3600000
const at = (ms) => new Date(Date.now() + ms).toISOString()

const pkg = (over = {}) => ({
  code: '2.000815', name: 'Chứng thực', version: '1.0.0', publisher_id: 'hcm', layer: 'tinh', effective_from: '2026-01-01',
  reviewed: false, based_on: { quoc_gia: NAT_REF, tinh: null }, legislation: [], sha256: 'ab', file: '2.000815-hcm-1.0.0.tar.gz', ...over,
})
// Built with the real producer, as routes/packages.js and nationalSource.js build theirs.
const catalogOf = (publisher, packages, modified = at(0)) => catalogLd({ publisher, modified, packages })
const hcmCatalog = (packages = [pkg()], modified) => catalogOf({ id: 'hcm', name: 'Sở TP.HCM' }, packages, modified)
const natCatalog = (modified) => catalogOf({ id: 'quoc-gia', name: 'Bộ' }, [pkg({ publisher_id: 'quoc-gia', layer: 'quoc-gia', file: '2.000815-quoc-gia-1.0.0.tar.gz' })], modified)
const outsideCatalog = (key = outsideKey, id = OUT, modified) =>
  catalogOf({ id, name: 'Trường X', publicKey: key.publicKey }, [pkg({ publisher_id: id, file: `2.000815-${id}-1.0.0.tar.gz` })], modified)

const hex = (bytes) => createHash('sha256').update(bytes).digest('hex')
// Signers of the exact catalog bytes, shaped like the `.sig` each producer serves.
const chained = (leaf, ...cas) => (bytes) => ({ sha256: hex(bytes), signature: sign('sha256', bytes, fx(`${leaf}.key`)).toString('base64'), chain: [leaf, ...cas].map(fx).join('') })
const SIGN = {
  hcm: chained('nha-phat-hanh-hcm', 'tinh-hcm'),
  bo: chained('bo'),
  ed: (key) => (bytes) => ({ sha256: hex(bytes), signature: key.sign(bytes) }),
}
// A body can be read once, so a page is a function that answers each request with a fresh response.
const json = (body) => () => new Response(typeof body === 'string' ? body : JSON.stringify(body))
const notFound = () => new Response('', { status: 404 })
const catalogUrl = (base) => `${base}/packages/catalog.jsonld`
const sigUrl = (base) => `${catalogUrl(base)}.sig`
/** Both files of one source; `signer` null serves no .sig (404), as an unsigned source does. */
function site(base, catalog, signer = SIGN.hcm) {
  const bytes = Buffer.from(typeof catalog === 'string' ? catalog : JSON.stringify(catalog))
  return { [catalogUrl(base)]: () => new Response(bytes), [sigUrl(base)]: signer ? json(signer(bytes)) : notFound }
}
// The catalogs here are other instances', so this one is Đồng Nai unless a test says otherwise.
process.env.INSTANCE_ID = 'dong-nai'

// In-memory stand-in for the gateway: reads filter on `col=eq.value`, POST inserts, PATCH merges.
function world({ pages = {}, trusted = [], sourceRows = [], pki = () => ROOTS } = {}) {
  const calls = []
  const faults = { insert: null }
  const blank = { enabled: true, catalog: null, catalog_modified: null, catalog_signed: false, catalog_signer: null, last_ok_at: null, last_error: null }
  const tables = { trusted_publishers: [...trusted], package_sources: sourceRows.map((r, i) => ({ id: i + 1, ...blank, ...r })) }
  const signals = []
  const gw = async (_token, path, opts = {}) => {
    const method = opts.method ?? 'GET'
    calls.push({ method, path, body: opts.body })
    const [, table, query] = /^\/data\/(\w+)\??(.*)$/.exec(path)
    const filters = query.split('&').map((q) => q.split('=eq.')).filter((f) => f.length === 2).map(([k, v]) => [k, decodeURIComponent(v)])
    const hit = (row) => filters.every(([k, v]) => String(row[k]) === v)
    if (method === 'GET') return tables[table].filter(hit)
    if (method === 'PATCH') {
      const rows = tables[table].filter(hit)
      rows.forEach((r) => Object.assign(r, opts.body))
      return opts.prefer ? rows : null
    }
    if (method === 'DELETE') {
      tables[table] = tables[table].filter((r) => !hit(r))
      return null
    }
    if (faults.insert?.table === table) throw faults.insert.error
    const inserted = opts.body.map((row) => ({ ...(table === 'package_sources' ? { id: tables[table].length + 1, ...blank } : {}), ...row }))
    tables[table].push(...inserted)
    return inserted
  }
  const fetch = async (url, init) => {
    signals.push({ url, init })
    const page = pages[url]
    if (page === undefined) throw new TypeError('fetch failed')
    return typeof page === 'function' ? page(init) : page
  }
  const sources = createSources({ gw, bffToken: async () => 'svc', fetch, pki })
  return { sources, tables, calls, signals, faults }
}

const trustedRows = [{ id: OUT, name: 'Trường X', public_key: outsideKey.publicKey }]
const byName = (rows, name) => rows.find((r) => r.name === name)
const tick = () => new Promise((resolve) => setImmediate(resolve))
const nonGetCalls = (w) => w.calls.filter((c) => c.method !== 'GET')
const hcmRow = (over) => ({ name: 'HCM', url: 'http://hcm', publisher_id: 'hcm', ...over })

test('one dead source does not stop the others', async () => {
  const w = world({
    pages: site('http://hcm', hcmCatalog()),
    sourceRows: [{ name: 'Bộ', url: 'http://bo', publisher_id: 'quoc-gia' }, hcmRow()],
  })
  const rows = await w.sources.refresh()
  assert.equal(byName(rows, 'Bộ').last_error, 'Không kết nối được')
  assert.ok(byName(w.tables.package_sources, 'HCM').catalog)
  assert.equal(byName(rows, 'HCM').last_error, null)
  assert.ok(byName(rows, 'HCM').last_ok_at)
})

test('the source list leaves the cached catalogs out; only catalogs() reads them', async () => {
  const good = { publisher: { id: 'hcm' }, packages: [] }
  const w = world({ sourceRows: [hcmRow({ catalog: good })] })
  const lastRead = () => w.calls.filter((c) => c.method === 'GET' && c.path.startsWith('/data/package_sources')).at(-1).path
  const columns = (path) => new URLSearchParams(path.split('?')[1]).get('select').split(',')
  await w.sources.list()
  assert.deepEqual(columns(lastRead()), [
    'id', 'name', 'url', 'publisher_id', 'enabled', 'last_ok_at', 'last_error', 'catalog_modified', 'catalog_signed', 'catalog_signer',
  ])
  await w.sources.refresh()
  assert.equal(columns(lastRead()).includes('catalog'), false)
  const [row] = await w.sources.catalogs()
  assert.ok(columns(lastRead()).includes('catalog'))
  assert.deepEqual(row.catalog, good)
})

test('refresh keeps the last good catalog when a source fails', async () => {
  const good = { publisher: { id: 'hcm' }, packages: [] }
  const w = world({ sourceRows: [hcmRow({ catalog: good, last_ok_at: 'then' })] })
  const [row] = await w.sources.refresh()
  assert.equal(row.last_error, 'Không kết nối được')
  assert.deepEqual(w.tables.package_sources[0].catalog, good)
  assert.equal(row.last_ok_at, 'then')
})

test('refresh reads enabled sources only, the catalog before its signature, and strips trailing slashes', async () => {
  const w = world({
    pages: site('http://hcm', hcmCatalog()),
    sourceRows: [hcmRow({ url: 'http://hcm//' }), { name: 'Bộ', url: 'http://bo', publisher_id: 'quoc-gia', enabled: false }],
  })
  const rows = await w.sources.refresh()
  assert.deepEqual(w.signals.map((s) => s.url), [catalogUrl('http://hcm'), sigUrl('http://hcm')])
  assert.equal(rows.length, 2)
})

test('a .sig that answers anything but 404 is an unreachable source, not an unsigned one', async () => {
  const pages = { ...site('http://hcm', hcmCatalog()), [sigUrl('http://hcm')]: () => new Response('', { status: 500 }) }
  const w = world({ pages, sourceRows: [hcmRow()] })
  const [row] = await w.sources.refresh()
  assert.equal(row.last_error, 'Không kết nối được')
  assert.equal(w.tables.package_sources[0].catalog, null)
  await assert.rejects(w.sources.preview('http://hcm'), { status: 502, message: 'Không kết nối được' })
})

test('a slow source gives up after 5 seconds', async () => {
  mock.timers.enable({ apis: ['setTimeout'] })
  try {
    const hang = (init) => new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(init.signal.reason)))
    const w = world({ pages: { [catalogUrl('http://hcm')]: hang }, sourceRows: [hcmRow()] })
    const pending = w.sources.refresh()
    await tick()
    mock.timers.tick(4999)
    assert.equal(w.signals[0].init.signal.aborted, false)
    mock.timers.tick(1)
    const [row] = await pending
    assert.equal(row.last_error, 'Không kết nối được')
  } finally {
    mock.timers.reset()
  }
})

const dataset = (over) => ({ ...hcmCatalog()['dcat:dataset'][0], ...over })
const withDatasets = (...d) => ({ ...hcmCatalog(), 'dcat:dataset': d })
const download = (file) => ({ '@type': 'dcat:Distribution', 'dcat:downloadURL': file })
for (const [name, body] of [
  ['not json', 'xin chào'],
  ['wrong shape', '{"a":1}'],
  ['foreign download URL', withDatasets(dataset({ 'dcat:distribution': download('http://ác.vn/x.tar.gz') }))],
  ['path in download URL', withDatasets(dataset({ 'dcat:distribution': download('../x.tar.gz') }))],
  ['dot-dot download URL', withDatasets(dataset({ 'dcat:distribution': download('..') }))],
  ['bad ref', withDatasets(dataset({ 'x:ref': '../x' }))],
  ['no layer', withDatasets(dataset({ 'x:layer': undefined }))],
  ['no version', withDatasets(dataset({ 'dcat:version': undefined }))],
  ['one bad dataset among good ones', withDatasets(dataset(), dataset({ 'x:ref': 'x' }))],
  ['datasets that are not a list', { ...hcmCatalog(), 'dcat:dataset': { a: 1 } }],
  ['a dataset key of the wrong length', withDatasets(dataset({ 'x:publicKey': 'YWJj' }))],
  ['a modified date that is not ISO 8601', { ...hcmCatalog(), 'dcterms:modified': 'hôm qua' }],
  ['an outside publisher with no public key', { ...outsideCatalog(), 'x:publicKey': undefined }],
  ['an outside publisher with a key of the wrong length', { ...outsideCatalog(), 'x:publicKey': 'YWJj' }],
]) {
  test(`a catalog with ${name} is an error on that source only`, async () => {
    const w = world({
      trusted: trustedRows,
      pages: { ...site('http://bad', body, null), ...site('http://hcm', hcmCatalog()) },
      sourceRows: [{ name: 'Xấu', url: 'http://bad', publisher_id: 'hcm' }, hcmRow()],
    })
    const rows = await w.sources.refresh()
    assert.equal(byName(rows, 'Xấu').last_error, 'Danh mục không hợp lệ')
    assert.equal(byName(w.tables.package_sources, 'Xấu').catalog, null)
    assert.equal(byName(rows, 'HCM').last_error, null)
  })
}

test('a signed catalog with no modified date is invalid', async () => {
  const { 'dcterms:modified': _, ...undated } = hcmCatalog()
  await assert.rejects(world({ pages: site('http://hcm', undated) }).sources.preview('http://hcm'), { status: 502, message: 'Danh mục không hợp lệ' })
  assert.equal((await world({ pages: site('http://hcm', undated, null) }).sources.preview('http://hcm')).path, 'chua-ky')
})

test('parseCatalog reads the compact keys', () => {
  const modified = '2026-11-07T01:02:03.000Z'
  const parsed = world().sources.parseCatalog(hcmCatalog([pkg({ manifest_sha256: 'sha256:m', chain: 'PEM' })], modified))
  assert.deepEqual(parsed.publisher, { id: 'hcm', name: 'Sở TP.HCM' })
  assert.equal(parsed.modified, modified)
  assert.deepEqual(parsed.packages, [{
    ref: REF, version: '1.0.0', layer: 'tinh', file: '2.000815-hcm-1.0.0.tar.gz', name: 'Chứng thực', effectiveFrom: '2026-01-01', reviewed: false, legislation: [],
    sha256: 'ab', manifestSha256: 'sha256:m', chain: 'PEM', publicKey: null, publisherName: null,
  }])
  assert.deepEqual(world().sources.parseCatalog(outsideCatalog()).publisher, { id: OUT, name: 'Trường X', publicKey: outsideKey.publicKey })
  const mirrored = hcmCatalog([pkg({ publisher_id: OUT, file: 'x.tar.gz', publisher_key: outsideKey.publicKey, publisher_name: 'Trường X' })])
  assert.deepEqual(Object.values(world().sources.parseCatalog(mirrored).packages[0]).slice(-2), [outsideKey.publicKey, 'Trường X'])
  assert.throws(() => world().sources.parseCatalog(null), { status: 502, message: 'Danh mục không hợp lệ' })
})

test('parseCatalog refuses a dataset missing what the repository page shows', () => {
  for (const key of ['dcterms:title', 'x:effectiveFrom', 'x:reviewed', 'x:legislation']) {
    const catalog = hcmCatalog()
    delete catalog['dcat:dataset'][0][key]
    assert.throws(() => world().sources.parseCatalog(catalog), { status: 502 }, key)
  }
  const cited = hcmCatalog([pkg({ legislation: [{ id: 'a/dieu-1', trich: 'x' }, 'b/dieu-2', { trich: 'no id' }] })])
  assert.deepEqual(world().sources.parseCatalog(cited).packages[0].legislation, ['a/dieu-1', 'b/dieu-2'])
})

test('a catalog over 10 MB is refused while reading', async () => {
  let pulled = 0
  const huge = () => new Response(new ReadableStream({
    pull(controller) {
      pulled += 1
      controller.enqueue(new Uint8Array(1048576))
    },
  }))
  const w = world({ pages: { [catalogUrl('http://hcm')]: huge }, sourceRows: [hcmRow()] })
  const [row] = await w.sources.refresh()
  assert.equal(row.last_error, 'Danh mục không hợp lệ')
  assert.ok(pulled <= 12, `read ${pulled} MB before stopping`)
})

test('a changed key of an outside publisher is refused and the cached catalog stays', async () => {
  const good = { publisher: { id: OUT }, packages: [] }
  const w = world({
    trusted: trustedRows,
    pages: site('http://out', outsideCatalog(otherKey), SIGN.ed(otherKey)),
    sourceRows: [{ name: 'Ngoài', url: 'http://out', publisher_id: OUT, catalog: good }],
  })
  const [row] = await w.sources.refresh()
  assert.equal(row.last_error, 'Khoá công khai đã đổi')
  assert.deepEqual(w.tables.package_sources[0].catalog, good)
})

test('a signed outside catalog under its pinned key refreshes', async () => {
  const w = world({
    trusted: trustedRows,
    pages: site('http://out', outsideCatalog(), SIGN.ed(outsideKey)),
    sourceRows: [{ name: 'Ngoài', url: 'http://out', publisher_id: OUT }],
  })
  const [row] = await w.sources.refresh()
  assert.equal(row.last_error, null)
  assert.deepEqual([row.catalog_signed, row.catalog_signer], [true, { path: 'dau-van-tay', fingerprint: fingerprintOf(outsideKey.publicKey) }])
})

test('a catalog naming another publisher is refused', async () => {
  const w = world({ pages: site('http://hcm', natCatalog(), SIGN.bo), sourceRows: [hcmRow()] })
  const [row] = await w.sources.refresh()
  assert.equal(row.last_error, 'Nguồn đã đổi nhà phát hành')
  assert.equal(w.tables.package_sources[0].catalog, null)
})

test('redirects are refused and only http(s) urls are accepted', async () => {
  const w = world({ pages: site('http://hcm', hcmCatalog()) })
  await w.sources.preview('http://hcm')
  assert.ok(w.signals.every((s) => s.init.redirect === 'error'))
  for (const url of ['file:///etc/passwd', 'ftp://hcm', 'không phải địa chỉ']) {
    await assert.rejects(w.sources.preview(url), { status: 400 })
    await assert.rejects(w.sources.download(url), { status: 400 })
  }
  assert.equal(w.signals.length, 2)
})

test('preview names the agency and the chain for a chain-signed catalog', async () => {
  const w = world({ pages: site('http://hcm', hcmCatalog()) })
  const seen = await w.sources.preview('http://hcm/')
  assert.deepEqual({ ...seen, signer: { ...seen.signer, notAfter: typeof seen.signer.notAfter } }, {
    publisher: { id: 'hcm', name: 'Sở TP.HCM' },
    path: 'chung-thu',
    signer: { cn: 'Sở Tư pháp TP.HCM', chain: ['Sở Tư pháp TP.HCM', 'CA TP.HCM (mô phỏng)', 'Gốc VNeGov (mô phỏng)'], notAfter: 'string' },
    packages: 1,
  })
  await assert.rejects(world().sources.preview('http://dead'), { status: 502, message: 'Không kết nối được' })
})

test('preview shows the fingerprint of an outside catalog and nothing for an unsigned one', async () => {
  const w = world({ pages: { ...site('http://out', outsideCatalog(), SIGN.ed(outsideKey)), ...site('http://plain', hcmCatalog(), null) } })
  assert.deepEqual(await w.sources.preview('http://out'), {
    publisher: { id: OUT, name: 'Trường X' }, path: 'dau-van-tay', fingerprint: fingerprintOf(outsideKey.publicKey), packages: 1,
  })
  assert.deepEqual(await w.sources.preview('http://plain'), { publisher: { id: 'hcm', name: 'Sở TP.HCM' }, path: 'chua-ky', packages: 1 })
})

test('a chain-signed catalog is added with the URL alone', async () => {
  const modified = at(-HOUR)
  const w = world({ pages: { ...site('http://hcm', hcmCatalog(undefined, modified)), ...site('http://bo', natCatalog(), SIGN.bo) } })
  const row = await w.sources.add({ url: 'http://hcm///' }, 'can-bo')
  assert.deepEqual([row.url, row.publisher_id, row.catalog_signed, row.catalog_modified, row.catalog_signer.cn], ['http://hcm', 'hcm', true, modified, 'Sở Tư pháp TP.HCM'])
  assert.equal(row.catalog.packages.length, 1)
  // The national source is one more chain-signed source: the root vouches for the Bộ, no key is pinned.
  assert.equal((await w.sources.add({ url: 'http://bo' }, 'can-bo')).publisher_id, 'quoc-gia')
  assert.deepEqual(w.tables.trusted_publishers, [])
})

test('a chain-signed catalog is not verified while the key store is not ready', async () => {
  const w = world({ pages: site('http://hcm', hcmCatalog()), pki: () => null, sourceRows: [hcmRow({ catalog: { packages: [] } })] })
  await assert.rejects(w.sources.add({ url: 'http://hcm' }, 'can-bo'), { status: 503, message: 'Kho khoá chưa sẵn sàng, thử lại sau ít phút' })
  const [row] = await w.sources.refresh()
  assert.equal(row.last_error, 'Kho khoá chưa sẵn sàng, thử lại sau ít phút')
  assert.deepEqual(w.tables.package_sources[0].catalog, { packages: [] })
})

test('a catalog that claims this instance under a chain from another province is refused', async () => {
  const forged = catalogOf({ id: 'dong-nai', name: 'Đồng Nai giả' }, [pkg({ publisher_id: 'dong-nai', file: 'x.tar.gz' })])
  const w = world({ pages: site('http://gia', forged, chained('hcm-gia-dong-nai', 'tinh-hcm')) })
  await assert.rejects(w.sources.add({ url: 'http://gia' }, 'can-bo'), { status: 400, message: 'Sở giả Đồng Nai không có quyền phát hành gói của dong-nai.' })
  assert.deepEqual(nonGetCalls(w), [])
})

test('a ngoai- catalog still needs the fingerprint', async () => {
  const w = world({ pages: site('http://out', outsideCatalog(), SIGN.ed(outsideKey)) })
  for (const fingerprint of [undefined, fingerprintOf(otherKey.publicKey)]) {
    await assert.rejects(w.sources.add({ url: 'http://out', fingerprint }, 'can-bo'), { status: 400, message: 'Dấu vân tay không khớp với khoá công khai của nguồn' })
  }
  assert.deepEqual(nonGetCalls(w), [])
  const row = await w.sources.add({ url: 'http://out', fingerprint: fingerprintOf(outsideKey.publicKey) }, 'can-bo')
  assert.deepEqual([row.publisher_id, row.catalog_signer.path], [OUT, 'dau-van-tay'])
  assert.deepEqual(
    w.tables.trusted_publishers.map((t) => [t.id, t.public_key, t.fingerprint, t.added_by]),
    [[OUT, outsideKey.publicKey, fingerprintOf(outsideKey.publicKey), 'can-bo']],
  )
})

test('add keeps an existing pin when the key is the same', async () => {
  const w = world({ trusted: trustedRows, pages: site('http://out', outsideCatalog(), SIGN.ed(outsideKey)) })
  await w.sources.add({ url: 'http://out', fingerprint: fingerprintOf(outsideKey.publicKey) }, 'can-bo')
  assert.equal(w.tables.trusted_publishers.length, 1)
  assert.equal(w.tables.package_sources.length, 1)
})

test('add refuses an outside publisher already trusted with another key, and a duplicate url', async () => {
  const w = world({
    trusted: [{ id: OUT, public_key: otherKey.publicKey }],
    pages: { ...site('http://out', outsideCatalog(), SIGN.ed(outsideKey)), ...site('http://hcm', hcmCatalog()) },
  })
  await assert.rejects(w.sources.add({ url: 'http://out', fingerprint: fingerprintOf(outsideKey.publicKey) }, 'a'), { status: 409 })
  assert.equal(w.tables.package_sources.length, 0)
  await w.sources.add({ url: 'http://hcm' }, 'a')
  await assert.rejects(w.sources.add({ url: 'http://hcm/' }, 'a'), { status: 409, message: 'Nguồn này đã có trong danh sách' })
  assert.equal(w.tables.package_sources.length, 1)
})

test('an Ed25519 catalog for a province id is refused', async () => {
  const forged = catalogOf({ id: 'hcm', name: 'Sở TP.HCM', publicKey: otherKey.publicKey }, [pkg()])
  const w = world({ pages: site('http://hcm', forged, SIGN.ed(otherKey)), sourceRows: [hcmRow()] })
  const message = 'Mã «hcm» thuộc cây chứng thư; nhà phát hành ngoài gốc phải dùng mã bắt đầu bằng ngoai-.'
  await assert.rejects(w.sources.add({ url: 'http://hcm', fingerprint: fingerprintOf(otherKey.publicKey) }, 'can-bo'), { status: 400, message })
  assert.equal((await w.sources.refresh())[0].last_error, message)
})

test('an unsigned catalog is added and marked unsigned', async () => {
  const w = world({ pages: site('http://hcm', hcmCatalog(), null) })
  const row = await w.sources.add({ url: 'http://hcm' }, 'can-bo')
  assert.deepEqual([row.catalog_signed, row.catalog_signer, row.catalog_modified], [false, null, null])
  assert.equal(row.catalog.packages.length, 1)
  assert.deepEqual(w.tables.trusted_publishers, [])
})

test('the national source and this instance are never accepted unsigned', async () => {
  const cached = { publisher: { id: 'quoc-gia' }, packages: [] }
  const mine = catalogOf({ id: 'dong-nai', name: 'Sở Đồng Nai' }, [pkg({ publisher_id: 'dong-nai', file: 'x.tar.gz' })])
  const w = world({
    pages: { ...site('http://bo', natCatalog(), null), ...site('http://me', mine, null), ...site('http://bo2', hcmCatalog(), null) },
    sourceRows: [{ name: 'Bộ', url: 'http://bo', publisher_id: 'quoc-gia', catalog: cached }, { name: 'Bộ 2', url: 'http://bo2', publisher_id: 'quoc-gia' }],
  })
  const rows = await w.sources.refresh()
  assert.equal(byName(rows, 'Bộ').last_error, 'Danh mục của quoc-gia phải được ký bằng chứng thư')
  assert.deepEqual(byName(w.tables.package_sources, 'Bộ').catalog, cached)
  // A row that belongs to the national publisher refuses an unsigned catalog whatever id that catalog names.
  assert.equal(byName(rows, 'Bộ 2').last_error, 'Danh mục của quoc-gia phải được ký bằng chứng thư')
  const before = w.tables.package_sources.length
  await assert.rejects(w.sources.add({ url: 'http://bo' }, 'can-bo'), { status: 400, message: 'Danh mục của quoc-gia phải được ký bằng chứng thư' })
  await assert.rejects(w.sources.add({ url: 'http://me' }, 'can-bo'), { status: 400, message: 'Danh mục của dong-nai phải được ký bằng chứng thư' })
  await assert.rejects(w.sources.preview('http://me'), { status: 400 })
  assert.equal(w.tables.package_sources.length, before)
})

test('an older signed catalog is refused as a replay and the cache is kept', async () => {
  const held = at(-HOUR)
  const cached = { publisher: { id: 'hcm' }, packages: [] }
  const w = world({ pages: site('http://hcm', hcmCatalog(undefined, at(-2 * HOUR))), sourceRows: [hcmRow({ catalog: cached, catalog_modified: held, catalog_signed: true })] })
  const [row] = await w.sources.refresh()
  assert.equal(row.last_error, `Danh mục cũ hơn bản đã có (ký lúc ${formatDateTimeVN(held)}), có thể bị phát lại`)
  assert.deepEqual([w.tables.package_sources[0].catalog, row.catalog_modified], [cached, held])
})

test('a catalog signed at the same moment as the one held is accepted as unchanged', async () => {
  const held = at(-HOUR)
  const w = world({ pages: site('http://hcm', hcmCatalog(undefined, held)), sourceRows: [hcmRow({ catalog_modified: held, catalog_signed: true })] })
  const [row] = await w.sources.refresh()
  assert.deepEqual([row.last_error, row.catalog_modified], [null, held])
})

test('a catalog dated more than a day ahead is refused and not recorded', async () => {
  const ahead = at(25 * HOUR)
  const w = world({ pages: site('http://hcm', hcmCatalog(undefined, ahead)), sourceRows: [hcmRow({ last_ok_at: 'then' })] })
  const [row] = await w.sources.refresh()
  assert.equal(row.last_error, `Danh mục ký lúc ${formatDateTimeVN(ahead)} ở tương lai`)
  assert.deepEqual([row.catalog_modified, row.catalog_signed, row.last_ok_at, w.tables.package_sources[0].catalog], [null, false, 'then', null])
  // Within a day is a clock running ahead, not a forged date.
  const fresh = world({ pages: site('http://hcm', hcmCatalog(undefined, ahead)) })
  await assert.rejects(fresh.sources.add({ url: 'http://hcm' }, 'can-bo'), { status: 400, message: `Danh mục ký lúc ${formatDateTimeVN(ahead)} ở tương lai` })
  assert.deepEqual(nonGetCalls(fresh), [])
  const near = world({ pages: site('http://hcm', hcmCatalog(undefined, at(23 * HOUR))), sourceRows: [hcmRow()] })
  assert.equal((await near.sources.refresh())[0].last_error, null)
})

test('a source that signed before cannot fall back to unsigned', async () => {
  const held = at(-HOUR)
  const cached = { publisher: { id: 'hcm' }, packages: [] }
  const w = world({ pages: site('http://hcm', hcmCatalog(), null), sourceRows: [hcmRow({ catalog: cached, catalog_modified: held, catalog_signed: true })] })
  const [row] = await w.sources.refresh()
  assert.equal(row.last_error, 'Nguồn này từng ký danh mục, bản chưa ký bị bỏ')
  assert.deepEqual([w.tables.package_sources[0].catalog, row.catalog_modified, row.catalog_signed], [cached, held, true])
})

test('a catalog whose .sig hash does not match is refused without moving catalog_modified', async () => {
  const held = at(-2 * HOUR)
  const wrongHash = (bytes) => ({ ...SIGN.hcm(bytes), sha256: hex(Buffer.from('khác')) })
  const w = world({ pages: site('http://hcm', hcmCatalog(), wrongHash), sourceRows: [hcmRow({ catalog_modified: held, catalog_signed: true })] })
  const [row] = await w.sources.refresh()
  assert.equal(row.last_error, 'Danh mục và chữ ký không khớp')
  assert.equal(row.catalog_modified, held)
  await assert.rejects(w.sources.preview('http://hcm'), { status: 502, message: 'Danh mục và chữ ký không khớp' })
})

test('a changed catalog byte is reported as Danh mục đã bị thay đổi sau khi … ký.', async () => {
  const original = Buffer.from(JSON.stringify(hcmCatalog()))
  // Whoever changed the bytes can recompute the hash, but not the signature.
  const resigned = (bytes) => ({ ...SIGN.hcm(original), sha256: hex(bytes) })
  const tampered = JSON.stringify(hcmCatalog([pkg({ version: '9.0.0', file: '2.000815-hcm-9.0.0.tar.gz' })], JSON.parse(original)['dcterms:modified']))
  const w = world({ pages: site('http://hcm', tampered, resigned), sourceRows: [hcmRow()] })
  const [row] = await w.sources.refresh()
  assert.equal(row.last_error, 'Danh mục đã bị thay đổi sau khi Sở Tư pháp TP.HCM ký.')
  const outside = world({ pages: site('http://out', outsideCatalog(), (bytes) => ({ sha256: hex(bytes), signature: outsideKey.sign(Buffer.from('khác')) })) })
  await assert.rejects(outside.sources.preview('http://out'), { status: 400, message: `Danh mục đã bị thay đổi sau khi «${OUT}» ký.` })
})

test('trustPublisher pins a ngoai- key once and refuses a second key', async () => {
  const w = world()
  const fingerprint = fingerprintOf(outsideKey.publicKey)
  const asked = { id: OUT, name: 'Trường X', publicKey: outsideKey.publicKey, fingerprint }
  await assert.rejects(w.sources.trustPublisher({ ...asked, fingerprint: fingerprintOf(otherKey.publicKey) }, 'can-bo'), { status: 400 })
  await assert.rejects(w.sources.trustPublisher({ ...asked, publicKey: 'YWJj' }, 'can-bo'), { status: 400 })
  assert.deepEqual(nonGetCalls(w), [])
  assert.deepEqual(await w.sources.trustPublisher(asked, 'can-bo'), { id: OUT, name: 'Trường X', fingerprint })
  await w.sources.trustPublisher(asked, 'khac')
  assert.deepEqual(w.tables.trusted_publishers.map((t) => [t.id, t.public_key, t.fingerprint, t.added_by]), [[OUT, outsideKey.publicKey, fingerprint, 'can-bo']])
  await assert.rejects(
    w.sources.trustPublisher({ ...asked, publicKey: otherKey.publicKey, fingerprint: fingerprintOf(otherKey.publicKey) }, 'can-bo'),
    { status: 409, message: `Nhà phát hành "${OUT}" đã được tin cậy với một khoá khác. Không thể thay khoá` },
  )
})

test('trustPublisher trims the name and refuses an empty or overlong one', async () => {
  const w = world()
  const asked = { id: OUT, publicKey: outsideKey.publicKey, fingerprint: fingerprintOf(outsideKey.publicKey) }
  for (const name of ['   ', 'x'.repeat(201), 5]) await assert.rejects(w.sources.trustPublisher({ ...asked, name }, 'can-bo'), { status: 400 })
  assert.equal((await w.sources.trustPublisher({ ...asked, name: '  Trường X  ' }, 'can-bo')).name, 'Trường X')
  assert.equal(w.tables.trusted_publishers[0].name, 'Trường X')
})

test('trustPublisher refuses a province id', async () => {
  const w = world()
  for (const id of ['hcm', 'quoc-gia', 'dong-nai']) {
    await assert.rejects(
      w.sources.trustPublisher({ id, name: 'X', publicKey: outsideKey.publicKey, fingerprint: fingerprintOf(outsideKey.publicKey) }, 'can-bo'),
      { status: 400, message: `Mã «${id}» thuộc cây chứng thư; nhà phát hành ngoài gốc phải dùng mã bắt đầu bằng ngoai-.` },
    )
  }
  await assert.rejects(w.sources.trustPublisher({ id: '../x' }, 'can-bo'), { status: 400 })
  assert.deepEqual(nonGetCalls(w), [])
})

test('sources list marks a catalog older than 7 days as stale', async () => {
  const w = world({
    sourceRows: [hcmRow({ name: 'Cũ', catalog_modified: at(-8 * 24 * HOUR) }), hcmRow({ name: 'Mới', catalog_modified: at(-6 * 24 * HOUR) }), hcmRow({ name: 'Chưa ký' })],
  })
  const rows = await w.sources.list()
  assert.deepEqual(rows.map((r) => [r.name, r.stale]), [['Cũ', true], ['Mới', false], ['Chưa ký', false]])
})

test('a failed source insert removes the pin that add just wrote, and keeps one that was there before', async () => {
  const error = new Error('gateway down')
  const fresh = world({ pages: site('http://out', outsideCatalog(), SIGN.ed(outsideKey)) })
  fresh.faults.insert = { table: 'package_sources', error }
  await assert.rejects(fresh.sources.add({ url: 'http://out', fingerprint: fingerprintOf(outsideKey.publicKey) }, 'can-bo'), error)
  assert.deepEqual([fresh.tables.trusted_publishers, fresh.tables.package_sources], [[], []])
  const pinned = world({ trusted: trustedRows, pages: site('http://out', outsideCatalog(), SIGN.ed(outsideKey)) })
  pinned.faults.insert = { table: 'package_sources', error }
  await assert.rejects(pinned.sources.add({ url: 'http://out', fingerprint: fingerprintOf(outsideKey.publicKey) }, 'can-bo'), error)
  assert.deepEqual(pinned.tables.trusted_publishers.map((t) => t.id), [OUT])
  assert.equal(nonGetCalls(pinned).some((c) => c.method === 'DELETE'), false)
})

test('disabling a source keeps its publisher key', async () => {
  const w = world({ trusted: trustedRows, sourceRows: [{ name: 'Ngoài', url: 'http://out', publisher_id: OUT }] })
  await w.sources.setEnabled(1, false)
  assert.equal(w.tables.package_sources[0].enabled, false)
  assert.equal(w.tables.trusted_publishers.length, 1)
  await assert.rejects(w.sources.setEnabled(99, true), { status: 404 })
  await assert.rejects(w.sources.setEnabled('x', true), { status: 400 })
  await assert.rejects(w.sources.setEnabled(1, 'yes'), { status: 400 })
})

test('locate returns download urls of enabled sources only', async () => {
  const catalog = { publisher: {}, packages: [{ ref: REF, version: '1.0.0', layer: 'tinh', file: '2.000815-hcm-1.0.0.tar.gz' }] }
  const w = world({
    trusted: trustedRows,
    sourceRows: [
      { name: 'A', url: 'http://a/', publisher_id: 'hcm', catalog },
      { name: 'B', url: 'http://b', publisher_id: 'hcm', catalog, enabled: false },
      { name: 'C', url: 'http://c', publisher_id: 'hcm', catalog: null },
    ],
  })
  assert.deepEqual(await w.sources.locate(REF), ['http://a/packages/2.000815-hcm-1.0.0.tar.gz'])
  assert.deepEqual(await w.sources.locate(NAT_REF), [])
  assert.deepEqual(await w.sources.copies(), [{ ...catalog.packages[0], url: 'http://a/packages/2.000815-hcm-1.0.0.tar.gz' }])
})

test('locate skips a cached catalog whose packages is not a list', async () => {
  const good = { publisher: {}, packages: [{ ref: REF, version: '1.0.0', layer: 'tinh', file: '2.000815-hcm-1.0.0.tar.gz' }] }
  const w = world({
    trusted: trustedRows,
    sourceRows: [
      { name: 'O', url: 'http://o', publisher_id: 'hcm', catalog: { publisher: {}, packages: { ref: REF } } },
      { name: 'S', url: 'http://s', publisher_id: 'hcm', catalog: { publisher: {}, packages: 'gói' } },
      { name: 'A', url: 'http://a', publisher_id: 'hcm', catalog: good },
    ],
  })
  assert.deepEqual(await w.sources.locate(REF), ['http://a/packages/2.000815-hcm-1.0.0.tar.gz'])
})

test('download returns the bytes and refuses what is too large', async () => {
  const bytes = Buffer.from('gói')
  const w = world({
    pages: {
      'http://a/packages/x.tar.gz': new Response(bytes),
      'http://a/packages/big.tar.gz': new Response(new Uint8Array(LIMITS.archive + 1)),
      'http://a/packages/gone.tar.gz': new Response('', { status: 404 }),
    },
  })
  assert.deepEqual(await w.sources.download('http://a/packages/x.tar.gz'), bytes)
  await assert.rejects(w.sources.download('http://a/packages/big.tar.gz'), { status: 502 })
  await assert.rejects(w.sources.download('http://a/packages/gone.tar.gz'), { status: 502 })
  await assert.rejects(w.sources.download('http://dead/x'), { status: 502, message: 'Không kết nối được' })
  assert.ok(w.signals.every((s) => s.init.redirect === 'error'))
})

test('a download waits 5 seconds to connect but 30 seconds in total', async () => {
  mock.timers.enable({ apis: ['setTimeout'] })
  try {
    const trickle = (init) => Promise.resolve(new Response(new ReadableStream({
      start(controller) {
        init.signal.addEventListener('abort', () => controller.error(init.signal.reason))
      },
    })))
    const w = world({ pages: { 'http://a/packages/slow.tar.gz': trickle } })
    const settled = assert.rejects(w.sources.download('http://a/packages/slow.tar.gz'), { status: 502, message: 'Không kết nối được' })
    await tick()
    mock.timers.tick(5000)
    assert.equal(w.signals[0].init.signal.aborted, false)
    mock.timers.tick(25000)
    await settled
  } finally {
    mock.timers.reset()
  }
})
