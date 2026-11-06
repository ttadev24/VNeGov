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
import { stringify } from 'yaml'
import { buildPackage, keyFromSeed, parseRef, readPackage } from './package.js'
import { packTar, unpackTar } from './tar.js'
import { STEPS, createPackageStore, todayVN } from './packageStore.js'
import { LOCKED_FIELDS, defaultFlow } from './layers.js'

const CODE = '2.000815'
const hcmKey = keyFromSeed(Buffer.alloc(32, 1).toString('base64'))
const nationalKey = keyFromSeed(Buffer.alloc(32, 2).toString('base64'))
const foreignKey = keyFromSeed(Buffer.alloc(32, 3).toString('base64'))
const ARTICLE = { id: 'luat-chung-thuc/dieu-5', text: 'Điều 5. Thẩm quyền chứng thực bản sao từ bản chính.' }
const NATIONAL_REF = `${CODE}/quoc-gia@1.0.0`
const REF = `${CODE}/hcm@1.0.0`
const FLOW = [{ ma: 'xu-ly', ten: 'Xử lý', vai: 'cong-chuc', so_gio: 8 }]
const FIELDS = [{ id: 'full_name', label: 'Họ tên', type: 'text', required: true }]

const yaml = (o) => Buffer.from(stringify(o))
const manifest = (over) => ({
  dinh_dang: 1, ma: CODE, ten: 'Chứng thực bản sao', phien_ban: '1.0.0', lop: 'tinh', nha_phat_hanh: 'hcm',
  hieu_luc_tu: '2026-01-01', tham_dinh: false, dua_tren: { quoc_gia: NATIONAL_REF, tinh: null }, ...over,
})
const nationalYaml = (over) => ({
  processingTime: 'P1D',
  documentsRequired: [{ name: 'Bản chính', required: true }],
  offers: { price: 2000, priceCurrency: 'VND', description: 'Hai nghìn đồng một trang' },
  legislation: [{ id: ARTICLE.id, trich: 'Thẩm quyền chứng thực' }],
  'x:jurisdiction': 'bat-ky',
  ...over,
})
const nationalPackage = ({ manifestOver, thuTuc, key = nationalKey } = {}) => buildPackage(
  manifest({ lop: 'quoc-gia', nha_phat_hanh: 'quoc-gia', dua_tren: { quoc_gia: null, tinh: null }, ...manifestOver }),
  new Map([['thu-tuc.yaml', yaml(nationalYaml(thuTuc))]]), key,
)
const provinceFiles = ({ fields = FIELDS, flow = FLOW, thuTuc } = {}) => new Map([
  ...(thuTuc ? [['thu-tuc.yaml', yaml(thuTuc)]] : []),
  ['luong.yaml', yaml({ buoc: flow })],
  ['to-khai.yaml', yaml({ 'x:fields': fields })],
  ['giay-ket-qua.yaml', yaml({ 'x:issuesCertificate': false })],
])
const provincePackage = ({ manifestOver, key = hcmKey, ...files } = {}) => buildPackage(manifest(manifestOver), provinceFiles(files), key)

const tamper = (gz) => {
  const files = unpackTar(gz, { maxBytes: 1e6 })
  files.set('to-khai.yaml', yaml({ 'x:fields': [{ id: 'other', label: 'Khác', type: 'text', required: true }] }))
  return packTar(files)
}

// In-memory stand-in for the gateway: reads filter on `col=eq.value`, POSTs upsert on the table's key.
function world({ sources = {}, services = [], installations = [], packages = [], trusted, files = {}, catalogs = [], articles } = {}) {
  const calls = []
  const events = []
  const stored = new Map(Object.entries(files))
  const errors = []
  const bpmn = []
  const sync = { count: 0, fail: null }
  const faults = { events: null, put: null, installations: null }
  const keys = { packages: ['code', 'publisher_id', 'version'], services: ['code'], installations: ['service_code'], trusted_publishers: ['id'], package_sources: ['url'] }
  const tables = {
    law_articles: articles ?? [ARTICLE],
    services,
    installations,
    packages,
    package_sources: catalogs,
    trusted_publishers: trusted ?? [{ id: 'hcm', public_key: hcmKey.publicKey }, { id: 'quoc-gia', public_key: nationalKey.publicKey }],
  }
  const gw = async (_token, path, opts = {}) => {
    const method = opts.method ?? 'GET'
    calls.push({ label: `${method} ${path}`, method, path, body: opts.body, prefer: opts.prefer })
    if (path.startsWith('/workflow/repository/process-definitions')) return { data: [] }
    if (path.startsWith('/workflow/repository/deployments')) {
      if (method !== 'POST') return { data: [] }
      bpmn.push(await opts.form.get('file').text())
      return { id: 'd1' }
    }
    if (path === '/data/rpc/append_package_event') {
      if (faults.events) throw faults.events
      events.push(opts.body.p)
      return null
    }
    const [, table, query] = /^\/data\/(\w+)\??(.*)$/.exec(path)
    if (method === 'GET') {
      const filters = query.split('&').map((q) => q.split('=eq.')).filter((f) => f.length === 2).map(([k, v]) => [k, decodeURIComponent(v)])
      const notNull = [...query.matchAll(/(\w+)=not\.is\.null/g)].map((m) => m[1])
      return tables[table].filter((row) => filters.every(([k, v]) => String(row[k]) === v) && notNull.every((k) => row[k] != null))
    }
    if (table === 'installations' && faults.installations) throw faults.installations
    for (const row of opts.body) {
      const same = (r) => keys[table].every((k) => r[k] === row[k])
      const at = tables[table].findIndex(same)
      if (at < 0) tables[table].push(row)
      else if (opts.prefer !== 'resolution=ignore-duplicates') tables[table][at] = { ...tables[table][at], ...row }
    }
    return null
  }
  const store = createPackageStore({
    gw,
    bffToken: async () => 'svc',
    putFile: async (key, bytes) => {
      if (faults.put) throw faults.put
      calls.push({ label: `PUT file ${key}`, method: 'PUT', path: key })
      stored.set(key, bytes)
    },
    getFile: async (key) => new Response(stored.get(key)),
    sync: async () => { sync.count += 1; if (sync.fail) throw sync.fail },
    sources: {
      list: async () => tables.package_sources,
      locate: async (ref) => Object.keys(sources).filter((url) => sources[url].ref === ref),
      download: async (url) => {
        calls.push({ label: `download ${url}`, method: 'GET', path: url })
        if (sources[url].error) throw sources[url].error
        return sources[url].bytes
      },
    },
    log: { error: (...args) => errors.push(args) },
  })
  return { calls, events, stored, errors, bpmn, sync, faults, tables, store }
}

const heldRow = (bytes, over) => {
  const { manifest: m, sha256 } = readPackage(bytes)
  const file = `${m.ma}-${m.nha_phat_hanh}-${m.phien_ban}.tar.gz`
  return { code: m.ma, publisher_id: m.nha_phat_hanh, version: m.phien_ban, file, sha256, storage_key: `packages/${file}`, origin_url: 'http://held', ...over }
}
const puts = (w) => w.calls.filter((c) => c.method === 'PUT').map((c) => c.path)
const nationalSource = (bytes = nationalPackage()) => ({ 'http://b/nat.tar.gz': { ref: NATIONAL_REF, bytes } })
const hcmSource = (bytes = provincePackage()) => ({ 'http://a/hcm.tar.gz': { ref: REF, bytes } })
const order = (calls, ...labels) => {
  let at = -1
  return labels.every((label) => {
    at = calls.findIndex((c, i) => i > at && c.label.includes(label))
    return at >= 0
  })
}
const writesTo = (calls, tables) => calls.filter((c) => c.method !== 'GET' && tables.some((t) => c.path.includes(t))).map((c) => c.label)
const NOTHING = ['services', 'deployments', 'installations', 'packages']
const flush = () => new Promise((resolve) => { setImmediate(resolve) })
const refused = (w) => w.events.filter((e) => e.kind === 'tu-choi')

test('install verifies, stores, deploys, records, in that order and reports seven steps', async () => {
  const w = world({ sources: { ...hcmSource(), ...nationalSource() } })
  const steps = []
  const res = await w.store.install({ ref: REF }, 'quantri', { onStep: (s) => s.status === 'done' && steps.push(s.step) })
  assert.deepEqual(steps, STEPS)
  assert.ok(order(w.calls, 'PUT file', 'POST /data/packages', 'deployment', 'POST /data/services', 'POST /data/installations', 'rpc/append_package_event'), w.calls.map((c) => c.label).join('\n'))
  assert.equal(res.ref, REF)
  assert.equal(res.code, CODE)
  assert.equal(res.processKey, 'svc-2-000815')
  assert.ok(Number.isFinite(res.ms))
  const [installed] = w.tables.installations
  assert.equal(installed.package_ref, REF)
  assert.equal(installed.national_ref, NATIONAL_REF)
  assert.equal(installed.previous, null)
  assert.equal(installed.installed_by, 'quantri')
  assert.deepEqual(w.events, [{ kind: 'cai', package_ref: REF, reason: null, actor: 'quantri' }])
  const row = w.tables.packages.find((p) => p.publisher_id === 'hcm')
  assert.equal(row.file, '2.000815-hcm-1.0.0.tar.gz')
  assert.equal(row.storage_key, 'packages/2.000815-hcm-1.0.0.tar.gz')
  assert.deepEqual(row.legislation, [ARTICLE.id])
  assert.equal(row.origin_url, 'http://a/hcm.tar.gz')
  assert.ok(w.stored.has('packages/2.000815-hcm-1.0.0.tar.gz'))
})

test('each step reports running, then done; a failing step reports failed with the reason', async () => {
  const w = world()
  const seen = []
  await assert.rejects(w.store.install({ upload: tamper(provincePackage()) }, 'quantri', { onStep: (s) => seen.push(s) }))
  assert.deepEqual(seen.map((s) => `${s.step}:${s.status}`), ['fetch:running', 'fetch:done', 'verify:running', 'verify:failed'])
  assert.match(seen.at(-1).message, /to-khai\.yaml/)
})

test('a tampered package changes nothing and logs tu-choi', async () => {
  const w = world()
  await assert.rejects(w.store.install({ upload: tamper(provincePackage()) }, 'quantri', {}), { status: 400 })
  assert.deepEqual(writesTo(w.calls, NOTHING), [])
  assert.equal(w.events.at(-1).kind, 'tu-choi')
  assert.equal(w.events.at(-1).actor, 'quantri')
  assert.match(w.events.at(-1).reason, /to-khai\.yaml/)
})

test('an unreadable upload logs khong-ro; a signature failure logs the ref', async () => {
  const w = world()
  await assert.rejects(w.store.install({ upload: tamper(provincePackage()) }, 'quantri', {}))
  assert.equal(w.events.at(-1).package_ref, 'khong-ro')
  await assert.rejects(w.store.install({ upload: provincePackage({ key: foreignKey }) }, 'quantri', {}), { status: 400 })
  assert.equal(w.events.at(-1).package_ref, REF)
})

test('a tu-choi reason is cut to 500 characters', async () => {
  const w = world({ sources: nationalSource() })
  const flow = Array.from({ length: 40 }, (_, i) => ({ ma: 'x', ten: `Bước ${i}`, vai: 'sai-vai', so_gio: 1 }))
  await assert.rejects(w.store.install({ upload: provincePackage({ flow }) }, 'quantri', {}))
  assert.equal(w.events.at(-1).reason.length, 500)
})

test('a failure to record tu-choi is logged and the original error survives', async () => {
  const w = world()
  w.faults.events = new Error('ledger down')
  await assert.rejects(w.store.install({ upload: tamper(provincePackage()) }, 'quantri', {}), (e) => e.status === 400 && /to-khai/.test(e.message))
  assert.equal(w.errors.length, 1)
})

test('an unknown publisher is refused and the message says to add the source', async () => {
  const w = world({ trusted: [{ id: 'quoc-gia', public_key: nationalKey.publicKey }] })
  await assert.rejects(w.store.install({ upload: provincePackage() }, 'quantri', {}), (e) => e.status === 400 && /nguồn/.test(e.message))
  assert.deepEqual(writesTo(w.calls, NOTHING), [])
})

test('a ref no source has answers 404', async () => {
  const w = world()
  await assert.rejects(w.store.install({ ref: REF }, 'quantri', {}), { status: 404 })
  assert.equal(w.events.at(-1).package_ref, REF)
})

test('a malformed ref answers 400 and logs khong-ro', async () => {
  const w = world()
  await assert.rejects(w.store.install({ ref: '../x' }, 'quantri', {}), { status: 400 })
  assert.equal(w.events.at(-1).package_ref, 'khong-ro')
})

test('a source that answers with another package is refused', async () => {
  const w = world({ sources: { 'http://a/x.tar.gz': { ref: `${CODE}/hcm@2.0.0`, bytes: provincePackage() }, ...nationalSource() } })
  await assert.rejects(w.store.install({ ref: `${CODE}/hcm@2.0.0` }, 'quantri', {}), { status: 400 })
  assert.deepEqual(writesTo(w.calls, NOTHING), [])
})

test('a source that cannot be reached is skipped for the next one', async () => {
  const sources = { 'http://down/hcm.tar.gz': { ref: REF, error: new Error('Không kết nối được') }, ...hcmSource(), ...nationalSource() }
  const w = world({ sources })
  assert.equal((await w.store.install({ ref: REF }, 'quantri', {})).ref, REF)
  assert.equal(w.tables.packages.find((p) => p.publisher_id === 'hcm').origin_url, 'http://a/hcm.tar.gz')
})

test('a package already in the store is read from there and not stored again', async () => {
  const bytes = provincePackage()
  const row = heldRow(bytes)
  const w = world({ sources: nationalSource(), packages: [row], files: { [row.storage_key]: bytes } })
  await w.store.install({ ref: REF }, 'quantri', {})
  assert.deepEqual(puts(w), ['packages/2.000815-quoc-gia-1.0.0.tar.gz'])
  assert.equal(w.tables.installations[0].package_ref, REF)
})

test('the same bytes uploaded again count as held and are not rewritten', async () => {
  const bytes = provincePackage()
  const row = heldRow(bytes)
  const w = world({ sources: nationalSource(), packages: [row], files: { [row.storage_key]: bytes } })
  await w.store.install({ upload: bytes }, 'quantri', {})
  assert.deepEqual(puts(w), ['packages/2.000815-quoc-gia-1.0.0.tar.gz'])
  assert.equal(w.tables.packages.find((p) => p.publisher_id === 'hcm').origin_url, 'http://held')
})

test('a held package cannot change: other bytes under its ref answer 409 and write nothing', async () => {
  const bytes = provincePackage()
  const row = heldRow(bytes)
  const installations = [{ service_code: CODE, package_ref: REF, previous: null }]
  const services = [{ code: CODE, status: 'xuat-ban', draft: null }]
  const w = world({ sources: nationalSource(), packages: [row], files: { [row.storage_key]: bytes }, installations, services })
  const other = provincePackage({ fields: [{ id: 'other_name', label: 'Tên khác', type: 'text', required: true }] })
  await assert.rejects(w.store.install({ built: other }, 'quantri', { overwrite: true }), (e) => e.status === 409 && !e.overwrite && /không đổi/.test(e.message))
  assert.deepEqual(writesTo(w.calls, NOTHING), [])
  assert.deepEqual(puts(w), [])
  assert.equal(w.stored.get(row.storage_key), bytes)
  assert.equal(w.events.at(-1).kind, 'tu-choi')
})

test('a package whose file name is taken by another ref answers 409 and leaves that archive alone', async () => {
  const victimBytes = provincePackage({ manifestOver: { nha_phat_hanh: 'dong-nai', dua_tren: { quoc_gia: null, tinh: null } }, thuTuc: nationalYaml() })
  const victim = heldRow(victimBytes)
  const trusted = [{ id: 'nai', public_key: foreignKey.publicKey }, { id: 'dong-nai', public_key: hcmKey.publicKey }]
  const w = world({ trusted, packages: [victim], files: { [victim.storage_key]: victimBytes } })
  const collider = provincePackage({ key: foreignKey, manifestOver: { ma: '2.000815-dong', nha_phat_hanh: 'nai', dua_tren: { quoc_gia: null, tinh: null } }, thuTuc: nationalYaml() })
  await assert.rejects(w.store.install({ upload: collider }, 'quantri', {}), (e) => e.status === 409 && e.message.includes(`${CODE}/dong-nai@1.0.0`))
  assert.deepEqual(writesTo(w.calls, NOTHING), [])
  assert.deepEqual(puts(w), [])
  assert.equal(w.stored.get(victim.storage_key), victimBytes)
})

test('a forged copy on the first source does not stop a good copy on the next', async () => {
  const sources = { 'http://evil/hcm.tar.gz': { ref: REF, bytes: provincePackage({ key: foreignKey }) }, ...hcmSource(), ...nationalSource() }
  const w = world({ sources })
  const seen = []
  assert.equal((await w.store.install({ ref: REF }, 'quantri', { onStep: (s) => seen.push(`${s.step}:${s.status}`) })).ref, REF)
  assert.equal(w.tables.packages.find((p) => p.publisher_id === 'hcm').origin_url, 'http://a/hcm.tar.gz')
  assert.deepEqual(seen.slice(0, 4), ['fetch:running', 'fetch:done', 'verify:running', 'verify:done'])
  assert.equal(refused(w).length, 0)
})

test('a copy of another package on the first source does not stop a good copy on the next', async () => {
  const wrong = provincePackage({ manifestOver: { phien_ban: '9.0.0' } })
  const w = world({ sources: { 'http://wrong/hcm.tar.gz': { ref: REF, bytes: wrong }, ...hcmSource(), ...nationalSource() } })
  assert.equal((await w.store.install({ ref: REF }, 'quantri', {})).ref, REF)
})

test('when every copy fails the last error is reported with how many were tried', async () => {
  const sources = {
    'http://down/hcm.tar.gz': { ref: REF, error: new Error('Không kết nối được') },
    'http://evil/hcm.tar.gz': { ref: REF, bytes: provincePackage({ key: foreignKey }) },
  }
  const w = world({ sources })
  const seen = []
  await assert.rejects(w.store.install({ ref: REF }, 'quantri', { onStep: (s) => seen.push(s) }), (e) => e.status === 400 && /Chữ ký/.test(e.message) && /đã thử 2 bản/.test(e.message))
  assert.deepEqual(seen.at(-1).step, 'verify')
  assert.equal(seen.at(-1).status, 'failed')
  assert.deepEqual(writesTo(w.calls, NOTHING), [])
  assert.match(w.events.at(-1).reason, /đã thử 2 bản/)
})

test('when no copy can be reached the fetch step fails', async () => {
  const w = world({ sources: { 'http://down/hcm.tar.gz': { ref: REF, error: new Error('Không kết nối được') } } })
  const seen = []
  await assert.rejects(w.store.install({ ref: REF }, 'quantri', { onStep: (s) => seen.push(s) }), (e) => e.status === 502 && /đã thử 1 bản/.test(e.message))
  assert.equal(seen.at(-1).step, 'fetch')
  assert.equal(seen.at(-1).status, 'failed')
})

test('a corrupt held copy falls through to a source and is repaired', async () => {
  const bytes = provincePackage()
  const row = heldRow(bytes)
  const w = world({ sources: { ...hcmSource(bytes), ...nationalSource() }, packages: [row], files: { [row.storage_key]: Buffer.from('hỏng') } })
  assert.equal((await w.store.install({ ref: REF }, 'quantri', {})).ref, REF)
  assert.equal(w.stored.get(row.storage_key), bytes)
})

test('a corrupt held copy with no source left refuses, naming one try', async () => {
  const row = heldRow(provincePackage())
  const w = world({ packages: [row], files: { [row.storage_key]: Buffer.from('hỏng') } })
  await assert.rejects(w.store.install({ ref: REF }, 'quantri', {}), (e) => e.status === 400 && /đã thử 1 bản/.test(e.message))
})

test('a corrupt held copy is not replaced by different bytes from a source', async () => {
  const row = heldRow(provincePackage())
  const other = provincePackage({ fields: [{ id: 'other_name', label: 'Tên khác', type: 'text', required: true }] })
  const w = world({ sources: { ...hcmSource(other), ...nationalSource() }, packages: [row], files: { [row.storage_key]: Buffer.from('hỏng') } })
  await assert.rejects(w.store.install({ ref: REF }, 'quantri', {}), { status: 409 })
  assert.deepEqual(puts(w), [])
})

test('a package with no national base installs from its own thu-tuc.yaml', async () => {
  const w = world()
  const upload = provincePackage({ manifestOver: { dua_tren: { quoc_gia: null, tinh: null } }, thuTuc: nationalYaml({ processingTime: 'P2D' }) })
  assert.equal((await w.store.install({ upload }, 'quantri', {})).ref, REF)
  assert.equal(w.tables.installations[0].national_ref, null)
  assert.equal(w.tables.services[0].jsonld.processingTime, 'P2D')
  assert.deepEqual(w.tables.packages.map((p) => p.publisher_id), ['hcm'])
  assert.deepEqual(w.tables.packages[0].legislation, [ARTICLE.id])
  assert.equal(w.calls.some((c) => c.label.startsWith('download')), false)
})

test('the national base is fetched from another enabled source and checked with the national key', async () => {
  const w = world({ sources: { ...hcmSource(), ...nationalSource() } })
  await w.store.install({ ref: REF }, 'quantri', {})
  assert.ok(order(w.calls, 'download http://a/hcm.tar.gz', 'download http://b/nat.tar.gz', 'PUT file packages/2.000815-quoc-gia-1.0.0.tar.gz', 'PUT file packages/2.000815-hcm-1.0.0.tar.gz'))
  const base = w.tables.packages.find((p) => p.publisher_id === 'quoc-gia')
  assert.equal(base.layer, 'quoc-gia')
  assert.equal(base.origin_url, 'http://b/nat.tar.gz')
  assert.deepEqual(base.legislation, [ARTICLE.id])
})

test('a national base already held is not fetched or stored again', async () => {
  const bytes = nationalPackage()
  const row = heldRow(bytes)
  const w = world({ packages: [row], files: { [row.storage_key]: bytes } })
  await w.store.install({ upload: provincePackage() }, 'quantri', {})
  assert.equal(w.calls.some((c) => c.label.startsWith('download')), false)
  assert.deepEqual(puts(w), ['packages/2.000815-hcm-1.0.0.tar.gz'])
})

test('a national base with bytes other than the held ones stops the install', async () => {
  const row = heldRow(nationalPackage())
  const other = nationalPackage({ thuTuc: { processingTime: 'P2D' } })
  const w = world({ sources: nationalSource(other), packages: [row], files: { [row.storage_key]: Buffer.from('hỏng') } })
  await assert.rejects(w.store.install({ upload: provincePackage() }, 'quantri', {}), (e) => e.status === 409 && /không đổi/.test(e.message))
  assert.deepEqual(writesTo(w.calls, NOTHING), [])
  assert.deepEqual(puts(w), [])
})

test('a national base whose file name is taken by another ref stops the install', async () => {
  const held = { ...heldRow(nationalPackage()), code: '2.000815-quoc', publisher_id: 'gia' }
  const w = world({ sources: nationalSource(), packages: [held] })
  await assert.rejects(w.store.install({ upload: provincePackage() }, 'quantri', {}), { status: 409 })
  assert.deepEqual(puts(w), [])
})

test('a tampered national base stops the install', async () => {
  const forged = nationalPackage({ key: foreignKey })
  const w = world({ sources: { ...hcmSource(), ...nationalSource(forged) } })
  await assert.rejects(w.store.install({ ref: REF }, 'quantri', {}), { status: 400 })
  assert.deepEqual(writesTo(w.calls, NOTHING), [])
  assert.equal(w.events.at(-1).kind, 'tu-choi')
})

test('a forged base on one source does not stop a good copy on the next', async () => {
  const sources = {
    'http://evil/nat.tar.gz': { ref: NATIONAL_REF, bytes: nationalPackage({ key: foreignKey }) },
    ...nationalSource(),
  }
  const w = world({ sources })
  await w.store.install({ upload: provincePackage() }, 'quantri', {})
  assert.equal(w.tables.packages.find((p) => p.publisher_id === 'quoc-gia').origin_url, 'http://b/nat.tar.gz')
})

test('a base that is not a national package of the same procedure is refused', async () => {
  const provinceAsBase = buildPackage(manifest({ dua_tren: { quoc_gia: null, tinh: null } }), new Map([['thu-tuc.yaml', yaml(nationalYaml())], ...provinceFiles()]), hcmKey)
  const w = world({ sources: { 'http://b/x.tar.gz': { ref: REF, bytes: provinceAsBase } } })
  const basedOnProvince = provincePackage({ manifestOver: { phien_ban: '2.0.0', dua_tren: { quoc_gia: REF, tinh: null } } })
  await assert.rejects(w.store.install({ upload: basedOnProvince }, 'quantri', {}), (e) => e.status === 400 && /quốc gia/.test(e.message))

  const otherProcedure = provincePackage({ manifestOver: { dua_tren: { quoc_gia: '9.000001/quoc-gia@1.0.0', tinh: null } } })
  await assert.rejects(w.store.install({ upload: otherProcedure }, 'quantri', {}), { status: 400 })
  assert.deepEqual(writesTo(w.calls, NOTHING), [])
})

test('a guard failure deploys nothing', async () => {
  const w = world({ sources: nationalSource() })
  const flow = [{ ma: 'xu-ly', ten: 'Xử lý', vai: 'cong-chuc', so_gio: 100 }]
  await assert.rejects(w.store.install({ upload: provincePackage({ flow }) }, 'quantri', {}), (e) => e.status === 400 && e.errors.some((m) => /vượt/.test(m)))
  assert.deepEqual(writesTo(w.calls, NOTHING), [])
  assert.equal(w.events.at(-1).kind, 'tu-choi')
})

test('an excerpt that is not verbatim in this instance\'s law text is refused', async () => {
  const w = world({ sources: nationalSource(nationalPackage({ thuTuc: { legislation: [{ id: ARTICLE.id, trich: 'Câu không có trong luật' }] } })) })
  await assert.rejects(w.store.install({ upload: provincePackage() }, 'quantri', {}), (e) => e.status === 400 && e.errors.some((m) => /nguyên văn/.test(m)))
  assert.deepEqual(writesTo(w.calls, NOTHING), [])
})

test('a reserved field id in a signed package is refused', async () => {
  const w = world({ sources: nationalSource() })
  const fields = [{ id: 'initiator', label: 'Người nộp', type: 'text', required: true }]
  await assert.rejects(w.store.install({ upload: provincePackage({ fields }) }, 'quantri', {}), (e) => e.status === 400 && e.errors.some((m) => /initiator/.test(m)))
  assert.deepEqual(writesTo(w.calls, NOTHING), [])
})

test('a label with markup is escaped in the BPMN', async () => {
  const w = world({ sources: nationalSource() })
  await w.store.install({ upload: provincePackage({ fields: [{ id: 'note', label: 'a<b', type: 'text', required: true }] }) }, 'quantri', {})
  assert.match(w.bpmn[0], /name="a&lt;b"/)
})

test('installing a lower version is refused unless kind is quay-lai', async () => {
  const installations = [{ service_code: CODE, package_ref: `${CODE}/hcm@2.0.0`, previous: REF }]
  const services = [{ code: CODE, status: 'xuat-ban', draft: null }]
  const w = world({ sources: nationalSource(), installations, services })
  await assert.rejects(w.store.install({ upload: provincePackage() }, 'quantri', {}), (e) => e.status === 409 && !e.overwrite)
  await assert.rejects(w.store.install({ upload: provincePackage() }, 'quantri', { overwrite: true }), { status: 409 })
  assert.deepEqual(writesTo(w.calls, NOTHING), [])
  await w.store.install({ upload: provincePackage() }, 'quantri', { kind: 'quay-lai' })
  assert.equal(w.events.at(-1).kind, 'quay-lai')
  assert.equal(w.tables.installations[0].package_ref, REF)
  assert.equal(w.tables.installations[0].previous, `${CODE}/hcm@2.0.0`)
})

test('an upgrade keeps the running package as previous; reinstalling the same version does not', async () => {
  const installations = [{ service_code: CODE, package_ref: REF, previous: null }]
  const services = [{ code: CODE, status: 'xuat-ban', draft: null }]
  const w = world({ sources: nationalSource(), installations, services })
  const next = provincePackage({ manifestOver: { phien_ban: '1.1.0' } })
  await w.store.install({ upload: next }, 'quantri', { kind: 'nang-cap' })
  assert.equal(w.tables.installations[0].previous, REF)
  assert.equal(w.events.at(-1).kind, 'nang-cap')
  await w.store.install({ upload: next }, 'quantri', { kind: 'nang-cap' })
  assert.equal(w.tables.installations[0].previous, REF)
})

test('an unknown kind is refused', async () => {
  await assert.rejects(world().store.install({ upload: provincePackage() }, 'quantri', { kind: 'go' }), { status: 400 })
})

for (const [name, setup] of [
  ['an unpackaged service', { services: [{ code: CODE, status: 'xuat-ban', draft: null }] }],
  ['another publisher', { services: [{ code: CODE, status: 'xuat-ban', draft: null }], installations: [{ service_code: CODE, package_ref: `${CODE}/dong-nai@9.0.0`, previous: null }] }],
  ['a pending draft', { services: [{ code: CODE, status: 'xuat-ban', draft: { name: 'Đang soạn' } }], installations: [{ service_code: CODE, package_ref: REF, previous: null }] }],
  ['a draft never published', { services: [{ code: CODE, status: 'nhap', draft: { name: 'Mới' } }] }],
]) {
  test(`overwrite: ${name} answers 409, overwrite true proceeds`, async () => {
    const w = world({ sources: nationalSource(), ...setup })
    const upload = provincePackage()
    await assert.rejects(w.store.install({ upload }, 'quantri', {}), (e) => e.status === 409 && e.overwrite === true)
    assert.deepEqual(writesTo(w.calls, NOTHING), [])
    assert.equal((await w.store.install({ upload }, 'quantri', { overwrite: true })).ref, REF)
  })
}

test('a removed service installs again without asking', async () => {
  const w = world({ sources: nationalSource(), services: [{ code: CODE, status: 'nhap', draft: null }] })
  assert.equal((await w.store.install({ upload: provincePackage() }, 'quantri', {})).ref, REF)
})

for (const [name, request] of [['ref', { ref: REF }], ['upload', { upload: provincePackage() }], ['built', { built: provincePackage() }]]) {
  test(`two installs of one code at once by ${name}: the second answers 409`, async () => {
    const w = world({ sources: { ...hcmSource(), ...nationalSource() } })
    const [a, b] = await Promise.allSettled([w.store.install(request, 'q', {}), w.store.install(request, 'q', {})])
    assert.deepEqual([a.status, b.status].sort(), ['fulfilled', 'rejected'])
    assert.equal((a.reason ?? b.reason).status, 409)
    assert.equal(w.tables.installations.length, 1)
    assert.equal((await w.store.install(request, 'q', {})).code, CODE, 'the lock is released')
  })
}

test('a failed install releases the lock', async () => {
  const w = world({ sources: nationalSource() })
  await assert.rejects(w.store.install({ upload: provincePackage({ key: foreignKey }) }, 'q', {}))
  await w.store.install({ upload: provincePackage() }, 'q', {})
  assert.equal(w.tables.installations.length, 1)
})

test('a package effective in the future is refused on a fresh install', async () => {
  const w = world({ sources: nationalSource() })
  await assert.rejects(w.store.install({ upload: provincePackage({ manifestOver: { hieu_luc_tu: '2099-01-01' } }) }, 'quantri', {}), (e) => e.status === 400 && /2099-01-01/.test(e.message))
  assert.deepEqual(writesTo(w.calls, NOTHING), [])
})

test('a future package may only replace a running one as an upgrade', async () => {
  const installations = [{ service_code: CODE, package_ref: REF, previous: null }]
  const services = [{ code: CODE, status: 'xuat-ban', draft: null }]
  const w = world({ sources: nationalSource(), installations, services })
  const upload = provincePackage({ manifestOver: { phien_ban: '1.1.0', hieu_luc_tu: '2099-01-01' } })
  await assert.rejects(w.store.install({ upload }, 'quantri', {}), { status: 400 })
  assert.equal((await w.store.install({ upload }, 'quantri', { kind: 'nang-cap' })).ref, `${CODE}/hcm@1.1.0`)
})

test('a package effective today is installed', async () => {
  const w = world({ sources: nationalSource() })
  assert.equal((await w.store.install({ upload: provincePackage({ manifestOver: { hieu_luc_tu: todayVN() } }) }, 'quantri', {})).ref, REF)
})

test('a failing RAG sync does not fail the install', async () => {
  const w = world({ sources: nationalSource() })
  w.sync.fail = new Error('embedding down')
  assert.equal((await w.store.install({ upload: provincePackage() }, 'quantri', {})).ref, REF)
  await flush()
  assert.equal(w.sync.count, 1)
  assert.equal(w.errors.length, 1)
})

test('a storage failure leaves no service behind and is not a refusal', async () => {
  const w = world({ sources: nationalSource() })
  w.faults.put = new Error('S3 put: HTTP 500')
  await assert.rejects(w.store.install({ upload: provincePackage() }, 'quantri', {}), /S3 put/)
  assert.deepEqual(writesTo(w.calls, NOTHING), [])
  assert.deepEqual(w.events, [])
})

for (const [name, fault] of [['event', 'events'], ['installation', 'installations']]) {
  test(`a failed ${name} write after deploying says the procedure is live and still syncs`, async () => {
    const w = world({ sources: nationalSource() })
    w.faults[fault] = new Error('ghi không được')
    const seen = []
    await assert.rejects(w.store.install({ upload: provincePackage() }, 'quantri', { onStep: (s) => seen.push(s) }), (e) => /đã chạy/.test(e.message) && e.message.includes(REF))
    assert.equal(seen.at(-1).step, 'ledger')
    assert.equal(seen.at(-1).status, 'failed')
    assert.equal(w.tables.services.length, 1)
    assert.equal(w.errors.length, 1)
    assert.equal(refused(w).length, 0)
    await flush()
    assert.equal(w.sync.count, 1)
  })
}

test('pull stores a national package without touching services or installations', async () => {
  const w = world({ sources: nationalSource() })
  assert.deepEqual(await w.store.pull(NATIONAL_REF, 'quantri'), { ref: NATIONAL_REF })
  assert.equal(w.tables.packages.length, 1)
  assert.equal(w.tables.packages[0].layer, 'quoc-gia')
  assert.deepEqual(w.tables.packages[0].legislation, [ARTICLE.id])
  assert.deepEqual(writesTo(w.calls, ['services', 'deployments', 'installations']), [])
  assert.deepEqual(w.events, [])
})

test('pull of a package already held stores nothing', async () => {
  const bytes = nationalPackage()
  const row = heldRow(bytes)
  const w = world({ packages: [row], files: { [row.storage_key]: bytes } })
  assert.deepEqual(await w.store.pull(NATIONAL_REF, 'quantri'), { ref: NATIONAL_REF })
  assert.deepEqual(writesTo(w.calls, ['packages']), [])
})

test('pull refuses other bytes under a held ref', async () => {
  const row = heldRow(nationalPackage())
  const other = nationalPackage({ thuTuc: { processingTime: 'P2D' } })
  const w = world({ sources: nationalSource(other), packages: [row], files: { [row.storage_key]: Buffer.from('hỏng') } })
  await assert.rejects(w.store.pull(NATIONAL_REF, 'quantri'), { status: 409 })
  assert.deepEqual(puts(w), [])
})

test('pull refuses a forged or non-national package and logs it', async () => {
  const w = world({ sources: nationalSource(nationalPackage({ key: foreignKey })) })
  await assert.rejects(w.store.pull(NATIONAL_REF, 'quantri'), { status: 400 })
  assert.deepEqual(writesTo(w.calls, ['packages']), [])
  assert.equal(refused(w)[0].package_ref, NATIONAL_REF)
  const province = world({ sources: hcmSource() })
  await assert.rejects(province.store.pull(REF, 'quantri'), { status: 400 })
})

test('installing a quoc-gia package directly is refused and says to pull it', async () => {
  const w = world()
  await assert.rejects(w.store.install({ upload: nationalPackage() }, 'quantri', {}), (e) => e.status === 400 && /Lấy về/.test(e.message))
  assert.deepEqual(writesTo(w.calls, NOTHING), [])
  assert.equal(w.events.at(-1).kind, 'tu-choi')
})

test('ensureTrust pins the own key, the national key and the default source', async (t) => {
  const env = { ...process.env }
  t.after(() => { process.env = env })
  process.env = { ...env, PACKAGE_SIGNING_SEED: Buffer.alloc(32, 1).toString('base64'), INSTANCE_ID: 'dong-nai', INSTANCE_NAME: 'Đồng Nai', NATIONAL_PUBLIC_KEY: nationalKey.publicKey, NATIONAL_SOURCE_URL: 'http://quoc-gia:8000' }
  const w = world({ trusted: [] })
  await w.store.ensureTrust()
  assert.deepEqual(w.tables.trusted_publishers.map((r) => [r.id, r.name, r.public_key, r.fingerprint]), [
    ['dong-nai', 'Sở Đồng Nai', hcmKey.publicKey, hcmKey.fingerprint],
    ['quoc-gia', 'Bộ Tư pháp (mô phỏng)', nationalKey.publicKey, nationalKey.fingerprint],
  ])
  assert.equal(w.tables.package_sources[0].url, 'http://quoc-gia:8000')
  assert.equal(w.tables.package_sources[0].publisher_id, 'quoc-gia')
  Object.assign(w.tables.package_sources[0], { enabled: false, name: 'Bộ, đã đổi tên' })
  await w.store.ensureTrust()
  assert.equal(w.tables.package_sources.length, 1)
  assert.equal(w.tables.package_sources[0].enabled, false, 'a restart must not re-enable a source the operator turned off')
  assert.equal(w.tables.package_sources[0].name, 'Bộ, đã đổi tên', 'a restart leaves the source row alone')
})

test('ensureTrust works with no national source configured', async (t) => {
  const env = { ...process.env }
  t.after(() => { process.env = env })
  process.env = { ...env, PACKAGE_SIGNING_SEED: Buffer.alloc(32, 1).toString('base64'), NATIONAL_PUBLIC_KEY: '', NATIONAL_SOURCE_URL: '' }
  const w = world({ trusted: [] })
  await w.store.ensureTrust()
  assert.deepEqual(w.tables.trusted_publishers.map((r) => r.public_key), [hcmKey.publicKey])
  assert.deepEqual(w.tables.package_sources, [])
})

test('todayVN is the calendar date in Asia/Ho_Chi_Minh', () => {
  assert.equal(todayVN(new Date('2026-11-06T16:59:59Z')), '2026-11-06')
  assert.equal(todayVN(new Date('2026-11-06T17:00:00Z')), '2026-11-07')
  assert.match(todayVN(), /^\d{4}-\d{2}-\d{2}$/)
})

// Repository listing
const entry = (ref, over) => {
  const { code, publisher, version } = parseRef(ref)
  return {
    ref, version, layer: publisher === 'quoc-gia' ? 'quoc-gia' : 'tinh', file: `${code}-${publisher}-${version}.tar.gz`,
    name: 'Chứng thực bản sao', effectiveFrom: '2026-01-01', reviewed: false, legislation: [ARTICLE.id], ...over,
  }
}
const source = (name, publisher, packages, over) => ({
  id: name, name, url: `http://${name}`, publisher_id: publisher, enabled: true, catalog: { publisher: { id: publisher, name: `Nhà ${publisher}` }, packages }, ...over,
})
const DN_REF = `${CODE}/dong-nai@1.0.0`
const trustedNames = [{ id: 'hcm', name: 'Sở TP.HCM' }, { id: 'quoc-gia', name: 'Bộ Tư pháp' }, { id: 'tay-ninh', name: 'Sở Tây Ninh' }]

test('available lists enabled sources once per ref, marks installed and trusted, hides this instance', async () => {
  const w = world({
    trusted: trustedNames,
    installations: [{ service_code: CODE, package_ref: NATIONAL_REF }],
    catalogs: [
      source('a', 'quoc-gia', [entry(NATIONAL_REF), entry(REF), entry(DN_REF)]),
      source('b', 'quoc-gia', [entry(NATIONAL_REF, { name: 'Tên khác' })]),
      source('c', 'tay-ninh', [entry('1.001193/tay-ninh@2.1.0', { name: 'Khai sinh', reviewed: true })], { enabled: false }),
      source('d', 'tay-ninh', [], { catalog: null, last_error: 'Không kết nối được' }),
    ],
  })
  const rows = await w.store.available('')
  assert.deepEqual(rows.map((r) => r.ref), [NATIONAL_REF, DN_REF])
  assert.deepEqual(rows[0], {
    ref: NATIONAL_REF, code: CODE, name: 'Chứng thực bản sao', publisher: 'quoc-gia', publisherName: 'Bộ Tư pháp', layer: 'quoc-gia', version: '1.0.0',
    effectiveFrom: '2026-01-01', reviewed: false, legalOk: true, sourceName: 'a', installed: true, trusted: true,
  })
  assert.deepEqual([rows[1].installed, rows[1].trusted, rows[1].publisherName], [false, false, 'dong-nai'])
})

test('available matches the query on name or code, ignoring case and diacritics case', async () => {
  const w = world({ trusted: trustedNames, catalogs: [source('a', 'quoc-gia', [entry(NATIONAL_REF), entry('1.001193/quoc-gia@1.0.0', { name: 'Đăng ký khai sinh' })])] })
  const refs = async (q) => (await w.store.available(q)).map((r) => r.ref)
  assert.deepEqual(await refs('CHỨNG THỰC'), [NATIONAL_REF])
  assert.deepEqual(await refs('đăng ký'), ['1.001193/quoc-gia@1.0.0'])
  assert.deepEqual(await refs('1.001193'), ['1.001193/quoc-gia@1.0.0'])
  assert.deepEqual(await refs('zzz'), [])
  assert.equal((await refs(undefined)).length, 2)
})

test('legalOk is false when a citation is replaced in this instance', async () => {
  const replaced = [{ id: ARTICLE.id, replaced_by: 'luat-chung-thuc/dieu-9' }, { id: 'luat-chung-thuc/dieu-9', replaced_by: null }]
  const w = world({
    trusted: trustedNames, articles: replaced,
    catalogs: [source('a', 'quoc-gia', [
      entry(NATIONAL_REF), entry('1.001193/quoc-gia@1.0.0', { legislation: ['luat-chung-thuc/dieu-9'] }), entry('2.000001/quoc-gia@1.0.0', { legislation: [] }),
    ])],
  })
  assert.deepEqual((await w.store.available('')).map((r) => r.legalOk), [false, true, true])
})

test('installed joins installations to their package, and lists unpackaged and pulled', async () => {
  const hcm = provincePackage()
  const national = nationalPackage()
  const w = world({
    installations: [{ service_code: CODE, package_ref: REF, national_ref: NATIONAL_REF, previous: null }],
    packages: [
      heldRow(hcm, { name: 'Chứng thực bản sao', layer: 'tinh', effective_from: '2026-01-01', reviewed: false }),
      heldRow(national, { name: 'Chứng thực bản sao', layer: 'quoc-gia', effective_from: '2026-01-01', reviewed: false }),
      { code: '1.001193', publisher_id: 'quoc-gia', version: '1.0.0', name: 'Khai sinh', layer: 'quoc-gia', effective_from: '2026-01-01', reviewed: false },
      { code: '1.001193', publisher_id: 'hcm', version: '1.0.0', name: 'Khai sinh', layer: 'tinh', effective_from: '2026-01-01', reviewed: false },
    ],
    services: [{ code: CODE, name: 'Chứng thực', status: 'xuat-ban' }, { code: '9.000001', name: 'Thử', status: 'xuat-ban' }, { code: '9.000002', name: 'Nháp', status: 'nhap' }],
  })
  const res = await w.store.installed()
  assert.deepEqual(res.packages.map((p) => [p.service_code, p.package_ref, p.package?.name, p.package?.layer]), [[CODE, REF, 'Chứng thực bản sao', 'tinh']])
  assert.deepEqual(res.unpackaged, [{ code: '9.000001', name: 'Thử' }])
  assert.deepEqual(res.pulled.map((p) => p.ref), ['1.001193/quoc-gia@1.0.0'])
})

test('available skips a dataset cached before the catalog carried name, date, review and citations', async () => {
  const stale = { ref: '1.001193/quoc-gia@1.0.0', version: '1.0.0', layer: 'quoc-gia', file: '1.001193-quoc-gia-1.0.0.tar.gz' }
  const w = world({ trusted: trustedNames, catalogs: [source('old', 'quoc-gia', [stale]), source('new', 'quoc-gia', [entry(NATIONAL_REF)])] })
  assert.deepEqual((await w.store.available('')).map((r) => r.ref), [NATIONAL_REF])
  assert.deepEqual((await w.store.available('khai')).map((r) => r.ref), [])
})

test('a step line never carries the text of an unexpected error', async () => {
  const w = world({ sources: { ...hcmSource(), ...nationalSource() } })
  w.faults.put = new Error('S3 put: HTTP 500 at http://10.0.0.7:8333')
  const seen = []
  await assert.rejects(w.store.install({ ref: REF }, 'quantri', { onStep: (s) => seen.push(s) }), /S3 put/)
  assert.deepEqual(seen.at(-1), { step: 'deploy', status: 'failed', message: 'Lỗi hệ thống, vui lòng thử lại' })
  assert.equal(JSON.stringify(seen).includes('10.0.0.7'), false)
})

const SEEDED = {
  '@type': 'GovernmentService', identifier: CODE, name: 'Chứng thực bản sao', ...nationalYaml(), legislation: [ARTICLE.id],
  'x:fields': FIELDS, 'x:issuesCertificate': false,
}
const asInstance = (t, id, key) => {
  const env = { ...process.env }
  t.after(() => { process.env = env })
  process.env = { ...env, INSTANCE_ID: id, PACKAGE_SIGNING_SEED: Buffer.alloc(32, key).toString('base64') }
}
const heldNational = (bytes = nationalPackage()) => {
  const row = heldRow(bytes, { layer: 'quoc-gia', based_on: { quoc_gia: null, tinh: null } })
  return { packages: [row], files: { [row.storage_key]: bytes } }
}
// The package the last release stored, read back from the archive itself.
const signed = (w) => readPackage(w.stored.get(puts(w).at(-1)))

test('releasing a seeded service with a stored national package links it', async (t) => {
  asInstance(t, 'hcm', 1)
  const w = world({ ...heldNational(), services: [{ code: CODE, status: 'xuat-ban', jsonld: SEEDED, draft: null }] })
  const res = await w.store.release(SEEDED, 'quantri')
  assert.deepEqual(res, { code: CODE, processKey: 'svc-2-000815', ref: '2.000815/hcm@1.0.0' })
  const { manifest: m, data } = signed(w)
  assert.equal(m.dua_tren.quoc_gia, '2.000815/quoc-gia@1.0.0')
  assert.deepEqual([m.dua_tren.tinh, m.nha_phat_hanh, m.lop, m.hieu_luc_tu, m.tham_dinh], [null, 'hcm', 'tinh', todayVN(), false])
  assert.equal(data['thu-tuc.yaml'], undefined)
  assert.equal(w.tables.installations[0].package_ref, '2.000815/hcm@1.0.0')
  assert.equal(w.tables.installations[0].national_ref, NATIONAL_REF)
  assert.equal(w.tables.services[0].status, 'xuat-ban')
  assert.equal(w.calls.some((c) => c.label.startsWith('download')), false)
})

test('customising an installed foreign package records where it came from', async (t) => {
  asInstance(t, 'dong-nai', 3)
  const national = heldNational()
  const running = { ...SEEDED, 'x:flow': FLOW }
  const draft = { ...running, 'x:flow': [{ ...FLOW[0], so_gio: 6 }] }
  const w = world({
    trusted: [{ id: 'hcm', public_key: hcmKey.publicKey }, { id: 'quoc-gia', public_key: nationalKey.publicKey }, { id: 'dong-nai', public_key: foreignKey.publicKey }],
    installations: [{ service_code: CODE, package_ref: REF, national_ref: NATIONAL_REF, previous: null }],
    packages: [...national.packages, heldRow(provincePackage(), { layer: 'tinh', based_on: { quoc_gia: NATIONAL_REF, tinh: null } })],
    files: national.files,
    services: [{ code: CODE, status: 'xuat-ban', jsonld: running, draft }],
  })
  assert.equal((await w.store.release(draft, 'quantri.dongnai')).ref, '2.000815/dong-nai@1.0.0')
  assert.deepEqual(signed(w).manifest.dua_tren, { quoc_gia: NATIONAL_REF, tinh: REF })
  assert.deepEqual(signed(w).data['luong.yaml'].buoc, draft['x:flow'])
  assert.equal(w.tables.installations[0].previous, REF)
  // A later release of its own package keeps naming the package it was first based on.
  assert.equal((await w.store.release(draft, 'quantri.dongnai')).ref, '2.000815/dong-nai@1.1.0')
  assert.deepEqual(signed(w).manifest.dua_tren, { quoc_gia: NATIONAL_REF, tinh: REF })
})

test('a second release bumps the minor version', async (t) => {
  asInstance(t, 'hcm', 1)
  const w = world({ ...heldNational(), services: [{ code: CODE, status: 'xuat-ban', jsonld: SEEDED, draft: null }] })
  assert.equal((await w.store.release(SEEDED, 'quantri')).ref, '2.000815/hcm@1.0.0')
  assert.equal((await w.store.release(SEEDED, 'quantri')).ref, '2.000815/hcm@1.1.0')
  assert.deepEqual(signed(w).manifest.dua_tren, { quoc_gia: NATIONAL_REF, tinh: null })
  assert.equal(w.tables.installations[0].package_ref, '2.000815/hcm@1.1.0')
  assert.equal(w.tables.installations[0].previous, '2.000815/hcm@1.0.0')
})

test('the next version follows the highest held one, compared as numbers', async (t) => {
  asInstance(t, 'hcm', 1)
  const own = (version) => ({ code: CODE, publisher_id: 'hcm', version, layer: 'tinh', based_on: { quoc_gia: null, tinh: null } })
  const w = world({ packages: [own('1.9.0'), own('1.10.0'), own('1.2.0')], services: [{ code: CODE, status: 'nhap', jsonld: SEEDED, draft: null }] })
  assert.equal((await w.store.release(SEEDED, 'quantri')).ref, '2.000815/hcm@1.11.0')
})

test('without a national layer the package carries thu-tuc.yaml', async (t) => {
  asInstance(t, 'hcm', 1)
  const own = { ...SEEDED, processingTime: 'P2D' }
  const w = world({ services: [{ code: CODE, status: 'nhap', jsonld: own, draft: null }] })
  assert.equal((await w.store.release(own, 'quantri')).ref, '2.000815/hcm@1.0.0')
  const { manifest: m, data } = signed(w)
  assert.deepEqual(m.dua_tren, { quoc_gia: null, tinh: null })
  assert.equal(data['thu-tuc.yaml'].processingTime, 'P2D')
  assert.deepEqual(data['thu-tuc.yaml'].legislation, [{ id: ARTICLE.id, trich: ARTICLE.text }])
  assert.equal(w.tables.installations[0].national_ref, null)
})

test('a locked change is refused with the list of errors and nothing is built', async (t) => {
  asInstance(t, 'hcm', 1)
  const changed = { ...SEEDED, processingTime: 'P2D', documentsRequired: [] }
  const w = world({ ...heldNational(), services: [{ code: CODE, status: 'xuat-ban', jsonld: SEEDED, draft: changed }] })
  await assert.rejects(w.store.release(changed, 'quantri'), (e) => e.status === 400 && e.errors.length === 2
    && e.errors.includes('Thời hạn do lớp quốc gia quy định, tỉnh không được đổi') && e.errors.includes('Giấy tờ do lớp quốc gia quy định, tỉnh không được đổi'))
  assert.deepEqual(puts(w), [])
  assert.deepEqual(writesTo(w.calls, NOTHING), [])
})

test('a service without x:flow gets the default flow', async (t) => {
  asInstance(t, 'hcm', 1)
  const w = world({ ...heldNational(), services: [{ code: CODE, status: 'xuat-ban', jsonld: SEEDED, draft: null }] })
  await w.store.release(SEEDED, 'quantri')
  const expected = defaultFlow('P1D')
  assert.equal(expected.length, 3)
  assert.deepEqual(signed(w).data['luong.yaml'].buoc, expected)
  assert.deepEqual(w.tables.services[0].jsonld['x:flow'], expected)
})

test('a release is verified like any package: an untrusted own key is refused', async (t) => {
  asInstance(t, 'dong-nai', 3)
  const w = world({ ...heldNational(), services: [{ code: CODE, status: 'xuat-ban', jsonld: SEEDED, draft: null }] })
  await assert.rejects(w.store.release(SEEDED, 'quantri'), (e) => e.status === 400 && /chưa được tin cậy/.test(e.message))
  assert.deepEqual(writesTo(w.calls, ['services', 'deployments', 'installations', 'packages']), [])
  assert.equal(refused(w).at(-1).package_ref, '2.000815/dong-nai@1.0.0')
})

test('packageInfo names the national layer a release would use and the fields it locks', async () => {
  const w = world({
    ...heldNational(),
    installations: [{ service_code: '9.000001', package_ref: '9.000001/hcm@1.0.0', national_ref: null, previous: null }],
  })
  const info = await w.store.packageInfo()
  const { national, ...rest } = info.get(CODE)
  assert.deepEqual(rest, { ref: null, nationalRef: NATIONAL_REF, locked: LOCKED_FIELDS, foreign: false })
  assert.deepEqual(Object.keys(national), LOCKED_FIELDS)
  assert.deepEqual([national.identifier, national.name, national.processingTime, national['x:jurisdiction']], [CODE, 'Chứng thực bản sao', 'P1D', 'bat-ky'])
  assert.deepEqual(national.documentsRequired, nationalYaml().documentsRequired)
  assert.deepEqual(info.get('9.000001'), { ref: '9.000001/hcm@1.0.0', nationalRef: null, locked: [], national: null, foreign: false })
  assert.equal(info.has('1.001193'), false)
  assert.ok(LOCKED_FIELDS.includes('processingTime') && !LOCKED_FIELDS.includes('legislation') && !LOCKED_FIELDS.includes('offers'))
})

test('packageInfo marks a running package of another publisher as foreign', async (t) => {
  asInstance(t, 'dong-nai', 3)
  const w = world({ ...heldNational(), installations: [{ service_code: CODE, package_ref: REF, national_ref: NATIONAL_REF, previous: null }] })
  const entry = (await w.store.packageInfo()).get(CODE)
  assert.deepEqual([entry.ref, entry.foreign, entry.national.processingTime], [REF, true, 'P1D'])
})

test('packageInfo logs a national layer it cannot read and keeps the fields locked', async () => {
  const w = world({ packages: heldNational().packages })
  const entry = (await w.store.packageInfo()).get(CODE)
  assert.deepEqual([entry.nationalRef, entry.locked, entry.national], [NATIONAL_REF, LOCKED_FIELDS, null])
  assert.equal(w.errors.some(([, message]) => message === 'national layer unreadable for the Studio'), true)
})

test('a release refused before install is written to the ledger as tu-choi', async (t) => {
  asInstance(t, 'hcm', 1)
  const changed = { ...SEEDED, processingTime: 'P2D' }
  const w = world({ ...heldNational(), services: [{ code: CODE, status: 'xuat-ban', jsonld: SEEDED, draft: changed }] })
  await assert.rejects(w.store.release(changed, 'quantri'), { status: 400 })
  assert.deepEqual(refused(w).map((e) => [e.package_ref, e.actor]), [['2.000815/hcm@1.0.0', 'quantri']])
  assert.match(refused(w)[0].reason, /Thời hạn/)
})

test('a release whose national layer cannot be obtained is refused and logged', async (t) => {
  asInstance(t, 'hcm', 1)
  const w = world({
    installations: [{ service_code: CODE, package_ref: '2.000815/hcm@1.0.0', national_ref: NATIONAL_REF, previous: null }],
    packages: [{ code: CODE, publisher_id: 'hcm', version: '1.0.0', layer: 'tinh', based_on: { quoc_gia: NATIONAL_REF, tinh: null } }],
  })
  await assert.rejects(w.store.release(SEEDED, 'quantri'), { status: 404 })
  assert.deepEqual(refused(w).map((e) => e.package_ref), ['2.000815/hcm@1.1.0'])
  assert.deepEqual(puts(w), [])
})
