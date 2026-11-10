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
import { HttpError } from './forms.js'
import { instance } from './instance.js'
import { LIMITS, PUBLISHER, fingerprintOf, parseRef, verifySignature } from './package.js'
import { formatDateTimeVN, isOutside, verifyChainSigned } from './trust.js'

const UNREACHABLE = 'Không kết nối được'
const INVALID = 'Danh mục không hợp lệ'
const KEY_CHANGED = 'Khoá công khai đã đổi'
const CONNECT_MS = 5000
const CATALOG_MS = 5000
const DOWNLOAD_MS = 30000
const SIG_LIMIT = 65536
const KEY_BYTES = 32
const NAME_MAX = 200
const DAY_MS = 86400000
const STALE_MS = 7 * DAY_MS
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/
// A bare file name: no separator, no scheme, and no "." or ".." that a URL would resolve to a parent.
const FILE = /^\w[\w.-]*$/
const enc = encodeURIComponent

const invalid = () => new HttpError(502, INVALID)
const isText = (v) => typeof v === 'string' && v !== ''
const trimSlashes = (url) => String(url).trim().replace(/\/+$/, '')
const outsideOnly = (id) => new HttpError(400, `Mã «${id}» thuộc cây chứng thư; nhà phát hành ngoài gốc phải dùng mã bắt đầu bằng ngoai-.`)
// The national publisher and this instance are only ever trusted through the certificate tree (spec 6.6).
const treeOnly = (id) => id === 'quoc-gia' || id === instance().id
const chainRequired = (id) => `Danh mục của ${id} phải được ký bằng chứng thư`
const sameFingerprint = (given, publicKey) => String(given).trim().toLowerCase() === fingerprintOf(publicKey)

function baseOf(url) {
  let parsed
  try {
    parsed = new URL(String(url).trim())
  } catch {
    throw new HttpError(400, 'Địa chỉ nguồn không hợp lệ')
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new HttpError(400, 'Nguồn chỉ nhận địa chỉ http hoặc https')
  return trimSlashes(url)
}

// The canonical re-encoding keeps two spellings of one key from counting as two keys.
export const isKey = (v) => isText(v) && Buffer.from(v, 'base64').length === KEY_BYTES && Buffer.from(v, 'base64').toString('base64') === v

const optional = (v, ok) => {
  if (v !== undefined && !ok(v)) throw invalid()
  return v ?? null
}

function parseDataset(d) {
  const ref = d?.['x:ref']
  const version = d?.['dcat:version']
  const layer = d?.['x:layer']
  const file = d?.['dcat:distribution']?.['dcat:downloadURL']
  const name = d?.['dcterms:title']
  const effectiveFrom = d?.['x:effectiveFrom']
  const reviewed = d?.['x:reviewed']
  const cited = d?.['x:legislation']
  if (!isText(version) || !isText(layer) || !isText(file) || !FILE.test(file)) throw invalid()
  if (!isText(name) || !isText(effectiveFrom) || typeof reviewed !== 'boolean' || !Array.isArray(cited)) throw invalid()
  try {
    parseRef(ref)
  } catch {
    throw invalid()
  }
  // A citation is a bare article id or an object carrying one, depending on who built the package.
  const legislation = cited.flatMap((c) => (typeof c === 'string' ? [c] : typeof c?.id === 'string' ? [c.id] : []))
  return {
    ref, version, layer, file, name, effectiveFrom, reviewed, legislation,
    sha256: optional(d['x:sha256'], isText),
    manifestSha256: optional(d['x:manifestSha256'], isText),
    chain: optional(d['x:chain'], isText),
    publicKey: optional(d['x:publicKey'], isKey),
    publisherName: optional(d['x:publisherName'], isText),
  }
}

// A cached catalog is another instance's data: one whose packages is not a list lists nothing rather than breaking the tab.
export const cachedPackages = (source) => (Array.isArray(source.catalog?.packages) ? source.catalog.packages : [])

/** Reads the compact keys of `catalogLd`; one bad dataset makes the whole catalog invalid. */
function parseCatalog(json) {
  const id = json?.['x:publisherId']
  const name = json?.['dcterms:publisher']
  const publicKey = json?.['x:publicKey']
  const modified = json?.['dcterms:modified']
  const datasets = json?.['dcat:dataset']
  if (!isText(id) || !isText(name) || !Array.isArray(datasets)) throw invalid()
  // Only an outside publisher is known by its key; the certificate tree names everyone else.
  if (isOutside(id) && !isKey(publicKey)) throw invalid()
  if (modified !== undefined && !(isText(modified) && ISO.test(modified) && Number.isFinite(Date.parse(modified)))) throw invalid()
  return {
    publisher: { id, name, ...(isOutside(id) ? { publicKey } : {}) },
    modified: modified ?? null,
    packages: datasets.map(parseDataset),
  }
}

function parseSig(bytes) {
  let sig
  try {
    sig = JSON.parse(bytes.toString('utf8'))
  } catch {
    throw invalid()
  }
  if (!isText(sig?.sha256) || !isText(sig.signature) || (sig.chain !== undefined && sig.chain !== null && !isText(sig.chain))) throw invalid()
  return sig
}

export function createSources({ gw, bffToken, fetch = globalThis.fetch, pki = () => null }) {
  // Everything that comes back is untrusted: the body is cut off at `limit` while streaming and no exception text leaves this function.
  // `missing` answers a 404 instead of failing; any other refusal is still a source that cannot be reached.
  async function fetchBytes(url, { limit, totalMs, tooBig, missing }) {
    const target = baseOf(url)
    const abort = new AbortController()
    const connect = setTimeout(() => abort.abort(), CONNECT_MS)
    const total = setTimeout(() => abort.abort(), totalMs)
    try {
      const res = await fetch(target, { redirect: 'error', signal: abort.signal })
      clearTimeout(connect)
      if (!res.ok) {
        await res.body?.cancel()
        if (missing !== undefined && res.status === 404) return missing
        throw new HttpError(502, UNREACHABLE)
      }
      const chunks = []
      let size = 0
      for await (const chunk of res.body ?? []) {
        size += chunk.length
        if (size > limit) throw new HttpError(502, tooBig)
        chunks.push(chunk)
      }
      return Buffer.concat(chunks)
    } catch (err) {
      throw err instanceof HttpError ? err : new HttpError(502, UNREACHABLE)
    } finally {
      clearTimeout(connect)
      clearTimeout(total)
    }
  }

  function verifyCatalog(bytes, sig, publisher) {
    if (sig.sha256 !== createHash('sha256').update(bytes).digest('hex')) throw new HttpError(502, 'Danh mục và chữ ký không khớp')
    if (sig.chain) {
      const ready = pki()
      if (!ready) throw new HttpError(503, 'Kho khoá chưa sẵn sàng, thử lại sau ít phút')
      const { path, cn, chain, notAfter } = verifyChainSigned({
        bytes, signature: sig.signature, chainPem: sig.chain, publisherId: publisher.id, rootPems: ready.rootPems, what: 'Danh mục',
      })
      return { path, cn, chain, notAfter }
    }
    if (!isOutside(publisher.id)) throw outsideOnly(publisher.id)
    try {
      verifySignature({ manifestBytes: bytes, signature: sig.signature }, publisher.publicKey)
    } catch {
      // The name is unverified bytes until the signature checks out, so the id names the signer.
      throw new HttpError(400, `Danh mục đã bị thay đổi sau khi «${publisher.id}» ký.`)
    }
    return { path: 'dau-van-tay', fingerprint: fingerprintOf(publisher.publicKey) }
  }

  /** → { publisher, packages, modified, signed, signer }; `signer` is null for an unsigned catalog. */
  async function readCatalog(base) {
    const url = `${base}/packages/catalog.jsonld`
    const bytes = await fetchBytes(url, { limit: LIMITS.archive, totalMs: CATALOG_MS, tooBig: INVALID })
    const sigBytes = await fetchBytes(`${url}.sig`, { limit: SIG_LIMIT, totalMs: CATALOG_MS, tooBig: INVALID, missing: null })
    let json
    try {
      json = JSON.parse(bytes.toString('utf8'))
    } catch {
      throw invalid()
    }
    const catalog = parseCatalog(json)
    if (!sigBytes) {
      if (treeOnly(catalog.publisher.id)) throw new HttpError(400, chainRequired(catalog.publisher.id))
      return { ...catalog, signed: false, signer: null }
    }
    // Replay protection compares this date, so a signed catalog must carry one.
    if (!catalog.modified) throw invalid()
    return { ...catalog, signed: true, signer: verifyCatalog(bytes, parseSig(sigBytes), catalog.publisher) }
  }

  const pathOf = (catalog) => catalog.signer?.path ?? 'chua-ky'
  // A date held as the newest would make every honest catalog after it look like a replay.
  const ahead = (catalog) => (catalog.signed && Date.parse(catalog.modified) > Date.now() + DAY_MS
    ? `Danh mục ký lúc ${formatDateTimeVN(catalog.modified)} ở tương lai` : null)

  async function preview(url) {
    const catalog = await readCatalog(baseOf(url))
    const { publisher, signer } = catalog
    const path = pathOf(catalog)
    return {
      publisher: { id: publisher.id, name: publisher.name },
      path,
      ...(path === 'chung-thu' ? { signer: { cn: signer.cn, chain: signer.chain, notAfter: signer.notAfter } } : {}),
      ...(path === 'dau-van-tay' ? { fingerprint: signer.fingerprint } : {}),
      packages: catalog.packages.length,
    }
  }

  // A key that changes silently is the attack pinning prevents, so a known publisher never gets a second key.
  // → true when this call wrote the pin, so a caller whose next step fails can take it back.
  async function pin(svc, { id, name, publicKey }, actor) {
    const [pinned] = await gw(svc, `/data/trusted_publishers?id=eq.${enc(id)}&select=public_key`)
    if (pinned && pinned.public_key !== publicKey) {
      throw new HttpError(409, `Nhà phát hành "${id}" đã được tin cậy với một khoá khác. Không thể thay khoá`)
    }
    if (pinned) return false
    await gw(svc, '/data/trusted_publishers', {
      method: 'POST', body: [{ id, name, public_key: publicKey, fingerprint: fingerprintOf(publicKey), added_by: actor }],
    })
    return true
  }

  const accepted = (catalog) => ({
    catalog,
    catalog_modified: catalog.signed ? catalog.modified : null,
    catalog_signed: catalog.signed,
    catalog_signer: catalog.signer,
    last_ok_at: new Date().toISOString(),
  })

  // A chain-signed or unsigned catalog is added by its URL alone: trust is checked on each package, and the tree names the signer.
  async function add({ url, fingerprint }, actor) {
    const base = baseOf(url)
    const catalog = await readCatalog(base)
    const { publisher } = catalog
    if (ahead(catalog)) throw new HttpError(400, ahead(catalog))
    const byKey = pathOf(catalog) === 'dau-van-tay'
    if (byKey && !sameFingerprint(fingerprint, publisher.publicKey)) throw new HttpError(400, 'Dấu vân tay không khớp với khoá công khai của nguồn')
    const svc = await bffToken()
    const [duplicate] = await gw(svc, `/data/package_sources?url=eq.${enc(base)}&select=id`)
    if (duplicate) throw new HttpError(409, 'Nguồn này đã có trong danh sách')
    const pinned = byKey && await pin(svc, publisher, actor)
    try {
      const [row] = await gw(svc, '/data/package_sources', {
        method: 'POST', body: [{ name: publisher.name, url: base, publisher_id: publisher.id, ...accepted(catalog) }],
      })
      return row
    } catch (err) {
      // A pin with no source behind it would trust the key without the designer ever seeing the source listed.
      // If the clean-up fails too, the original error is still the one the designer sees and acts on.
      if (pinned) await gw(svc, `/data/trusted_publishers?id=eq.${enc(publisher.id)}`, { method: 'DELETE' }).catch(() => {})
      throw err
    }
  }

  // An outside publisher seen in a mirrored catalog: the mirror carries the key, the fingerprint the designer checked elsewhere vouches for it.
  async function trustPublisher({ id, name, publicKey, fingerprint } = {}, actor) {
    if (!isText(id) || !PUBLISHER.test(id)) throw new HttpError(400, 'Mã nhà phát hành không hợp lệ')
    if (!isOutside(id)) throw outsideOnly(id)
    const label = typeof name === 'string' ? name.trim() : ''
    if (!label || label.length > NAME_MAX || !isKey(publicKey)) throw new HttpError(400, 'Yêu cầu không hợp lệ')
    if (!sameFingerprint(fingerprint, publicKey)) throw new HttpError(400, 'Dấu vân tay không khớp với khoá công khai của nhà phát hành')
    await pin(await bffToken(), { id, name: label, publicKey }, actor)
    return { id, name: label, fingerprint: fingerprintOf(publicKey) }
  }

  // The cached catalogs can be large and no page shows them, so only `catalogs` reads them.
  async function list() {
    const rows = await gw(await bffToken(), '/data/package_sources?select=id,name,url,publisher_id,enabled,last_ok_at,last_error,catalog_modified,catalog_signed,catalog_signer&order=id')
    const cutoff = Date.now() - STALE_MS
    return rows.map((r) => ({ ...r, stale: r.catalog_modified != null && Date.parse(r.catalog_modified) < cutoff }))
  }

  async function catalogs() {
    return gw(await bffToken(), '/data/package_sources?select=name,enabled,catalog&order=id')
  }

  async function setEnabled(id, enabled) {
    const n = Number(id)
    if (!Number.isSafeInteger(n) || typeof enabled !== 'boolean') throw new HttpError(400, 'Yêu cầu không hợp lệ')
    const rows = await gw(await bffToken(), `/data/package_sources?id=eq.${n}`, { method: 'PATCH', body: { enabled }, prefer: 'return=representation' })
    if (!rows.length) throw new HttpError(404, 'Không tìm thấy nguồn')
  }

  // Every refusal returns only last_error, so the cached catalog and its date stay as they were.
  function refusal(row, catalog, keys) {
    if (row.catalog_signed && !catalog.signed) return 'Nguồn này từng ký danh mục, bản chưa ký bị bỏ'
    if (!catalog.signed && treeOnly(row.publisher_id)) return chainRequired(row.publisher_id)
    if (ahead(catalog)) return ahead(catalog)
    if (catalog.signed && row.catalog_modified && Date.parse(catalog.modified) < Date.parse(row.catalog_modified)) {
      return `Danh mục cũ hơn bản đã có (ký lúc ${formatDateTimeVN(row.catalog_modified)}), có thể bị phát lại`
    }
    const { id, publicKey } = catalog.publisher
    if (id !== row.publisher_id) return 'Nguồn đã đổi nhà phát hành'
    // An unsigned catalog vouches for no key, so only a signed one is held to the pin.
    if (catalog.signed && isOutside(id) && publicKey !== keys.get(id)) return KEY_CHANGED
    return null
  }

  async function readInto(row, keys) {
    try {
      const catalog = await readCatalog(trimSlashes(row.url))
      const error = refusal(row, catalog, keys)
      return error ? { last_error: error } : { ...accepted(catalog), last_error: null }
    } catch (err) {
      if (!(err instanceof HttpError)) throw err
      return { last_error: err.message }
    }
  }

  async function refresh() {
    const svc = await bffToken()
    const [rows, trusted] = await Promise.all([
      gw(svc, '/data/package_sources?enabled=eq.true&select=id,url,publisher_id,catalog_modified,catalog_signed&order=id'),
      gw(svc, '/data/trusted_publishers?select=id,public_key'),
    ])
    const keys = new Map(trusted.map((t) => [t.id, t.public_key]))
    await Promise.all(rows.map(async (row) => {
      const patch = await readInto(row, keys)
      await gw(svc, `/data/package_sources?id=eq.${row.id}`, { method: 'PATCH', body: patch })
    }))
    return list()
  }

  // Every package listed by an enabled cached catalog, with the URL to download it from.
  async function copies() {
    const rows = await gw(await bffToken(), '/data/package_sources?enabled=eq.true&select=url,catalog&order=id')
    return rows.flatMap((r) => cachedPackages(r).filter((p) => p?.ref).map((p) => ({ ...p, url: `${trimSlashes(r.url)}/packages/${p.file}` })))
  }

  const locate = async (ref) => (await copies()).filter((c) => c.ref === ref).map((c) => c.url)

  const download = (url) => fetchBytes(url, { limit: LIMITS.archive, totalMs: DOWNLOAD_MS, tooBig: `Gói lớn hơn ${LIMITS.archive / 1048576} MB` })

  /** The catalog at `url`, read and checked as when a source is added, without storing anything. */
  const read = (url) => readCatalog(baseOf(url))

  return { parseCatalog, preview, add, trustPublisher, list, catalogs, setEnabled, refresh, copies, locate, download, read }
}
