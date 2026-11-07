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
import { catalogLd } from './ld.js'
import { fingerprintOf, keyFromSeed, LIMITS } from './package.js'
import { createSources } from './sources.js'

const hcmKey = keyFromSeed(Buffer.alloc(32, 1).toString('base64'))
const natKey = keyFromSeed(Buffer.alloc(32, 2).toString('base64'))
const otherKey = keyFromSeed(Buffer.alloc(32, 3).toString('base64'))
const REF = '2.000815/hcm@1.0.0'
const NAT_REF = '2.000815/quoc-gia@1.0.0'

const pkg = (over = {}) => ({
  code: '2.000815', name: 'Chứng thực', version: '1.0.0', publisher_id: 'hcm', layer: 'tinh', effective_from: '2026-01-01',
  reviewed: false, based_on: { quoc_gia: NAT_REF, tinh: null }, legislation: [], sha256: 'ab', file: '2.000815-hcm-1.0.0.tar.gz', ...over,
})
const catalogOf = (key, id, name, packages = [pkg()]) => catalogLd({ publisher: { id, name, publicKey: key.publicKey }, packages })
const hcmCatalog = (packages) => catalogOf(hcmKey, 'hcm', 'TP.HCM', packages)
const natCatalog = () => catalogOf(natKey, 'quoc-gia', 'Bộ', [pkg({ publisher_id: 'quoc-gia', layer: 'quoc-gia', file: '2.000815-quoc-gia-1.0.0.tar.gz' })])
// A body can be read once, so a page is a function that answers each request with a fresh response.
const json = (body) => () => new Response(typeof body === 'string' ? body : JSON.stringify(body))
const catalogUrl = (base) => `${base}/packages/catalog.jsonld`
// The catalogs here are other instances', so this one is Đồng Nai unless a test says otherwise.
process.env.INSTANCE_ID = 'dong-nai'

// In-memory stand-in for the gateway: reads filter on `col=eq.value`, POST inserts, PATCH merges.
function world({ pages = {}, trusted = [], sourceRows = [] } = {}) {
  const calls = []
  const faults = { insert: null }
  const blank = { enabled: true, catalog: null, last_ok_at: null, last_error: null }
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
  const sources = createSources({ gw, bffToken: async () => 'svc', fetch })
  return { sources, tables, calls, signals, faults }
}

const trustedRows = [
  { id: 'hcm', public_key: hcmKey.publicKey }, { id: 'quoc-gia', public_key: natKey.publicKey },
]
const byName = (rows, name) => rows.find((r) => r.name === name)
const tick = () => new Promise((resolve) => setImmediate(resolve))

test('one dead source does not stop the others', async () => {
  const w = world({
    trusted: trustedRows,
    pages: { [catalogUrl('http://hcm')]: json(hcmCatalog()) },
    sourceRows: [{ name: 'Bộ', url: 'http://bo', publisher_id: 'quoc-gia' }, { name: 'HCM', url: 'http://hcm', publisher_id: 'hcm' }],
  })
  const rows = await w.sources.refresh()
  assert.equal(byName(rows, 'Bộ').last_error, 'Không kết nối được')
  assert.ok(byName(rows, 'HCM').catalog)
  assert.equal(byName(rows, 'HCM').last_error, null)
  assert.ok(byName(rows, 'HCM').last_ok_at)
})

test('the source list leaves the cached catalogs out; only catalogs() reads them', async () => {
  const good = { publisher: { id: 'hcm' }, packages: [] }
  const w = world({ trusted: trustedRows, sourceRows: [{ name: 'HCM', url: 'http://hcm', publisher_id: 'hcm', catalog: good }] })
  const lastRead = () => w.calls.filter((c) => c.method === 'GET' && c.path.startsWith('/data/package_sources')).at(-1).path
  const columns = (path) => new URLSearchParams(path.split('?')[1]).get('select').split(',')
  await w.sources.list()
  assert.deepEqual(columns(lastRead()), ['id', 'name', 'url', 'publisher_id', 'enabled', 'last_ok_at', 'last_error'])
  await w.sources.refresh()
  assert.equal(columns(lastRead()).includes('catalog'), false)
  const [row] = await w.sources.catalogs()
  assert.ok(columns(lastRead()).includes('catalog'))
  assert.deepEqual(row.catalog, good)
})

test('refresh keeps the last good catalog when a source fails', async () => {
  const good = { publisher: { id: 'hcm' }, packages: [] }
  const w = world({ trusted: trustedRows, sourceRows: [{ name: 'HCM', url: 'http://hcm', publisher_id: 'hcm', catalog: good, last_ok_at: 'then' }] })
  const [row] = await w.sources.refresh()
  assert.equal(row.last_error, 'Không kết nối được')
  assert.deepEqual(row.catalog, good)
  assert.equal(row.last_ok_at, 'then')
})

test('refresh reads enabled sources only and strips trailing slashes', async () => {
  const w = world({
    trusted: trustedRows,
    pages: { [catalogUrl('http://hcm')]: json(hcmCatalog()) },
    sourceRows: [{ name: 'HCM', url: 'http://hcm//', publisher_id: 'hcm' }, { name: 'Bộ', url: 'http://bo', publisher_id: 'quoc-gia', enabled: false }],
  })
  const rows = await w.sources.refresh()
  assert.deepEqual(w.signals.map((s) => s.url), [catalogUrl('http://hcm')])
  assert.equal(rows.length, 2)
})

test('a slow source gives up after 5 seconds', async () => {
  mock.timers.enable({ apis: ['setTimeout'] })
  try {
    const hang = (init) => new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(init.signal.reason)))
    const w = world({ trusted: trustedRows, pages: { [catalogUrl('http://hcm')]: hang }, sourceRows: [{ name: 'HCM', url: 'http://hcm', publisher_id: 'hcm' }] })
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
  ['no public key', { ...hcmCatalog(), 'x:publicKey': undefined }],
  ['a public key of the wrong length', { ...hcmCatalog(), 'x:publicKey': 'YWJj' }],
]) {
  test(`a catalog with ${name} is an error on that source only`, async () => {
    const w = world({
      trusted: trustedRows,
      pages: { [catalogUrl('http://bad')]: json(body), [catalogUrl('http://hcm')]: json(hcmCatalog()) },
      sourceRows: [{ name: 'Xấu', url: 'http://bad', publisher_id: 'hcm' }, { name: 'HCM', url: 'http://hcm', publisher_id: 'hcm' }],
    })
    const rows = await w.sources.refresh()
    assert.equal(byName(rows, 'Xấu').last_error, 'Danh mục không hợp lệ')
    assert.equal(byName(rows, 'Xấu').catalog, null)
    assert.equal(byName(rows, 'HCM').last_error, null)
  })
}

test('parseCatalog reads the compact keys', () => {
  const parsed = world().sources.parseCatalog(hcmCatalog())
  assert.deepEqual(parsed.publisher, { id: 'hcm', name: 'TP.HCM', publicKey: hcmKey.publicKey })
  assert.deepEqual(parsed.packages, [{
    ref: REF, version: '1.0.0', layer: 'tinh', file: '2.000815-hcm-1.0.0.tar.gz', name: 'Chứng thực', effectiveFrom: '2026-01-01', reviewed: false, legislation: [],
  }])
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
  const w = world({ trusted: trustedRows, pages: { [catalogUrl('http://hcm')]: huge }, sourceRows: [{ name: 'HCM', url: 'http://hcm', publisher_id: 'hcm' }] })
  const [row] = await w.sources.refresh()
  assert.equal(row.last_error, 'Danh mục không hợp lệ')
  assert.ok(pulled <= 12, `read ${pulled} MB before stopping`)
})

test('a changed key is refused and the cached catalog stays', async () => {
  const good = { publisher: { id: 'hcm' }, packages: [] }
  const w = world({
    trusted: trustedRows,
    pages: { [catalogUrl('http://hcm')]: json(catalogOf(otherKey, 'hcm', 'TP.HCM')) },
    sourceRows: [{ name: 'HCM', url: 'http://hcm', publisher_id: 'hcm', catalog: good }],
  })
  const [row] = await w.sources.refresh()
  assert.equal(row.last_error, 'Khoá công khai đã đổi')
  assert.deepEqual(row.catalog, good)
})

test('a catalog naming another publisher is refused like a changed key', async () => {
  const w = world({
    trusted: trustedRows,
    pages: { [catalogUrl('http://hcm')]: json(natCatalog()) },
    sourceRows: [{ name: 'HCM', url: 'http://hcm', publisher_id: 'hcm' }],
  })
  const [row] = await w.sources.refresh()
  assert.equal(row.last_error, 'Khoá công khai đã đổi')
})

test('redirects are refused and only http(s) urls are accepted', async () => {
  const w = world({ pages: { [catalogUrl('http://hcm')]: json(hcmCatalog()) } })
  await w.sources.preview('http://hcm')
  assert.equal(w.signals[0].init.redirect, 'error')
  for (const url of ['file:///etc/passwd', 'ftp://hcm', 'không phải địa chỉ']) {
    await assert.rejects(w.sources.preview(url), { status: 400 })
    await assert.rejects(w.sources.download(url), { status: 400 })
  }
  assert.equal(w.signals.length, 1)
})

test('preview shows the publisher, the fingerprint and the package count', async () => {
  const w = world({ pages: { [catalogUrl('http://hcm')]: json(hcmCatalog()) } })
  assert.deepEqual(await w.sources.preview('http://hcm/'), {
    publisher: { id: 'hcm', name: 'TP.HCM' }, fingerprint: fingerprintOf(hcmKey.publicKey), packages: 1,
  })
  await assert.rejects(world().sources.preview('http://dead'), { status: 502, message: 'Không kết nối được' })
})

test('add pins the key only when the fingerprint matches', async () => {
  const w = world({ pages: { [catalogUrl('http://hcm')]: json(hcmCatalog()) } })
  await assert.rejects(w.sources.add({ url: 'http://hcm', fingerprint: fingerprintOf(otherKey.publicKey) }, 'can-bo'), { status: 400 })
  assert.deepEqual(w.calls.filter((c) => c.method !== 'GET'), [])
  const row = await w.sources.add({ url: 'http://hcm///', fingerprint: fingerprintOf(hcmKey.publicKey) }, 'can-bo')
  assert.equal(row.url, 'http://hcm')
  assert.equal(row.publisher_id, 'hcm')
  assert.deepEqual(
    w.tables.trusted_publishers.map((t) => [t.id, t.public_key, t.fingerprint, t.added_by]),
    [['hcm', hcmKey.publicKey, fingerprintOf(hcmKey.publicKey), 'can-bo']],
  )
  assert.equal(w.tables.package_sources.length, 1)
  assert.equal(w.tables.package_sources[0].catalog.packages.length, 1)
})

test('add keeps an existing pin when the key is the same', async () => {
  const w = world({ trusted: trustedRows, pages: { [catalogUrl('http://hcm')]: json(hcmCatalog()) } })
  await w.sources.add({ url: 'http://hcm', fingerprint: fingerprintOf(hcmKey.publicKey) }, 'can-bo')
  assert.equal(w.tables.trusted_publishers.length, 2)
  assert.equal(w.tables.package_sources.length, 1)
})

test('add refuses a publisher already trusted with another key, and a duplicate url', async () => {
  const w = world({
    trusted: [{ id: 'hcm', public_key: otherKey.publicKey }, { id: 'quoc-gia', public_key: natKey.publicKey }],
    pages: { [catalogUrl('http://hcm')]: json(hcmCatalog()), [catalogUrl('http://bo')]: json(natCatalog()) },
  })
  await assert.rejects(w.sources.add({ url: 'http://hcm', fingerprint: fingerprintOf(hcmKey.publicKey) }, 'a'), { status: 409 })
  assert.equal(w.tables.package_sources.length, 0)
  await w.sources.add({ url: 'http://bo', fingerprint: fingerprintOf(natKey.publicKey) }, 'a')
  await assert.rejects(w.sources.add({ url: 'http://bo/', fingerprint: fingerprintOf(natKey.publicKey) }, 'a'), { status: 409 })
  assert.equal(w.tables.package_sources.length, 1)
})

const asInstance = (t, id, key) => {
  const env = { ...process.env }
  t.after(() => { process.env = env })
  process.env = { ...env, INSTANCE_ID: id, PACKAGE_SIGNING_SEED: Buffer.alloc(32, key).toString('base64') }
}
const nonGetCalls = (w) => w.calls.filter((c) => c.method !== 'GET')

test('add refuses a national source while NATIONAL_PUBLIC_KEY pins no national key, and still adds a province', async () => {
  const w = world({ pages: { [catalogUrl('http://bo')]: json(natCatalog()), [catalogUrl('http://hcm')]: json(hcmCatalog()) } })
  await assert.rejects(
    w.sources.add({ url: 'http://bo', fingerprint: fingerprintOf(natKey.publicKey) }, 'can-bo'),
    { status: 400, message: 'Nguồn quốc gia chỉ được ghim qua NATIONAL_PUBLIC_KEY' },
  )
  assert.deepEqual(nonGetCalls(w), [])
  await w.sources.add({ url: 'http://hcm', fingerprint: fingerprintOf(hcmKey.publicKey) }, 'can-bo')
  assert.deepEqual([w.tables.trusted_publishers.map((t) => t.id), w.tables.package_sources.map((s) => s.publisher_id)], [['hcm'], ['hcm']])
})

test('add refuses a catalog that claims this instance under another key', async (t) => {
  asInstance(t, 'hcm', 1)
  const forged = catalogOf(otherKey, 'hcm', 'TP.HCM giả')
  const w = world({ pages: { [catalogUrl('http://gia')]: json(forged), [catalogUrl('http://hcm')]: json(hcmCatalog()) } })
  await assert.rejects(w.sources.add({ url: 'http://gia', fingerprint: fingerprintOf(otherKey.publicKey) }, 'can-bo'), { status: 400 })
  assert.deepEqual(nonGetCalls(w), [])
  const row = await w.sources.add({ url: 'http://hcm', fingerprint: fingerprintOf(hcmKey.publicKey) }, 'can-bo')
  assert.equal(row.publisher_id, 'hcm')
})

test('a failed source insert removes the pin that add just wrote, and keeps one that was there before', async () => {
  const error = new Error('gateway down')
  const fresh = world({ pages: { [catalogUrl('http://hcm')]: json(hcmCatalog()) } })
  fresh.faults.insert = { table: 'package_sources', error }
  await assert.rejects(fresh.sources.add({ url: 'http://hcm', fingerprint: fingerprintOf(hcmKey.publicKey) }, 'can-bo'), error)
  assert.deepEqual([fresh.tables.trusted_publishers, fresh.tables.package_sources], [[], []])
  const pinned = world({ trusted: trustedRows, pages: { [catalogUrl('http://hcm')]: json(hcmCatalog()) } })
  pinned.faults.insert = { table: 'package_sources', error }
  await assert.rejects(pinned.sources.add({ url: 'http://hcm', fingerprint: fingerprintOf(hcmKey.publicKey) }, 'can-bo'), error)
  assert.deepEqual(pinned.tables.trusted_publishers.map((t) => t.id), ['hcm', 'quoc-gia'])
  assert.equal(nonGetCalls(pinned).some((c) => c.method === 'DELETE'), false)
})

test('disabling a source keeps its publisher key', async () => {
  const w = world({ trusted: trustedRows, sourceRows: [{ name: 'HCM', url: 'http://hcm', publisher_id: 'hcm' }] })
  await w.sources.setEnabled(1, false)
  assert.equal(w.tables.package_sources[0].enabled, false)
  assert.equal(w.tables.trusted_publishers.length, 2)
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
