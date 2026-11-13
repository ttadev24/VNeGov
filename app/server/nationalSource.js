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
import { fileURLToPath } from 'node:url'
import { catalogLd, catalogModified } from './ld.js'
import { nationalFiles } from './layers.js'
import { buildPackage, fileNameOf, readPackage, refOf } from './package.js'
import { articleId, readData } from './seed.js'

const APP_DIR = fileURLToPath(new URL('..', import.meta.url))
const PREFIX = '/packages/'
export const loadReleases = (path) => JSON.parse(readFileSync(resolve(APP_DIR, path), 'utf8'))

/**
 * releases: [{ code, version, effectiveFrom, overrides }]; signer: { sign, chainPem }; publisher: { id, name }; now: clock for tests.
 */
export async function buildNationalSource({ releases, readData: read, signer, publisher, now = () => new Date() }) {
  const { laws, services, nationalOnly } = read()
  const articles = laws.flatMap((l) => l.articles.map((a) => ({ id: articleId(l.slug, a), text: a.text })))
  const archives = new Map()
  const rows = []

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
    return { file, gz, row }
  }
  const add = ({ file, gz, row }) => {
    archives.set(file, gz)
    rows.push(row)
  }

  for (const r of releases) {
    const base = [...services, ...nationalOnly].find((s) => s.identifier === r.code)
    if (!base) throw new Error(`Bản phát hành ${r.code} không có trong dữ liệu thủ tục`)
    add(await built(r.code, r.version, r.effectiveFrom, { ...base, ...r.overrides }))
  }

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

  return { signedCatalog, archives }
}

// Lookups go through the in-memory map only, so a client-supplied name never reaches the disk.
export const nationalServer = ({ signedCatalog, archives }) => createServer((req, res) => {
  let pathname
  try {
    ;({ pathname } = new URL(req.url, 'http://localhost'))
  } catch {
    // A request line such as `GET //` is not a valid URL; a client must not be able to take the source down with it.
    return res.writeHead(400).end()
  }
  if (req.method !== 'GET') return res.writeHead(405, { allow: 'GET' }).end()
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
