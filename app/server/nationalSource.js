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
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { catalogLd, catalogModified } from './ld.js'
import { nationalFiles } from './layers.js'
import { checkNote } from './lawUpdates.js'
import { lawInForce } from './lawTime.js'
import { isCalendarDate } from './forms.js'
import { NATIONAL, buildPackage, compareVersions, fileNameOf, formatRef, parseRef, readPackage, refOf } from './package.js'
import { createSigner, ensureConfig, ensureLeaf, trustRoots } from './pki.js'
import { createCrlChecker, openBaoCrl } from './crl.js'
import { createNonces, verifyRelease } from './releaseRequest.js'
import { articleId, readData } from './seed.js'
import { vaultFromEnv } from './vault.js'

const APP_DIR = fileURLToPath(new URL('..', import.meta.url))
const DEFAULT_RELEASES = 'data/national/releases.json'
const DEFAULT_PUBLISHERS = 'data/national/publishers.json'
const PREFIX = '/packages/'
const KEY = 'nha-phat-hanh-quoc-gia'
export const MAX_RELEASE_BYTES = 65_536
const MAX_TEXT = 2000
const MAX_CITATIONS = 30
const BODY_KEYS = ['code', 'version', 'effectiveFrom', 'overrides', 'request']
const REQUEST_KEYS = ['nonce', 'at', 'approvedBy']
// The only values a release may change (D11): who publishes, the layer, the dates and the hashes come from this source.
export const OVERRIDE_KEYS = ['legislation', 'x:processingTimeNote', 'offers.description']
const PROBLEM = { amount: 'số tiền', time: 'thời hạn', price: 'lệ phí', verification: 'thời hạn xác minh' }

export const loadReleases = (path) => JSON.parse(readFileSync(resolve(APP_DIR, path), 'utf8'))

/**
 * The ids of the instances allowed to release a national layer; anything but a list of ids is a startup error.
 * Residual risk: the list says who may release, not what. Any listed instance can release a new version of any national
 * code; the content rules below limit what it may change, not which procedures it may touch.
 */
export function loadPublishers(path = DEFAULT_PUBLISHERS) {
  const list = JSON.parse(readFileSync(resolve(APP_DIR, path), 'utf8'))
  if (!Array.isArray(list) || !list.every((p) => typeof p?.id === 'string' && p.id)) throw new Error(`${path}: phải là danh sách { id, name }`)
  return list.map((p) => p.id)
}

const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const refused = (status, error) => ({ status, body: { error } })
const idOf = (c) => (typeof c === 'string' ? c : c?.id)
const lawOf = (id) => String(id).slice(0, String(id).indexOf('/'))

const sendJson = (res, status, body) => res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' }).end(JSON.stringify(body))

/**
 * The service a release request asks for, built on the newest release of its code, or the refusal with its status. Only
 * the keys of OVERRIDE_KEYS change; every rule is checked on the resulting service, not only on what the request names.
 */
function requestedService(body, { latest, laws, text }) {
  const extra = Object.keys(body).filter((k) => !BODY_KEYS.includes(k))
  if (extra.length) return refused(400, `Thân yêu cầu chỉ gồm ${BODY_KEYS.join(', ')}; không nhận ${extra.join(', ')}`)
  const extraRequest = Object.keys(body.request).filter((k) => !REQUEST_KEYS.includes(k))
  if (extraRequest.length) return refused(400, `request chỉ gồm ${REQUEST_KEYS.join(', ')}; không nhận ${extraRequest.join(', ')}`)
  if (body.request.approvedBy !== undefined && (typeof body.request.approvedBy !== 'string' || body.request.approvedBy.length > 100)) return refused(400, 'request.approvedBy phải là chữ, tối đa 100 ký tự')
  try {
    parseRef(formatRef(body.code, NATIONAL.id, body.version))
  } catch {
    return refused(400, 'code hoặc version không hợp lệ (version dạng X.Y.Z)')
  }
  const current = latest(body.code)
  // D18: a procedure without a national package is the province's own; its layer is not released here.
  if (!current) return refused(404, `Thủ tục ${body.code} chưa có gói quốc gia: tỉnh tự cập nhật trong Xưởng`)
  // The same version again is the retry of a request whose answer was lost; release() answers it only when its content
  // is the same as what was released.
  const same = body.version === current.version
  if (!same && compareVersions(body.version, current.version) <= 0) return refused(409, `Phiên bản phải lớn hơn bản mới nhất ${current.version} của ${body.code}`)
  if (typeof body.effectiveFrom !== 'string' || !isCalendarDate(body.effectiveFrom)) return refused(400, 'effectiveFrom phải là ngày có thật, dạng YYYY-MM-DD')
  // A newer version never applies from before the one it follows: it would rewrite what was in force on those days.
  if (body.effectiveFrom < current.effectiveFrom) return refused(409, `Ngày hiệu lực ${body.effectiveFrom} sớm hơn ngày ${current.effectiveFrom} của bản mới nhất ${current.version}`)
  if (same && body.effectiveFrom !== current.effectiveFrom) return refused(409, `Phiên bản ${body.version} của ${body.code} đã phát hành với ngày hiệu lực khác`)
  if (!isRecord(body.overrides)) return refused(400, 'overrides phải là một bản ghi')
  const unknown = Object.keys(body.overrides).filter((k) => !OVERRIDE_KEYS.includes(k))
  if (unknown.length) return refused(400, `Chỉ được đổi ${OVERRIDE_KEYS.join(', ')}; không nhận ${unknown.join(', ')}`)
  for (const key of ['x:processingTimeNote', 'offers.description']) {
    const v = body.overrides[key]
    if (v !== undefined && (typeof v !== 'string' || v.length > MAX_TEXT)) return refused(400, `${key} phải là chữ, tối đa ${MAX_TEXT} ký tự`)
  }
  const { legislation } = body.overrides
  if (legislation !== undefined) {
    const shaped = Array.isArray(legislation) && legislation.length >= 1 && legislation.length <= MAX_CITATIONS
      && legislation.every((c) => isRecord(c) && Object.keys(c).every((k) => k === 'id' || k === 'trich')
        && typeof c.id === 'string' && c.id.length <= 120 && typeof c.trich === 'string' && c.trich.length >= 1 && c.trich.length <= MAX_TEXT)
    if (!shaped) return refused(400, `legislation phải là danh sách 1 đến ${MAX_CITATIONS} mục { id, trich }`)
    if (new Set(legislation.map((c) => c.id)).size !== legislation.length) return refused(400, 'legislation có căn cứ lặp lại')
  }

  const service = structuredClone(current.service)
  if (legislation !== undefined) service.legislation = legislation
  if (body.overrides['x:processingTimeNote'] !== undefined) service['x:processingTimeNote'] = body.overrides['x:processingTimeNote']
  if (body.overrides['offers.description'] !== undefined) service.offers = { ...service.offers, description: body.overrides['offers.description'] }

  const cites = Array.isArray(service.legislation) ? service.legislation : []
  for (const c of cites) {
    const id = idOf(c)
    if (!text.has(id)) return refused(422, `Căn cứ ${id} không có trong kho luật`)
    if (typeof c !== 'string' && !text.get(id).includes(c.trich)) return refused(422, `Căn cứ ${id}: đoạn trích không phải nguyên văn của Điều trong kho luật`)
    // Fails closed: a law without a start date is not taken as in force.
    const law = laws.get(lawOf(id))
    if (!law?.effective_from || !lawInForce(law, body.effectiveFrom)) return refused(422, `Luật ${lawOf(id)} không có hiệu lực vào ngày ${body.effectiveFrom}`)
  }
  // The same text and rule the instance checked before approving (routes/lawUpdates.js noteCheck).
  const note = checkNote({
    text: `${service.offers?.description ?? ''} ${service['x:processingTimeNote'] ?? ''}`,
    citedTexts: cites.map((c) => text.get(idOf(c))),
    price: service.offers?.price,
    verificationTime: service['x:verificationTime'],
  })
  if (!note.ok) return refused(422, `Số trong lời ghi chú không có trong căn cứ: ${note.problems.map((p) => `${PROBLEM[p.kind] ?? p.kind} ${p.value}`).join(', ')}`)
  return { service, same }
}

/**
 * releases: [{ code, version, effectiveFrom, overrides }]; signer: { sign, chainPem }; publisher: { id, name }; now: clock for tests.
 * For POST /releases: rootPems the instances' chains must reach, crl a revocation checker (crl.js), publishers the allowed ids.
 */
export async function buildNationalSource({ releases, readData: read, signer, publisher, now = () => new Date(), rootPems = [], crl = null, publishers = [], nonces = createNonces() }) {
  const { laws, services, nationalOnly } = read()
  const articles = laws.flatMap((l) => l.articles.map((a) => ({ id: articleId(l.slug, a), text: a.text })))
  const text = new Map(articles.map((a) => [a.id, a.text]))
  const lawBySlug = new Map(laws.map((l) => [l.slug, { effective_from: l.effectiveFrom ?? null, effective_to: l.effectiveTo ?? null }]))
  const archives = new Map()
  const rows = []
  // A signature differs on every build, so a repeated request is compared by the files it builds, not the package hash.
  const contentOf = (files) => createHash('sha256').update(files.get('thu-tuc.yaml')).digest('hex')
  // A request signed before this process started may have been answered by the process before it, whose nonces are gone.
  const startedMs = now().getTime()
  // shortcut: a release added by POST /releases lives in memory and is lost on restart, and no instance sends it again: an
  // update whose procedures are all released is 'da-phat-hanh' and refuses another publish; only one still 'da-duyet', with
  // a procedure left open, is published again. Write the releases to disk when they must survive a restart.
  const known = [] // { code, version, effectiveFrom, service, content, row }, every release this process serves

  async function built(code, version, effectiveFrom, service) {
    const manifest = {
      dinh_dang: 1, ma: code, ten: service.name, phien_ban: version, lop: 'quoc-gia', nha_phat_hanh: publisher.id,
      hieu_luc_tu: effectiveFrom, tham_dinh: false, dua_tren: { quoc_gia: null, tinh: null },
    }
    const file = fileNameOf(refOf(manifest))
    if (archives.has(file)) throw new Error(`Bản phát hành ${code} ${version} bị khai báo hai lần`)
    const files = nationalFiles(service, articles)
    const gz = await buildPackage(manifest, files, signer)
    // Reading it back makes a malformed release fail before it is served, not at the first province that installs it.
    const pkg = readPackage(gz)
    const row = {
      code, publisher_id: publisher.id, version, layer: manifest.lop, name: manifest.ten, effective_from: effectiveFrom,
      reviewed: manifest.tham_dinh, based_on: manifest.dua_tren, legislation: pkg.data['thu-tuc.yaml'].legislation, sha256: pkg.sha256, manifest_sha256: pkg.manifestSha256, chain: pkg.chainPem, file,
    }
    return { file, gz, row, entry: { code, version, effectiveFrom, service, content: contentOf(files), row } }
  }
  const add = ({ file, gz, row, entry }) => {
    archives.set(file, gz)
    rows.push(row)
    known.push(entry)
  }

  for (const r of releases) {
    const base = [...services, ...nationalOnly].find((s) => s.identifier === r.code)
    if (!base) throw new Error(`Bản phát hành ${r.code} không có trong dữ liệu thủ tục`)
    add(await built(r.code, r.version, r.effectiveFrom, { ...base, ...r.overrides }))
  }
  const latest = (code) => known.filter((k) => k.code === code).toSorted((a, b) => compareVersions(a.version, b.version)).at(-1)

  // The packages change only through a release, which drops the signed copy; otherwise the catalog is signed once per
  // Vietnam day, and its bytes and signature always change together. The modified date stays the start of the day even
  // after a release: a restart serves the same date again, never one older than an instance already holds (sources.js).
  let day = null
  let current = null
  function signedCatalog() {
    const modified = catalogModified(0, now())
    if (modified !== day) {
      day = modified
      const catalog = catalogLd({ publisher, modified, packages: rows })
      const bytes = Buffer.from(JSON.stringify(catalog))
      current = Promise.resolve(signer.sign(bytes)).then((signature) => ({
        catalog, bytes, sig: JSON.stringify({ sha256: createHash('sha256').update(bytes).digest('hex'), signature, chain: signer.chainPem }),
      }))
      // A failed signature is tried again on the next request.
      current.catch(() => { day = null })
    }
    return current
  }
  await signedCatalog()

  // One release at a time: the version check and the add must see the same list.
  let queue = Promise.resolve()
  const serial = (fn) => {
    const run = queue.then(fn)
    queue = run.catch(() => {})
    return run
  }

  /** POST /releases: the raw body bytes and the request headers → { status, body }. */
  async function release(payload, headers) {
    if (!crl) return refused(503, 'Nguồn quốc gia chưa nhận yêu cầu phát hành')
    const verified = await verifyRelease({ payload, headers, rootPems, crl, publishers, nonces, now, notBefore: startedMs })
    if (!verified.ok) return refused(verified.status, verified.reason)
    const body = verified.body
    return serial(async () => {
      const asked = requestedService(body, { latest, laws: lawBySlug, text })
      if (!asked.service) return asked
      const ref = formatRef(body.code, publisher.id, body.version)
      if (asked.same) {
        const current = latest(body.code)
        if (contentOf(nationalFiles(asked.service, articles)) !== current.content) return refused(409, `Phiên bản ${body.version} của ${body.code} đã phát hành với nội dung khác`)
        return { status: 200, body: { ref, version: current.version, effectiveFrom: current.effectiveFrom, sha256: current.row.sha256 } }
      }
      const next = await built(body.code, body.version, body.effectiveFrom, asked.service)
      add(next)
      day = null
      console.log(`Đã phát hành ${body.code}/${publisher.id}@${body.version} theo yêu cầu của ${verified.publisherId}`)
      return { status: 201, body: { ref, version: body.version, effectiveFrom: body.effectiveFrom, sha256: next.row.sha256 } }
    })
  }

  return { signedCatalog, archives, release }
}

// The body is read here, as raw bytes: the signature covers exactly what was sent, so it is never parsed and re-serialised
// before the check. Size first, then type, then the signed content.
function receiveRelease(req, res, release) {
  const length = Number(req.headers['content-length'])
  const tooBig = () => sendJson(res, 413, { error: `Yêu cầu quá lớn: tối đa ${MAX_RELEASE_BYTES / 1024} KB` })
  if (length > MAX_RELEASE_BYTES) {
    req.resume()
    return tooBig()
  }
  const type = String(req.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase()
  if (type !== 'application/json') {
    req.resume()
    return sendJson(res, 415, { error: 'Yêu cầu phát hành phải có Content-Type: application/json' })
  }
  const chunks = []
  let size = 0
  let over = false
  req.on('data', (chunk) => {
    if (over) return
    size += chunk.length
    // Past the limit the rest is read and dropped, then refused once the client has sent it all, so it gets the answer
    // instead of a reset; the server's request timeout bounds a client that never stops.
    if (size > MAX_RELEASE_BYTES) {
      over = true
      chunks.length = 0
      return
    }
    chunks.push(chunk)
  })
  req.on('error', () => { if (!res.headersSent) res.writeHead(400).end() })
  req.on('end', () => {
    if (over) return tooBig()
    release(Buffer.concat(chunks), req.headers).then(
      ({ status, body }) => sendJson(res, status, body),
      (err) => {
        console.error(`Chưa phát hành được: ${err.message}`)
        sendJson(res, 500, { error: 'Nguồn quốc gia chưa phát hành được, thử lại sau' })
      })
  })
}

// Lookups go through the in-memory map only, so a client-supplied name never reaches the disk.
export const nationalServer = ({ signedCatalog, archives, release, rootPem, rootCrl }) => createServer((req, res) => {
  let pathname
  try {
    ;({ pathname } = new URL(req.url, 'http://localhost'))
  } catch {
    // A request line such as `GET //` is not a valid URL; a client must not be able to take the source down with it.
    return res.writeHead(400).end()
  }
  if (pathname === '/releases' && release) {
    if (req.method !== 'POST') return res.writeHead(405, { allow: 'POST' }).end()
    return receiveRelease(req, res, release)
  }
  if (req.method !== 'GET') return res.writeHead(405, { allow: 'GET' }).end()
  if (pathname === '/pki/goc.crt' && rootPem) return res.writeHead(200, { 'content-type': 'application/x-pem-file' }).end(rootPem)
  // The provinces keep a copy of this list, so it can be long-lived (pki-root/config/crl).
  if (pathname === '/pki/crl/goc.crl' && rootCrl) {
    return rootCrl().then(
      (der) => res.writeHead(200, { 'content-type': 'application/pkix-crl' }).end(der),
      (err) => { console.error(`Chưa đọc được CRL của gốc: ${err.message}`); res.writeHead(503).end() })
  }
  const name = pathname.startsWith(PREFIX) ? pathname.slice(PREFIX.length) : null
  if (name === 'catalog.jsonld' || name === 'catalog.jsonld.sig') {
    return signedCatalog().then(
      ({ bytes, sig }) => (name === 'catalog.jsonld'
        ? res.writeHead(200, { 'content-type': 'application/ld+json' }).end(bytes)
        : res.writeHead(200, { 'content-type': 'application/json' }).end(sig)),
      (err) => {
        console.error(`Chưa ký được danh mục: ${err.message}`)
        res.writeHead(503).end()
      })
  }
  const gz = name === null ? undefined : archives.get(name)
  if (!gz) return res.writeHead(404).end()
  return res.writeHead(200, { 'content-type': 'application/gzip' }).end(gz)
})

// The national publisher certificate comes from the root this instance holds; OpenBao may still be starting.
async function ensureNationalPki(env) {
  for (let attempt = 1; ; attempt++) {
    try {
      const vault = vaultFromEnv(env)
      await ensureConfig(vault, { instanceId: 'quoc-gia', ownsRoot: true, crlUrl: process.env.PKI_CRL_URL || undefined, rootCrlUrl: process.env.PKI_ROOT_CRL_URL || undefined })
      const rootPems = await trustRoots(env, vault)
      const leaf = await ensureLeaf(vault, {
        key: KEY, mount: 'pki-root', cn: NATIONAL.name, uri: `urn:vnegov:nha-phat-hanh:${NATIONAL.id}`, ttl: '17520h',
      })
      return { rootPems, signer: createSigner(vault, { key: KEY, leaf, rootPems }) }
    } catch (e) {
      if (attempt >= 60) throw e
      console.warn(`OpenBao chưa sẵn sàng (lần ${attempt}): ${e.message}`)
      await new Promise((r) => setTimeout(r, 5000))
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { rootPems, signer } = await ensureNationalPki(process.env)
  const source = await buildNationalSource({
    releases: loadReleases(process.env.NATIONAL_RELEASES ?? DEFAULT_RELEASES),
    readData,
    signer,
    publisher: NATIONAL,
    rootPems,
    crl: createCrlChecker(),
    publishers: loadPublishers(),
  })
  const rootPem = rootPems[0]
  const port = Number(process.env.PORT ?? 8000)
  nationalServer({ ...source, rootPem, rootCrl: () => openBaoCrl('pki-root') }).listen(port, '0.0.0.0', () => console.log(`Nguồn quốc gia: ${source.archives.size} gói trên cổng ${port}`))
}
