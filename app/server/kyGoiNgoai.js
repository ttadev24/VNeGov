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
import { createHash, randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parse } from 'yaml'
import { catalogLd } from './ld.js'
import { PUBLISHER, buildPackage, fileNameOf, keyFromSeed, readPackage, refOf } from './package.js'
import { isOutside } from './trust.js'

const META = new Set(['manifest.yaml', 'manifest.sig', 'manifest.chain.pem'])
const NAME_MAX = 200

function checkPublisher(id, name) {
  if (!PUBLISHER.test(id) || !isOutside(id)) {
    throw new Error(`Mã «${id}» không dùng được: nhà phát hành ngoài gốc phải dùng mã bắt đầu bằng ngoai-, chỉ gồm a-z, 0-9 và dấu gạch, dài 2 đến 30 ký tự.`)
  }
  if (!name.trim() || name.length > NAME_MAX) throw new Error(`Tên nhà phát hành phải có từ 1 đến ${NAME_MAX} ký tự`)
}

/** manifest: the folder's manifest.yaml (its tep and nha_phat_hanh are replaced); files: Map of name → bytes; key: keyFromSeed. */
export async function signOutsidePackage({ manifest, files, id, name, key }) {
  checkPublisher(id, name)
  const { tep: _, ...rest } = manifest ?? {}
  const gz = await buildPackage({ ...rest, nha_phat_hanh: id }, files, { sign: async (bytes) => key.sign(bytes) })
  // Reading it back refuses a folder that no instance would install.
  return { file: fileNameOf(refOf(readPackage(gz).manifest)), gz }
}

/** archives: every package the folder serves, all of publisher `id`. The catalog bytes are the exact bytes the .sig covers. */
export function outsideCatalog({ archives, id, name, key, now = new Date() }) {
  checkPublisher(id, name)
  const packages = archives.map((gz) => {
    const pkg = readPackage(gz)
    const m = pkg.manifest
    if (m.nha_phat_hanh !== id) throw new Error(`Gói ${refOf(m)} không phải của ${id}`)
    return {
      code: m.ma, publisher_id: id, version: m.phien_ban, layer: m.lop, name: m.ten, effective_from: m.hieu_luc_tu, reviewed: m.tham_dinh,
      based_on: m.dua_tren, legislation: pkg.data['thu-tuc.yaml']?.legislation ?? [], sha256: pkg.sha256, manifest_sha256: pkg.manifestSha256,
      file: fileNameOf(refOf(m)), publisher_key: key.publicKey, publisher_name: name,
    }
  })
  const catalog = Buffer.from(JSON.stringify(catalogLd({ publisher: { id, name, publicKey: key.publicKey }, modified: now.toISOString(), packages })))
  const sig = JSON.stringify({ sha256: createHash('sha256').update(catalog).digest('hex'), signature: key.sign(catalog) })
  return { catalog, sig }
}

export function readFolder(dir) {
  const files = new Map()
  for (const name of readdirSync(dir, { recursive: true }).map(String).sort()) {
    // Dotfiles (.DS_Store, .git/…) are what an editor or a checkout leaves behind, never part of a procedure.
    if (name.split(sep).some((part) => part.startsWith('.'))) continue
    if (!META.has(name) && statSync(join(dir, name)).isFile()) files.set(name, readFileSync(join(dir, name)))
  }
  if (!existsSync(join(dir, 'manifest.yaml'))) throw new Error(`Thư mục ${dir} thiếu manifest.yaml`)
  return { manifest: parse(readFileSync(join(dir, 'manifest.yaml'), 'utf8')), files }
}

// The seed is written once, readable by its owner only; it never goes into the served folder.
function loadKey(keyFile) {
  if (!existsSync(keyFile)) writeFileSync(keyFile, `${randomBytes(32).toString('base64')}\n`, { mode: 0o600, flag: 'wx' })
  return keyFromSeed(readFileSync(keyFile, 'utf8').trim())
}

async function main([dir, id, name, out, keyFile]) {
  if (!keyFile) throw new Error('Dùng: node server/kyGoiNgoai.js <thư-mục-thủ-tục> <mã-ngoai-…> <tên> <thư-mục-ra> <tệp-khoá>')
  checkPublisher(id, name)
  const key = loadKey(keyFile)
  const { file, gz } = await signOutsidePackage({ ...readFolder(dir), id, name, key })
  const served = join(out, 'packages')
  mkdirSync(served, { recursive: true })
  writeFileSync(join(served, file), gz)
  const archives = readdirSync(served).filter((f) => f.endsWith('.tar.gz')).sort().map((f) => readFileSync(join(served, f)))
  const { catalog, sig } = outsideCatalog({ archives, id, name, key })
  writeFileSync(join(served, 'catalog.jsonld'), catalog)
  writeFileSync(join(served, 'catalog.jsonld.sig'), sig)
  console.log(`Đã ký ${file}; danh mục có ${archives.length} gói.`)
  console.log(`Dấu vân tay của ${id}: ${key.fingerprint}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((err) => {
    console.error(err.message)
    process.exit(1)
  })
}
