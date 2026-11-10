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
import { X509Certificate, sign } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { stringify } from 'yaml'
import { buildPackage, fingerprintOf, keyFromSeed, parseRef, readPackage, resignPackage, verifyPackage } from './package.js'
import { packTar, unpackTar } from './tar.js'
import { STEPS, createPackageStore, todayVN } from './packageStore.js'
import { startPackageTicker } from './workers.js'
import { LOCKED_FIELDS, defaultFlow } from './layers.js'

const CODE = '2.000815'
const fx = (name) => readFileSync(new URL(`./fixtures/pki/${name}.pem`, import.meta.url), 'utf8')
const ROOTS = [fx('goc')]
// A stand-in for the OpenBao signer: the fixture leaf key signs, the chain is the leaf then its CA.
const chainSigner = (leaf, key, ca) => {
  const pem = fx(`${key}.key`)
  return { sign: (bytes) => sign('sha256', bytes, pem).toString('base64'), chainPem: fx(leaf) + (ca ? fx(ca) : '') }
}
const hcmKey = chainSigner('nha-phat-hanh-hcm', 'nha-phat-hanh-hcm', 'tinh-hcm')
const expiredHcmKey = chainSigner('nha-phat-hanh-hcm-het-han', 'nha-phat-hanh-hcm', 'tinh-hcm')
const nationalKey = chainSigner('bo', 'bo')
const dongNaiKey = chainSigner('nha-phat-hanh-dong-nai', 'nha-phat-hanh-dong-nai', 'tinh-dong-nai')
// A valid chain over a signature made with another key: a forgery.
const forgedHcm = { ...hcmKey, sign: nationalKey.sign }
const forgedNational = { ...nationalKey, sign: hcmKey.sign }
// An Ed25519 publisher outside the tree, trusted only through trusted_publishers.
const foreignKey = keyFromSeed(Buffer.alloc(32, 3).toString('base64'))
const SIGNERS = { hcm: hcmKey, 'dong-nai': dongNaiKey }
const HCM_CN = 'Sở Tư pháp TP.HCM'
const ARTICLE = { id: 'luat-chung-thuc/dieu-5', text: 'Điều 5. Thẩm quyền chứng thực bản sao từ bản chính.' }
const NATIONAL_REF = `${CODE}/quoc-gia@1.0.0`
const REF = `${CODE}/hcm@1.0.0`
const FLOW = defaultFlow('P1D')
const SHORTER_FLOW = FLOW.map((step, i) => ({ ...step, so_gio: [1.5, 3, 1.5][i] }))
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
function world({ sources = {}, services = [], installations = [], packages = [], trusted = [], files = {}, catalogs = [], articles, laws = [], pki, crl } = {}) {
  const calls = []
  const events = []
  const stored = new Map(Object.entries(files))
  const errors = []
  const bpmn = []
  const sync = { count: 0, fail: null }
  const faults = { events: null, put: null, installations: null, onRead: null }
  const keys = { packages: ['code', 'publisher_id', 'version'], services: ['code'], installations: ['service_code'], trusted_publishers: ['id'], package_sources: ['url'] }
  const tables = {
    law_articles: articles ?? [ARTICLE],
    laws,
    services,
    installations,
    packages,
    package_sources: catalogs,
    trusted_publishers: trusted,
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
    const filters = query.split('&').map((q) => q.split('=eq.')).filter((f) => f.length === 2).map(([k, v]) => [k, decodeURIComponent(v)])
    const notNull = [...query.matchAll(/(\w+)=not\.is\.null/g)].map((m) => m[1])
    const atMost = [...query.matchAll(/(\w+)=lte\.([^&]+)/g)].map((m) => [m[1], decodeURIComponent(m[2])])
    const hits = () => tables[table].filter((row) => filters.every(([k, v]) => String(row[k]) === v) && notNull.every((k) => row[k] != null)
      && atMost.every(([k, v]) => row[k] != null && String(row[k]) <= v))
    if (method === 'GET') {
      faults.onRead?.(table)
      return hits()
    }
    if (table === 'installations' && faults.installations) throw faults.installations
    if (method === 'PATCH') {
      for (const row of hits()) Object.assign(row, opts.body)
      return null
    }
    if (method === 'DELETE') {
      for (const row of hits()) tables[table].splice(tables[table].indexOf(row), 1)
      return null
    }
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
      if (faults.put && (faults.putKey ?? key) === key) throw faults.put
      calls.push({ label: `PUT file ${key}`, method: 'PUT', path: key })
      stored.set(key, bytes)
    },
    getFile: async (key) => new Response(stored.get(key)),
    sync: async () => { sync.count += 1; if (sync.fail) throw sync.fail },
    sources: {
      catalogs: async () => tables.package_sources,
      locate: async (ref) => Object.keys(sources).filter((url) => sources[url].ref === ref),
      // A catalog lists the hashes and chain of the copy it serves; `item` overrides what the bytes say.
      copies: async () => Object.entries(sources).map(([url, s]) => ({ url, ref: s.ref, ...listed(s.bytes), ...s.item })),
      download: async (url) => {
        calls.push({ label: `download ${url}`, method: 'GET', path: url })
        if (sources[url].error) throw sources[url].error
        return sources[url].bytes
      },
    },
    log: { error: (...args) => errors.push(args) },
    pki: pki ?? (() => ({ rootPems: ROOTS, signer: SIGNERS[process.env.INSTANCE_ID ?? 'hcm'] })),
    crl,
  })
  return { calls, events, stored, errors, bpmn, sync, faults, tables, store }
}

const listed = (bytes) => {
  try {
    const { sha256, manifestSha256, chainPem } = readPackage(bytes)
    return { sha256, manifestSha256, chain: chainPem }
  } catch {
    return {}
  }
}
const heldRow = (bytes, over) => {
  const { manifest: m, sha256, manifestSha256 } = readPackage(bytes)
  const file = `${m.ma}-${m.nha_phat_hanh}-${m.phien_ban}.tar.gz`
  return { code: m.ma, publisher_id: m.nha_phat_hanh, version: m.phien_ban, file, sha256, manifest_sha256: manifestSha256, storage_key: `packages/${file}`, origin_url: 'http://held', ...over }
}
const puts = (w) => w.calls.filter((c) => c.method === 'PUT').map((c) => c.path)
const DEFAULT_NATIONAL = await nationalPackage()
const DEFAULT_PROVINCE = await provincePackage()
const nationalSource = (bytes = DEFAULT_NATIONAL) => ({ 'http://b/nat.tar.gz': { ref: NATIONAL_REF, bytes } })
const hcmSource = (bytes = DEFAULT_PROVINCE) => ({ 'http://a/hcm.tar.gz': { ref: REF, bytes } })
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

// The manifest bytes change, the file hashes still match: only the signature can tell.
const tamperManifest = (gz) => {
  const files = unpackTar(gz, { maxBytes: 1e6 })
  files.set('manifest.yaml', Buffer.from(files.get('manifest.yaml').toString().replace('Chứng thực bản sao', 'Chứng thực bản sao giả')))
  return packTar(files)
}
const EXPIRED = `Chứng thư của ${HCM_CN} đã hết hạn ngày 01/01/2021.`

test('installs a chain-signed package from a publisher with no trusted_publishers row', async () => {
  const w = world({ sources: { ...hcmSource(), ...nationalSource() } })
  assert.equal((await w.store.install({ ref: REF }, 'quantri', {})).ref, REF)
  assert.equal(w.calls.some((c) => c.path.includes('trusted_publishers')), false)
  const row = w.tables.packages.find((p) => p.publisher_id === 'hcm')
  const pkg = readPackage(DEFAULT_PROVINCE)
  assert.deepEqual([row.manifest_sha256, row.chain], [pkg.manifestSha256, hcmKey.chainPem])
  assert.deepEqual(row.signer, {
    path: 'chung-thu', cn: HCM_CN, chain: [HCM_CN, 'CA TP.HCM (mô phỏng)', 'Gốc VNeGov (mô phỏng)'], notAfter: new Date(new X509Certificate(fx('nha-phat-hanh-hcm')).validTo).toISOString(),
  })
  assert.equal(w.tables.packages.find((p) => p.publisher_id === 'quoc-gia').signer.cn, 'Bộ Tư pháp (mô phỏng)')
})

test('a changed byte is refused and written to the ledger with the CN message', async () => {
  const w = world({ sources: nationalSource() })
  await assert.rejects(w.store.install({ upload: tamperManifest(DEFAULT_PROVINCE) }, 'quantri', {}), { status: 400 })
  assert.deepEqual(writesTo(w.calls, NOTHING), [])
  assert.deepEqual(refused(w).map((e) => [e.package_ref, e.reason]), [[REF, `Gói đã bị thay đổi sau khi ${HCM_CN} ký.`]])
})

test('an expired certificate blocks a first install but not a rollback to a held package', async (t) => {
  const old = await provincePackage({ key: expiredHcmKey })
  const fresh = world({ sources: nationalSource() })
  await assert.rejects(fresh.store.install({ upload: old }, 'quantri', {}), (e) => e.status === 400 && e.message === EXPIRED)
  assert.deepEqual([writesTo(fresh.calls, NOTHING), refused(fresh).map((e) => e.reason)], [[], [EXPIRED]])

  asInstance(t, 'hcm')
  const w = world({
    ...hold([old], [DEFAULT_NATIONAL]),
    services: [{ code: CODE, status: 'xuat-ban', draft: null }],
    installations: [{ service_code: CODE, package_ref: `${CODE}/hcm@1.1.0`, national_ref: NATIONAL_REF, previous: REF }],
  })
  assert.deepEqual(await w.store.rollback(CODE, 'quantri'), { ref: REF })
  assert.deepEqual([w.tables.installations[0].package_ref, w.events.map((e) => e.kind)], [REF, ['quay-lai']])
})

test('a revoked certificate blocks a first install and the refusal reaches the ledger', async () => {
  const revokedAt = new Date('2026-11-02T03:00:00Z')
  const asked = []
  const crl = { check: async (chain) => { asked.push(Object.keys(chain)); return { state: 'revoked', name: HCM_CN, revokedAt } } }
  const w = world({ sources: nationalSource(), crl })
  const message = `Chứng thư của ${HCM_CN} đã bị thu hồi ngày 02/11/2026.`
  await assert.rejects(w.store.install({ upload: DEFAULT_PROVINCE }, 'quantri', {}), (e) => e.status === 400 && e.message === message)
  assert.deepEqual([writesTo(w.calls, NOTHING), refused(w).map((e) => e.reason)], [[], [message]])
  assert.deepEqual(asked[0], ['leaf', 'ca', 'root'])
})

test('a list nobody can read lets the install go on and marks the signer as not checked', async () => {
  const w = world({ sources: { ...hcmSource(), ...nationalSource() }, crl: { check: async () => ({ state: 'unknown' }) } })
  assert.equal((await w.store.install({ ref: REF }, 'quantri', {})).ref, REF)
  assert.equal(w.tables.packages.find((p) => p.publisher_id === 'hcm').signer.cn, HCM_CN)
})

test('available signature: carries the revocation state of the signer, asked once per chain', async () => {
  const revokedAt = new Date('2026-11-02T03:00:00Z')
  let asked = 0
  const crl = { check: async () => { asked += 1; return { state: 'revoked', name: HCM_CN, revokedAt } } }
  const w = world({ crl, catalogs: [source('a', 'dong-nai', [entry(DN_REF, { chain: dongNaiKey.chainPem }), entry(`${CODE}/dong-nai@1.1.0`, { chain: dongNaiKey.chainPem })])] })
  const rows = await w.store.available('')
  assert.deepEqual(rows.map((r) => r.signature.revocation), Array(2).fill({ state: 'revoked', revokedAt: revokedAt.toISOString() }))
  assert.equal(asked, 1)
})

test('available signature: a list that fails to load is shown as unknown, and no list as nothing', async () => {
  const catalogs = [source('a', 'dong-nai', [entry(DN_REF, { chain: dongNaiKey.chainPem })])]
  const failing = world({ catalogs, crl: { check: async () => { throw new Error('boom') } } })
  assert.deepEqual((await sigOf(failing, DN_REF)).signature.revocation, { state: 'unknown' })
  assert.equal('revocation' in (await sigOf(world({ catalogs }), DN_REF)).signature, false)
})

test('an install whose list could not be read says so in the ledger; a checked one adds no note', async () => {
  const unknown = world({ sources: { ...hcmSource(), ...nationalSource() }, crl: { check: async () => ({ state: 'unknown' }) } })
  await unknown.store.install({ ref: REF }, 'quantri', {})
  assert.match(unknown.events.find((e) => e.kind === 'cai').reason, /Không đọc được danh sách thu hồi/)
  const ok = world({ sources: { ...hcmSource(), ...nationalSource() }, crl: { check: async () => ({ state: 'ok' }) } })
  await ok.store.install({ ref: REF }, 'quantri', {})
  assert.equal(ok.events.find((e) => e.kind === 'cai').reason, null)
})

test('obtain moves past a mirror copy whose certificate expired', async () => {
  const old = await provincePackage({ key: expiredHcmKey })
  const sources = { 'http://mirror/hcm.tar.gz': { ref: REF, bytes: old }, 'http://a/hcm.tar.gz': { ref: REF, bytes: await resignPackage(old, hcmKey) }, ...nationalSource() }
  const w = world({ sources })
  assert.equal((await w.store.install({ ref: REF }, 'quantri', {})).ref, REF)
  const row = w.tables.packages.find((p) => p.publisher_id === 'hcm')
  assert.deepEqual([row.origin_url, row.chain], ['http://a/hcm.tar.gz', hcmKey.chainPem])
  assert.equal(w.errors.filter(([, message]) => message === 'package copy refused').length, 1)
  assert.equal(refused(w).length, 0)
})

test('the same manifest with a later certificate replaces the held copy', async () => {
  const old = await provincePackage({ key: expiredHcmKey })
  const renewed = await resignPackage(old, hcmKey)
  const oldSigner = { path: 'chung-thu', cn: HCM_CN, chain: [], notAfter: '2021-01-01T00:00:00.000Z' }
  const held = hold([old, { signer: oldSigner }], [DEFAULT_NATIONAL])
  const w = world({ ...held })
  await w.store.install({ upload: renewed }, 'quantri', {})
  const row = w.tables.packages.find((p) => p.publisher_id === 'hcm')
  assert.deepEqual([row.sha256, row.manifest_sha256, w.stored.get(row.storage_key)], [readPackage(renewed).sha256, readPackage(old).manifestSha256, renewed])
  assert.ok(new Date(row.signer.notAfter) > new Date(oldSigner.notAfter))
  // The other way round the held copy stays: an older certificate never takes the place of a newer one.
  const back = world({ ...hold([renewed, { signer: row.signer }], [DEFAULT_NATIONAL]) })
  await back.store.install({ upload: old }, 'quantri', {})
  const kept = back.tables.packages.find((p) => p.publisher_id === 'hcm')
  assert.deepEqual([kept.sha256, back.stored.get(kept.storage_key), puts(back)], [readPackage(renewed).sha256, renewed, []])
})

test('install answers 503 while the certificate tree is not ready', async (t) => {
  asInstance(t, 'hcm')
  const w = world({ ...heldNational(), sources: { ...hcmSource(), ...nationalSource() }, pki: () => null, services: [{ code: CODE, status: 'xuat-ban', jsonld: SEEDED, draft: null }] })
  const notReady = (e) => e.status === 503 && e.message === 'Kho khoá chưa sẵn sàng, thử lại sau ít phút'
  await assert.rejects(w.store.install({ ref: REF }, 'quantri', {}), notReady)
  await assert.rejects(w.store.install({ upload: DEFAULT_PROVINCE }, 'quantri', {}), notReady)
  await assert.rejects(w.store.release(SEEDED, 'quantri'), notReady)
  await assert.rejects(w.store.pull(NATIONAL_REF, 'quantri'), notReady)
  assert.deepEqual([writesTo(w.calls, NOTHING), w.events], [[], []], 'a tree still being built is not a refused package')
})

test('each step reports running, then done; a failing step reports failed with the reason', async () => {
  const w = world()
  const seen = []
  await assert.rejects(w.store.install({ upload: tamper(await provincePackage()) }, 'quantri', { onStep: (s) => seen.push(s) }))
  assert.deepEqual(seen.map((s) => `${s.step}:${s.status}`), ['fetch:running', 'fetch:done', 'verify:running', 'verify:failed'])
  assert.match(seen.at(-1).message, /to-khai\.yaml/)
})

test('a tampered package changes nothing and logs tu-choi', async () => {
  const w = world()
  await assert.rejects(w.store.install({ upload: tamper(await provincePackage()) }, 'quantri', {}), { status: 400 })
  assert.deepEqual(writesTo(w.calls, NOTHING), [])
  assert.equal(w.events.at(-1).kind, 'tu-choi')
  assert.equal(w.events.at(-1).actor, 'quantri')
  assert.match(w.events.at(-1).reason, /to-khai\.yaml/)
})

test('an unreadable upload logs khong-ro; a signature failure logs the ref', async () => {
  const w = world()
  await assert.rejects(w.store.install({ upload: tamper(await provincePackage()) }, 'quantri', {}))
  assert.equal(w.events.at(-1).package_ref, 'khong-ro')
  await assert.rejects(w.store.install({ upload: await provincePackage({ key: forgedHcm }) }, 'quantri', {}), { status: 400 })
  assert.equal(w.events.at(-1).package_ref, REF)
})

test('a tu-choi reason is cut to 500 characters', async () => {
  const w = world({ sources: nationalSource() })
  const flow = Array.from({ length: 12 }, (_, i) => ({ ma: 'x', ten: `Bước ${i}`, vai: 'sai-vai', so_gio: 1 }))
  await assert.rejects(w.store.install({ upload: await provincePackage({ flow }) }, 'quantri', {}))
  assert.equal(w.events.at(-1).reason.length, 500)
})

test('a failure to record tu-choi is logged and the original error survives', async () => {
  const w = world()
  w.faults.events = new Error('ledger down')
  await assert.rejects(w.store.install({ upload: tamper(await provincePackage()) }, 'quantri', {}), (e) => e.status === 400 && /to-khai/.test(e.message))
  assert.equal(w.errors.length, 1)
})

test('an unknown publisher outside the tree is refused and the message says to check its fingerprint', async () => {
  const w = world({ sources: nationalSource() })
  const upload = await provincePackage({ key: foreignKey, manifestOver: { nha_phat_hanh: 'ngoai-x' } })
  await assert.rejects(w.store.install({ upload }, 'quantri', {}), (e) => e.status === 400 && /"ngoai-x" chưa được tin cậy.*dấu vân tay/.test(e.message))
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
  const w = world({ sources: { 'http://a/x.tar.gz': { ref: `${CODE}/hcm@2.0.0`, bytes: await provincePackage() }, ...nationalSource() } })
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
  const bytes = await provincePackage()
  const row = heldRow(bytes)
  const w = world({ sources: nationalSource(), packages: [row], files: { [row.storage_key]: bytes } })
  await w.store.install({ ref: REF }, 'quantri', {})
  assert.deepEqual(puts(w), ['packages/2.000815-quoc-gia-1.0.0.tar.gz'])
  assert.equal(w.tables.installations[0].package_ref, REF)
})

test('the same bytes uploaded again count as held and are not rewritten', async () => {
  const bytes = await provincePackage()
  const row = heldRow(bytes)
  const w = world({ sources: nationalSource(), packages: [row], files: { [row.storage_key]: bytes } })
  await w.store.install({ upload: bytes }, 'quantri', {})
  assert.deepEqual(puts(w), ['packages/2.000815-quoc-gia-1.0.0.tar.gz'])
  assert.equal(w.tables.packages.find((p) => p.publisher_id === 'hcm').origin_url, 'http://held')
})

test('a different manifest under the same ref is still 409', async () => {
  const bytes = await provincePackage()
  const row = heldRow(bytes)
  const installations = [{ service_code: CODE, package_ref: REF, previous: null }]
  const services = [{ code: CODE, status: 'xuat-ban', draft: null }]
  const w = world({ sources: nationalSource(), packages: [row], files: { [row.storage_key]: bytes }, installations, services })
  const other = await provincePackage({ fields: [{ id: 'other_name', label: 'Tên khác', type: 'text', required: true }] })
  await assert.rejects(w.store.install({ built: other }, 'quantri', { overwrite: true }), (e) => e.status === 409 && !e.overwrite && /không đổi/.test(e.message))
  assert.deepEqual(writesTo(w.calls, NOTHING), [])
  assert.deepEqual(puts(w), [])
  assert.equal(w.stored.get(row.storage_key), bytes)
  assert.equal(w.events.at(-1).kind, 'tu-choi')
})

test('a package whose file name is taken by another ref answers 409 and leaves that archive alone', async () => {
  const victimBytes = await provincePackage({ key: foreignKey, manifestOver: { ma: '2.000815-dong', nha_phat_hanh: 'nai', dua_tren: { quoc_gia: null, tinh: null } }, thuTuc: nationalYaml() })
  const victim = heldRow(victimBytes)
  const w = world({ packages: [victim], files: { [victim.storage_key]: victimBytes } })
  const collider = await provincePackage({ key: dongNaiKey, manifestOver: { nha_phat_hanh: 'dong-nai', dua_tren: { quoc_gia: null, tinh: null } }, thuTuc: nationalYaml() })
  await assert.rejects(w.store.install({ upload: collider }, 'quantri', {}), (e) => e.status === 409 && e.message.includes('2.000815-dong/nai@1.0.0'))
  assert.deepEqual(writesTo(w.calls, NOTHING), [])
  assert.deepEqual(puts(w), [])
  assert.equal(w.stored.get(victim.storage_key), victimBytes)
})

test('a forged copy on the first source does not stop a good copy on the next', async () => {
  const sources = { 'http://evil/hcm.tar.gz': { ref: REF, bytes: await provincePackage({ key: forgedHcm }) }, ...hcmSource(), ...nationalSource() }
  const w = world({ sources })
  const seen = []
  assert.equal((await w.store.install({ ref: REF }, 'quantri', { onStep: (s) => seen.push(`${s.step}:${s.status}`) })).ref, REF)
  assert.equal(w.tables.packages.find((p) => p.publisher_id === 'hcm').origin_url, 'http://a/hcm.tar.gz')
  assert.deepEqual(seen.slice(0, 4), ['fetch:running', 'fetch:done', 'verify:running', 'verify:done'])
  assert.equal(refused(w).length, 0)
})

test('a copy of another package on the first source does not stop a good copy on the next', async () => {
  const wrong = await provincePackage({ manifestOver: { phien_ban: '9.0.0' } })
  const w = world({ sources: { 'http://wrong/hcm.tar.gz': { ref: REF, bytes: wrong }, ...hcmSource(), ...nationalSource() } })
  assert.equal((await w.store.install({ ref: REF }, 'quantri', {})).ref, REF)
})

test('when every copy fails the last error is reported with how many were tried', async () => {
  const sources = {
    'http://down/hcm.tar.gz': { ref: REF, error: new Error('Không kết nối được') },
    'http://evil/hcm.tar.gz': { ref: REF, bytes: await provincePackage({ key: forgedHcm }) },
  }
  const w = world({ sources })
  const seen = []
  await assert.rejects(w.store.install({ ref: REF }, 'quantri', { onStep: (s) => seen.push(s) }), (e) => e.status === 400 && e.message === `Gói đã bị thay đổi sau khi ${HCM_CN} ký. (đã thử 2 bản)`)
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
  const bytes = await provincePackage()
  const row = heldRow(bytes)
  const w = world({ sources: { ...hcmSource(bytes), ...nationalSource() }, packages: [row], files: { [row.storage_key]: Buffer.from('hỏng') } })
  assert.equal((await w.store.install({ ref: REF }, 'quantri', {})).ref, REF)
  assert.equal(w.stored.get(row.storage_key), bytes)
})

test('a corrupt held copy with no source left refuses, naming one try', async () => {
  const row = heldRow(await provincePackage())
  const w = world({ packages: [row], files: { [row.storage_key]: Buffer.from('hỏng') } })
  await assert.rejects(w.store.install({ ref: REF }, 'quantri', {}), (e) => e.status === 400 && /đã thử 1 bản/.test(e.message))
})

test('a corrupt held copy is not replaced by different bytes from a source', async () => {
  const row = heldRow(await provincePackage())
  const other = await provincePackage({ fields: [{ id: 'other_name', label: 'Tên khác', type: 'text', required: true }] })
  const w = world({ sources: { ...hcmSource(other), ...nationalSource() }, packages: [row], files: { [row.storage_key]: Buffer.from('hỏng') } })
  await assert.rejects(w.store.install({ ref: REF }, 'quantri', {}), { status: 409 })
  assert.deepEqual(puts(w), [])
})

test('a package with no national base installs from its own thu-tuc.yaml', async () => {
  const w = world()
  const upload = await provincePackage({ manifestOver: { dua_tren: { quoc_gia: null, tinh: null } }, thuTuc: nationalYaml({ processingTime: 'P2D' }) })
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
  const bytes = await nationalPackage()
  const row = heldRow(bytes)
  const w = world({ packages: [row], files: { [row.storage_key]: bytes } })
  await w.store.install({ upload: await provincePackage() }, 'quantri', {})
  assert.equal(w.calls.some((c) => c.label.startsWith('download')), false)
  assert.deepEqual(puts(w), ['packages/2.000815-hcm-1.0.0.tar.gz'])
})

test('a national base with bytes other than the held ones stops the install', async () => {
  const row = heldRow(await nationalPackage())
  const other = await nationalPackage({ thuTuc: { processingTime: 'P2D' } })
  const w = world({ sources: nationalSource(other), packages: [row], files: { [row.storage_key]: Buffer.from('hỏng') } })
  await assert.rejects(w.store.install({ upload: await provincePackage() }, 'quantri', {}), (e) => e.status === 409 && /không đổi/.test(e.message))
  assert.deepEqual(writesTo(w.calls, NOTHING), [])
  assert.deepEqual(puts(w), [])
})

test('a national base whose file name is taken by another ref stops the install', async () => {
  const held = { ...heldRow(await nationalPackage()), code: '2.000815-quoc', publisher_id: 'gia' }
  const w = world({ sources: nationalSource(), packages: [held] })
  await assert.rejects(w.store.install({ upload: await provincePackage() }, 'quantri', {}), { status: 409 })
  assert.deepEqual(puts(w), [])
})

test('a tampered national base stops the install', async () => {
  const forged = await nationalPackage({ key: forgedNational })
  const w = world({ sources: { ...hcmSource(), ...nationalSource(forged) } })
  await assert.rejects(w.store.install({ ref: REF }, 'quantri', {}), { status: 400 })
  assert.deepEqual(writesTo(w.calls, NOTHING), [])
  assert.equal(w.events.at(-1).kind, 'tu-choi')
})

test('a forged base on one source does not stop a good copy on the next', async () => {
  const sources = {
    'http://evil/nat.tar.gz': { ref: NATIONAL_REF, bytes: await nationalPackage({ key: forgedNational }) },
    ...nationalSource(),
  }
  const w = world({ sources })
  await w.store.install({ upload: await provincePackage() }, 'quantri', {})
  assert.equal(w.tables.packages.find((p) => p.publisher_id === 'quoc-gia').origin_url, 'http://b/nat.tar.gz')
})

test('a base that is not a national package of the same procedure is refused', async () => {
  const provinceAsBase = await buildPackage(manifest({ dua_tren: { quoc_gia: null, tinh: null } }), new Map([['thu-tuc.yaml', yaml(nationalYaml())], ...provinceFiles()]), hcmKey)
  const w = world({ sources: { 'http://b/x.tar.gz': { ref: REF, bytes: provinceAsBase } } })
  const basedOnProvince = await provincePackage({ manifestOver: { phien_ban: '2.0.0', dua_tren: { quoc_gia: REF, tinh: null } } })
  await assert.rejects(w.store.install({ upload: basedOnProvince }, 'quantri', {}), (e) => e.status === 400 && /quốc gia/.test(e.message))

  const otherProcedure = await provincePackage({ manifestOver: { dua_tren: { quoc_gia: '9.000001/quoc-gia@1.0.0', tinh: null } } })
  await assert.rejects(w.store.install({ upload: otherProcedure }, 'quantri', {}), { status: 400 })
  assert.deepEqual(writesTo(w.calls, NOTHING), [])
})

test('a guard failure deploys nothing', async () => {
  const w = world({ sources: nationalSource() })
  const flow = FLOW.map((step, i) => (i ? step : { ...step, so_gio: 100 }))
  await assert.rejects(w.store.install({ upload: await provincePackage({ flow }) }, 'quantri', {}), (e) => e.status === 400 && e.errors.some((m) => /vượt/.test(m)))
  assert.deepEqual(writesTo(w.calls, NOTHING), [])
  assert.equal(w.events.at(-1).kind, 'tu-choi')
})

test('an excerpt that is not verbatim in this instance\'s law text is refused', async () => {
  const w = world({ sources: nationalSource(await nationalPackage({ thuTuc: { legislation: [{ id: ARTICLE.id, trich: 'Câu không có trong luật' }] } })) })
  await assert.rejects(w.store.install({ upload: await provincePackage() }, 'quantri', {}), (e) => e.status === 400 && e.errors.some((m) => /nguyên văn/.test(m)))
  assert.deepEqual(writesTo(w.calls, NOTHING), [])
})

test('a reserved field id in a signed package is refused', async () => {
  const w = world({ sources: nationalSource() })
  const fields = [{ id: 'initiator', label: 'Người nộp', type: 'text', required: true }]
  await assert.rejects(w.store.install({ upload: await provincePackage({ fields }) }, 'quantri', {}), (e) => e.status === 400 && e.errors.some((m) => /initiator/.test(m)))
  assert.deepEqual(writesTo(w.calls, NOTHING), [])
})

test('a label with markup is escaped in the BPMN', async () => {
  const w = world({ sources: nationalSource() })
  await w.store.install({ upload: await provincePackage({ fields: [{ id: 'note', label: 'a<b', type: 'text', required: true }] }) }, 'quantri', {})
  assert.match(w.bpmn[0], /name="a&lt;b"/)
})

test('installing a lower version is refused unless kind is quay-lai', async () => {
  const installations = [{ service_code: CODE, package_ref: `${CODE}/hcm@2.0.0`, previous: REF }]
  const services = [{ code: CODE, status: 'xuat-ban', draft: null }]
  const w = world({ sources: nationalSource(), installations, services })
  await assert.rejects(w.store.install({ upload: await provincePackage() }, 'quantri', {}), (e) => e.status === 409 && !e.overwrite)
  await assert.rejects(w.store.install({ upload: await provincePackage() }, 'quantri', { overwrite: true }), { status: 409 })
  assert.deepEqual(writesTo(w.calls, NOTHING), [])
  await w.store.install({ upload: await provincePackage() }, 'quantri', { kind: 'quay-lai' })
  assert.equal(w.events.at(-1).kind, 'quay-lai')
  assert.equal(w.tables.installations[0].package_ref, REF)
  assert.equal(w.tables.installations[0].previous, `${CODE}/hcm@2.0.0`)
})

test('an upgrade keeps the running package as previous; reinstalling the same version does not', async () => {
  const installations = [{ service_code: CODE, package_ref: REF, previous: null }]
  const services = [{ code: CODE, status: 'xuat-ban', draft: null }]
  const w = world({ sources: nationalSource(), installations, services })
  const next = await provincePackage({ manifestOver: { phien_ban: '1.1.0' } })
  await w.store.install({ upload: next }, 'quantri', { kind: 'nang-cap' })
  assert.equal(w.tables.installations[0].previous, REF)
  assert.equal(w.events.at(-1).kind, 'nang-cap')
  await w.store.install({ upload: next }, 'quantri', { kind: 'nang-cap' })
  assert.equal(w.tables.installations[0].previous, REF)
})

test('an unknown kind is refused', async () => {
  await assert.rejects(world().store.install({ upload: await provincePackage() }, 'quantri', { kind: 'go' }), { status: 400 })
})

for (const [name, setup] of [
  ['an unpackaged service', { services: [{ code: CODE, status: 'xuat-ban', draft: null }] }],
  ['another publisher', { services: [{ code: CODE, status: 'xuat-ban', draft: null }], installations: [{ service_code: CODE, package_ref: `${CODE}/dong-nai@9.0.0`, previous: null }] }],
  ['a pending draft', { services: [{ code: CODE, status: 'xuat-ban', draft: { name: 'Đang soạn' } }], installations: [{ service_code: CODE, package_ref: REF, previous: null }] }],
  ['a draft never published', { services: [{ code: CODE, status: 'nhap', draft: { name: 'Mới' } }] }],
]) {
  test(`overwrite: ${name} answers 409, overwrite true proceeds`, async () => {
    const w = world({ sources: nationalSource(), ...setup })
    const upload = await provincePackage()
    await assert.rejects(w.store.install({ upload }, 'quantri', {}), (e) => e.status === 409 && e.overwrite === true)
    assert.deepEqual(writesTo(w.calls, NOTHING), [])
    assert.equal((await w.store.install({ upload }, 'quantri', { overwrite: true })).ref, REF)
  })
}

test('a removed service installs again without asking', async () => {
  const w = world({ sources: nationalSource(), services: [{ code: CODE, status: 'nhap', draft: null }] })
  assert.equal((await w.store.install({ upload: await provincePackage() }, 'quantri', {})).ref, REF)
})

for (const [name, request] of [['ref', { ref: REF }], ['upload', { upload: await provincePackage() }], ['built', { built: await provincePackage() }]]) {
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
  await assert.rejects(w.store.install({ upload: await provincePackage({ key: forgedHcm }) }, 'q', {}))
  await w.store.install({ upload: await provincePackage() }, 'q', {})
  assert.equal(w.tables.installations.length, 1)
})

test('a package effective in the future is refused on a fresh install', async () => {
  const w = world({ sources: nationalSource() })
  await assert.rejects(w.store.install({ upload: await provincePackage({ manifestOver: { hieu_luc_tu: '2099-01-01' } }) }, 'quantri', {}), (e) => e.status === 400 && /2099-01-01/.test(e.message))
  assert.deepEqual(writesTo(w.calls, NOTHING), [])
})

test('a future package may only replace a running one as an upgrade', async () => {
  const installations = [{ service_code: CODE, package_ref: REF, previous: null }]
  const services = [{ code: CODE, status: 'xuat-ban', draft: null }]
  const w = world({ sources: nationalSource(), installations, services })
  const upload = await provincePackage({ manifestOver: { phien_ban: '1.1.0', hieu_luc_tu: '2099-01-01' } })
  await assert.rejects(w.store.install({ upload }, 'quantri', {}), { status: 400 })
  assert.equal((await w.store.install({ upload }, 'quantri', { kind: 'nang-cap' })).ref, `${CODE}/hcm@1.1.0`)
})

test('a package effective today is installed', async () => {
  const w = world({ sources: nationalSource() })
  assert.equal((await w.store.install({ upload: await provincePackage({ manifestOver: { hieu_luc_tu: todayVN() } }) }, 'quantri', {})).ref, REF)
})

test('a failing RAG sync does not fail the install', async () => {
  const w = world({ sources: nationalSource() })
  w.sync.fail = new Error('embedding down')
  assert.equal((await w.store.install({ upload: await provincePackage() }, 'quantri', {})).ref, REF)
  await flush()
  assert.equal(w.sync.count, 1)
  assert.equal(w.errors.length, 1)
})

test('a failed store of the base layer stores nothing of the province package', async () => {
  const w = world({ sources: { ...hcmSource(), ...nationalSource() } })
  w.faults.put = new Error('S3 put: HTTP 500')
  w.faults.putKey = 'packages/2.000815-quoc-gia-1.0.0.tar.gz'
  await assert.rejects(w.store.install({ ref: REF }, 'quantri', {}), /S3 put/)
  await flush()
  await flush()
  assert.deepEqual(puts(w), [])
  assert.deepEqual(writesTo(w.calls, ['packages']), [])
})

test('a storage failure leaves no service behind and is not a refusal', async () => {
  const w = world({ sources: nationalSource() })
  w.faults.put = new Error('S3 put: HTTP 500')
  await assert.rejects(w.store.install({ upload: await provincePackage() }, 'quantri', {}), /S3 put/)
  assert.deepEqual(writesTo(w.calls, NOTHING), [])
  assert.deepEqual(w.events, [])
})

for (const [name, fault] of [['event', 'events'], ['installation', 'installations']]) {
  test(`a failed ${name} write after deploying says the procedure is live and still syncs`, async () => {
    const w = world({ sources: nationalSource() })
    w.faults[fault] = new Error('ghi không được')
    const seen = []
    await assert.rejects(w.store.install({ upload: await provincePackage() }, 'quantri', { onStep: (s) => seen.push(s) }), (e) => /đã chạy/.test(e.message) && e.message.includes(REF))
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

test('a pulled national package is listed as held, so the page stops offering to fetch it', async () => {
  const w = world({ sources: nationalSource(), catalogs: [source('a', 'quoc-gia', [entry(NATIONAL_REF)])] })
  assert.equal((await w.store.available('')).find((r) => r.ref === NATIONAL_REF).held, false)
  await w.store.pull(NATIONAL_REF, 'quantri')
  assert.equal((await w.store.available('')).find((r) => r.ref === NATIONAL_REF).held, true)
})

test('pull of a package already held stores nothing', async () => {
  const bytes = await nationalPackage()
  const row = heldRow(bytes)
  const w = world({ packages: [row], files: { [row.storage_key]: bytes } })
  assert.deepEqual(await w.store.pull(NATIONAL_REF, 'quantri'), { ref: NATIONAL_REF })
  assert.deepEqual(writesTo(w.calls, ['packages']), [])
})

test('pull refuses other bytes under a held ref', async () => {
  const row = heldRow(await nationalPackage())
  const other = await nationalPackage({ thuTuc: { processingTime: 'P2D' } })
  const w = world({ sources: nationalSource(other), packages: [row], files: { [row.storage_key]: Buffer.from('hỏng') } })
  await assert.rejects(w.store.pull(NATIONAL_REF, 'quantri'), { status: 409 })
  assert.deepEqual(puts(w), [])
})

test('pull refuses a forged or non-national package and logs it', async () => {
  const w = world({ sources: nationalSource(await nationalPackage({ key: forgedNational })) })
  await assert.rejects(w.store.pull(NATIONAL_REF, 'quantri'), { status: 400 })
  assert.deepEqual(writesTo(w.calls, ['packages']), [])
  assert.equal(refused(w)[0].package_ref, NATIONAL_REF)
  const province = world({ sources: hcmSource() })
  await assert.rejects(province.store.pull(REF, 'quantri'), { status: 400 })
})

test('installing a quoc-gia package directly is refused and says to pull it', async () => {
  const w = world()
  await assert.rejects(w.store.install({ upload: await nationalPackage() }, 'quantri', {}), (e) => e.status === 400 && /Lấy về/.test(e.message))
  assert.deepEqual(writesTo(w.calls, NOTHING), [])
  assert.equal(w.events.at(-1).kind, 'tu-choi')
})

test('ensureTrust adds the national source without writing any key', async (t) => {
  const env = { ...process.env }
  t.after(() => { process.env = env })
  process.env = { ...env, INSTANCE_ID: 'dong-nai', INSTANCE_NAME: 'Đồng Nai', NATIONAL_SOURCE_URL: 'http://quoc-gia:8000' }
  const w = world()
  await w.store.ensureTrust()
  assert.deepEqual(w.tables.trusted_publishers, [])
  assert.deepEqual(writesTo(w.calls, ['trusted_publishers']), [])
  assert.equal(w.tables.package_sources[0].url, 'http://quoc-gia:8000')
  assert.equal(w.tables.package_sources[0].publisher_id, 'quoc-gia')
  assert.equal(w.tables.package_sources[0].catalog_signed, true)
  Object.assign(w.tables.package_sources[0], { enabled: false, name: 'Bộ, đã đổi tên' })
  await w.store.ensureTrust()
  assert.equal(w.tables.package_sources.length, 1)
  assert.equal(w.tables.package_sources[0].enabled, false, 'a restart must not re-enable a source the operator turned off')
  assert.equal(w.tables.package_sources[0].name, 'Bộ, đã đổi tên', 'a restart leaves the source row alone')
})

test('ensureTrust works with no national source configured', async (t) => {
  const env = { ...process.env }
  t.after(() => { process.env = env })
  process.env = { ...env, NATIONAL_SOURCE_URL: '' }
  const w = world()
  await w.store.ensureTrust()
  assert.deepEqual([w.calls, w.tables.package_sources], [[], []])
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

test('available lists enabled sources once per ref, marks installed, hides this instance', async () => {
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
    ref: NATIONAL_REF, code: CODE, name: 'Chứng thực bản sao', publisher: 'quoc-gia', publisherName: 'quoc-gia', layer: 'quoc-gia', version: '1.0.0',
    effectiveFrom: '2026-01-01', reviewed: false, legalOk: true, legalReplaced: false, legalExpired: false, legalPending: false, sourceName: 'a', installed: true, held: false, provinces: 2,
    signature: { status: 'loi', reason: 'Gói không có chuỗi chứng thư' },
  })
  assert.deepEqual([rows[1].installed, 'trusted' in rows[1], rows[1].publisherName], [false, false, 'dong-nai'])
})

const provincesOf = async (w, ref = NATIONAL_REF) => (await w.store.available('')).find((r) => r.ref === ref).provinces
const provinceCatalogs = () => [
  source('a', 'quoc-gia', [entry(NATIONAL_REF), entry(DN_REF)]),
  // Two datasets of one publisher are one province; a disabled source and a malformed entry add none.
  source('b', 'tay-ninh', [entry(`${CODE}/tay-ninh@1.0.0`), entry(`${CODE}/tay-ninh@1.1.0`), entry('1.001193/tay-ninh@1.0.0')]),
  source('c', 'khac', [entry(`${CODE}/khac@1.0.0`)], { enabled: false }),
  source('d', 'hue', [{ ref: 42 }, { ...entry(`${CODE}/hue@1.0.0`), ref: 'khong-hop-le' }, { name: 'thiếu mã' }, null]),
]

test('provinces counts the publishers holding the code in known catalogs, plus this instance when it runs the code itself', async () => {
  const w = world({ trusted: trustedNames, installations: [{ service_code: CODE, package_ref: REF }], catalogs: provinceCatalogs() })
  assert.equal(await provincesOf(w), 3)
  assert.equal(await provincesOf(w, DN_REF), 3)
  assert.equal(await provincesOf(w, `${CODE}/tay-ninh@1.0.0`), 3)
})

test('this instance does not count when it runs the code on the national package, or runs another code', async () => {
  assert.equal(await provincesOf(world({ trusted: trustedNames, installations: [{ service_code: CODE, package_ref: NATIONAL_REF }], catalogs: provinceCatalogs() })), 2)
  assert.equal(await provincesOf(world({ trusted: trustedNames, installations: [{ service_code: '1.001193', package_ref: '1.001193/hcm@1.0.0' }], catalogs: provinceCatalogs() })), 2)
})

test('a national source does not count as a province, and a code nobody else holds is zero', async () => {
  const w = world({ trusted: trustedNames, catalogs: [source('a', 'quoc-gia', [entry(NATIONAL_REF), entry('1.001193/quoc-gia@1.0.0')])] })
  assert.equal(await provincesOf(w), 0)
  assert.equal(await provincesOf(w, '1.001193/quoc-gia@1.0.0'), 0)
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

const FUTURE_LAW = { slug: 'luat-tuong-lai', effective_from: '2999-01-01' }
const pendingWorld = ({ laws, articles, packages }) => world({ trusted: trustedNames, articles, laws, catalogs: [source('a', 'quoc-gia', packages)] })

test('legalPending is true for a citation of a law that is not in force yet, and legalOk keeps its meaning', async () => {
  const w = pendingWorld({
    laws: [{ slug: 'luat-chung-thuc', effective_from: '2000-01-01' }, FUTURE_LAW],
    articles: [ARTICLE, { id: 'luat-tuong-lai/dieu-1', replaced_by: null }],
    packages: [
      entry(NATIONAL_REF),
      entry('1.001193/quoc-gia@1.0.0', { legislation: [ARTICLE.id, 'luat-tuong-lai/dieu-1'] }),
      entry('2.000001/quoc-gia@1.0.0', { legislation: [] }),
    ],
  })
  const rows = await w.store.available('')
  assert.deepEqual(rows.map((r) => r.legalPending), [false, true, false])
  assert.deepEqual(rows.map((r) => r.legalOk), [true, true, true])
})

test('legalPending is false for laws in force, for a law without a day and for an article of a law the store does not hold', async () => {
  const w = pendingWorld({
    laws: [{ slug: 'luat-chung-thuc', effective_from: '2000-01-01' }, { slug: 'luat-khong-ngay', effective_from: null }],
    articles: [ARTICLE],
    packages: [entry(NATIONAL_REF), entry('1.001193/quoc-gia@1.0.0', { legislation: ['luat-khong-ngay/dieu-1', 'luat-la/dieu-9'] })],
  })
  assert.deepEqual((await w.store.available('')).map((r) => r.legalPending), [false, false])
})

test('legalPending changes with today: a law due on the day itself is in force', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-31T16:59:00Z') }) // 23:59 on 31/12 in Vietnam
  const w = pendingWorld({ laws: [{ slug: 'luat-chung-thuc', effective_from: '2027-01-01' }], articles: [ARTICLE], packages: [entry(NATIONAL_REF)] })
  assert.equal((await w.store.available(''))[0].legalPending, true)
  t.mock.timers.setTime(new Date('2026-12-31T17:00:00Z').getTime()) // 00:00 on 01/01 in Vietnam
  assert.equal((await w.store.available(''))[0].legalPending, false)
})

test('a package with a replaced and a pending citation is legalOk false and legalPending true', async () => {
  const w = pendingWorld({
    laws: [{ slug: 'luat-chung-thuc', effective_from: '2000-01-01' }, FUTURE_LAW],
    articles: [{ id: ARTICLE.id, replaced_by: 'luat-chung-thuc/dieu-9' }, { id: 'luat-tuong-lai/dieu-1', replaced_by: null }],
    packages: [entry(NATIONAL_REF, { legislation: [ARTICLE.id, 'luat-tuong-lai/dieu-1'] })],
  })
  const [row] = await w.store.available('')
  assert.deepEqual([row.legalOk, row.legalPending], [false, true])
})

const ENDED_LAW = { slug: 'luat-da-het', effective_from: '2000-01-01', effective_to: '2027-02-28' }

test('legalExpired is true for a citation of a law that has ended, and legalOk turns false with it', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2027-03-01T05:00:00Z') }) // 12:00 on 01/03/2027 in Vietnam
  const w = pendingWorld({
    laws: [{ slug: 'luat-chung-thuc', effective_from: '2000-01-01' }, ENDED_LAW],
    articles: [ARTICLE, { id: 'luat-da-het/dieu-1', replaced_by: null }],
    packages: [
      entry(NATIONAL_REF),
      entry('1.001193/quoc-gia@1.0.0', { legislation: [ARTICLE.id, 'luat-da-het/dieu-1'] }),
      entry('2.000001/quoc-gia@1.0.0', { legislation: [] }),
    ],
  })
  const rows = await w.store.available('')
  assert.deepEqual(rows.map((r) => r.legalExpired), [false, true, false])
  assert.deepEqual(rows.map((r) => r.legalOk), [true, false, true])
  assert.deepEqual(rows.map((r) => r.legalPending), [false, false, false])
})

test('legalExpired follows today: the last day of the law is still in force', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2027-02-28T16:59:00Z') }) // 23:59 on 28/02 in Vietnam
  const w = pendingWorld({ laws: [ENDED_LAW], articles: [{ id: 'luat-da-het/dieu-1', replaced_by: null }], packages: [entry(NATIONAL_REF, { legislation: ['luat-da-het/dieu-1'] })] })
  assert.deepEqual((await w.store.available('')).map((r) => [r.legalExpired, r.legalOk]), [[false, true]])
  t.mock.timers.setTime(new Date('2027-02-28T17:00:00Z').getTime()) // 00:00 on 01/03 in Vietnam
  assert.deepEqual((await w.store.available('')).map((r) => [r.legalExpired, r.legalOk]), [[true, false]])
})

test('available reads the laws as of the asked day: expired, pending and ok move with it', async () => {
  const w = pendingWorld({
    laws: [{ slug: 'luat-chung-thuc', effective_from: '2000-01-01' }, ENDED_LAW, { slug: 'luat-tuong-lai', effective_from: '2027-03-01' }],
    articles: [ARTICLE, { id: 'luat-da-het/dieu-1', replaced_by: null }, { id: 'luat-tuong-lai/dieu-1', replaced_by: null }],
    packages: [
      entry(NATIONAL_REF),
      entry('1.001193/quoc-gia@1.0.0', { legislation: ['luat-da-het/dieu-1'] }),
      entry('2.000001/quoc-gia@1.0.0', { legislation: ['luat-tuong-lai/dieu-1'] }),
    ],
  })
  const flags = async (asOf) => (await w.store.available('', asOf)).map((r) => [r.legalExpired, r.legalPending, r.legalOk])
  assert.deepEqual(await flags('2027-02-28'), [[false, false, true], [false, false, true], [false, true, true]])
  assert.deepEqual(await flags('2027-03-01'), [[false, false, true], [true, false, false], [false, false, true]])
  assert.deepEqual(await flags('2020-01-01'), [[false, false, true], [false, false, true], [false, true, true]])
})

test('a laws row without effective_to (a cache from before the column) never reads as expired', async () => {
  const w = pendingWorld({ laws: [{ slug: 'luat-chung-thuc', effective_from: '2000-01-01' }], articles: [ARTICLE], packages: [entry(NATIONAL_REF)] })
  assert.deepEqual((await w.store.available('')).map((r) => [r.legalExpired, r.legalOk]), [[false, true]])
})

test('a package with both a replaced and an expired citation says so twice, and a replaced one alone is not expired', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2027-03-01T05:00:00Z') })
  const w = pendingWorld({
    laws: [{ slug: 'luat-chung-thuc', effective_from: '2000-01-01' }, ENDED_LAW],
    articles: [{ id: ARTICLE.id, replaced_by: 'luat-chung-thuc/dieu-9' }, { id: 'luat-da-het/dieu-1', replaced_by: null }],
    packages: [
      entry(NATIONAL_REF, { legislation: [ARTICLE.id, 'luat-da-het/dieu-1'] }),
      entry('1.001193/quoc-gia@1.0.0', { legislation: [ARTICLE.id] }),
    ],
  })
  assert.deepEqual((await w.store.available('')).map((r) => [r.legalOk, r.legalReplaced, r.legalExpired]), [[false, true, true], [false, true, false]])
})

const sigOf = async (w, ref) => (await w.store.available('')).find((r) => r.ref === ref)
const OUT_REF = `${CODE}/ngoai-abc@1.0.0`
const outKey = foreignKey.publicKey
const outSource = (over) => source('o', 'ngoai-abc', [entry(OUT_REF, { publicKey: outKey, publisherName: 'Nhà ngoài', ...over })])

test('available signature: a valid chain is chung-thu named by its CN', async () => {
  const w = world({ catalogs: [source('a', 'dong-nai', [entry(DN_REF, { chain: dongNaiKey.chainPem })])] })
  const r = await sigOf(w, DN_REF)
  assert.equal(r.signature.status, 'chung-thu')
  assert.equal(r.signature.cn, r.publisherName)
  assert.ok(r.signature.chain.length >= 2 && r.signature.notAfter)
})

test('available signature: loi for a broken chain, a missing chain and a key store not ready', async () => {
  const bad = await sigOf(world({ catalogs: [source('a', 'dong-nai', [entry(DN_REF, { chain: hcmKey.chainPem })])] }), DN_REF)
  assert.equal(bad.signature.status, 'loi')
  assert.ok(bad.signature.reason)
  const none = await sigOf(world({ catalogs: [source('a', 'dong-nai', [entry(DN_REF)])] }), DN_REF)
  assert.deepEqual(none.signature, { status: 'loi', reason: 'Gói không có chuỗi chứng thư' })
  const down = await sigOf(world({ pki: () => null, catalogs: [source('a', 'dong-nai', [entry(DN_REF, { chain: dongNaiKey.chainPem })])] }), DN_REF)
  assert.deepEqual(down.signature, { status: 'loi', reason: 'Kho khoá chưa sẵn sàng' })
})

test('available signature: an outside publisher is chua-tin, dau-van-tay once pinned, loi on another key', async () => {
  const fresh = await sigOf(world({ catalogs: [outSource()] }), OUT_REF)
  assert.deepEqual(fresh.signature, { status: 'chua-tin', publisherName: 'Nhà ngoài', publicKey: outKey, fingerprint: fingerprintOf(outKey) })
  const pinned = await sigOf(world({ trusted: [{ id: 'ngoai-abc', name: 'Đã ghim', public_key: outKey }], catalogs: [outSource()] }), OUT_REF)
  assert.deepEqual([pinned.signature, pinned.publisherName], [{ status: 'dau-van-tay', fingerprint: fingerprintOf(outKey) }, 'Đã ghim'])
  const other = await sigOf(world({ trusted: [{ id: 'ngoai-abc', name: 'Đã ghim', public_key: 'khac' }], catalogs: [outSource()] }), OUT_REF)
  assert.deepEqual(other.signature, { status: 'loi', reason: 'Khoá khác với khoá đã tin cậy' })
  const keyless = await sigOf(world({ catalogs: [outSource({ publicKey: undefined })] }), OUT_REF)
  assert.deepEqual(keyless.signature, { status: 'loi', reason: 'Danh mục không mang khoá của nhà phát hành' })
})

test('available signature: an outside dataset never borrows the key of the catalog it is mirrored in', async () => {
  const mirror = source('m', 'ngoai-xyz', [entry(OUT_REF, { publisherName: 'Nhà ngoài' })])
  mirror.catalog.publicKey = outKey
  mirror.catalog.publisher.publicKey = outKey
  assert.deepEqual((await sigOf(world({ catalogs: [mirror] }), OUT_REF)).signature, { status: 'loi', reason: 'Danh mục không mang khoá của nhà phát hành' })
})

test('installed marks a package whose signer certificate ran out as expired', async () => {
  const row = (version, notAfter) => ({ code: CODE, publisher_id: 'hcm', version, name: 'x', layer: 'tinh', signer: notAfter ? { path: 'chung-thu', notAfter } : { path: 'dau-van-tay', fingerprint: 'a' } })
  const w = world({
    installations: [{ service_code: CODE, package_ref: `${CODE}/hcm@1.0.0` }, { service_code: '9.1', package_ref: `${CODE}/hcm@1.1.0` }, { service_code: '9.2', package_ref: `${CODE}/hcm@1.2.0` }],
    packages: [row('1.0.0', '2020-01-01T00:00:00.000Z'), row('1.1.0', '2999-01-01T00:00:00.000Z'), row('1.2.0')],
  })
  assert.deepEqual((await w.store.installed()).packages.map((p) => p.package.expired), [true, false, false])
})

test('installed joins installations to their package, and lists unpackaged and pulled', async () => {
  const hcm = await provincePackage()
  const national = await nationalPackage()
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

test('installed asks for the file name of each held package, which the page links to for download', async () => {
  const hcm = await provincePackage()
  const w = world({
    installations: [{ service_code: CODE, package_ref: REF }],
    packages: [heldRow(hcm, { name: 'Chứng thực bản sao', layer: 'tinh', effective_from: '2026-01-01', reviewed: false })],
  })
  const res = await w.store.installed()
  const read = w.calls.find((c) => c.path.startsWith('/data/packages?select='))
  assert.match(read.path, /select=[^&]*\bfile\b/)
  assert.equal(res.packages[0].package.file, `${CODE}-hcm-1.0.0.tar.gz`)
})

test('available skips a dataset cached before the catalog carried name, date, review and citations', async () => {
  const stale = { ref: '1.001193/quoc-gia@1.0.0', version: '1.0.0', layer: 'quoc-gia', file: '1.001193-quoc-gia-1.0.0.tar.gz' }
  const w = world({ trusted: trustedNames, catalogs: [source('old', 'quoc-gia', [stale]), source('new', 'quoc-gia', [entry(NATIONAL_REF)])] })
  assert.deepEqual((await w.store.available('')).map((r) => r.ref), [NATIONAL_REF])
  assert.deepEqual((await w.store.available('khai')).map((r) => r.ref), [])
})

test('a cached catalog whose packages is not a list is skipped, not fatal to the listing', async () => {
  const bad = (name, packages) => source(name, 'tay-ninh', [], { catalog: { publisher: { id: 'tay-ninh' }, packages } })
  const w = world({ trusted: trustedNames, catalogs: [bad('obj', { ref: REF }), bad('str', 'gói'), source('ok', 'quoc-gia', [entry(NATIONAL_REF)])] })
  assert.deepEqual((await w.store.available('')).map((r) => r.ref), [NATIONAL_REF])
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
const asInstance = (t, id) => {
  const env = { ...process.env }
  t.after(() => { process.env = env })
  process.env = { ...env, INSTANCE_ID: id }
}
const heldNational = (bytes = DEFAULT_NATIONAL) => {
  const row = heldRow(bytes, { layer: 'quoc-gia', based_on: { quoc_gia: null, tinh: null } })
  return { packages: [row], files: { [row.storage_key]: bytes } }
}
// The package the last release stored, read back from the archive itself.
const signed = (w) => readPackage(w.stored.get(puts(w).at(-1)))

test('releasing a seeded service with a stored national package links it', async (t) => {
  asInstance(t, 'hcm')
  const w = world({ ...heldNational(), services: [{ code: CODE, status: 'xuat-ban', jsonld: SEEDED, draft: null }] })
  const res = await w.store.release(SEEDED, 'quantri')
  const pkg = signed(w)
  const { manifest: m, data } = pkg
  assert.deepEqual(res, {
    code: CODE, processKey: 'svc-2-000815', ref: '2.000815/hcm@1.0.0', file: '2.000815-hcm-1.0.0.tar.gz', sha256: pkg.sha256,
    basedOn: '2.000815/quoc-gia@1.0.0', signer: {
      status: 'chung-thu', cn: HCM_CN, chain: [HCM_CN, 'CA TP.HCM (mô phỏng)', 'Gốc VNeGov (mô phỏng)'], notAfter: new Date(new X509Certificate(fx('nha-phat-hanh-hcm')).validTo).toISOString(),
    },
  })
  assert.equal(m.dua_tren.quoc_gia, '2.000815/quoc-gia@1.0.0')
  assert.deepEqual([m.dua_tren.tinh, m.nha_phat_hanh, m.lop, m.hieu_luc_tu, m.tham_dinh], [null, 'hcm', 'tinh', todayVN(), false])
  assert.equal(data['thu-tuc.yaml'], undefined)
  assert.equal(w.tables.installations[0].package_ref, '2.000815/hcm@1.0.0')
  assert.equal(w.tables.installations[0].national_ref, NATIONAL_REF)
  assert.equal(w.tables.services[0].status, 'xuat-ban')
  assert.equal(w.calls.some((c) => c.label.startsWith('download')), false)
})

test('a release carries the cited laws as nguon/*.pdf and the package still reads back', async (t) => {
  asInstance(t, 'hcm')
  const article = { id: 'luat-chung-thuc/dieu-5', law_slug: 'luat-chung-thuc', number: 5, title: 'Thẩm quyền', text: 'Điều 5. Thẩm quyền chứng thực bản sao từ bản chính.' }
  const law = { slug: 'luat-chung-thuc', number: '23/2015/NĐ-CP', title: 'Về chứng thực', issuer: 'Chính phủ', effective_from: '2015-03-01', source_url: 'https://example.invalid/nd-23' }
  const w = world({ ...heldNational(), articles: [article], services: [{ code: CODE, status: 'xuat-ban', jsonld: SEEDED, draft: null }] })
  w.tables.laws.push(law)
  await w.store.release({ ...SEEDED, legislation: [article.id] }, 'quantri')
  const { files } = signed(w)
  const pdf = files.get('nguon/luat-chung-thuc.pdf')
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-')
  assert.deepEqual([...files.keys()].filter((n) => n.startsWith('nguon/')), ['nguon/luat-chung-thuc.pdf'])
})

test('release signs with the instance signer and installs', async (t) => {
  asInstance(t, 'hcm')
  const w = world({ ...heldNational(), services: [{ code: CODE, status: 'xuat-ban', jsonld: SEEDED, draft: null }] })
  assert.equal((await w.store.release(SEEDED, 'quantri')).ref, REF)
  const pkg = signed(w)
  assert.equal(pkg.chainPem, hcmKey.chainPem)
  const noKey = () => { throw new Error('a chain-signed release needs no pinned key') }
  assert.equal((await verifyPackage(pkg, { rootPems: ROOTS, trustedKey: noKey })).cn, HCM_CN)
  assert.deepEqual([w.tables.installations[0].package_ref, w.tables.packages.find((p) => p.publisher_id === 'hcm').signer.cn], [REF, HCM_CN])
})

test('customising an installed foreign package records where it came from', async (t) => {
  asInstance(t, 'dong-nai')
  const national = heldNational()
  const running = { ...SEEDED, 'x:flow': FLOW }
  const draft = { ...running, 'x:flow': SHORTER_FLOW }
  const w = world({
    installations: [{ service_code: CODE, package_ref: REF, national_ref: NATIONAL_REF, previous: null }],
    packages: [...national.packages, heldRow(await provincePackage(), { layer: 'tinh', based_on: { quoc_gia: NATIONAL_REF, tinh: null } })],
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
  asInstance(t, 'hcm')
  const w = world({ ...heldNational(), services: [{ code: CODE, status: 'xuat-ban', jsonld: SEEDED, draft: null }] })
  assert.equal((await w.store.release(SEEDED, 'quantri')).ref, '2.000815/hcm@1.0.0')
  assert.equal((await w.store.release(SEEDED, 'quantri')).ref, '2.000815/hcm@1.1.0')
  assert.deepEqual(signed(w).manifest.dua_tren, { quoc_gia: NATIONAL_REF, tinh: null })
  assert.equal(w.tables.installations[0].package_ref, '2.000815/hcm@1.1.0')
  assert.equal(w.tables.installations[0].previous, '2.000815/hcm@1.0.0')
})

test('the next version follows the highest held one, compared as numbers', async (t) => {
  asInstance(t, 'hcm')
  const own = (version) => ({ code: CODE, publisher_id: 'hcm', version, layer: 'tinh', based_on: { quoc_gia: null, tinh: null } })
  const w = world({ packages: [own('1.9.0'), own('1.10.0'), own('1.2.0')], services: [{ code: CODE, status: 'nhap', jsonld: SEEDED, draft: null }] })
  assert.equal((await w.store.release(SEEDED, 'quantri')).ref, '2.000815/hcm@1.11.0')
})

test('without a national layer the package carries thu-tuc.yaml', async (t) => {
  asInstance(t, 'hcm')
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
  asInstance(t, 'hcm')
  const changed = { ...SEEDED, processingTime: 'P2D', documentsRequired: [] }
  const w = world({ ...heldNational(), services: [{ code: CODE, status: 'xuat-ban', jsonld: SEEDED, draft: changed }] })
  await assert.rejects(w.store.release(changed, 'quantri'), (e) => e.status === 400 && e.errors.length === 2
    && e.errors.includes('Thời hạn do lớp quốc gia quy định, tỉnh không được đổi') && e.errors.includes('Giấy tờ do lớp quốc gia quy định, tỉnh không được đổi'))
  assert.deepEqual(puts(w), [])
  assert.deepEqual(writesTo(w.calls, NOTHING), [])
})

test('a service without x:flow gets the default flow', async (t) => {
  asInstance(t, 'hcm')
  const w = world({ ...heldNational(), services: [{ code: CODE, status: 'xuat-ban', jsonld: SEEDED, draft: null }] })
  await w.store.release(SEEDED, 'quantri')
  const expected = defaultFlow('P1D')
  assert.equal(expected.length, 3)
  assert.deepEqual(signed(w).data['luong.yaml'].buoc, expected)
  assert.deepEqual(w.tables.services[0].jsonld['x:flow'], expected)
})

test('a release is verified like any package: an own certificate off the trusted roots is refused', async (t) => {
  asInstance(t, 'hcm')
  const pki = () => ({ rootPems: ROOTS, signer: chainSigner('la-ngoai-cay', 'la-ngoai-cay') })
  const w = world({ ...heldNational(), pki, services: [{ code: CODE, status: 'xuat-ban', jsonld: SEEDED, draft: null }] })
  const message = 'Chứng thư của Sở lạ không do gốc tin cậy nào của instance này cấp.'
  await assert.rejects(w.store.release(SEEDED, 'quantri'), (e) => e.status === 400 && e.message === message)
  assert.deepEqual(writesTo(w.calls, ['services', 'deployments', 'installations', 'packages']), [])
  assert.deepEqual([refused(w).at(-1).package_ref, refused(w).at(-1).reason], ['2.000815/hcm@1.0.0', message])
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
  asInstance(t, 'dong-nai')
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

test('packageInfo reads a national layer once across list loads, and again after a failure', async () => {
  const reads = (w) => w.calls.filter((c) => c.path.includes('select=storage_key,origin_url')).length
  const w = world(heldNational())
  const first = (await w.store.packageInfo()).get(CODE).national
  const second = (await w.store.packageInfo()).get(CODE).national
  assert.deepEqual(second, first)
  assert.equal(reads(w), 1)
  const broken = world({ packages: heldNational().packages })
  await broken.store.packageInfo()
  await broken.store.packageInfo()
  assert.equal(reads(broken), 2)
})

test('a release refused before install is written to the ledger as tu-choi', async (t) => {
  asInstance(t, 'hcm')
  const changed = { ...SEEDED, processingTime: 'P2D' }
  const w = world({ ...heldNational(), services: [{ code: CODE, status: 'xuat-ban', jsonld: SEEDED, draft: changed }] })
  await assert.rejects(w.store.release(changed, 'quantri'), { status: 400 })
  assert.deepEqual(refused(w).map((e) => [e.package_ref, e.actor]), [['2.000815/hcm@1.0.0', 'quantri']])
  assert.match(refused(w)[0].reason, /Thời hạn/)
})

test('a release whose national layer cannot be obtained is refused and logged', async (t) => {
  asInstance(t, 'hcm')
  const w = world({
    installations: [{ service_code: CODE, package_ref: '2.000815/hcm@1.0.0', national_ref: NATIONAL_REF, previous: null }],
    packages: [{ code: CODE, publisher_id: 'hcm', version: '1.0.0', layer: 'tinh', based_on: { quoc_gia: NATIONAL_REF, tinh: null } }],
  })
  await assert.rejects(w.store.release(SEEDED, 'quantri'), { status: 404 })
  assert.deepEqual(refused(w).map((e) => e.package_ref), ['2.000815/hcm@1.1.0'])
  assert.deepEqual(puts(w), [])
})

// Updates, upgrades and schedules
const TODAY = todayVN()
const NATIONAL_2 = `${CODE}/quoc-gia@2.0.0`
const nationalV = (version, { hieuLuc = '2026-01-01', thuTuc } = {}) => nationalPackage({ manifestOver: { phien_ban: version, hieu_luc_tu: hieuLuc }, thuTuc })
const sourceOf = (ref, bytes) => ({ [`http://src/${ref}.tar.gz`]: { ref, bytes } })
const hold = (...packages) => {
  const rows = packages.map(([bytes, over]) => {
    const { manifest: m } = readPackage(bytes)
    return heldRow(bytes, { layer: m.lop, name: m.ten, effective_from: m.hieu_luc_tu, based_on: m.dua_tren, ...over })
  })
  return { packages: rows, files: Object.fromEntries(rows.map((r, i) => [r.storage_key, packages[i][0]])) }
}
// Đồng Nai runs its own package, derived from the HCM one, on national 1.0.0.
const DN_OWN = `${CODE}/dong-nai@1.0.0`
const DN_OWN_PACKAGE = await provincePackage({ key: dongNaiKey, manifestOver: { nha_phat_hanh: 'dong-nai', dua_tren: { quoc_gia: NATIONAL_REF, tinh: REF } } })
const NATIONAL_V2 = await nationalV('2.0.0')
const dongNaiWorld = (t, { national2 = NATIONAL_V2, installation, extraSources = {}, ...over } = {}) => {
  asInstance(t, 'dong-nai')
  return world({
    ...hold([DN_OWN_PACKAGE], [DEFAULT_NATIONAL]),
    sources: { ...sourceOf(NATIONAL_2, national2), ...extraSources },
    services: [{ code: CODE, status: 'xuat-ban', draft: null }],
    installations: [{ service_code: CODE, package_ref: DN_OWN, national_ref: NATIONAL_REF, previous: null, scheduled: null, scheduled_from: null, ...installation }],
    ...over,
  })
}
const installedFlow = (calls) => calls.filter((c) => c.method === 'POST' && c.path === '/data/services').at(-1).body[0].jsonld['x:flow']
const hen = (w) => w.events.filter((e) => e.kind === 'hen')
const scheduled = (target, from) => ({ scheduled: target, scheduled_from: from })

test('a newer national version shows as an update, an older one does not', async (t) => {
  const w = dongNaiWorld(t, {
    catalogs: [source('a', 'quoc-gia', [entry(`${CODE}/quoc-gia@0.9.0`), entry(`${CODE}/quoc-gia@1.1.0`), entry(NATIONAL_2, { name: 'Chứng thực (sửa đổi)', effectiveFrom: '2027-01-01' })])],
  })
  assert.deepEqual(await w.store.updates(), [
    { code: CODE, name: 'Chứng thực (sửa đổi)', kind: 'national', current: NATIONAL_REF, target: NATIONAL_2, effectiveFrom: '2027-01-01' },
  ])
  const older = dongNaiWorld(t, { catalogs: [source('a', 'quoc-gia', [entry(`${CODE}/quoc-gia@0.9.0`), entry(NATIONAL_REF)])] })
  assert.deepEqual(await older.store.updates(), [])
})

test('a national version held but in no catalog still shows as an update', async (t) => {
  const w = dongNaiWorld(t)
  w.tables.packages.push(heldRow(await nationalV('1.2.0'), { layer: 'quoc-gia', name: 'Chứng thực bản sao', effective_from: '2026-02-01' }))
  assert.deepEqual((await w.store.updates()).map((u) => [u.kind, u.target, u.effectiveFrom]), [['national', `${CODE}/quoc-gia@1.2.0`, '2026-02-01']])
})

test('a newer version of the followed province publisher shows as an update', async (t) => {
  const catalogs = [source('h', 'hcm', [entry(`${CODE}/hcm@1.1.0`), entry(`${CODE}/hcm@1.2.0`), entry('9.000001/hcm@5.0.0'), entry(`${CODE}/tay-ninh@3.0.0`)])]
  // Its own package follows HCM through dua_tren.tinh, compared with the HCM version it was derived from.
  const own = dongNaiWorld(t, { catalogs })
  assert.deepEqual(await own.store.updates(), [
    { code: CODE, name: 'Chứng thực bản sao', kind: 'province', current: DN_OWN, target: `${CODE}/hcm@1.2.0`, effectiveFrom: '2026-01-01' },
  ])
  // A foreign package is followed directly, compared with its own version.
  const foreign = dongNaiWorld(t, { catalogs, installation: { package_ref: `${CODE}/hcm@1.2.0` } })
  assert.deepEqual(await foreign.store.updates(), [])
  const behind = dongNaiWorld(t, { catalogs, installation: { package_ref: `${CODE}/hcm@1.1.0` } })
  assert.deepEqual((await behind.store.updates()).map((u) => [u.kind, u.current, u.target]), [['province', `${CODE}/hcm@1.1.0`, `${CODE}/hcm@1.2.0`]])
})

test('a package of this instance with no lineage shows no province update', async (t) => {
  asInstance(t, 'hcm')
  const w = world({
    ...hold([await provincePackage()]),
    installations: [{ service_code: CODE, package_ref: REF, national_ref: NATIONAL_REF, previous: null }],
    catalogs: [source('h', 'hcm', [entry(`${CODE}/hcm@1.1.0`)]), source('d', 'dong-nai', [entry(`${CODE}/dong-nai@4.0.0`)])],
  })
  assert.deepEqual(await w.store.updates(), [])
})

test('updates skip a stale cached catalog entry, a disabled source and a code with no installation', async (t) => {
  const stale = { ref: NATIONAL_2, version: '2.0.0', layer: 'quoc-gia', file: '2.000815-quoc-gia-2.0.0.tar.gz' }
  const w = dongNaiWorld(t, {
    catalogs: [
      source('old', 'quoc-gia', [stale, { version: '3.0.0', name: 'x', effectiveFrom: '2026-01-01' }, null]),
      source('off', 'quoc-gia', [entry(`${CODE}/quoc-gia@4.0.0`)], { enabled: false }),
      source('dead', 'quoc-gia', [], { catalog: null }),
      source('a', 'quoc-gia', [entry('9.000009/quoc-gia@9.0.0')]),
    ],
  })
  assert.deepEqual(await w.store.updates(), [])
})

test('upgrading the national layer builds an own package and keeps the province flow', async (t) => {
  const w = dongNaiWorld(t)
  const { ref } = await w.store.upgrade('2.000815', '2.000815/quoc-gia@2.0.0', TODAY, 'quantri')
  assert.equal(ref, '2.000815/dong-nai@1.1.0')
  assert.deepEqual(installedFlow(w.calls), FLOW)
  const { manifest: m, data, files } = signed(w)
  assert.deepEqual([m.nha_phat_hanh, m.phien_ban, m.lop, m.hieu_luc_tu], ['dong-nai', '1.1.0', 'tinh', TODAY])
  assert.deepEqual(m.dua_tren, { quoc_gia: NATIONAL_2, tinh: REF })
  assert.equal(data['thu-tuc.yaml'], undefined)
  assert.deepEqual(JSON.parse(files.get('thu-tuc.jsonld')), w.tables.services.at(-1).jsonld)
  const [row] = w.tables.installations
  assert.deepEqual([row.package_ref, row.national_ref, row.previous, row.scheduled], [ref, NATIONAL_2, DN_OWN, null])
  assert.equal(w.events.at(-1).kind, 'nang-cap')
  assert.ok(w.tables.packages.some((p) => p.publisher_id === 'quoc-gia' && p.version === '2.0.0'), 'the new national layer is kept')
})

test('a new national layer may change what a province may not: the rebase keeps only the province files', async (t) => {
  const documents = [{ name: 'Bản chính và bản sao', required: true }]
  const w = dongNaiWorld(t, { national2: await nationalV('2.0.0', { thuTuc: { documentsRequired: documents, processingTime: 'P2D' } }) })
  await w.store.upgrade(CODE, NATIONAL_2, TODAY, 'quantri')
  const service = w.tables.services.at(-1).jsonld
  assert.deepEqual([service.processingTime, service.documentsRequired, service['x:fields']], ['P2D', documents, FIELDS])
})

const HCM_11 = `${CODE}/hcm@1.1.0`
const hcmNext = (over) => provincePackage({ manifestOver: { phien_ban: '1.1.0', hieu_luc_tu: '2026-03-01', ...over }, flow: SHORTER_FLOW })
const HCM_NEXT = await hcmNext()
const hcmNextSources = (bytes = HCM_NEXT) => ({ ...sourceOf(HCM_11, bytes), ...nationalSource() })
const installs = (w) => w.calls.filter((c) => c.label.includes('select=package_ref,previous,scheduled')).length

test('upgrading to a newer package of the followed province installs it as nang-cap', async (t) => {
  const w = dongNaiWorld(t, { extraSources: hcmNextSources(), installation: { package_ref: REF } })
  assert.deepEqual(await w.store.upgrade(CODE, HCM_11, TODAY, 'quantri'), { ref: HCM_11 })
  assert.deepEqual(installedFlow(w.calls), SHORTER_FLOW)
  const [row] = w.tables.installations
  assert.deepEqual([row.package_ref, row.previous, w.events.at(-1).kind], [HCM_11, REF, 'nang-cap'])
})

test('replacing this instance\'s own package with another publisher\'s asks first and is never scheduled', async (t) => {
  const w = dongNaiWorld(t, { extraSources: hcmNextSources() })
  await assert.rejects(w.store.upgrade(CODE, HCM_11, TODAY, 'quantri'), (e) => e.status === 409 && e.overwrite === true && e.message.includes(DN_OWN))
  assert.deepEqual(writesTo(w.calls, NOTHING), [])
  await assert.rejects(w.store.upgrade(CODE, HCM_11, '2099-01-01', 'quantri', { overwrite: true }), (e) => e.status === 400 && /2099-01-01/.test(e.message))
  assert.deepEqual(hen(w), [])
  assert.deepEqual(await w.store.upgrade(CODE, HCM_11, TODAY, 'quantri', { overwrite: true }), { ref: HCM_11 })
  assert.equal(w.tables.installations[0].previous, DN_OWN)
})

test('scheduling a lower version of the running publisher is refused as install would refuse it', async (t) => {
  const w = dongNaiWorld(t, { extraSources: hcmNextSources(), installation: { package_ref: `${CODE}/hcm@1.2.0` } })
  await assert.rejects(w.store.upgrade(CODE, HCM_11, '2099-01-01', 'quantri'), (e) => e.status === 409 && /thấp hơn/.test(e.message))
  assert.deepEqual([w.tables.installations[0].scheduled, hen(w).length], [null, 0])
  assert.equal(refused(w).length, 1)
  assert.match((await w.store.preview(CODE, HCM_11)).guards.at(-1), /thấp hơn/)
})

test('a Studio draft survives an upgrade now and a scheduled one', async (t) => {
  const draft = { name: 'Đang soạn', 'x:fields': FIELDS }
  const now = dongNaiWorld(t, { services: [{ code: CODE, status: 'xuat-ban', draft }] })
  await now.store.upgrade(CODE, NATIONAL_2, TODAY, 'quantri')
  assert.deepEqual([now.tables.services[0].draft, now.tables.services[0].jsonld.identifier], [draft, CODE])
  const later = dongNaiWorld(t, { services: [{ code: CODE, status: 'xuat-ban', draft }], installation: scheduled(NATIONAL_2, '2026-03-01') })
  assert.deepEqual(await later.store.applyDue(new Date()), [CODE])
  assert.deepEqual([later.tables.services[0].draft, later.tables.services[0].jsonld.identifier], [draft, CODE])
})

test('a Studio draft survives an upgrade that fails after the deploy cleared it', async (t) => {
  const draft = { name: 'Đang soạn', 'x:fields': FIELDS }
  const w = dongNaiWorld(t, { services: [{ code: CODE, status: 'xuat-ban', draft }] })
  w.faults.installations = new Error('PostgREST down')
  await assert.rejects(w.store.upgrade(CODE, NATIONAL_2, TODAY, 'quantri'), (e) => e.status === 502 && /sổ cài/.test(e.message))
  assert.equal(w.tables.services[0].jsonld.identifier, CODE)
  assert.deepEqual(w.tables.services[0].draft, draft)
})

test('retrying a national upgrade that failed after the deploy reuses the package it signed, not a new version', async (t) => {
  const w = dongNaiWorld(t)
  const own = () => w.tables.packages.filter((p) => p.publisher_id === 'dong-nai').map((p) => p.version).sort()
  w.faults.installations = new Error('PostgREST down')
  await assert.rejects(w.store.upgrade(CODE, NATIONAL_2, TODAY, 'quantri'), { status: 502 })
  await assert.rejects(w.store.upgrade(CODE, NATIONAL_2, TODAY, 'quantri'), { status: 502 })
  w.faults.installations = null
  const { ref } = await w.store.upgrade(CODE, NATIONAL_2, TODAY, 'quantri')
  assert.deepEqual(own(), ['1.0.0', '1.1.0'])
  assert.deepEqual([ref, w.tables.installations[0].national_ref], [`${CODE}/dong-nai@1.1.0`, NATIONAL_2])
})

test('an upgrade rolled back and scheduled again signs a package that starts on the due day', async (t) => {
  const w = dongNaiWorld(t)
  assert.equal((await w.store.upgrade(CODE, NATIONAL_2, TODAY, 'quantri')).ref, `${CODE}/dong-nai@1.1.0`)
  await w.store.rollback(CODE, 'quantri')
  assert.deepEqual(await w.store.upgrade(CODE, NATIONAL_2, '2099-01-01', 'quantri'), { scheduled: '2099-01-01' })
  assert.deepEqual(await w.store.applyDue(new Date('2099-01-02T03:00:00Z')), [CODE])
  const [row] = w.tables.installations
  assert.equal(row.package_ref, `${CODE}/dong-nai@1.2.0`)
  assert.equal(w.tables.packages.find((p) => p.publisher_id === 'dong-nai' && p.version === '1.2.0').effective_from, '2099-01-01')
})

test('a held own package built on another national layer is not reused', async (t) => {
  const w = dongNaiWorld(t)
  w.faults.installations = new Error('PostgREST down')
  await assert.rejects(w.store.upgrade(CODE, NATIONAL_2, TODAY, 'quantri'), { status: 502 })
  w.faults.installations = null
  const [held] = w.tables.packages.filter((p) => p.publisher_id === 'dong-nai' && p.version === '1.1.0')
  held.based_on = { ...held.based_on, quoc_gia: `${CODE}/quoc-gia@1.0.0` }
  const { ref } = await w.store.upgrade(CODE, NATIONAL_2, TODAY, 'quantri')
  assert.equal(ref, `${CODE}/dong-nai@1.2.0`)
})

test('a release made while a national upgrade is scheduled keeps the schedule, and the tick applies it to the released package', async (t) => {
  const w = dongNaiWorld(t, { national2: await nationalV('2.0.0', { hieuLuc: '2099-01-01' }) })
  assert.deepEqual(await w.store.upgrade(CODE, NATIONAL_2, '2099-01-01', 'quantri'), { scheduled: '2099-01-01' })
  const released = { ...SEEDED, 'x:flow': SHORTER_FLOW }
  assert.equal((await w.store.release(released, 'quantri')).ref, `${CODE}/dong-nai@1.1.0`)
  let [row] = w.tables.installations
  assert.deepEqual([row.package_ref, row.national_ref, row.scheduled, row.scheduled_from], [`${CODE}/dong-nai@1.1.0`, NATIONAL_REF, NATIONAL_2, '2099-01-01'])
  assert.deepEqual(await w.store.applyDue(new Date('2099-01-01T03:00:00Z')), [CODE])
  ;[row] = w.tables.installations
  assert.deepEqual([row.package_ref, row.national_ref, row.previous, row.scheduled], [`${CODE}/dong-nai@1.2.0`, NATIONAL_2, `${CODE}/dong-nai@1.1.0`, null])
  assert.deepEqual(installedFlow(w.calls), released['x:flow'])
})

test('a rollback while an upgrade is scheduled keeps the schedule', async (t) => {
  const w = dongNaiWorld(t, { extraSources: hcmSource(), installation: { package_ref: HCM_11, previous: REF, ...scheduled(NATIONAL_2, '2099-01-01') } })
  await w.store.install({ ref: REF }, 'quantri', { kind: 'quay-lai', overwrite: true })
  assert.deepEqual([w.tables.installations[0].package_ref, w.tables.installations[0].scheduled], [REF, NATIONAL_2])
})

const rollbackWorld = (t, over = {}) => dongNaiWorld(t, { extraSources: hcmSource(), installation: { package_ref: HCM_11, previous: REF }, ...over })
const patchesTo = (w, table) => w.calls.filter((c) => c.method === 'PATCH' && c.path.startsWith(`/data/${table}`)).map((c) => c.body)

test('rollback reinstalls the previous version and logs quay-lai', async (t) => {
  const w = rollbackWorld(t)
  assert.deepEqual(await w.store.rollback(CODE, 'quantri'), { ref: REF })
  const [row] = w.tables.installations
  assert.deepEqual([row.package_ref, row.previous, row.installed_by], [REF, HCM_11, 'quantri'])
  assert.deepEqual(w.events, [{ kind: 'quay-lai', package_ref: REF, reason: null, actor: 'quantri' }])
  await flush()
  assert.equal(w.sync.count, 1)
})

test('rollback with no previous version answers 409, and a code with no installation 404', async (t) => {
  const w = rollbackWorld(t, { installation: { previous: null } })
  await assert.rejects(w.store.rollback(CODE, 'quantri'), (e) => e.status === 409 && /chưa có bản trước/.test(e.message))
  assert.deepEqual(writesTo(w.calls, NOTHING), [])
  await assert.rejects(w.store.rollback('9.999999', 'quantri'), { status: 404 })
})

test('rollback to a package no longer held or trusted fails clearly and changes nothing', async (t) => {
  const gone = rollbackWorld(t, { extraSources: {} })
  await assert.rejects(gone.store.rollback(CODE, 'quantri'), (e) => e.status === 404 && e.message.includes(REF))
  assert.deepEqual([writesTo(gone.calls, NOTHING), gone.tables.installations[0].package_ref], [[], HCM_11])
  const untrusted = rollbackWorld(t, { pki: () => ({ rootPems: [fx('goc-2')], signer: dongNaiKey }) })
  await assert.rejects(untrusted.store.rollback(CODE, 'quantri'), (e) => e.status === 400 && e.message.includes(`Chứng thư của ${HCM_CN} không do gốc tin cậy nào`))
  assert.equal(untrusted.tables.installations[0].package_ref, HCM_11)
})

test('a rollback keeps the Studio draft and a schedule of another target', async (t) => {
  const draft = { name: 'Đang soạn', 'x:fields': FIELDS }
  const w = rollbackWorld(t, { services: [{ code: CODE, status: 'xuat-ban', draft }], installation: { package_ref: HCM_11, previous: REF, ...scheduled(NATIONAL_2, '2099-01-01') } })
  await w.store.rollback(CODE, 'quantri')
  const [row] = w.tables.installations
  assert.deepEqual([w.tables.services[0].draft, row.scheduled, row.scheduled_from], [draft, NATIONAL_2, '2099-01-01'])
})

test('remove unpublishes, refreshes chunks, logs go, keeps the archive and the draft', async (t) => {
  const draft = { name: 'Đang soạn', 'x:fields': FIELDS }
  const w = rollbackWorld(t, { services: [{ code: CODE, status: 'xuat-ban', draft }] })
  const held = w.tables.packages.length
  await w.store.remove(CODE, 'quantri')
  assert.deepEqual(patchesTo(w, 'services'), [{ status: 'nhap' }])
  assert.deepEqual([w.tables.services[0].status, w.tables.services[0].draft], ['nhap', draft])
  assert.deepEqual(w.tables.installations, [])
  assert.deepEqual(w.events, [{ kind: 'go', package_ref: HCM_11, reason: null, actor: 'quantri' }])
  assert.equal(w.calls.filter((c) => c.method === 'DELETE').length, 1)
  assert.deepEqual([w.tables.packages.length, w.calls.some((c) => c.path.includes('/workflow/'))], [held, false])
  await flush()
  assert.equal(w.sync.count, 1)
})

test('remove drops a pending schedule with the installation, and answers 404 for a code with none', async (t) => {
  const w = dongNaiWorld(t, { installation: scheduled(NATIONAL_2, '2099-01-01') })
  await w.store.remove(CODE, 'quantri')
  assert.deepEqual(w.tables.installations, [])
  assert.deepEqual(await w.store.applyDue(new Date('2099-01-02T03:00:00Z')), [])
  await assert.rejects(w.store.remove(CODE, 'quantri'), { status: 404 })
})

test('a failed ledger write leaves the installation in place, and a retry completes the removal', async (t) => {
  const w = dongNaiWorld(t)
  w.faults.events = new Error('ledger down')
  await assert.rejects(w.store.remove(CODE, 'quantri'), (e) => e.status === 502 && e.message.includes(CODE))
  assert.deepEqual([w.tables.installations.length, w.tables.services[0].status], [1, 'xuat-ban'])
  w.faults.events = null
  await w.store.remove(CODE, 'quantri')
  assert.deepEqual([w.tables.installations.length, w.tables.services[0].status, w.events.map((e) => e.kind)], [0, 'nhap', ['go']])
})

test('a chunk sync failure after remove is only logged', async (t) => {
  const w = dongNaiWorld(t)
  w.sync.fail = new Error('embeddings down')
  await w.store.remove(CODE, 'quantri')
  await flush()
  assert.match(String(w.errors.at(-1)[0].err), /embeddings down/)
})

test('remove during an install of the same code answers 409 and changes nothing', async (t) => {
  const w = dongNaiWorld(t)
  const running = w.store.install({ ref: DN_OWN }, 'quantri')
  await assert.rejects(w.store.remove(CODE, 'quantri'), (e) => e.status === 409 && /đang được cài/.test(e.message))
  await running
  assert.deepEqual([w.tables.installations.length, w.tables.services[0].status, w.events.some((e) => e.kind === 'go')], [1, 'xuat-ban', false])
  await w.store.remove(CODE, 'quantri')
  assert.equal(w.tables.installations.length, 0)
})

test('a second install of a code already being installed is busy, not a refused package', async (t) => {
  const w = dongNaiWorld(t)
  const running = w.store.install({ ref: DN_OWN }, 'quantri')
  await assert.rejects(w.store.install({ ref: DN_OWN }, 'quantri'), (e) => e.status === 409 && /đang được cài/.test(e.message))
  await running
  assert.equal(w.events.some((e) => e.kind === 'tu-choi'), false)
})

test('a second remove answers 404 without saying the code is unpackaged', async (t) => {
  const w = dongNaiWorld(t)
  await w.store.remove(CODE, 'quantri')
  await assert.rejects(w.store.remove(CODE, 'quantri'), (e) => e.status === 404 && /không có gói nào đang cài/.test(e.message))
})

test('applyDue does not reinstall a code removed after its snapshot, and skips one being removed', async (t) => {
  const w = dongNaiWorld(t, { installation: scheduled(NATIONAL_2, '2026-03-01') })
  w.faults.onRead = (table) => {
    if (table !== 'packages') return
    w.faults.onRead = null
    w.tables.installations.length = 0
  }
  assert.deepEqual(await w.store.applyDue(new Date()), [])
  assert.deepEqual([w.tables.installations.length, w.events.map((e) => e.kind)], [0, []])
  assert.equal(w.calls.some((c) => c.method === 'POST' && c.path === '/data/services'), false)
  const busy = dongNaiWorld(t, { installation: scheduled(NATIONAL_2, '2026-03-01') })
  const removing = busy.store.remove(CODE, 'quantri')
  assert.deepEqual(await busy.store.applyDue(new Date()), [])
  await removing
  assert.equal(busy.tables.installations.length, 0)
})

test('after remove the same version installs again with a plain install', async (t) => {
  const w = dongNaiWorld(t)
  await w.store.remove(CODE, 'quantri')
  assert.deepEqual([(await w.store.install({ ref: DN_OWN }, 'quantri')).ref, w.tables.services[0].status], [DN_OWN, 'xuat-ban'])
  assert.deepEqual([w.tables.installations[0].package_ref, w.events.map((e) => e.kind)], [DN_OWN, ['go', 'cai']])
})

test('after remove a Studio draft still asks before a plain install replaces it', async (t) => {
  const w = dongNaiWorld(t, { services: [{ code: CODE, status: 'xuat-ban', draft: { name: 'Đang soạn' } }] })
  await w.store.remove(CODE, 'quantri')
  await assert.rejects(w.store.install({ ref: DN_OWN }, 'quantri'), (e) => e.status === 409 && e.overwrite === true)
  await w.store.install({ ref: DN_OWN }, 'quantri', { overwrite: true })
  assert.equal(w.tables.services[0].draft, null)
})

test('preview reports a layer that does not compose as guards', async (t) => {
  const w = dongNaiWorld(t, { national2: await nationalV('2.0.0', { thuTuc: { offers: 'hai nghìn' } }) })
  const res = await w.store.preview(CODE, NATIONAL_2)
  assert.deepEqual([res.service, res.excerpts], [null, []])
  assert.match(res.guards[0], /offers/)
  await assert.rejects(w.store.upgrade(CODE, NATIONAL_2, TODAY, 'quantri'), (e) => e.status === 400 && /offers/.test(e.errors[0]))
})

test('a date before hieu_luc_tu is refused', async (t) => {
  const w = dongNaiWorld(t, { national2: await nationalV('2.0.0', { hieuLuc: '2099-01-01' }) })
  await assert.rejects(w.store.upgrade(CODE, NATIONAL_2, '2098-12-31', 'quantri'), (e) => e.status === 400 && /2099-01-01/.test(e.message))
  assert.deepEqual(writesTo(w.calls, NOTHING), [])
  assert.deepEqual(hen(w), [])
})

test('a future date is stored as scheduled and logs hen', async (t) => {
  const w = dongNaiWorld(t, { national2: await nationalV('2.0.0', { hieuLuc: '2099-01-01' }) })
  assert.deepEqual(await w.store.upgrade(CODE, NATIONAL_2, '2099-01-01', 'quantri'), { scheduled: '2099-01-01' })
  const [row] = w.tables.installations
  assert.deepEqual([row.package_ref, row.scheduled, row.scheduled_from], [DN_OWN, NATIONAL_2, '2099-01-01'])
  assert.deepEqual(hen(w).map((e) => [e.package_ref, e.actor]), [[NATIONAL_2, 'quantri']])
  assert.match(hen(w)[0].reason, /2099-01-01/)
  assert.deepEqual(writesTo(w.calls, ['services', 'deployments', 'packages']), [])
  assert.deepEqual(puts(w), [])
})

test('a new schedule replaces the older one', async (t) => {
  const w = dongNaiWorld(t, {
    national2: await nationalV('2.0.0', { hieuLuc: '2099-01-01' }),
    extraSources: sourceOf(`${CODE}/quoc-gia@2.1.0`, await nationalV('2.1.0', { hieuLuc: '2099-06-01' })),
  })
  await w.store.upgrade(CODE, NATIONAL_2, '2099-01-01', 'quantri')
  await w.store.upgrade(CODE, `${CODE}/quoc-gia@2.1.0`, '2099-07-01', 'quantri')
  const [row] = w.tables.installations
  assert.deepEqual([row.scheduled, row.scheduled_from], [`${CODE}/quoc-gia@2.1.0`, '2099-07-01'])
  assert.equal(hen(w).length, 2)
})

test('upgrade refuses when guards fail', async (t) => {
  const w = dongNaiWorld(t, { national2: await nationalV('2.0.0', { thuTuc: { processingTime: 'PT4H' } }) })
  await assert.rejects(w.store.upgrade(CODE, NATIONAL_2, TODAY, 'quantri'), (e) => e.status === 400 && e.errors.some((m) => /vượt/.test(m)))
  await assert.rejects(w.store.upgrade(CODE, NATIONAL_2, '2099-01-01', 'quantri'), (e) => e.status === 400 && e.errors.length > 0)
  assert.deepEqual(writesTo(w.calls, NOTHING), [])
  assert.deepEqual(hen(w), [])
  assert.deepEqual(refused(w).map((e) => [e.package_ref, e.actor]), [[NATIONAL_2, 'quantri'], [NATIONAL_2, 'quantri']])
})

test('upgrade refuses another code, a lower national version, an unpackaged code and a national target with no national layer', async (t) => {
  const w = dongNaiWorld(t, { extraSources: sourceOf(`${CODE}/quoc-gia@0.9.0`, await nationalV('0.9.0')) })
  await assert.rejects(w.store.upgrade(CODE, '1.001193/quoc-gia@2.0.0', TODAY, 'quantri'), { status: 400 })
  await assert.rejects(w.store.upgrade(CODE, `${CODE}/quoc-gia@0.9.0`, TODAY, 'quantri'), { status: 409 })
  await assert.rejects(w.store.upgrade('1.001193', '1.001193/quoc-gia@2.0.0', TODAY, 'quantri'), { status: 404 })
  w.tables.installations[0].national_ref = null
  await assert.rejects(w.store.upgrade(CODE, NATIONAL_2, TODAY, 'quantri'), { status: 400 })
  assert.deepEqual(writesTo(w.calls, NOTHING), [])
})

test('preview reports a guard failure for a shorter national deadline', async (t) => {
  const code = CODE
  const shorter = NATIONAL_2
  const w = dongNaiWorld(t, { national2: await nationalV('2.0.0', { thuTuc: { processingTime: 'PT4H' } }) })
  assert.match((await w.store.preview(code, shorter)).guards[0], /vượt/)
  assert.deepEqual(writesTo(w.calls, NOTHING), [])
  assert.deepEqual(w.events, [])
})

test('preview returns the composed service and its excerpts, with no guard error when it passes', async (t) => {
  const w = dongNaiWorld(t, { national2: await nationalV('2.0.0', { thuTuc: { processingTime: 'P2D' } }) })
  const res = await w.store.preview(CODE, NATIONAL_2)
  assert.deepEqual([res.service.processingTime, res.service['x:flow'], res.guards], ['P2D', FLOW, []])
  assert.deepEqual(res.excerpts, [{ id: ARTICLE.id, trich: 'Thẩm quyền chứng thực' }])
  assert.deepEqual(writesTo(w.calls, NOTHING), [])
  assert.deepEqual(puts(w), [])
})

test('applyDue installs what is due, including a date missed while the server was down', async (t) => {
  const w = dongNaiWorld(t, { installation: scheduled(NATIONAL_2, '2026-03-01') })
  assert.deepEqual(await w.store.applyDue(new Date('2026-11-06T03:00:00Z')), [CODE])
  const [row] = w.tables.installations
  assert.deepEqual([row.package_ref, row.national_ref, row.scheduled, row.scheduled_from, row.installed_by], [`${CODE}/dong-nai@1.1.0`, NATIONAL_2, null, null, 'he-thong'])
  assert.equal(signed(w).manifest.hieu_luc_tu, '2026-03-01')
  assert.deepEqual(installedFlow(w.calls), FLOW)
  assert.equal(w.events.at(-1).kind, 'nang-cap')
})

test('applyDue leaves what is not due', async (t) => {
  const due = dongNaiWorld(t, { installation: scheduled(NATIONAL_2, '2026-11-07') })
  assert.deepEqual(await due.store.applyDue(new Date('2026-11-06T17:30:00Z')), [CODE])
  const later = dongNaiWorld(t, { installation: scheduled(NATIONAL_2, '2026-11-08') })
  assert.deepEqual(await later.store.applyDue(new Date('2026-11-06T17:30:00Z')), [])
  assert.deepEqual(writesTo(later.calls, NOTHING), [])
  assert.equal(later.tables.installations[0].scheduled, NATIONAL_2)
})

test('a scheduled upgrade that fails its guards stays scheduled and logs the reason', async (t) => {
  const w = dongNaiWorld(t, { national2: await nationalV('2.0.0', { thuTuc: { processingTime: 'PT4H' } }), installation: scheduled(NATIONAL_2, '2026-03-01') })
  assert.deepEqual(await w.store.applyDue(new Date()), [])
  const [row] = w.tables.installations
  assert.deepEqual([row.package_ref, row.scheduled, row.scheduled_from], [DN_OWN, NATIONAL_2, '2026-03-01'])
  assert.deepEqual(writesTo(w.calls, NOTHING), [])
  assert.deepEqual(refused(w).map((e) => [e.package_ref, e.actor]), [[NATIONAL_2, 'he-thong']])
  assert.match(refused(w)[0].reason, /vượt/)
  assert.equal(w.errors.length, 1)
})

test('a failing schedule is retried once an hour, so install runs and refuses at most once an hour', async (t) => {
  // After the fixture certificates start, so the install reaches the store and fails there.
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2027-11-06T03:00:00Z') })
  const w = dongNaiWorld(t, { installation: scheduled(NATIONAL_2, '2026-03-01') })
  w.faults.put = new Error('S3 down')
  for (let i = 0; i < 3; i++) {
    assert.deepEqual(await w.store.applyDue(new Date()), [])
    t.mock.timers.tick(20 * 60 * 1000 - 1)
  }
  assert.equal(installs(w), 1)
  assert.equal(w.errors.length, 1)
  t.mock.timers.tick(10)
  await w.store.applyDue(new Date())
  assert.equal(installs(w), 2)
  w.faults.put = null
  t.mock.timers.tick(60 * 60 * 1000)
  assert.deepEqual(await w.store.applyDue(new Date()), [CODE])
})

test('a changed schedule is tried at once even inside the hour', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2027-11-06T03:00:00Z') })
  const w = dongNaiWorld(t, { national2: await nationalV('2.0.0', { thuTuc: { processingTime: 'PT4H' } }), installation: scheduled(NATIONAL_2, '2026-03-01') })
  await w.store.applyDue(new Date())
  await w.store.applyDue(new Date())
  assert.equal(refused(w).length, 1)
  assert.match(refused(w)[0].reason, /vượt/)
  w.tables.installations[0].scheduled_from = '2026-04-01'
  await w.store.applyDue(new Date())
  assert.equal(refused(w).length, 2)
})

test('a refusal the ledger did not take is written on the next tick', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2027-11-06T03:00:00Z') })
  const w = dongNaiWorld(t, { national2: await nationalV('2.0.0', { thuTuc: { processingTime: 'PT4H' } }), installation: scheduled(NATIONAL_2, '2026-03-01') })
  w.faults.events = new Error('ledger down')
  await w.store.applyDue(new Date())
  w.faults.events = null
  await w.store.applyDue(new Date())
  assert.deepEqual(refused(w).map((e) => e.package_ref), [NATIONAL_2])
  await w.store.applyDue(new Date())
  assert.equal(refused(w).length, 1)
})

test('applyDue upgrades one code and keeps the schedule of another that fails', async (t) => {
  const other = '1.001193'
  const next = await provincePackage({ manifestOver: { phien_ban: '1.1.0' } })
  const w = dongNaiWorld(t, {
    installation: { package_ref: REF, ...scheduled(`${CODE}/hcm@1.1.0`, '2026-03-01') },
    extraSources: { ...sourceOf(`${CODE}/hcm@1.1.0`, next), ...nationalSource() },
  })
  const otherRow = { service_code: other, package_ref: `${other}/hcm@1.0.0`, national_ref: null, previous: null, ...scheduled(`${other}/hcm@1.1.0`, '2026-03-01') }
  w.tables.installations.unshift({ ...otherRow })
  assert.deepEqual(await w.store.applyDue(new Date()), [CODE])
  assert.deepEqual(w.tables.installations[0], otherRow)
  assert.equal(w.tables.installations[1].package_ref, `${CODE}/hcm@1.1.0`)
  assert.deepEqual(refused(w).map((e) => e.package_ref), [`${other}/hcm@1.1.0`])
  assert.equal(w.errors.length, 1)
})

test('a schedule whose target already runs is cleared without reinstalling', async (t) => {
  const w = dongNaiWorld(t, { installation: { national_ref: NATIONAL_2, ...scheduled(NATIONAL_2, '2026-03-01') } })
  assert.deepEqual(await w.store.applyDue(new Date()), [])
  assert.deepEqual([w.tables.installations[0].scheduled, w.tables.installations[0].scheduled_from], [null, null])
  assert.deepEqual(writesTo(w.calls, ['services', 'deployments', 'packages']), [])
  assert.deepEqual(w.events, [])
})

test('a scheduled national version below the one already composed is cleared once with a reason, not retried', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2027-11-06T03:00:00Z') })
  const stale = `${CODE}/quoc-gia@1.5.0`
  const w = dongNaiWorld(t, { installation: { national_ref: NATIONAL_2, ...scheduled(stale, '2026-03-01') } })
  assert.deepEqual(await w.store.applyDue(new Date()), [])
  assert.deepEqual([w.tables.installations[0].scheduled, w.tables.installations[0].scheduled_from], [null, null])
  assert.deepEqual(writesTo(w.calls, ['services', 'deployments', 'packages']), [])
  assert.deepEqual(w.events.map((e) => [e.kind, e.package_ref, e.actor]), [['tu-choi', stale, 'he-thong']])
  assert.match(w.events[0].reason, new RegExp(`Bỏ hẹn.*${NATIONAL_2.replace(/[.@/]/g, '\\$&')}`))
  t.mock.timers.tick(2 * 60 * 60 * 1000)
  await w.store.applyDue(new Date())
  assert.equal(w.events.length, 1)
})

test('unschedule clears a pending schedule and logs it; no schedule or no installation answers 404', async (t) => {
  const w = dongNaiWorld(t, { installation: scheduled(NATIONAL_2, '2099-01-01') })
  await w.store.unschedule(CODE, 'quantri')
  const [row] = w.tables.installations
  assert.deepEqual([row.package_ref, row.scheduled, row.scheduled_from], [DN_OWN, null, null])
  assert.deepEqual(w.events.map((e) => [e.kind, e.package_ref, e.actor]), [['tu-choi', NATIONAL_2, 'quantri']])
  assert.match(w.events[0].reason, /Huỷ hẹn nâng cấp từ ngày 2099-01-01/)
  assert.deepEqual(await w.store.applyDue(new Date('2099-01-02T03:00:00Z')), [])
  await assert.rejects(w.store.unschedule(CODE, 'quantri'), (e) => e.status === 404 && /không có hẹn/.test(e.message))
  await assert.rejects(w.store.unschedule('1.001193', 'quantri'), { status: 404 })
  assert.equal(w.events.length, 1)
})

test('unschedule during an install of the same code answers 409 and keeps the schedule', async (t) => {
  const w = dongNaiWorld(t, { installation: scheduled(NATIONAL_2, '2099-01-01') })
  const running = w.store.install({ ref: DN_OWN }, 'quantri')
  await assert.rejects(w.store.unschedule(CODE, 'quantri'), (e) => e.status === 409 && /đang được cài/.test(e.message))
  await running
  assert.equal(w.tables.installations[0].scheduled, NATIONAL_2)
  assert.equal(w.events.some((e) => e.kind === 'tu-choi'), false)
})

test('the ticker applies due upgrades on each tick, refreshes the sources every 15th and survives failures', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const seen = []
  const errors = []
  let refreshes = 0
  const store = {
    applyDue: async (asOf) => {
      seen.push(asOf)
      if (seen.length === 1) throw new Error('gateway down')
      return []
    },
    resignOwn: async () => [],
    adoptResigned: async () => [],
  }
  const sources = {
    refresh: async () => {
      refreshes += 1
      throw new Error('source down')
    },
  }
  const ticker = startPackageTicker(store, sources, { error: (...args) => errors.push(args) }, { intervalMs: 10 })
  for (let i = 0; i < 30; i++) {
    await flush()
    t.mock.timers.tick(10)
  }
  await flush()
  ticker.stop()
  const ticks = seen.length
  assert.ok(ticks >= 30, `ticked ${ticks} times`)
  assert.ok(seen.every((d) => d instanceof Date))
  assert.equal(refreshes, Math.floor(ticks / 15))
  assert.equal(errors.length, 1 + refreshes)
  t.mock.timers.tick(100)
  await flush()
  assert.equal(seen.length, ticks, 'stop() ends the chain')
})

const HCM_NOT_AFTER = new Date(new X509Certificate(fx('nha-phat-hanh-hcm')).validTo).toISOString()
const OLD_SIGNER = { path: 'chung-thu', cn: HCM_CN, chain: [], notAfter: '2021-01-01T00:00:00.000Z' }
const renewedPki = (signer = hcmKey) => () => ({ rootPems: ROOTS, signer: { ...signer, notAfter: HCM_NOT_AFTER } })
const REF_11 = `${CODE}/hcm@1.1.0`
const OLD_HCM = await provincePackage({ key: expiredHcmKey })
const OLD_HCM_11 = await provincePackage({ key: expiredHcmKey, manifestOver: { phien_ban: '1.1.0' } })
const CURRENT_HCM_12 = await provincePackage({ manifestOver: { phien_ban: '1.2.0' } })
const OLD_DN = await buildPackage(manifest({ nha_phat_hanh: 'dong-nai' }), provinceFiles(), dongNaiKey)
const ownWorld = (signer) => world({
  ...hold(
    [OLD_HCM, { signer: OLD_SIGNER, fetched_at: '2026-01-01T00:00:00.000Z' }],
    [CURRENT_HCM_12, { signer: { ...OLD_SIGNER, notAfter: HCM_NOT_AFTER } }],
    [OLD_DN, { signer: { ...OLD_SIGNER, cn: 'Sở Tư pháp Đồng Nai' } }],
  ),
  pki: renewedPki(signer),
})

test('resignOwn re-signs only this instance packages whose certificate is older', async (t) => {
  asInstance(t, 'hcm')
  const w = ownWorld()
  assert.deepEqual(await w.store.resignOwn(), [REF])
  assert.deepEqual(puts(w), [`packages/${CODE}-hcm-1.0.0.tar.gz`])
  const row = w.tables.packages.find((p) => p.version === '1.0.0' && p.publisher_id === 'hcm')
  const now = readPackage(w.stored.get(row.storage_key))
  assert.deepEqual([row.sha256, row.signature, row.chain, row.signer.notAfter], [now.sha256, now.signature, hcmKey.chainPem, HCM_NOT_AFTER])
  assert.ok(new Date(row.fetched_at) > new Date('2026-01-01'), 'the catalog modified date moves on')
  assert.equal(w.tables.packages.find((p) => p.publisher_id === 'dong-nai').sha256, readPackage(OLD_DN).sha256)
  assert.equal(w.tables.packages.find((p) => p.version === '1.2.0').sha256, readPackage(CURRENT_HCM_12).sha256)
  assert.deepEqual(await w.store.resignOwn(), [], 'a second run has nothing left to re-sign')
})

test('a re-signed package keeps its manifest hash and verifies with the new chain', async (t) => {
  asInstance(t, 'hcm')
  const w = ownWorld()
  await w.store.resignOwn()
  const pkg = readPackage(w.stored.get(`packages/${CODE}-hcm-1.0.0.tar.gz`))
  assert.equal(pkg.manifestSha256, readPackage(OLD_HCM).manifestSha256)
  const signer = await verifyPackage(pkg, { rootPems: ROOTS, checkExpiry: true })
  assert.deepEqual([signer.path, signer.notAfter], ['chung-thu', HCM_NOT_AFTER])
  // A signature that does not verify is never written over the held copy.
  const forged = ownWorld(forgedHcm)
  assert.deepEqual([await forged.store.resignOwn(), puts(forged)], [[], []])
  assert.equal(forged.errors.length, 1)
})

test('resignOwn leaves storage bytes alone when they are not the manifest it published', async (t) => {
  asInstance(t, 'hcm')
  const swapped = await provincePackage({ key: expiredHcmKey, manifestOver: { ten: 'Thủ tục đã bị đổi' } })
  for (const bytes of [swapped, tamper(OLD_HCM)]) {
    const w = ownWorld()
    w.stored.set(`packages/${CODE}-hcm-1.0.0.tar.gz`, bytes)
    assert.deepEqual([await w.store.resignOwn(), puts(w)], [[], []])
    assert.deepEqual(writesTo(w.calls, ['packages']), [])
    assert.equal(w.errors.length, 1)
  }
})

test('resignOwn skips a code being installed', async (t) => {
  asInstance(t, 'hcm')
  const w = ownWorld()
  const running = w.store.install({ upload: CURRENT_HCM_12 }, 'quantri', {}).catch(() => {})
  assert.deepEqual(await w.store.resignOwn(), [])
  await running
  assert.deepEqual(w.errors.filter(([, message]) => message === 'could not re-sign an own package'), [])
  assert.deepEqual(await w.store.resignOwn(), [REF], 'the next run re-signs it')
})

const resignedWorld = (sources, over = {}) => world({
  ...hold([OLD_HCM, { signer: OLD_SIGNER, legislation: [ARTICLE.id] }], [OLD_HCM_11, { signer: OLD_SIGNER, legislation: [ARTICLE.id] }]),
  sources, ...over,
})

test('adoptResigned replaces a held copy with the longer-valid one from a catalog', async () => {
  const renewed = await resignPackage(OLD_HCM, hcmKey)
  const w = resignedWorld({ 'http://a/hcm.tar.gz': { ref: REF, bytes: renewed }, 'http://same/hcm.tar.gz': { ref: REF_11, bytes: OLD_HCM_11 } })
  assert.deepEqual(await w.store.adoptResigned(), [REF])
  const row = w.tables.packages.find((p) => p.version === '1.0.0')
  assert.deepEqual([row.sha256, row.origin_url, row.legislation, row.signer.notAfter], [readPackage(renewed).sha256, 'http://a/hcm.tar.gz', [ARTICLE.id], HCM_NOT_AFTER])
  assert.equal(w.stored.get(row.storage_key), renewed)
  assert.deepEqual(w.calls.filter((c) => c.label.startsWith('download')).map((c) => c.path), ['http://a/hcm.tar.gz'], 'a copy of the held bytes is not fetched')
  // Once adopted, the same copy is no longer longer-valid: nothing is fetched again.
  const n = w.calls.length
  assert.deepEqual(await w.store.adoptResigned(), [])
  assert.equal(w.calls.slice(n).some((c) => c.label.startsWith('download')), false)
})

test('adoptResigned ignores a catalog copy with a different manifest', async () => {
  const other = await provincePackage({ manifestOver: { ten: 'Chứng thực khác' } })
  const w = resignedWorld({ 'http://a/hcm.tar.gz': { ref: REF, bytes: other } })
  assert.deepEqual(await w.store.adoptResigned(), [])
  assert.deepEqual([puts(w), w.calls.filter((c) => c.label.startsWith('download')), w.errors], [[], [], []])
})

test('a failing download in adoptResigned leaves the others to run', async () => {
  const renewed = await resignPackage(OLD_HCM, hcmKey)
  const renewed11 = await resignPackage(OLD_HCM_11, hcmKey)
  const w = resignedWorld({
    'http://down/hcm.tar.gz': { ref: REF, bytes: renewed, error: new Error('Không kết nối được') },
    'http://a/hcm-11.tar.gz': { ref: REF_11, bytes: renewed11 },
  })
  assert.deepEqual(await w.store.adoptResigned(), [REF_11])
  assert.equal(w.tables.packages.find((p) => p.version === '1.0.0').sha256, readPackage(OLD_HCM).sha256)
  assert.equal(w.errors.length, 1)
})

test('adoptResigned refuses a listed copy whose bytes do not verify', async () => {
  const renewed = await resignPackage(OLD_HCM, forgedHcm)
  const w = resignedWorld({ 'http://a/hcm.tar.gz': { ref: REF, bytes: renewed } })
  assert.deepEqual(await w.store.adoptResigned(), [])
  assert.deepEqual([puts(w), w.errors.length], [[], 1])
})

test('the ticker renews the publisher once a day and re-signs when renewed', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const log = []
  let renewals = 0
  const store = {
    applyDue: async () => { log.push('due') },
    resignOwn: async () => { log.push('resign') },
    adoptResigned: async () => { log.push('adopt') },
  }
  const sources = { refresh: async () => { log.push('refresh') } }
  const renew = async () => {
    renewals += 1
    log.push('renew')
    return renewals === 2
  }
  const ticker = startPackageTicker(store, sources, { error: () => {} }, { intervalMs: 10, renew })
  for (let i = 0; i < 1441; i++) {
    await flush()
    t.mock.timers.tick(10)
  }
  await flush()
  ticker.stop()
  const ticks = log.filter((s) => s === 'due').length
  assert.ok(ticks > 1440, `ticked ${ticks} times`)
  assert.equal(renewals, 2, 'once at start and once a day after')
  assert.deepEqual(log.slice(0, 3), ['renew', 'resign', 'due'], 'start-up re-signs whatever the renewal says')
  assert.equal(log.filter((s) => s === 'resign').length, 2)
  assert.deepEqual(log.slice(log.lastIndexOf('renew'), log.lastIndexOf('renew') + 2), ['renew', 'resign'])
  const refreshAt = log.indexOf('refresh')
  assert.equal(log[refreshAt + 1], 'adopt', 'adopt runs after each refresh')
  assert.equal(log.filter((s) => s === 'adopt').length, log.filter((s) => s === 'refresh').length)
})

// HCM runs a three-step, seven-and-a-half-hour flow on national 1.0.0; the versions it is compared with come from the sources.
const THREE_STEPS = defaultFlow('P1D')
const FEE_ARTICLE = { id: 'luat-chung-thuc/dieu-6', text: 'Điều 6. Lệ phí chứng thực do Hội đồng nhân dân tỉnh quy định.' }
const FEE = { price: 3000, priceCurrency: 'VND', description: 'Ba nghìn đồng một trang' }
const COMPARE_HELD = hold([await provincePackage({ flow: THREE_STEPS })], [DEFAULT_NATIONAL])
const compareWorld = (over = {}) => world({ ...COMPARE_HELD, articles: [ARTICLE, FEE_ARTICLE], ...over })
const hcmWithFee = async () => {
  const files = provinceFiles({ flow: THREE_STEPS })
  files.set('ghi-de.yaml', yaml({ offers: FEE, can_cu_them: [{ id: FEE_ARTICLE.id, trich: 'Lệ phí chứng thực' }] }))
  return buildPackage(manifest({ phien_ban: '1.1.0' }), files, hcmKey)
}
const untouched = (w, packages = 2) => {
  assert.deepEqual(writesTo(w.calls, NOTHING), [])
  assert.deepEqual(puts(w), [])
  assert.deepEqual(w.events, [])
  assert.equal(w.tables.packages.length, packages)
}

test('comparing against a national version keeps the current province layer', async () => {
  const w = compareWorld({ sources: sourceOf(NATIONAL_2, await nationalV('2.0.0', { thuTuc: { processingTime: 'PT4H' } })) })
  const c = await w.store.compare(REF, NATIONAL_2)
  assert.deepEqual(c.changes.national.map((x) => [x.field, x.before, x.after]), [['processingTime', 'P1D', 'PT4H']])
  assert.deepEqual(c.changes.province, [])
  assert.equal(c.after['x:flow'].length, 3)
  assert.deepEqual(c.after['x:flow'], c.before['x:flow'])
  assert.deepEqual(c.override, { before: false, after: false })
  assert.deepEqual(c.excerpts, [])
  assert.deepEqual(c.guards, ['Tổng số giờ của luồng (7.5) vượt thời hạn giải quyết (4 giờ)'])
  assert.ok(w.calls.some((call) => call.label === `download http://src/${NATIONAL_2}.tar.gz`), 'the new version is fetched from its source')
  untouched(w)
})

test('a national version the province flow fits has no guards', async () => {
  const w = compareWorld({ sources: sourceOf(NATIONAL_2, await nationalV('2.0.0', { thuTuc: { processingTime: 'P2D' } })) })
  const c = await w.store.compare(REF, NATIONAL_2)
  assert.deepEqual([c.after.processingTime, c.guards], ['P2D', []])
})

test('a national fee change is a national change; the province layer has none', async () => {
  const fee = { price: 5000, priceCurrency: 'VND', description: 'Năm nghìn đồng một trang' }
  const w = compareWorld({ sources: sourceOf(NATIONAL_2, await nationalV('2.0.0', { thuTuc: { offers: fee } })) })
  const c = await w.store.compare(REF, NATIONAL_2)
  assert.deepEqual(c.changes.national.map((x) => [x.field, x.after, x.override]), [['offers', fee, false]])
  assert.deepEqual(c.changes.province, [])
})

test('comparing two province versions shows a fee override as such', async () => {
  const w = compareWorld({ sources: sourceOf(HCM_11, await hcmWithFee()) })
  const c = await w.store.compare(REF, HCM_11)
  assert.deepEqual(c.changes.national, [], 'both build on national 1.0.0, so a province citation is not a national change')
  assert.deepEqual(c.changes.province.map((x) => [x.field, x.override]), [['offers', true], ['legislation', false]])
  const fee = c.changes.province[0]
  assert.deepEqual([fee.before.price, fee.after.price], [2000, 3000])
  assert.deepEqual(c.override, { before: false, after: true })
  assert.deepEqual(c.guards, [])
  untouched(w)
})

test('a province change marks its fee row as an override and no other row', async () => {
  const files = provinceFiles({ flow: SHORTER_FLOW })
  files.set('ghi-de.yaml', yaml({ offers: FEE, can_cu_them: [{ id: FEE_ARTICLE.id, trich: 'Lệ phí chứng thực' }] }))
  const w = compareWorld({ sources: sourceOf(HCM_11, await buildPackage(manifest({ phien_ban: '1.1.0' }), files, hcmKey)) })
  const c = await w.store.compare(REF, HCM_11)
  assert.deepEqual(c.changes.province.map((x) => [x.field, x.override]), [['offers', true], ['x:flow', false], ['legislation', false]])
  assert.deepEqual(c.changes.national, [])
})

test('a fee the province decides stays marked as an override across a rebase', async () => {
  const w = compareWorld({ ...hold([await hcmWithFee()], [await nationalPackage()]), sources: sourceOf(NATIONAL_2, await nationalV('2.0.0', { thuTuc: { processingTime: 'P2D' } })) })
  const c = await w.store.compare(HCM_11, NATIONAL_2)
  assert.deepEqual(c.changes.province, [])
  assert.deepEqual(c.override, { before: true, after: true })
  assert.equal(c.after.offers.price, 3000)
})

test('a target that does not compose comes back with its errors as guards', async () => {
  const w = compareWorld({ sources: sourceOf(NATIONAL_2, await nationalV('2.0.0', { thuTuc: { offers: 'hai nghìn' } })) })
  const c = await w.store.compare(REF, NATIONAL_2)
  assert.deepEqual([c.after, c.changes, c.excerpts], [null, { national: [], province: [] }, []])
  assert.match(c.guards[0], /offers/)
  untouched(w)
})

test('changed citations come with both excerpts', async () => {
  const legislation = [{ id: ARTICLE.id, trich: 'Điều 5. Thẩm quyền chứng thực bản sao' }, { id: FEE_ARTICLE.id, trich: 'Lệ phí chứng thực' }]
  const w = compareWorld({ sources: sourceOf(NATIONAL_2, await nationalV('2.0.0', { thuTuc: { legislation } })) })
  const c = await w.store.compare(REF, NATIONAL_2)
  assert.deepEqual(c.excerpts, [
    { id: ARTICLE.id, before: 'Thẩm quyền chứng thực', after: 'Điều 5. Thẩm quyền chứng thực bản sao' },
    { id: FEE_ARTICLE.id, before: null, after: 'Lệ phí chứng thực' },
  ])
  assert.deepEqual(c.changes.national.map((x) => x.field), ['legislation'])
  const dropped = compareWorld({ sources: sourceOf(NATIONAL_2, await nationalV('2.0.0', { thuTuc: { legislation: [legislation[1]] } })) })
  assert.deepEqual((await dropped.store.compare(REF, NATIONAL_2)).excerpts, [
    { id: ARTICLE.id, before: 'Thẩm quyền chứng thực', after: null },
    { id: FEE_ARTICLE.id, before: null, after: 'Lệ phí chứng thực' },
  ])
})

test('a version not held locally is fetched and verified first', async () => {
  const forged = await nationalPackage({ manifestOver: { phien_ban: '2.0.0' }, key: forgedNational })
  const w = compareWorld({ sources: sourceOf(NATIONAL_2, forged) })
  await assert.rejects(w.store.compare(REF, NATIONAL_2), (e) => e.status === 400 && e.message.startsWith('Gói đã bị thay đổi sau khi Bộ Tư pháp (mô phỏng) ký.'))
  untouched(w)
})

test('an unknown version answers 404', async () => {
  const w = compareWorld()
  await assert.rejects(w.store.compare(REF, `${CODE}/quoc-gia@9.0.0`), (e) => e.status === 404)
  await assert.rejects(w.store.compare(`${CODE}/hcm@9.0.0`, NATIONAL_2), (e) => e.status === 404)
  untouched(w)
})

test('a package of an untrusted publisher is refused as install refuses it, and nothing is logged', async () => {
  const outside = `${CODE}/ngoai-tn@1.0.0`
  const w = compareWorld({ sources: sourceOf(outside, await provincePackage({ key: foreignKey, manifestOver: { nha_phat_hanh: 'ngoai-tn' } })) })
  await assert.rejects(w.store.compare(REF, outside), (e) => e.status === 400 && /"ngoai-tn" chưa được tin cậy/.test(e.message))
  untouched(w)
})

test('compare refuses two procedures, a national package to compare from and a national target under a package with no national layer', async () => {
  const own = await provincePackage({ manifestOver: { dua_tren: { quoc_gia: null, tinh: null } }, thuTuc: nationalYaml() })
  const w = compareWorld({ ...hold([own]), sources: sourceOf(NATIONAL_2, await nationalV('2.0.0')) })
  await assert.rejects(w.store.compare(REF, '9.000001/quoc-gia@1.0.0'), (e) => e.status === 400 && /không cùng một thủ tục/.test(e.message))
  await assert.rejects(w.store.compare(REF, NATIONAL_2), (e) => e.status === 400 && /không ghép lớp quốc gia/.test(e.message))
  const national = compareWorld({ sources: sourceOf(NATIONAL_2, await nationalV('2.0.0')) })
  await assert.rejects(national.store.compare(NATIONAL_REF, NATIONAL_2), (e) => e.status === 400 && /không phải gói tỉnh/.test(e.message))
  untouched(w, 1)
  untouched(national)
})

// Procedure versions by day
const NAT_SERVICE = (over) => ({ '@type': 'GovernmentService', identifier: CODE, name: 'Chứng thực bản sao', ...nationalYaml(over), legislation: [ARTICLE.id] })
const DN_SERVICE = { ...SEEDED, 'x:flow': FLOW, name: 'Chứng thực bản sao (Đồng Nai)' }

test('install keeps the composed procedure with the province package and the national values with the national one', async () => {
  const w = world({ sources: { ...hcmSource(), ...nationalSource() } })
  await w.store.install({ ref: REF }, 'quantri', {})
  const published = w.calls.filter((c) => c.method === 'POST' && c.path === '/data/services').at(-1).body[0].jsonld
  const byLayer = Object.fromEntries(w.tables.packages.map((p) => [p.layer, p.service]))
  assert.deepEqual(byLayer.tinh, published)
  assert.deepEqual(byLayer['quoc-gia'], NAT_SERVICE())
  assert.equal(byLayer['quoc-gia']['x:flow'], undefined, 'the national row holds no province layer')
})

test('pull keeps the national values with the national package', async () => {
  const w = world({ sources: nationalSource() })
  await w.store.pull(NATIONAL_REF, 'quantri')
  assert.deepEqual(w.tables.packages[0].service, NAT_SERVICE())
})

test('adopting a re-signed copy of a province package keeps the procedure kept with it', async () => {
  const kept = { name: 'kept with the package' }
  const renewed = await resignPackage(OLD_HCM, hcmKey)
  const w = world({
    ...hold([OLD_HCM, { signer: OLD_SIGNER, legislation: [ARTICLE.id], service: kept }]),
    sources: { 'http://a/hcm.tar.gz': { ref: REF, bytes: renewed } },
  })
  assert.deepEqual(await w.store.adoptResigned(), [REF])
  const [row] = w.tables.packages
  assert.deepEqual([row.sha256, row.service], [readPackage(renewed).sha256, kept])
})

const versionsWorld = (t, national2, { packages = [], ...over } = {}) => {
  const held = hold([DN_OWN_PACKAGE, { service: DN_SERVICE }], [DEFAULT_NATIONAL, { service: NAT_SERVICE() }], [national2, { service: NAT_SERVICE({ processingTime: 'P2D' }) }])
  return dongNaiWorld(t, { national2, packages: [...held.packages, ...packages], files: held.files, ...over })
}
const readOnly = (w) => {
  assert.deepEqual(writesTo(w.calls, NOTHING), [])
  assert.deepEqual(puts(w), [])
  assert.deepEqual(w.events, [])
}

test('versionAt: a newer national package held here runs under the province layer from its day, read without writing', async (t) => {
  const w = versionsWorld(t, await nationalV('2.0.0', { hieuLuc: '2027-03-01', thuTuc: { processingTime: 'P2D' } }))
  const later = await w.store.versionAt(CODE, '2027-03-01')
  assert.deepEqual([later.ref, later.layer, later.effectiveFrom, later.layered, later.running], [NATIONAL_2, 'quoc-gia', '2027-03-01', true, false])
  assert.deepEqual([later.service.identifier, later.service.processingTime, later.service['x:flow']], [CODE, 'P2D', FLOW])
  const before = await w.store.versionAt(CODE, '2027-02-28')
  assert.deepEqual(before, { ref: DN_OWN, layer: 'tinh', effectiveFrom: '2026-01-01', service: DN_SERVICE, running: true }, 'the running package wins its start day over its national layer')
  readOnly(w)
})

test('versionAt: a newer national package the province layer does not compose with is its national values, not layered', async (t) => {
  const w = versionsWorld(t, await nationalV('2.0.0', { hieuLuc: '2027-03-01', thuTuc: { offers: 'hai nghìn' } }))
  const found = await w.store.versionAt(CODE, '2027-03-01')
  assert.deepEqual(found, { ref: NATIONAL_2, layer: 'quoc-gia', effectiveFrom: '2027-03-01', service: NAT_SERVICE({ processingTime: 'P2D' }), layered: false, running: false })
  readOnly(w)
})

test('versionAt: a held copy that cannot be read fails and is not repaired from a source, nor taken as a refusal to layer', async (t) => {
  const w = versionsWorld(t, await nationalV('2.0.0', { hieuLuc: '2027-03-01' }))
  w.stored.set(w.tables.packages.find((p) => p.version === '2.0.0').storage_key, Buffer.from('not a package'))
  await assert.rejects(w.store.versionAt(CODE, '2027-03-01'), (e) => e.status === 400 && /đã thử 1 bản/.test(e.message))
  assert.deepEqual(w.calls.filter((c) => c.label.startsWith('download')), [], 'the source holding a good copy is not asked')
  readOnly(w)
})

// Reads of a held copy: obtain looks its storage key up before reading the file and checking the signature.
const heldReads = (w) => w.calls.filter((c) => c.path.includes('select=storage_key,origin_url')).length
const goodV2 = () => nationalV('2.0.0', { hieuLuc: '2027-03-01', thuTuc: { processingTime: 'P2D' } })

test('versionAt: a layering is computed once per pair of refs, since each names one signed content', async (t) => {
  const w = versionsWorld(t, await goodV2())
  const first = await w.store.versionAt(CODE, '2027-03-01')
  const reads = heldReads(w)
  assert.equal(reads, 2, 'the national package and the running one')
  assert.deepEqual(await w.store.versionAt(CODE, '2027-06-01'), first)
  assert.equal(heldReads(w), reads, 'the second call reads no package again')
})

test('versionAt: a failed layering is remembered for a minute, then tried again', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() })
  const national2 = await goodV2()
  const w = versionsWorld(t, national2)
  const key = w.tables.packages.find((p) => p.version === '2.0.0').storage_key
  w.stored.set(key, Buffer.from('not a package'))
  await assert.rejects(w.store.versionAt(CODE, '2027-03-01'), { status: 400 })
  w.stored.set(key, national2)
  const reads = heldReads(w)
  await assert.rejects(w.store.versionAt(CODE, '2027-03-01'), { status: 400 })
  assert.equal(heldReads(w), reads, 'the failure answers without reading again')
  t.mock.timers.tick(60_001)
  assert.equal((await w.store.versionAt(CODE, '2027-03-01')).layered, true)
})

test('versionAt: a key store still starting is not remembered as a failure', async (t) => {
  let ready = false
  const w = versionsWorld(t, await goodV2(), { pki: () => (ready ? { rootPems: ROOTS, signer: SIGNERS['dong-nai'] } : null) })
  await assert.rejects(w.store.versionAt(CODE, '2027-03-01'), { status: 503 })
  ready = true
  assert.equal((await w.store.versionAt(CODE, '2027-03-01')).layered, true)
})

test('versionAt: the installation decides which held packages may answer: its schedule from its day, never a newer one that does not run', async (t) => {
  const row = (version, effectiveFrom) => ({ code: CODE, publisher_id: 'dong-nai', version, layer: 'tinh', effective_from: effectiveFrom, service: { name: version } })
  const w = versionsWorld(t, await goodV2(), { packages: [row('1.1.0', '2026-06-01'), row('1.2.0', '2026-09-01')] })
  assert.equal((await w.store.versionAt(CODE, '2026-12-01')).ref, DN_OWN, 'a newer package left by a rollback never ran')
  w.tables.installations[0].scheduled = `${CODE}/dong-nai@1.2.0`
  assert.deepEqual(await w.store.versionAt(CODE, '2026-12-01'), { ref: `${CODE}/dong-nai@1.2.0`, layer: 'tinh', effectiveFrom: '2026-09-01', service: { name: '1.2.0' }, running: false })
  readOnly(w)
})

test('versionAt: rows kept before the procedure was kept are skipped, and then the running procedure answers with no ref', async (t) => {
  const jsonld = { ...SEEDED, name: 'đang chạy' }
  const w = dongNaiWorld(t, { services: [{ code: CODE, status: 'xuat-ban', draft: null, jsonld }] })
  assert.deepEqual(await w.store.versionAt(CODE, '2027-03-01'), { ref: null, layer: null, effectiveFrom: null, service: jsonld, running: true })
  const none = dongNaiWorld(t, { services: [] })
  assert.equal(await none.store.versionAt(CODE, '2027-03-01'), null)
  readOnly(w)
})

test('versionAt: a national package held without an installation is its national values', async () => {
  const w = world(hold([DEFAULT_NATIONAL, { service: NAT_SERVICE() }]))
  assert.deepEqual(await w.store.versionAt(CODE, '2026-06-01'), { ref: NATIONAL_REF, layer: 'quoc-gia', effectiveFrom: '2026-01-01', service: NAT_SERVICE(), layered: false, running: false })
  assert.equal(await w.store.versionAt(CODE, '2025-12-31'), null, 'before the first version, with nothing running')
})

test('lookup heldOnly: a held national row without kept values gets them from its held copy, read without a download', async () => {
  const held = hold([DEFAULT_NATIONAL, { service: null }])
  const w = world({ sources: nationalSource(), packages: held.packages, files: held.files })
  const found = await w.store.lookup(CODE, { heldOnly: true })
  assert.deepEqual([found.source, found.ref], ['national', NATIONAL_REF])
  assert.deepEqual(found.service, NAT_SERVICE())
  assert.deepEqual(w.calls.filter((c) => c.label.startsWith('download')), [])
  readOnly(w)
})

test('lookup heldOnly: a held copy that cannot be read fails and is not repaired from the source that has a good one', async () => {
  const held = hold([DEFAULT_NATIONAL, { service: null }])
  const w = world({ sources: nationalSource(), packages: held.packages, files: { [held.packages[0].storage_key]: Buffer.from('not a package') } })
  await assert.rejects(w.store.lookup(CODE, { heldOnly: true }), (e) => e.status !== 503)
  assert.deepEqual(w.calls.filter((c) => c.label.startsWith('download')), [], 'the source is not asked')
  readOnly(w)
})
