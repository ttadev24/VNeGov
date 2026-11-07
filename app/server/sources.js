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
import { HttpError } from './forms.js'
import { LIMITS, parseRef } from './package.js'

const UNREACHABLE = 'Không kết nối được'
const INVALID = 'Danh mục không hợp lệ'
const CONNECT_MS = 5000
const CATALOG_MS = 5000
const DOWNLOAD_MS = 30000
// A bare file name: no separator, no scheme, and no "." or ".." that a URL would resolve to a parent.
const FILE = /^\w[\w.-]*$/
const enc = encodeURIComponent

const invalid = () => new HttpError(502, INVALID)
const isText = (v) => typeof v === 'string' && v !== ''
const trimSlashes = (url) => String(url).trim().replace(/\/+$/, '')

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
  return { ref, version, layer, file, name, effectiveFrom, reviewed, legislation }
}

// A cached catalog is another instance's data: one whose packages is not a list lists nothing rather than breaking the tab.
export const cachedPackages = (source) => (Array.isArray(source.catalog?.packages) ? source.catalog.packages : [])

/** Reads the compact keys of `catalogLd`; one bad dataset makes the whole catalog invalid. */
function parseCatalog(json) {
  const id = json?.['x:publisherId']
  const name = json?.['dcterms:publisher']
  const datasets = json?.['dcat:dataset']
  if (!isText(id) || !isText(name) || !Array.isArray(datasets)) throw invalid()
  return { publisher: { id, name }, packages: datasets.map(parseDataset) }
}

export function createSources({ gw, bffToken, fetch = globalThis.fetch }) {
  // Everything that comes back is untrusted: the body is cut off at `limit` while streaming and no exception text leaves this function.
  async function fetchBytes(url, { limit, totalMs, tooBig }) {
    const target = baseOf(url)
    const abort = new AbortController()
    const connect = setTimeout(() => abort.abort(), CONNECT_MS)
    const total = setTimeout(() => abort.abort(), totalMs)
    try {
      const res = await fetch(target, { redirect: 'error', signal: abort.signal })
      clearTimeout(connect)
      if (!res.ok) {
        await res.body?.cancel()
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

  async function readCatalog(base) {
    const bytes = await fetchBytes(`${base}/packages/catalog.jsonld`, { limit: LIMITS.archive, totalMs: CATALOG_MS, tooBig: INVALID })
    let json
    try {
      json = JSON.parse(bytes.toString('utf8'))
    } catch {
      throw invalid()
    }
    return parseCatalog(json)
  }

  async function preview(url) {
    const { publisher, packages } = await readCatalog(baseOf(url))
    return { publisher, packages: packages.length }
  }

  // A source only carries packages: what it calls itself decides nothing, since every package answers for its own chain.
  async function add({ url }) {
    const base = baseOf(url)
    const catalog = await readCatalog(base)
    const { publisher } = catalog
    const svc = await bffToken()
    const [duplicate] = await gw(svc, `/data/package_sources?url=eq.${enc(base)}&select=id`)
    if (duplicate) throw new HttpError(409, 'Nguồn này đã có trong danh sách')
    const [row] = await gw(svc, '/data/package_sources', {
      method: 'POST', body: [{ name: publisher.name, url: base, publisher_id: publisher.id, catalog, last_ok_at: new Date().toISOString() }],
    })
    return row
  }

  // The cached catalogs can be large and no page shows them, so only `catalogs` reads them.
  async function list() {
    return gw(await bffToken(), '/data/package_sources?select=id,name,url,publisher_id,enabled,last_ok_at,last_error&order=id')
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

  async function readInto(row) {
    try {
      const catalog = await readCatalog(trimSlashes(row.url))
      return { catalog, last_ok_at: new Date().toISOString(), last_error: null }
    } catch (err) {
      if (!(err instanceof HttpError)) throw err
      return { last_error: err.message }
    }
  }

  async function refresh() {
    const svc = await bffToken()
    const rows = await gw(svc, '/data/package_sources?enabled=eq.true&select=id,url&order=id')
    await Promise.all(rows.map(async (row) => {
      const patch = await readInto(row)
      await gw(svc, `/data/package_sources?id=eq.${row.id}`, { method: 'PATCH', body: patch })
    }))
    return list()
  }

  async function locate(ref) {
    const rows = await gw(await bffToken(), '/data/package_sources?enabled=eq.true&select=url,catalog&order=id')
    return rows.flatMap((r) => cachedPackages(r).filter((p) => p?.ref === ref).map((p) => `${trimSlashes(r.url)}/packages/${p.file}`))
  }

  const download = (url) => fetchBytes(url, { limit: LIMITS.archive, totalMs: DOWNLOAD_MS, tooBig: `Gói lớn hơn ${LIMITS.archive / 1048576} MB` })

  return { parseCatalog, preview, add, list, catalogs, setEnabled, refresh, locate, download }
}
