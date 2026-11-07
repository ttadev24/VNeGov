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
import test from 'node:test'
import assert from 'node:assert/strict'
import { PDFDocument } from 'pdf-lib'
import { createCrlCache, crlUrlsOf, parseCrl } from './crl.js'
import { addSignaturePlaceholder, signPdf, verifyPdf } from './pades.js'
import { pkiPublic } from './pkiPublic.js'
import { issueCert, makeCrl, makeTree, signerOf } from './testPki.js'

const NOW = new Date('2026-11-07T00:00:00Z')
const LATER = new Date('2026-11-14T00:00:00Z')
const t = await makeTree({ now: NOW })
const ward = t.ward('hcm', '26740', 'Phường Sài Gòn')

test('parseCrl reads the dates and the revoked serials', () => {
  const crl = parseCrl(makeCrl({ issuer: t.hcm.ca, revoked: [{ serial: ward.cert.serialNumber, at: NOW }], thisUpdate: NOW, nextUpdate: LATER }), t.hcm.ca.cert)
  assert.deepEqual([crl.thisUpdate, crl.nextUpdate], [NOW, LATER])
  assert.deepEqual([...crl.revoked], [[ward.cert.serialNumber, NOW]])
})

test('a serial whose high bit is set keys the same way as X509Certificate.serialNumber', () => {
  const high = issueCert({ issuer: t.hcm.ca, subject: { cn: 'x' }, serial: '00ffaa0102030405' })
  assert.equal(high.cert.serialNumber, 'FFAA0102030405')
  const crl = parseCrl(makeCrl({ issuer: t.hcm.ca, revoked: [{ serial: high.cert.serialNumber, at: NOW }], thisUpdate: NOW }), t.hcm.ca.cert)
  assert.deepEqual([...crl.revoked.keys()], [high.cert.serialNumber])
})

test('a CRL with no entries and no nextUpdate', () => {
  const crl = parseCrl(makeCrl({ issuer: t.hcm.ca, revoked: [], thisUpdate: NOW }), t.hcm.ca.cert)
  assert.deepEqual([crl.nextUpdate, crl.revoked.size], [null, 0])
})

test('parseCrl refuses a CRL signed by another CA', () => {
  const der = makeCrl({ issuer: t.foreign.ca, revoked: [], thisUpdate: NOW, nextUpdate: LATER })
  assert.ok(t.foreign.ca.cert.subject === t.hcm.ca.cert.subject, 'same name, so only the signature tells them apart')
  assert.throws(() => parseCrl(der, t.hcm.ca.cert), /Chữ ký CRL không hợp lệ/)
})

test('parseCrl refuses a CRL issued under another name', () => {
  const der = makeCrl({ issuer: t.dongNai.ca, revoked: [], thisUpdate: NOW, nextUpdate: LATER })
  assert.throws(() => parseCrl(der, t.hcm.ca.cert), /CRL không do Tỉnh TP\.HCM \(mô phỏng\) phát/)
})

test('parseCrl refuses a changed CRL and bytes that are not a CRL', () => {
  const der = makeCrl({ issuer: t.hcm.ca, revoked: [], thisUpdate: NOW, nextUpdate: LATER })
  der[der.length - 1] ^= 1
  assert.throws(() => parseCrl(der, t.hcm.ca.cert), /Chữ ký CRL không hợp lệ/)
  assert.throws(() => parseCrl(Buffer.from('not a crl'), t.hcm.ca.cert))
})

test('crlUrlsOf reads the distribution point', () => {
  const url = 'http://app-hcm:8000/pki/hcm/crl'
  assert.deepEqual(crlUrlsOf(issueCert({ issuer: t.hcm.ca, subject: { cn: 'x' }, crlUrl: url }).cert), [url])
})

test('crlUrlsOf is empty without the extension', () => {
  assert.deepEqual(crlUrlsOf(ward.cert), [])
})

const ORG = 'VNeGov (mô phỏng)'
const ROOT_URL = 'http://quoc-gia:8000/pki/root/crl'
const CA_URL = 'http://app-hcm:8000/pki/hcm/crl'
const HOUR = 3600000
const AFTER_NEXT_UPDATE = new Date(LATER.getTime() + 1000)
const silent = { warn() {} }

const caUnder = (issuer, crlUrl) => issueCert({ issuer, subject: { cn: 'Tỉnh TP.HCM (mô phỏng)', o: ORG, ou: 'nha-phat-hanh:hcm' }, ca: true, crlUrl })
const wardUnder = (issuer, crlUrl) => issueCert({
  issuer, subject: { cn: 'UBND Phường Sài Gòn', o: ORG, ou: ['nha-phat-hanh:hcm', 'vai-tro:giay'], serialNumber: 'phuong:26740' }, crlUrl,
})
const ca = caUnder(t.root, ROOT_URL)
const leaf = wardUnder(ca, CA_URL)
const path = [leaf.cert, ca.cert]
const crlOf = (issuer, revoked = [], window = { thisUpdate: NOW, nextUpdate: LATER }) => makeCrl({ issuer, revoked, ...window })
const servedCrls = (revokedBy = {}) => ({ [ROOT_URL]: crlOf(t.root, revokedBy.root), [CA_URL]: crlOf(ca, revokedBy.ca) })

function fakeDb(packages = []) {
  const rows = new Map()
  const writes = []
  const gw = async (_token, target, { method = 'GET', body, prefer } = {}) => {
    const [table, query] = target.slice('/data/'.length).split('?')
    if (table === 'packages') return packages
    if (method === 'POST') {
      writes.push({ target, prefer })
      body.forEach((row) => rows.set(row.url, row))
      return null
    }
    const url = /url=eq\.([^&]+)/.exec(query)?.[1]
    return url ? [rows.get(decodeURIComponent(url))].filter(Boolean) : [...rows.values()]
  }
  return { gw, rows, writes }
}

function setup({ served = {}, clock = { now: NOW }, db = fakeDb(), ...options } = {}) {
  const calls = []
  const fetch = async (url, init) => {
    calls.push({ url, init })
    return url in served ? new Response(served[url]) : new Response(null, { status: 404 })
  }
  const cache = createCrlCache({ gw: db.gw, bffToken: async () => 'service', root: t.root.cert, fetch, now: () => clock.now, maxAgeHours: 24, ownBase: null, log: silent, ...options })
  return { cache, db, calls, clock }
}

const fetched = (calls) => calls.map((c) => c.url).sort()
const ONLINE = { fetch: true }
const OFFLINE = { fetch: false }

test('with fetch false only the cache is read and no request leaves', async () => {
  const { cache, calls } = setup({ served: servedCrls() })
  assert.deepEqual(await cache.revocationOf(path, OFFLINE), { status: 'chua-kiem' })
  assert.equal(calls.length, 0)
  await cache.revocationOf(path, ONLINE)
  calls.length = 0
  assert.deepEqual(await cache.revocationOf(path, OFFLINE), { status: 'ok' })
  assert.equal(calls.length, 0)
})

test('no CRL is chua-kiem; a fresh CRL listing the serial is thu-hoi with its date; otherwise ok', async () => {
  assert.deepEqual(await setup().cache.revocationOf(path, ONLINE), { status: 'chua-kiem' })
  assert.deepEqual(await setup({ served: servedCrls() }).cache.revocationOf(path, ONLINE), { status: 'ok' })
  const revoked = setup({ served: servedCrls({ ca: [{ serial: leaf.cert.serialNumber, at: NOW }] }) })
  assert.deepEqual(await revoked.cache.revocationOf(path, ONLINE), { status: 'thu-hoi', revokedAt: NOW })
})

test('both pairs of the path must hold: a revoked CA revokes the path, a missing CRL leaves it unchecked', async () => {
  const caRevoked = setup({ served: servedCrls({ root: [{ serial: ca.cert.serialNumber, at: NOW }] }) })
  assert.deepEqual(await caRevoked.cache.revocationOf(path, ONLINE), { status: 'thu-hoi', revokedAt: NOW })
  assert.deepEqual(await setup({ served: { [CA_URL]: crlOf(ca) } }).cache.revocationOf(path, ONLINE), { status: 'chua-kiem' })
  assert.deepEqual(await setup({ served: { [ROOT_URL]: crlOf(t.root) } }).cache.revocationOf(path, ONLINE), { status: 'chua-kiem' })
  const noDistributionPoint = setup({ served: servedCrls() })
  assert.deepEqual(await noDistributionPoint.cache.revocationOf([wardUnder(ca, null).cert, ca.cert], ONLINE), { status: 'chua-kiem' })
  const revokedBeatsMissing = setup({ served: { [CA_URL]: crlOf(ca, [{ serial: leaf.cert.serialNumber, at: NOW }]) } })
  assert.deepEqual(await revokedBeatsMissing.cache.revocationOf(path, ONLINE), { status: 'thu-hoi', revokedAt: NOW })
})

test('a CRL past nextUpdate counts as missing', async () => {
  const { cache, clock, calls } = setup({ served: servedCrls() })
  await cache.revocationOf(path, ONLINE)
  clock.now = AFTER_NEXT_UPDATE
  assert.deepEqual(await cache.revocationOf(path, OFFLINE), { status: 'chua-kiem' })
  calls.length = 0
  assert.deepEqual(await cache.revocationOf(path, ONLINE), { status: 'chua-kiem' })
  assert.deepEqual(fetched(calls), [CA_URL, ROOT_URL], 'a dead row is fetched again whatever its age')
})

test('a downloaded CRL already past nextUpdate is not stored', async () => {
  const old = { thisUpdate: new Date('2026-10-01T00:00:00Z'), nextUpdate: new Date('2026-10-08T00:00:00Z') }
  const { cache, db } = setup({ served: { ...servedCrls(), [CA_URL]: crlOf(ca, [], old) } })
  assert.deepEqual(await cache.revocationOf(path, ONLINE), { status: 'chua-kiem' })
  assert.deepEqual([...db.rows.keys()], [ROOT_URL])
})

test('a CRL with no nextUpdate lasts CRL_CACHE_HOURS and no longer', async () => {
  const open = { thisUpdate: NOW }
  const { cache, clock } = setup({ served: { [ROOT_URL]: crlOf(t.root, [], open), [CA_URL]: crlOf(ca, [], open) } })
  await cache.revocationOf(path, ONLINE)
  clock.now = new Date(NOW.getTime() + 23 * HOUR)
  assert.deepEqual(await cache.revocationOf(path, OFFLINE), { status: 'ok' })
  clock.now = new Date(NOW.getTime() + 25 * HOUR)
  assert.deepEqual(await cache.revocationOf(path, OFFLINE), { status: 'chua-kiem' })
})

test('a CRL whose signature does not verify with the issuer is not cached and gives chua-kiem', async () => {
  const { cache, db } = setup({ served: { ...servedCrls(), [CA_URL]: makeCrl({ issuer: t.foreign.ca, revoked: [], thisUpdate: NOW, nextUpdate: LATER }) } })
  assert.deepEqual(await cache.revocationOf(path, ONLINE), { status: 'chua-kiem' })
  assert.deepEqual([...db.rows.keys()], [ROOT_URL])
})

test('a cached row that no longer verifies, or names another issuer, is treated as missing', async () => {
  const { cache, db } = setup({ served: servedCrls() })
  await cache.revocationOf(path, ONLINE)
  const row = db.rows.get(CA_URL)
  const der = Buffer.from(row.der_base64, 'base64')
  der[der.length - 1] ^= 1
  db.rows.set(CA_URL, { ...row, der_base64: der.toString('base64') })
  assert.deepEqual(await cache.revocationOf(path, OFFLINE), { status: 'chua-kiem' })
  db.rows.set(CA_URL, { ...row, issuer_sha256: 'other' })
  assert.deepEqual(await cache.revocationOf(path, OFFLINE), { status: 'chua-kiem' })
})

test('fetch true takes URLs only from the verified path, http or https, no redirect, 1 MB and 5 s caps', async (ctx) => {
  const { cache, calls } = setup({ served: servedCrls() })
  await cache.revocationOf(path, ONLINE)
  assert.deepEqual(fetched(calls), [CA_URL, ROOT_URL])
  assert.ok(calls.every((c) => c.init.redirect === 'error'))

  for (const url of ['ftp://app-hcm/crl', 'file:///etc/passwd', 'not a url']) {
    const other = setup({ served: { [ROOT_URL]: crlOf(t.root), [url]: crlOf(ca) } })
    assert.deepEqual(await other.cache.revocationOf([wardUnder(ca, url).cert, ca.cert], ONLINE), { status: 'chua-kiem' })
    assert.deepEqual(fetched(other.calls), [ROOT_URL], url)
  }

  const endless = () => new Response(new ReadableStream({ pull: (controller) => controller.enqueue(new Uint8Array(65536)) }))
  const oversized = setup({ fetch: async () => endless() })
  assert.deepEqual(await oversized.cache.revocationOf(path, ONLINE), { status: 'chua-kiem' })

  const stalled = new AbortController()
  const timeouts = []
  ctx.mock.method(AbortSignal, 'timeout', (ms) => (timeouts.push(ms), stalled.signal))
  const hanging = setup({
    fetch: (_url, { signal }) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(new Error('aborted')))
      queueMicrotask(() => stalled.abort())
    }),
  })
  assert.deepEqual(await hanging.cache.revocationOf(path, ONLINE), { status: 'chua-kiem' })
  assert.deepEqual([...new Set(timeouts)], [5000])
})

const pdfSignedBy = async (signer) => {
  const doc = await PDFDocument.create()
  doc.addPage([595, 842])
  addSignaturePlaceholder(doc, { signerName: 'Người ký', location: 'Nơi ký', signedAt: NOW, rect: [40, 40, 240, 100] })
  return signPdf(Buffer.from(await doc.save()), signer, { signedAt: NOW })
}

test('a PDF chained to another root never triggers a CRL request, even with a distribution point on 169.254.169.254', async () => {
  const { cache, calls } = setup({ served: servedCrls() })
  const foreign = await pdfSignedBy(signerOf(wardUnder(t.foreign.ca, 'http://169.254.169.254/latest'), t.foreign.ca))
  await verifyPdf(foreign, { root: t.root.cert, revocationOf: cache.revocationOf, at: NOW })
  assert.equal(calls.length, 0)
  const ours = await verifyPdf(await pdfSignedBy(signerOf(leaf, ca)), { root: t.root.cert, revocationOf: cache.revocationOf, at: NOW })
  assert.deepEqual(fetched(calls), [CA_URL, ROOT_URL], 'the same PDF under the configured root does fetch')
  assert.equal(ours.verdict, 'hop-le')
})

test('a CRL older than CRL_CACHE_HOURS is fetched again on a PDF check', async () => {
  const { cache, clock, calls } = setup({ served: servedCrls() })
  await cache.revocationOf(path, ONLINE)
  clock.now = new Date(NOW.getTime() + 23 * HOUR)
  calls.length = 0
  await cache.revocationOf(path, ONLINE)
  assert.equal(calls.length, 0, 'still young')
  clock.now = new Date(NOW.getTime() + 25 * HOUR)
  await cache.revocationOf(path, OFFLINE)
  assert.equal(calls.length, 0, 'an install stays offline however old the copy is')
  await cache.revocationOf(path, ONLINE)
  assert.deepEqual(fetched(calls), [CA_URL, ROOT_URL])
})

test('an old copy still inside nextUpdate is used when the fetch fails', async () => {
  const db = fakeDb()
  await setup({ db, served: servedCrls({ ca: [{ serial: leaf.cert.serialNumber, at: NOW }] }) }).cache.revocationOf(path, ONLINE)
  const sourceDown = setup({ db, clock: { now: new Date(NOW.getTime() + 25 * HOUR) } })
  assert.deepEqual(await sourceDown.cache.revocationOf(path, ONLINE), { status: 'thu-hoi', revokedAt: NOW })
  assert.equal(sourceDown.calls.length, 2)
})

test('an old copy that does not list the serial is chua-kiem, not ok, when no fresh copy can be had', async () => {
  const db = fakeDb()
  await setup({ db, served: servedCrls() }).cache.revocationOf(path, ONLINE)
  const sourceDown = setup({ db, clock: { now: new Date(NOW.getTime() + 25 * HOUR) } })
  assert.deepEqual(await sourceDown.cache.revocationOf(path, ONLINE), { status: 'chua-kiem' }, 'the fetch fails')
  assert.deepEqual(await sourceDown.cache.revocationOf(path, ONLINE), { status: 'chua-kiem' }, 'within the 5-minute wait')
  assert.deepEqual(await sourceDown.cache.revocationOf(path, OFFLINE), { status: 'chua-kiem' }, 'an install reads the same old copy')
  const young = setup({ db, clock: { now: new Date(NOW.getTime() + 23 * HOUR) } })
  assert.deepEqual(await young.cache.revocationOf(path, OFFLINE), { status: 'ok' })
})

test('refresh fetches cached URLs, those of held packages and those of this instance', async () => {
  const pdfOnlyUrl = 'http://app-dong-nai:8000/pki/dong-nai/crl'
  const heldUrl = 'http://app-held:8000/pki/held/crl'
  const heldCa = caUnder(t.root, ROOT_URL)
  const heldSigner = issueCert({ issuer: heldCa, subject: { cn: 'Sở Giữ', o: ORG, ou: ['nha-phat-hanh:hcm', 'vai-tro:goi'] }, crlUrl: heldUrl })
  const signer = { chainPem: heldSigner.pem + heldCa.pem }
  const pdfCa = caUnder(t.root, ROOT_URL)
  const db = fakeDb([{ signer }, { signer }])
  const served = { ...servedCrls(), [heldUrl]: crlOf(heldCa), [pdfOnlyUrl]: crlOf(pdfCa) }

  const { cache, calls } = setup({ db, served, ownPaths: [path] })
  await cache.revocationOf([wardUnder(pdfCa, pdfOnlyUrl).cert, pdfCa.cert], ONLINE)
  calls.length = 0
  const results = await cache.refresh()
  const everyUrl = [CA_URL, heldUrl, pdfOnlyUrl, ROOT_URL].sort()
  assert.deepEqual(fetched(calls), everyUrl)
  assert.deepEqual(results.map((r) => r.url).sort(), everyUrl)
  assert.ok(results.every((r) => r.ok && r.error === null))
  assert.deepEqual([...db.rows.keys()].sort(), everyUrl)
})

test('refresh reports what it could not do and keeps going', async () => {
  const db = fakeDb([{ signer: { chainPem: t.foreign.goi.pem + t.foreign.ca.pem } }])
  await setup({ db, served: servedCrls() }).cache.revocationOf(path, ONLINE)
  const unknownIssuer = 'http://app-la:8000/pki/la/crl'
  db.rows.set(unknownIssuer, { ...db.rows.get(ROOT_URL), url: unknownIssuer, issuer_sha256: 'khong-biet' })

  const { cache, calls } = setup({ db, ownPaths: [path], served: { [ROOT_URL]: crlOf(t.root) } })
  const by = Object.fromEntries((await cache.refresh()).map((r) => [r.url, r]))
  assert.equal(by[ROOT_URL].ok, true)
  assert.equal(by[CA_URL].ok, false)
  assert.ok(by[CA_URL].error)
  assert.equal(by[unknownIssuer].ok, false)
  assert.ok(by[unknownIssuer].error)
  assert.equal(db.rows.get(unknownIssuer).issuer_sha256, 'khong-biet', 'a row refresh cannot verify stays as it was')
  assert.deepEqual(fetched(calls), [CA_URL, ROOT_URL], 'a chain that does not reach the root gives no URL')
})

test('a new cache object reads what an earlier one stored', async () => {
  const db = fakeDb()
  await setup({ db, served: servedCrls() }).cache.revocationOf(path, ONLINE)
  assert.deepEqual(db.writes[0], { target: '/data/crl_cache?on_conflict=url', prefer: 'resolution=merge-duplicates' })
  const row = db.rows.get(CA_URL)
  assert.equal(row.this_update, NOW.toISOString())
  assert.equal(row.next_update, LATER.toISOString())
  assert.equal(row.fetched_at, NOW.toISOString())
  const later = setup({ db })
  assert.deepEqual(await later.cache.revocationOf(path, OFFLINE), { status: 'ok' })
  assert.equal(later.calls.length, 0)
})

test('a failed fetch costs one attempt per URL for 5 minutes, and the answer stays chua-kiem', async () => {
  const MINUTE = 60000
  const { cache, calls, clock } = setup({ served: { [ROOT_URL]: crlOf(t.root) } })
  assert.deepEqual(await cache.revocationOf(path, ONLINE), { status: 'chua-kiem' })
  assert.deepEqual(fetched(calls), [CA_URL, ROOT_URL])
  calls.length = 0
  for (let i = 0; i < 3; i++) assert.deepEqual(await cache.revocationOf(path, ONLINE), { status: 'chua-kiem' })
  clock.now = new Date(NOW.getTime() + 5 * MINUTE - 1)
  assert.deepEqual(await cache.revocationOf(path, ONLINE), { status: 'chua-kiem' })
  assert.equal(calls.length, 0)
  clock.now = new Date(NOW.getTime() + 5 * MINUTE)
  assert.deepEqual(await cache.revocationOf(path, ONLINE), { status: 'chua-kiem' })
  assert.deepEqual(fetched(calls), [CA_URL])
})

test('a failed attempt on one URL does not hold back another', async () => {
  const otherUrl = 'http://app-khac:8000/pki/khac/crl'
  const served = { [ROOT_URL]: crlOf(t.root), [otherUrl]: crlOf(ca) }
  const { cache } = setup({ served })
  assert.deepEqual(await cache.revocationOf(path, ONLINE), { status: 'chua-kiem' })
  assert.deepEqual(await cache.revocationOf([wardUnder(ca, otherUrl).cert, ca.cert], ONLINE), { status: 'ok' })
})

test('refresh tries a URL that failed a moment ago, and a success lifts the wait', async () => {
  const served = { [ROOT_URL]: crlOf(t.root) }
  const { cache, calls } = setup({ served, ownPaths: [path] })
  await cache.revocationOf(path, ONLINE)
  served[CA_URL] = crlOf(ca, [{ serial: leaf.cert.serialNumber, at: NOW }])
  assert.deepEqual(await cache.revocationOf(path, ONLINE), { status: 'chua-kiem' }, 'a page view still waits')
  calls.length = 0
  const results = await cache.refresh()
  assert.ok(results.every((r) => r.ok))
  assert.deepEqual(fetched(calls), [CA_URL, ROOT_URL])
  assert.deepEqual(await cache.revocationOf(path, ONLINE), { status: 'thu-hoi', revokedAt: NOW })
})

test('revocationOf answers chua-kiem and never throws for a network, parse or storage failure', async () => {
  const offline = setup({ fetch: async () => { throw new TypeError('fetch failed') } })
  assert.deepEqual(await offline.cache.revocationOf(path, ONLINE), { status: 'chua-kiem' })
  const garbage = setup({ fetch: async () => new Response('không phải CRL') })
  assert.deepEqual(await garbage.cache.revocationOf(path, ONLINE), { status: 'chua-kiem' })
  const noStore = setup({ db: { gw: async () => { throw new Error('gateway down') } }, served: servedCrls() })
  assert.deepEqual(await noStore.cache.revocationOf(path, ONLINE), { status: 'chua-kiem' })
  assert.deepEqual(await noStore.cache.revocationOf(path, OFFLINE), { status: 'chua-kiem' })
  const noBffToken = setup({ bffToken: async () => { throw new Error('keycloak down') }, served: servedCrls() })
  assert.deepEqual(await noBffToken.cache.revocationOf(path, ONLINE), { status: 'chua-kiem' })
  const unreadable = setup({ served: servedCrls() })
  assert.deepEqual(await unreadable.cache.revocationOf([{ raw: Buffer.from('không phải chứng thư') }, ca.cert], ONLINE), { status: 'chua-kiem' })
})

test('a row that no longer verifies is replaced by the next fetch', async () => {
  const db = fakeDb()
  const { cache } = setup({ db, served: servedCrls() })
  await cache.revocationOf(path, ONLINE)
  const row = db.rows.get(CA_URL)
  db.rows.set(CA_URL, { ...row, der_base64: Buffer.from('hỏng').toString('base64') })
  assert.deepEqual(await cache.revocationOf(path, ONLINE), { status: 'ok' })
  assert.equal(db.rows.get(CA_URL).der_base64, row.der_base64)
})

test('after a restart the first PDF check fetches, rather than trust a row this process never renewed', async () => {
  const db = fakeDb()
  await setup({ db, served: servedCrls() }).cache.revocationOf(path, ONLINE)
  const restarted = setup({ db, served: servedCrls({ ca: [{ serial: leaf.cert.serialNumber, at: NOW }] }) })
  const by = Object.fromEntries((await restarted.cache.refresh()).map((r) => [r.url, r]))
  assert.equal(by[CA_URL].ok, false, 'the issuer of this row is not known yet')
  assert.deepEqual(await restarted.cache.revocationOf(path, ONLINE), { status: 'thu-hoi', revokedAt: NOW })
  restarted.calls.length = 0
  await restarted.cache.revocationOf(path, ONLINE)
  assert.equal(restarted.calls.length, 0, 'one fetch, then the row counts again')
})

test('a row a refresh could not renew is fetched again once the wait is over', async () => {
  const served = servedCrls()
  const { cache, clock } = setup({ served, ownPaths: [path] })
  await cache.revocationOf(path, ONLINE)
  delete served[CA_URL]
  await cache.refresh()
  assert.deepEqual(await cache.revocationOf(path, ONLINE), { status: 'ok' }, 'the copy still inside nextUpdate answers meanwhile')
  served[CA_URL] = crlOf(ca, [{ serial: leaf.cert.serialNumber, at: NOW }])
  clock.now = new Date(NOW.getTime() + 5 * 60000)
  assert.deepEqual(await cache.revocationOf(path, ONLINE), { status: 'thu-hoi', revokedAt: NOW })
})

test('a fetched CRL older than the cached one is refused and the cached copy stays', async () => {
  const revoked = [{ serial: leaf.cert.serialNumber, at: NOW }]
  const served = servedCrls({ ca: revoked })
  const { cache, db, clock } = setup({ served, ownPaths: [path] })
  await cache.revocationOf(path, ONLINE)
  const stored = db.rows.get(CA_URL)

  served[CA_URL] = crlOf(ca, [], { thisUpdate: new Date(NOW.getTime() - 24 * HOUR), nextUpdate: LATER })
  const by = Object.fromEntries((await cache.refresh()).map((r) => [r.url, r]))
  assert.equal(by[CA_URL].ok, false)
  assert.match(by[CA_URL].error, /cũ hơn/)
  assert.deepEqual(db.rows.get(CA_URL), stored)

  clock.now = new Date(NOW.getTime() + 25 * HOUR)
  assert.deepEqual(await cache.revocationOf(path, ONLINE), { status: 'thu-hoi', revokedAt: NOW }, 'an aged row is not replaced by it either')
  assert.deepEqual(db.rows.get(CA_URL), stored)
})

test('a CRL of the same age replaces the row, and a row of another issuer does not block a fetch', async () => {
  const { cache, db, clock } = setup({ served: servedCrls(), ownPaths: [path] })
  await cache.revocationOf(path, ONLINE)
  clock.now = new Date(NOW.getTime() + HOUR)
  await cache.refresh()
  assert.equal(db.rows.get(CA_URL).fetched_at, clock.now.toISOString())
  db.rows.set(CA_URL, { ...db.rows.get(CA_URL), issuer_sha256: 'other', this_update: LATER.toISOString() })
  assert.ok((await cache.refresh()).every((r) => r.ok))
})

const ownReader = (byName) => {
  const names = []
  const options = []
  return { names, options, pki: async (name, opts) => (names.push(name), options.push(opts), byName[name] ? { type: 'application/pkix-crl', body: byName[name] } : null) }
}

test('revoke, refresh the issuer, refresh a peer, verify: the 30-second copy does not hide the revoke', async () => {
  const base = 'http://app-dong-nai:8000'
  const ownUrl = `${base}/pki/dong-nai/crl`
  const signer = wardUnder(ca, ownUrl)
  const own = [signer.cert, ca.cert]
  let current = crlOf(ca)
  const pki = pkiPublic({ raw: async () => current }, { id: 'dong-nai', mode: 'tinh' })
  const publicRoute = async (url) => new Response(url === ownUrl ? (await pki('dong-nai/crl')).body : crlOf(t.root))
  const dongNai = setup({ served: { [ROOT_URL]: crlOf(t.root) }, pki, ownBase: base, ownPaths: [own] })
  const hcm = setup({ fetch: publicRoute, ownPaths: [own] })
  assert.deepEqual(await hcm.cache.revocationOf(own, ONLINE), { status: 'ok' }, 'this fills the public copy')

  current = crlOf(ca, [{ serial: signer.cert.serialNumber, at: NOW }])
  await dongNai.cache.refresh()
  await hcm.cache.refresh()
  assert.deepEqual(await hcm.cache.revocationOf(own, ONLINE), { status: 'thu-hoi', revokedAt: NOW })
})

test('a CRL under this instance\'s PKI_BASE_URL is read through OpenBao, and never fetched', async () => {
  const base = 'http://localhost:8000'
  const ownUrl = `${base}/pki/hcm/crl`
  const own = [wardUnder(ca, ownUrl).cert, ca.cert]
  const reader = ownReader({ 'hcm/crl': crlOf(ca) })
  const { cache, calls, db } = setup({ served: { [ROOT_URL]: crlOf(t.root) }, pki: reader.pki, ownBase: base, ownPaths: [own] })

  assert.deepEqual(await cache.revocationOf(own, OFFLINE), { status: 'chua-kiem' })
  assert.deepEqual(reader.names, [], 'fetch false reads the cache, even for our own CRL')

  assert.deepEqual(await cache.revocationOf(own, ONLINE), { status: 'ok' })
  assert.deepEqual(reader.names, ['hcm/crl'])
  assert.deepEqual(fetched(calls), [ROOT_URL])
  assert.ok(db.rows.has(ownUrl))

  calls.length = 0
  await cache.refresh()
  assert.deepEqual(reader.names, ['hcm/crl', 'hcm/crl'])
  assert.deepEqual(reader.options, [{ fresh: true }, { fresh: true }], 'this copy lasts hours, so it must not start 30 seconds old')
  assert.deepEqual(fetched(calls), [ROOT_URL])
})

test('an own URL OpenBao has nothing for gives chua-kiem without any fetch', async () => {
  const base = 'http://localhost:8000'
  const own = [wardUnder(ca, `${base}/pki/ca-khac/crl`).cert, ca.cert]
  const { cache, calls } = setup({ served: { [ROOT_URL]: crlOf(t.root) }, pki: ownReader({}).pki, ownBase: base })
  assert.deepEqual(await cache.revocationOf(own, ONLINE), { status: 'chua-kiem' })
  assert.deepEqual(fetched(calls), [ROOT_URL])
})

test('a URL that only starts like PKI_BASE_URL goes over HTTP like any other', async () => {
  const base = 'http://app-hcm'
  for (const url of [`${base}:8000/pki/hcm/crl`, `${base}0/pki/hcm/crl`, `${base}.evil.test/pki/hcm/crl`, `${base}/khac/hcm/crl`]) {
    const reader = ownReader({ 'hcm/crl': crlOf(ca) })
    const { cache, calls } = setup({ served: { [ROOT_URL]: crlOf(t.root), [url]: crlOf(ca) }, pki: reader.pki, ownBase: base })
    assert.deepEqual(await cache.revocationOf([wardUnder(ca, url).cert, ca.cert], ONLINE), { status: 'ok' })
    assert.deepEqual(reader.names, [], url)
    assert.deepEqual(fetched(calls), [url, ROOT_URL].sort())
  }
})
