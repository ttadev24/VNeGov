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
import { buildApp } from '../index.js'
import { HttpError } from '../forms.js'
import { STEPS } from '../packageStore.js'
import { createHash, sign } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { verifyChainSigned } from '../trust.js'
import { createSources } from '../sources.js'
import { fingerprintOf, keyFromSeed } from '../package.js'

const REF = '2.000815/hcm@1.0.0'
const NATIONAL_REF = '2.000815/quoc-gia@1.0.0'
const GZ = { 'content-type': 'application/gzip' }
const packageRow = (publisher, over) => ({
  code: '2.000815', publisher_id: publisher, version: '1.0.0', layer: publisher === 'quoc-gia' ? 'quoc-gia' : 'tinh', name: 'Chứng thực bản sao',
  effective_from: '2026-01-01', reviewed: false, based_on: { quoc_gia: null, tinh: null }, legislation: [], sha256: 'ab',
  file: `2.000815-${publisher}-1.0.0.tar.gz`, storage_key: `packages/2.000815-${publisher}-1.0.0.tar.gz`, ...over,
})
const ndjson = (body) => body.trim().split('\n').map((l) => JSON.parse(l))
const pause = (ms) => new Promise((resolve) => { setTimeout(resolve, ms) })

/** Rows by table; reads filter on `col=eq.value`, which is all the routes use. */
function fakeGateway(tables) {
  const calls = []
  const gw = async (_token, path, opts = {}) => {
    const method = opts.method ?? 'GET'
    calls.push(`${method} ${path}`)
    const [, table, query] = /^\/data\/(\w+)\??(.*)$/.exec(path)
    const filters = query.split('&').map((q) => q.split('=eq.')).filter((f) => f.length === 2).map(([k, v]) => [k, decodeURIComponent(v)])
    const hits = (tables[table] ?? []).filter((row) => filters.every(([k, v]) => String(row[k]) === v))
    if (method === 'PATCH') {
      hits.forEach((r) => Object.assign(r, opts.body))
      return opts.prefer ? hits : null
    }
    return hits
  }
  return { gw, calls }
}

async function setup(t, { roles = ['designer'], tables = {}, store, getFile, pki } = {}) {
  const fake = fakeGateway({ packages: [], package_sources: [], trusted_publishers: [], installations: [], law_articles: [], services: [], ...tables })
  const app = await buildApp({
    logger: false,
    verifyUser: async (header) => { if (!header) throw new HttpError(401, 'Chưa đăng nhập'); return { username: 'quantri', roles, token: 'user' } },
    bffToken: async () => 'service',
    gw: fake.gw,
    getFile,
    store,
    pki,
  })
  t.after(() => app.close())
  const call = (method, url, payload, headers = {}) => app.inject({ method, url, headers: { authorization: 'Bearer x', ...headers }, payload })
  return { app, call, ...fake }
}

// A store whose install runs `work(request, actor, opts)` so the route's streaming is tested without the real pipeline.
const installStore = (work) => ({ install: work, pull: async (ref) => ({ ref }), available: async () => [], installed: async () => ({}) })
const walk = (onStep) => STEPS.forEach((step) => { onStep({ step, status: 'running' }); onStep({ step, status: 'done' }) })

test('catalog and package files are public, the API is not', async (t) => {
  const { app } = await setup(t)
  assert.equal((await app.inject({ method: 'GET', url: '/packages/catalog.jsonld' })).statusCode, 200)
  assert.equal((await app.inject({ method: 'GET', url: '/api/packages' })).statusCode, 401)
})

const fx = (name) => readFileSync(new URL(`../fixtures/pki/${name}.pem`, import.meta.url), 'utf8')
const hcmKey = fx('nha-phat-hanh-hcm.key')
function fakeSigner() {
  const signer = { calls: 0, chainPem: fx('nha-phat-hanh-hcm') + fx('tinh-hcm'), sign: async (bytes) => { signer.calls++; return sign('sha256', bytes, hcmKey).toString('base64') } }
  return signer
}
const withSigner = (signer) => ({ pki: () => (signer ? { signer } : null) })
const CHAIN = 'PEM-OF-PACKAGE'
const catalogTables = () => ({
  packages: [packageRow('hcm', { manifest_sha256: 'sha256:m1', chain: CHAIN, fetched_at: '2026-11-01T00:00:00Z' }), packageRow('quoc-gia', { manifest_sha256: 'sha256:m2', chain: null, fetched_at: '2026-11-02T03:04:05Z' }),
    packageRow('ngoai-abc', { manifest_sha256: 'sha256:m3', chain: null, fetched_at: '2026-10-01T00:00:00Z' })],
  trusted_publishers: [{ id: 'ngoai-abc', name: 'Ngoài', public_key: 'a2V5' }],
})

test('the catalog lists every held package as this instance, carries no key of its own and the newest fetch time', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-11-02T05:00:00Z') })
  const { app } = await setup(t, { tables: catalogTables() })
  const res = await app.inject({ method: 'GET', url: '/packages/catalog.jsonld' })
  assert.match(res.headers['content-type'], /^application\/ld\+json/)
  const c = res.json()
  assert.equal(c['x:publicKey'], undefined)
  assert.equal(c['dcterms:modified'], '2026-11-02T03:04:05.000Z')
  assert.deepEqual(c['dcat:dataset'].map((d) => d['x:ref']), [REF, NATIONAL_REF, '2.000815/ngoai-abc@1.0.0'])
})

test('datasets carry x:manifestSha256 and x:chain; ngoai- datasets carry their key', async (t) => {
  const { app } = await setup(t, { tables: catalogTables() })
  const [hcm, bo, outside] = (await app.inject({ method: 'GET', url: '/packages/catalog.jsonld' })).json()['dcat:dataset']
  assert.deepEqual([hcm['x:manifestSha256'], hcm['x:chain'], hcm['x:publicKey']], ['sha256:m1', CHAIN, undefined])
  assert.deepEqual([bo['x:manifestSha256'], 'x:chain' in bo], ['sha256:m2', false])
  assert.deepEqual([outside['x:publicKey'], outside['x:publisherName']], ['a2V5', 'Ngoài'])
})

test('an empty catalog is modified at the start of the current Vietnam day', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-11-07T20:00:00Z') })
  const { app } = await setup(t)
  assert.equal((await app.inject({ method: 'GET', url: '/packages/catalog.jsonld' })).json()['dcterms:modified'], '2026-11-07T17:00:00.000Z')
})

test('a quiet catalog moves its modified date to each new Vietnam day, and keeps its bytes within a day', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-11-20T01:00:00Z') })
  const { app } = await setup(t, { tables: catalogTables() })
  const modified = async () => (await app.inject({ method: 'GET', url: '/packages/catalog.jsonld' })).json()['dcterms:modified']
  assert.equal(await modified(), '2026-11-19T17:00:00.000Z')
  t.mock.timers.setTime(Date.parse('2026-11-20T16:59:59Z'))
  assert.equal(await modified(), '2026-11-19T17:00:00.000Z')
  t.mock.timers.setTime(Date.parse('2026-11-20T17:00:00Z'))
  assert.equal(await modified(), '2026-11-20T17:00:00.000Z')
})

test('catalog bytes are stable between two requests with no new package', async (t) => {
  const { app } = await setup(t, { tables: catalogTables() })
  const [a, b] = [await app.inject({ method: 'GET', url: '/packages/catalog.jsonld' }), await app.inject({ method: 'GET', url: '/packages/catalog.jsonld' })]
  assert.equal(a.body, b.body)
})

test('catalog.jsonld.sig hashes the exact catalog bytes and verifies with the chain', async (t) => {
  const { app } = await setup(t, { tables: catalogTables(), ...withSigner(fakeSigner()) })
  const catalog = await app.inject({ method: 'GET', url: '/packages/catalog.jsonld' })
  const sig = (await app.inject({ method: 'GET', url: '/packages/catalog.jsonld.sig' })).json()
  const bytes = catalog.rawPayload
  assert.equal(sig.sha256, createHash('sha256').update(bytes).digest('hex'))
  const verified = verifyChainSigned({ bytes, signature: sig.signature, chainPem: sig.chain, publisherId: 'hcm', rootPems: [fx('goc')], what: 'Danh mục' })
  assert.equal(verified.path, 'chung-thu')
})

test('the catalog this route serves reads and verifies through sources', async (t) => {
  const outside = keyFromSeed(Buffer.alloc(32, 9).toString('base64'))
  const tables = { ...catalogTables(), trusted_publishers: [{ id: 'ngoai-abc', name: 'Ngoài', public_key: outside.publicKey }] }
  const { app } = await setup(t, { tables, pki: () => ({ signer: fakeSigner() }) })
  const fetch = async (url) => {
    const res = await app.inject({ method: 'GET', url: new URL(url).pathname })
    return new Response(res.rawPayload, { status: res.statusCode })
  }
  const sources = createSources({ gw: async () => [], bffToken: async () => 'svc', fetch, pki: () => ({ rootPems: [fx('goc')] }) })
  const seen = await sources.preview('http://hcm.test')
  assert.deepEqual([seen.publisher.id, seen.path, seen.signer.cn, seen.packages], ['hcm', 'chung-thu', 'Sở Tư pháp TP.HCM', 3])
  const parsed = sources.parseCatalog((await app.inject({ method: 'GET', url: '/packages/catalog.jsonld' })).json())
  assert.deepEqual(parsed.packages.map((p) => [p.manifestSha256, p.chain, p.publicKey, p.publisherName]), [
    ['sha256:m1', CHAIN, null, null], ['sha256:m2', null, null, null], ['sha256:m3', null, outside.publicKey, 'Ngoài'],
  ])
})

test('trusting an outside publisher goes through the designer route', async (t) => {
  const outside = keyFromSeed(Buffer.alloc(32, 9).toString('base64'))
  const tables = { trusted_publishers: [] }
  const { call, calls } = await setup(t, { tables })
  const body = { id: 'ngoai-abc', name: 'Ngoài', publicKey: outside.publicKey, fingerprint: fingerprintOf(outside.publicKey) }
  assert.equal((await call('POST', '/api/publishers/trust', { ...body, id: 'hcm' })).statusCode, 400)
  const res = await call('POST', '/api/publishers/trust', body)
  assert.deepEqual([res.statusCode, res.json()], [200, { id: 'ngoai-abc', name: 'Ngoài', fingerprint: body.fingerprint }])
  assert.deepEqual(calls.filter((c) => c.startsWith('POST')), ['POST /data/trusted_publishers'])
})

test('the signature is computed once per catalog content', async (t) => {
  const signer = fakeSigner()
  const { app } = await setup(t, { tables: catalogTables(), ...withSigner(signer) })
  await app.inject({ method: 'GET', url: '/packages/catalog.jsonld.sig' })
  await app.inject({ method: 'GET', url: '/packages/catalog.jsonld.sig' })
  assert.equal(signer.calls, 1)
})

test('a renewed signer signs the same catalog again', async (t) => {
  let signer = fakeSigner()
  const { app } = await setup(t, { tables: catalogTables(), pki: () => ({ signer }) })
  await app.inject({ method: 'GET', url: '/packages/catalog.jsonld.sig' })
  signer = Object.assign(fakeSigner(), { chainPem: fx('nha-phat-hanh-hcm') })
  await app.inject({ method: 'GET', url: '/packages/catalog.jsonld.sig' })
  assert.equal(signer.calls, 1, 'a signature of the old key never goes out with the new chain')
})

test('catalog.jsonld.sig answers 503 while the signer is not ready, the catalog still answers', async (t) => {
  const { app } = await setup(t, { tables: catalogTables(), ...withSigner(null) })
  assert.equal((await app.inject({ method: 'GET', url: '/packages/catalog.jsonld.sig' })).statusCode, 503)
  assert.equal((await app.inject({ method: 'GET', url: '/packages/catalog.jsonld' })).statusCode, 200)
})

test('a citizen gets 403 on every package API', async (t) => {
  const { call, calls } = await setup(t, { roles: ['citizen'] })
  const apis = [
    ['GET', '/api/packages'], ['GET', '/api/packages/installed'], ['POST', '/api/packages/install'], ['POST', '/api/packages/upload'],
    ['POST', '/api/packages/pull'], ['GET', '/api/packages/updates'], ['GET', '/api/packages/preview'], ['GET', '/api/packages/compare'], ['GET', '/api/packages/versions'], ['POST', '/api/packages/upgrade'],
    ['POST', '/api/packages/rollback'], ['POST', '/api/packages/remove'], ['POST', '/api/packages/unschedule'],
    ['GET', '/api/sources'], ['POST', '/api/sources'], ['POST', '/api/sources/preview'],
    ['POST', '/api/sources/refresh'], ['PATCH', '/api/sources/1'], ['POST', '/api/publishers/trust'],
  ]
  for (const [method, url] of apis) assert.equal((await call(method, url, method === 'GET' ? undefined : {})).statusCode, 403, `${method} ${url}`)
  assert.deepEqual(calls, [])
})

test('a known file is served as gzip; an unknown name answers 404 and never reaches storage', async (t) => {
  const reads = []
  const { app } = await setup(t, {
    tables: { packages: [packageRow('hcm')] },
    getFile: async (key) => { reads.push(key); return new Response(Buffer.from('gz-bytes'), { headers: { 'content-length': '8' } }) },
  })
  const ok = await app.inject({ method: 'GET', url: '/packages/2.000815-hcm-1.0.0.tar.gz' })
  assert.equal(ok.statusCode, 200)
  assert.equal(ok.headers['content-type'], 'application/gzip')
  assert.equal(ok.headers['content-length'], '8')
  assert.equal(ok.body, 'gz-bytes')
  assert.deepEqual(reads, ['packages/2.000815-hcm-1.0.0.tar.gz'])
  reads.length = 0
  for (const name of ['nope.tar.gz', '..%2F..%2Fetc%2Fpasswd', '%2e%2e%2fsecret', 'a%26select%3D*', 'packages%2F2.000815-hcm-1.0.0.tar.gz']) {
    assert.equal((await app.inject({ method: 'GET', url: `/packages/${name}` })).statusCode, 404, name)
  }
  assert.deepEqual(reads, [])
})

test('public package routes are limited to 60 a minute', async (t) => {
  const { app } = await setup(t)
  const codes = []
  for (let i = 0; i < 61; i++) codes.push((await app.inject({ method: 'GET', url: '/packages/catalog.jsonld' })).statusCode)
  assert.deepEqual([codes[59], codes[60]], [200, 429])
})

test('install streams one line per step and ends with done; a client kind is never forwarded', async (t) => {
  const seen = []
  const { call } = await setup(t, {
    store: installStore(async (request, actor, opts) => {
      seen.push({ request, actor, keys: Object.keys(opts).sort(), overwrite: opts.overwrite })
      walk(opts.onStep)
      return { ref: request.ref, code: '2.000815', processKey: 'svc-2-000815', ms: 12 }
    }),
  })
  const res = await call('POST', '/api/packages/install', { ref: REF, overwrite: true, kind: 'quay-lai' })
  assert.equal(res.statusCode, 200)
  assert.match(res.headers['content-type'], /^application\/x-ndjson/)
  const lines = ndjson(res.body)
  assert.deepEqual(lines.at(-1), { done: true, ref: REF, ms: 12 })
  assert.deepEqual(lines.filter((l) => l.status === 'done').map((l) => l.step), STEPS)
  assert.deepEqual(seen, [{ request: { ref: REF }, actor: 'quantri', keys: ['onStep', 'overwrite'], overwrite: true }])
})

test('a refused install still answers 200 and the last line carries the reason and the errors', async (t) => {
  const { call } = await setup(t, {
    store: installStore(async (_request, _actor, { onStep }) => {
      onStep({ step: 'guards', status: 'running' })
      onStep({ step: 'guards', status: 'failed', message: 'Căn cứ sai' })
      throw Object.assign(new HttpError(400, 'Căn cứ sai'), { errors: ['Căn cứ sai', 'Thiếu tên'] })
    }),
  })
  const res = await call('POST', '/api/packages/install', { ref: REF })
  assert.equal(res.statusCode, 200)
  assert.deepEqual(ndjson(res.body).at(-1), { done: false, status: 400, message: 'Căn cứ sai', errors: ['Căn cứ sai', 'Thiếu tên'], overwrite: false })
})

test('a 409 overwrite refusal is flagged so the page can ask again', async (t) => {
  const { call } = await setup(t, {
    store: installStore(async () => { throw Object.assign(new HttpError(409, 'Đang có bản nháp'), { overwrite: true }) }),
  })
  const last = ndjson((await call('POST', '/api/packages/install', { ref: REF })).body).at(-1)
  assert.deepEqual([last.done, last.status, last.overwrite], [false, 409, true])
})

test('an unexpected failure shows the generic message, not the internals', async (t) => {
  const { call } = await setup(t, { store: installStore(async () => { throw new Error('connect ECONNREFUSED 10.0.0.5:5432') }) })
  const last = ndjson((await call('POST', '/api/packages/install', { ref: REF })).body).at(-1)
  assert.deepEqual(last, { done: false, status: 500, message: 'Lỗi hệ thống, vui lòng thử lại', overwrite: false })
})

test('a bad ref is a plain 400 before any streaming', async (t) => {
  let called = 0
  const { call } = await setup(t, { store: installStore(async () => { called += 1 }) })
  for (const body of [{}, { ref: 5 }, { ref: ['a'] }, { ref: 'khong-hop-le' }, { ref: `${REF}/../x` }]) {
    const res = await call('POST', '/api/packages/install', body)
    assert.equal(res.statusCode, 400, JSON.stringify(body))
    assert.match(res.headers['content-type'], /^application\/json/)
    assert.equal((await call('POST', '/api/packages/pull', body)).statusCode, 400, JSON.stringify(body))
  }
  assert.equal((await call('POST', '/api/packages/install')).statusCode, 400)
  assert.equal(called, 0)
})

test('upload hands the archive bytes to the store and streams like install', async (t) => {
  const seen = []
  const { call } = await setup(t, {
    store: installStore(async (request, _actor, opts) => {
      seen.push({ request, overwrite: opts.overwrite, keys: Object.keys(opts).sort() })
      walk(opts.onStep)
      return { ref: REF, ms: 3 }
    }),
  })
  const res = await call('POST', '/api/packages/upload?overwrite=true', Buffer.from('archive'), GZ)
  assert.deepEqual(ndjson(res.body).at(-1), { done: true, ref: REF, ms: 3 })
  assert.deepEqual(seen, [{ request: { upload: Buffer.from('archive') }, overwrite: true, keys: ['onStep', 'overwrite'] }])
  await call('POST', '/api/packages/upload', Buffer.from('archive'), GZ)
  assert.equal(seen[1].overwrite, false)
  assert.equal((await call('POST', '/api/packages/upload', { not: 'gzip' })).statusCode, 400)
})

test('upload over 10 MB is refused', async (t) => {
  let called = 0
  const { call } = await setup(t, { store: installStore(async () => { called += 1 }) })
  const res = await call('POST', '/api/packages/upload', Buffer.alloc(10 * 1048576 + 1), GZ)
  assert.equal(res.statusCode, 413)
  assert.equal(called, 0)
})

test('pull passes the ref and the actor to the store', async (t) => {
  const seen = []
  const { call } = await setup(t, { store: { ...installStore(), pull: async (ref, actor) => { seen.push([ref, actor]); return { ref } } } })
  const res = await call('POST', '/api/packages/pull', { ref: NATIONAL_REF, kind: 'quay-lai' })
  assert.deepEqual([res.statusCode, res.json()], [200, { ref: NATIONAL_REF }])
  assert.deepEqual(seen, [[NATIONAL_REF, 'quantri']])
})

const UPGRADE = { code: '2.000815', target: '2.000815/quoc-gia@2.0.0', from: '2027-01-01' }

test('upgrade checks code, target and date, passes them with the actor, and never forwards a kind', async (t) => {
  const seen = []
  const upgrade = async (...args) => { seen.push(args); return { scheduled: args[2] } }
  const { call } = await setup(t, { store: { ...installStore(), upgrade } })
  const res = await call('POST', '/api/packages/upgrade', { ...UPGRADE, kind: 'quay-lai' })
  assert.deepEqual([res.statusCode, res.json()], [200, { scheduled: '2027-01-01' }])
  await call('POST', '/api/packages/upgrade', { ...UPGRADE, overwrite: true })
  assert.deepEqual(seen, [[UPGRADE.code, UPGRADE.target, UPGRADE.from, 'quantri', { overwrite: false }], [UPGRADE.code, UPGRADE.target, UPGRADE.from, 'quantri', { overwrite: true }]])
  for (const bad of [{ code: 'A B' }, { code: 5 }, { target: 'khong-hop-le' }, { target: undefined }, { from: '2027-02-30' }, { from: '01/01/2027' }, { from: undefined }, { overwrite: 'true' }]) {
    const res = await call('POST', '/api/packages/upgrade', { ...UPGRADE, ...bad })
    assert.equal(res.statusCode, 400, JSON.stringify(bad))
  }
  assert.equal((await call('POST', '/api/packages/upgrade')).statusCode, 400)
  assert.equal(seen.length, 2)
})

test('rollback and remove check the code, pass it with the actor, and never forward a kind', async (t) => {
  const seen = []
  const store = {
    ...installStore(),
    rollback: async (...args) => { seen.push(['rollback', ...args]); return { ref: REF } },
    remove: async (...args) => { seen.push(['remove', ...args]) },
  }
  const { call } = await setup(t, { store })
  const rolled = await call('POST', '/api/packages/rollback', { code: UPGRADE.code, kind: 'cai', ref: NATIONAL_REF })
  assert.deepEqual([rolled.statusCode, rolled.json()], [200, { ref: REF }])
  assert.equal((await call('POST', '/api/packages/remove', { code: UPGRADE.code })).statusCode, 200)
  assert.deepEqual(seen, [['rollback', UPGRADE.code, 'quantri'], ['remove', UPGRADE.code, 'quantri']])
  for (const url of ['/api/packages/rollback', '/api/packages/remove']) {
    for (const body of [undefined, {}, { code: 5 }, { code: 'A B' }]) assert.equal((await call('POST', url, body)).statusCode, 400, `${url} ${JSON.stringify(body)}`)
  }
  assert.equal(seen.length, 2)
})

test('unschedule checks the code, passes it with the actor and answers {}', async (t) => {
  const seen = []
  const unschedule = async (...args) => { seen.push(args) }
  const { call } = await setup(t, { store: { ...installStore(), unschedule } })
  const res = await call('POST', '/api/packages/unschedule', { code: UPGRADE.code, target: NATIONAL_REF })
  assert.deepEqual([res.statusCode, res.json()], [200, {}])
  assert.deepEqual(seen, [[UPGRADE.code, 'quantri']])
  for (const body of [undefined, {}, { code: 5 }, { code: 'A B' }]) assert.equal((await call('POST', '/api/packages/unschedule', body)).statusCode, 400, JSON.stringify(body))
  assert.equal(seen.length, 1)
})

test('rollback with no previous version answers 409 with the sentence', async (t) => {
  const rollback = async () => { throw new HttpError(409, 'Thủ tục chưa có bản trước để quay lại') }
  const { call } = await setup(t, { store: { ...installStore(), rollback } })
  const res = await call('POST', '/api/packages/rollback', { code: UPGRADE.code })
  assert.deepEqual([res.statusCode, res.json().message], [409, 'Thủ tục chưa có bản trước để quay lại'])
})

test('an upgrade that needs confirmation answers 409 with overwrite so the page can ask', async (t) => {
  const upgrade = async () => { throw Object.assign(new HttpError(409, 'Gói sẽ thay gói đang chạy'), { overwrite: true }) }
  const { call } = await setup(t, { store: { ...installStore(), upgrade } })
  const res = await call('POST', '/api/packages/upgrade', UPGRADE)
  assert.deepEqual([res.statusCode, res.json()], [409, { message: 'Gói sẽ thay gói đang chạy', overwrite: true }])
})

test('an upgrade refused by the guards answers 400 with the errors', async (t) => {
  const upgrade = async () => { throw Object.assign(new HttpError(400, 'Tổng số giờ vượt'), { errors: ['Tổng số giờ vượt'] }) }
  const { call } = await setup(t, { store: { ...installStore(), upgrade } })
  const res = await call('POST', '/api/packages/upgrade', UPGRADE)
  assert.deepEqual([res.statusCode, res.json().errors], [400, ['Tổng số giờ vượt']])
})

test('updates and preview come from the store; preview checks its query first', async (t) => {
  const seen = []
  const store = {
    ...installStore(),
    updates: async () => [{ code: UPGRADE.code, kind: 'national' }],
    preview: async (code, target) => { seen.push([code, target]); return { service: {}, excerpts: [], guards: [] } },
  }
  const { call } = await setup(t, { store })
  assert.deepEqual((await call('GET', '/api/packages/updates')).json(), [{ code: UPGRADE.code, kind: 'national' }])
  const ok = await call('GET', `/api/packages/preview?code=${UPGRADE.code}&target=${encodeURIComponent(UPGRADE.target)}`)
  assert.deepEqual([ok.statusCode, ok.json()], [200, { service: {}, excerpts: [], guards: [] }])
  assert.deepEqual(seen, [[UPGRADE.code, UPGRADE.target]])
  for (const query of ['', `code=${UPGRADE.code}`, `target=${UPGRADE.target}`, `code=x&target=${UPGRADE.target}`, `code=${UPGRADE.code}&target=x`]) {
    assert.equal((await call('GET', `/api/packages/preview?${query}`)).statusCode, 400, query)
  }
  assert.equal(seen.length, 1)
})

test('compare passes both refs to the store after checking them', async (t) => {
  const seen = []
  const store = { ...installStore(), compare: async (a, b) => { seen.push([a, b]); return { guards: [] } } }
  const { call } = await setup(t, { store })
  const ok = await call('GET', `/api/packages/compare?a=${encodeURIComponent(REF)}&b=${encodeURIComponent(UPGRADE.target)}`)
  assert.deepEqual([ok.statusCode, ok.json()], [200, { guards: [] }])
  assert.deepEqual(seen, [[REF, UPGRADE.target]])
  for (const query of ['', `a=${REF}`, `b=${UPGRADE.target}`, `a=x&b=${UPGRADE.target}`, `a=${REF}&b=2.000815/quoc-gia`, `a=${REF}&a=${REF}&b=${UPGRADE.target}`]) {
    assert.equal((await call('GET', `/api/packages/compare?${query}`)).statusCode, 400, query)
  }
  assert.equal(seen.length, 1)
})

test('versions passes the code and the checked day to the store; no version found is 404', async (t) => {
  const seen = []
  const version = { ref: NATIONAL_REF, layer: 'quoc-gia', effectiveFrom: '2027-03-01', service: { name: 'v2' }, layered: false, running: false }
  const store = { ...installStore(), versionAt: async (code, asOf) => { seen.push([code, asOf]); return code === UPGRADE.code ? version : null } }
  const { call } = await setup(t, { store })
  const ok = await call('GET', `/api/packages/versions?code=${UPGRADE.code}&asOf=2027-03-01`)
  assert.deepEqual([ok.statusCode, ok.json()], [200, version])
  const missing = await call('GET', '/api/packages/versions?code=9.000001&asOf=2027-03-01')
  assert.deepEqual([missing.statusCode, missing.json().message], [404, 'Thủ tục 9.000001 chưa có phiên bản nào vào ngày 2027-03-01'])
  assert.equal((await call('GET', `/api/packages/versions?code=${UPGRADE.code}`)).statusCode, 200, 'no day is today')
  assert.match(seen.at(-1)[1], /^\d{4}-\d{2}-\d{2}$/)
  const before = seen.length
  for (const query of ['', 'asOf=2027-03-01', 'code=x&asOf=2027-03-01', `code=${UPGRADE.code}&asOf=2027-02-30`, `code=${UPGRADE.code}&asOf=2041-01-01`, `code=${UPGRADE.code}&asOf=abc`, `code=${UPGRADE.code}&code=${UPGRADE.code}`]) {
    assert.equal((await call('GET', `/api/packages/versions?${query}`)).statusCode, 400, query)
  }
  assert.equal(seen.length, before, 'a bad query never reaches the store')
})

test('preview and compare download from catalogue URLs, so each allows 30 a minute per person, Bộ included', async (t) => {
  const store = { ...installStore(), preview: async () => ({ guards: [] }), compare: async () => ({ guards: [] }) }
  const { call } = await setup(t, { roles: ['designer-bo'], store })
  for (const url of [
    `/api/packages/preview?code=${UPGRADE.code}&target=${encodeURIComponent(UPGRADE.target)}`,
    `/api/packages/compare?a=${encodeURIComponent(REF)}&b=${encodeURIComponent(UPGRADE.target)}`,
  ]) {
    const codes = []
    for (let i = 0; i < 31; i++) codes.push((await call('GET', url)).statusCode)
    assert.deepEqual([codes[0], codes[29], codes[30]], [200, 200, 429], url)
  }
})

test('a client that leaves mid-stream does not stop the install or crash the server', async (t) => {
  let release
  const gate = new Promise((resolve) => { release = resolve })
  let finished = false
  const { app } = await setup(t, {
    store: installStore(async (_request, _actor, { onStep }) => {
      onStep({ step: 'fetch', status: 'running' })
      await gate
      walk(onStep)
      finished = true
      return { ref: REF, ms: 1 }
    }),
  })
  await app.listen({ port: 0, host: '127.0.0.1' })
  const abort = new AbortController()
  const res = await fetch(`http://127.0.0.1:${app.server.address().port}/api/packages/install`, {
    method: 'POST', headers: { authorization: 'Bearer x', 'content-type': 'application/json' }, body: JSON.stringify({ ref: REF }), signal: abort.signal,
  })
  await res.body.getReader().read()
  abort.abort()
  await pause(50)
  release()
  await pause(50)
  assert.equal(finished, true)
  assert.equal((await app.inject({ method: 'GET', url: '/packages/catalog.jsonld' })).statusCode, 200)
})

test('the available and installed lists come from the real store', async (t) => {
  const { call } = await setup(t, {
    tables: { installations: [{ service_code: '2.000815', package_ref: REF }], services: [{ code: '9.000001', name: 'Thử', status: 'xuat-ban' }] },
  })
  const listed = await call('GET', '/api/packages?q=chung')
  assert.deepEqual(listed.json(), { instance: { id: 'hcm', name: 'Sở TP.HCM' }, packages: [] })
  const installed = (await call('GET', '/api/packages/installed')).json()
  assert.deepEqual([installed.packages.length, installed.unpackaged, installed.pulled], [1, [{ code: '9.000001', name: 'Thử' }], []])
})

test('GET /api/packages passes the asked day to the store, today when none is given, and refuses a bad one', async (t) => {
  const seen = []
  const { call } = await setup(t, { store: { available: async (q, asOf) => { seen.push([q, asOf]); return [] } } })
  assert.equal((await call('GET', '/api/packages?q=chung&asOf=2027-03-01')).statusCode, 200)
  assert.equal((await call('GET', '/api/packages')).statusCode, 200)
  assert.deepEqual(seen[0], ['chung', '2027-03-01'])
  assert.match(seen[1][1], /^\d{4}-\d{2}-\d{2}$/)
  for (const query of ['asOf=abc', 'asOf=2027-02-30', 'asOf=2027-03-01&asOf=2027-03-02']) {
    assert.equal((await call('GET', `/api/packages?${query}`)).statusCode, 400, query)
  }
  assert.equal(seen.length, 2, 'a bad day never reaches the store')
})

test('sources: the list leaves out the cached catalog; add and preview need a string url; PATCH toggles', async (t) => {
  const sources = [{ id: 1, name: 'Bộ', url: 'http://bo', publisher_id: 'quoc-gia', enabled: true, catalog: { packages: [] }, last_ok_at: null, last_error: null }]
  const { call } = await setup(t, { tables: { package_sources: sources, trusted_publishers: [{ id: 'quoc-gia', public_key: 'k' }] } })
  const list = (await call('GET', '/api/sources')).json()
  assert.deepEqual(list.map((s) => [s.id, s.name, 'catalog' in s]), [[1, 'Bộ', false]])
  for (const url of [undefined, 5, ['http://x'], { href: 'http://x' }]) {
    assert.equal((await call('POST', '/api/sources/preview', { url })).statusCode, 400, String(url))
    assert.equal((await call('POST', '/api/sources', { url, fingerprint: 'aa' })).statusCode, 400, String(url))
  }
  assert.equal((await call('PATCH', '/api/sources/1', { enabled: false })).statusCode, 200)
  assert.equal(sources[0].enabled, false)
  assert.equal((await call('PATCH', '/api/sources/1', { enabled: 'yes' })).statusCode, 400)
  assert.equal((await call('PATCH', '/api/sources/99', { enabled: true })).statusCode, 404)
})

test('GET /api/packages/signer names the instance signer chain, 503 while the key store is not ready', async (t) => {
  const ok = await setup(t, { pki: () => ({ rootPems: [fx('goc')], signer: fakeSigner() }) })
  const res = await ok.call('GET', '/api/packages/signer')
  assert.equal(res.statusCode, 200)
  const body = res.json()
  assert.ok(body.cn && body.notAfter && body.chain.length >= 2)
  const down = await setup(t, { pki: () => null })
  assert.equal((await down.call('GET', '/api/packages/signer')).statusCode, 503)
  const citizen = await setup(t, { roles: [], pki: () => null })
  assert.equal((await citizen.call('GET', '/api/packages/signer')).statusCode, 403)
})

test('GET /api/packages/signer says why the chain cannot be read', async (t) => {
  const { call } = await setup(t, { pki: () => ({ rootPems: [fx('goc-2')], signer: { ...fakeSigner(), cn: 'Ký', notAfter: '2030-01-01T00:00:00.000Z' } }) })
  const body = (await call('GET', '/api/packages/signer')).json()
  assert.deepEqual([body.cn, body.chain], ['Ký', []])
  assert.ok(body.reason)
})
