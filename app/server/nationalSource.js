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
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createBao, waitForBao } from './bao.js'
import { catalogLd } from './ld.js'
import { nationalFiles } from './layers.js'
import { FORMAT, NATIONAL, buildPackage, fileNameOf, readPackage, refOf } from './package.js'
import { pkiPublic } from './pkiPublic.js'
import { articleId, readData } from './seed.js'
import { ensureSigner } from './signer.js'
import { loadRoot } from './trust.js'

const APP_DIR = fileURLToPath(new URL('..', import.meta.url))
const DEFAULT_RELEASES = 'data/national/releases.json'
const PREFIX = '/packages/'
const PKI_PREFIX = '/pki/'

export const loadReleases = (path) => JSON.parse(readFileSync(resolve(APP_DIR, path), 'utf8'))

/** releases: [{ code, version, effectiveFrom, overrides }]; publisher: { id, name }; held: archives already built, by file name. */
export function buildNationalSource({ releases, readData: read, signer, publisher, root, held }) {
  const { laws, services } = read()
  const articles = laws.flatMap((l) => l.articles.map((a) => ({ id: articleId(l.slug, a), text: a.text })))
  const archives = new Map()
  const built = []
  const rows = releases.map((r) => {
    const base = services.find((s) => s.identifier === r.code)
    if (!base) throw new Error(`Bản phát hành ${r.code} không có trong dữ liệu thủ tục`)
    const service = { ...base, ...r.overrides }
    const manifest = {
      dinh_dang: FORMAT, ma: r.code, ten: service.name, phien_ban: r.version, lop: 'quoc-gia', nha_phat_hanh: publisher.id,
      hieu_luc_tu: r.effectiveFrom, tham_dinh: false, dua_tren: { quoc_gia: null, tinh: null },
    }
    const file = fileNameOf(refOf(manifest))
    if (archives.has(file)) throw new Error(`Bản phát hành ${r.code} ${r.version} bị khai báo hai lần`)
    // A rebuilt package has other bytes once the signer renews, and a province that holds it would refuse them.
    const gz = held.get(file) ?? buildPackage(manifest, nationalFiles(service, articles), signer)
    if (!held.has(file)) built.push(file)
    archives.set(file, gz)
    // Reading it back makes a malformed release fail at startup, not at the first province that installs it.
    const pkg = readPackage(gz, { root })
    const m = pkg.manifest
    return {
      code: r.code, publisher_id: publisher.id, version: r.version, layer: m.lop, name: m.ten, effective_from: m.hieu_luc_tu,
      reviewed: m.tham_dinh, based_on: m.dua_tren, legislation: pkg.data['thu-tuc.yaml'].legislation, sha256: pkg.sha256, file,
    }
  })
  return { catalog: catalogLd({ publisher, packages: rows }), archives, built }
}

async function heldArchives(bao) {
  const held = new Map()
  for (const file of await bao.list('kv/metadata/packages')) {
    const { data } = await bao.kvGet(`packages/${file}`)
    held.set(file, Buffer.from(data.gz, 'base64'))
  }
  return held
}

// An unhandled rejection here would take the whole source down.
const servePki = (pki, name, res) => pki(name).then(
  (found) => (found ? res.writeHead(200, { 'content-type': found.type }).end(found.body) : res.writeHead(404).end()),
  (err) => {
    console.error(`Không đọc được ${name} từ OpenBao: ${err.message}`)
    res.writeHead(502).end()
  },
)

// Lookups go through the in-memory map only, so a client-supplied name never reaches the disk.
export const nationalServer = ({ catalog, archives, pki }) => createServer((req, res) => {
  if (req.method !== 'GET') return res.writeHead(405, { allow: 'GET' }).end()
  let pathname
  try {
    ;({ pathname } = new URL(req.url, 'http://localhost'))
  } catch {
    // A request line such as `GET //` is not a valid URL; a client must not be able to take the source down with it.
    return res.writeHead(400).end()
  }
  if (pathname.startsWith(PKI_PREFIX)) return servePki(pki, pathname.slice(PKI_PREFIX.length), res)
  const name = pathname.startsWith(PREFIX) ? pathname.slice(PREFIX.length) : null
  if (name === 'catalog.jsonld') return res.writeHead(200, { 'content-type': 'application/ld+json' }).end(JSON.stringify(catalog))
  const gz = name === null ? undefined : archives.get(name)
  if (!gz) return res.writeHead(404).end()
  return res.writeHead(200, { 'content-type': 'application/gzip' }).end(gz)
})

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = loadRoot()
  const bao = createBao()
  await waitForBao(bao)
  const signer = await ensureSigner(bao, { role: 'goi', kvPath: 'signers/goi', commonName: NATIONAL.name })
  const source = buildNationalSource({
    releases: loadReleases(process.env.NATIONAL_RELEASES ?? DEFAULT_RELEASES),
    readData,
    signer,
    publisher: NATIONAL,
    root,
    held: await heldArchives(bao),
  })
  for (const file of source.built) await bao.kvPut(`packages/${file}`, { gz: source.archives.get(file).toString('base64') }, { cas: 0 })
  const port = Number(process.env.PORT ?? 8000)
  const pki = pkiPublic(bao, { id: NATIONAL.id, mode: process.env.PKI_MODE ?? 'don' })
  nationalServer({ ...source, pki }).listen(port, '0.0.0.0', () => console.log(`Nguồn quốc gia: ${source.archives.size} gói trên cổng ${port}`))
}
