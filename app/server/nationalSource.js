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
import { NATIONAL, buildPackage, fileNameOf, readPackage, refOf } from './package.js'
import { createSigner, ensureConfig, ensureLeaf, trustRoots } from './pki.js'
import { openBaoCrl } from './crl.js'
import { articleId, readData } from './seed.js'
import { vaultFromEnv } from './vault.js'

const APP_DIR = fileURLToPath(new URL('..', import.meta.url))
const DEFAULT_RELEASES = 'data/national/releases.json'
const PREFIX = '/packages/'
const KEY = 'nha-phat-hanh-quoc-gia'

export const loadReleases = (path) => JSON.parse(readFileSync(resolve(APP_DIR, path), 'utf8'))

/** releases: [{ code, version, effectiveFrom, overrides }]; signer: { sign, chainPem }; publisher: { id, name }; now: clock for tests. */
export async function buildNationalSource({ releases, readData: read, signer, publisher, now = () => new Date() }) {
  const { laws, services, nationalOnly } = read()
  const articles = laws.flatMap((l) => l.articles.map((a) => ({ id: articleId(l.slug, a), text: a.text })))
  const archives = new Map()
  const rows = []
  for (const r of releases) {
    const base = [...services, ...nationalOnly].find((s) => s.identifier === r.code)
    if (!base) throw new Error(`Bản phát hành ${r.code} không có trong dữ liệu thủ tục`)
    const service = { ...base, ...r.overrides }
    const manifest = {
      dinh_dang: 1, ma: r.code, ten: service.name, phien_ban: r.version, lop: 'quoc-gia', nha_phat_hanh: publisher.id,
      hieu_luc_tu: r.effectiveFrom, tham_dinh: false, dua_tren: { quoc_gia: null, tinh: null },
    }
    const file = fileNameOf(refOf(manifest))
    if (archives.has(file)) throw new Error(`Bản phát hành ${r.code} ${r.version} bị khai báo hai lần`)
    const gz = await buildPackage(manifest, nationalFiles(service, articles), signer)
    archives.set(file, gz)
    // Reading it back makes a malformed release fail at startup, not at the first province that installs it.
    const pkg = readPackage(gz)
    rows.push({
      code: r.code, publisher_id: publisher.id, version: r.version, layer: manifest.lop, name: manifest.ten, effective_from: r.effectiveFrom,
      reviewed: manifest.tham_dinh, based_on: manifest.dua_tren, legislation: pkg.data['thu-tuc.yaml'].legislation, sha256: pkg.sha256, manifest_sha256: pkg.manifestSha256, chain: pkg.chainPem, file,
    })
  }
  // The packages are fixed for the life of the process; only the modified date moves, so the catalog is signed once per Vietnam
  // day and its bytes and signature always change together.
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
export const nationalServer = ({ signedCatalog, archives, rootPem, rootCrl }) => createServer((req, res) => {
  if (req.method !== 'GET') return res.writeHead(405, { allow: 'GET' }).end()
  let pathname
  try {
    ;({ pathname } = new URL(req.url, 'http://localhost'))
  } catch {
    // A request line such as `GET //` is not a valid URL; a client must not be able to take the source down with it.
    return res.writeHead(400).end()
  }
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
      return { rootPem: rootPems[0], signer: createSigner(vault, { key: KEY, leaf, rootPems }) }
    } catch (e) {
      if (attempt >= 60) throw e
      console.warn(`OpenBao chưa sẵn sàng (lần ${attempt}): ${e.message}`)
      await new Promise((r) => setTimeout(r, 5000))
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { rootPem, signer } = await ensureNationalPki(process.env)
  const source = await buildNationalSource({
    releases: loadReleases(process.env.NATIONAL_RELEASES ?? DEFAULT_RELEASES),
    readData,
    signer,
    publisher: NATIONAL,
  })
  const port = Number(process.env.PORT ?? 8000)
  nationalServer({ ...source, rootPem, rootCrl: () => openBaoCrl('pki-root') }).listen(port, '0.0.0.0', () => console.log(`Nguồn quốc gia: ${source.archives.size} gói trên cổng ${port}`))
}
