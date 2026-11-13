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
import { createHash, createPrivateKey, createPublicKey, sign, verify } from 'node:crypto'
import { parse, stringify } from 'yaml'
import { CODE } from './designer.js'
import { HttpError, isCalendarDate } from './forms.js'
import { packTar, unpackTar } from './tar.js'

export const LIMITS = { archive: 10485760, unpacked: 31457280 }
export const isOutside = (id) => id.startsWith('ngoai-')

export const NATIONAL = { id: 'quoc-gia', name: 'Bộ Tư pháp (mô phỏng)' }

const PKCS8_PREFIX = Buffer.from('302e020100300506032b657004220420', 'hex')
const SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex')
export const PUBLISHER = /^[a-z0-9-]{2,30}$/
const VERSION = /^\d+\.\d+\.\d+$/
const REF = /^([^/@]+)\/([^/@]+)@([^/@]+)$/
const PDF = /^nguon\/[a-z0-9][a-z0-9.-]*\.pdf$/
const NATIONAL_FILES = new Set(['thu-tuc.yaml'])
const PROVINCE_FILES = new Set(['thu-tuc.yaml', 'luong.yaml', 'to-khai.yaml', 'giay-ket-qua.yaml', 'ghi-de.yaml', 'thu-tuc.jsonld'])
const REQUIRED_META = ['manifest.yaml', 'manifest.sig']
const META = new Set([...REQUIRED_META, 'manifest.chain.pem'])

const sha256Hex = (bytes) => createHash('sha256').update(bytes).digest('hex')

export function fingerprintOf(publicKeyB64) {
  return sha256Hex(Buffer.from(publicKeyB64, 'base64')).slice(0, 16).match(/.{4}/g).join(':')
}

export function keyFromSeed(seedB64) {
  const seed = Buffer.from(seedB64, 'base64')
  if (seed.length !== 32) throw new Error('Hạt khoá ký gói phải dài đúng 32 byte (mã base64)')
  const privateKey = createPrivateKey({ key: Buffer.concat([PKCS8_PREFIX, seed]), format: 'der', type: 'pkcs8' })
  const publicKey = createPublicKey(privateKey).export({ format: 'der', type: 'spki' }).subarray(SPKI_PREFIX.length).toString('base64')
  return { sign: (bytes) => sign(null, bytes, privateKey).toString('base64'), publicKey, fingerprint: fingerprintOf(publicKey) }
}

export async function buildPackage(manifest, files, signer) {
  const tep = {}
  for (const name of [...files.keys()].sort()) tep[name] = `sha256:${sha256Hex(files.get(name))}`
  const manifestBytes = Buffer.from(stringify({ ...manifest, tep }, { lineWidth: 0 }))
  return packTar([...(await signedMeta(manifestBytes, signer)), ...files])
}

async function signedMeta(manifestBytes, signer) {
  const signature = await signer.sign(manifestBytes)
  return [
    ['manifest.yaml', manifestBytes],
    ['manifest.sig', Buffer.from(signature + '\n')],
    ...(signer.chainPem ? [['manifest.chain.pem', Buffer.from(signer.chainPem)]] : []),
  ]
}

// Keeps the manifest bytes and every file; only the signature and chain change, so the identity hash holds.
export async function resignPackage(gz, signer) {
  const all = unpackTar(gz, { maxBytes: LIMITS.unpacked })
  const rest = [...all].filter(([name]) => !META.has(name))
  return packTar([...(await signedMeta(all.get('manifest.yaml'), signer)), ...rest])
}

export function parseRef(ref) {
  const m = REF.exec(String(ref))
  const [code, publisher, version] = m ? m.slice(1) : []
  if (!CODE.test(code ?? '') || !PUBLISHER.test(publisher ?? '') || !VERSION.test(version ?? '')) {
    throw new HttpError(400, `Mã gói không hợp lệ: "${ref}"`)
  }
  return { code, publisher, version }
}

export const formatRef = (code, publisher, version) => `${code}/${publisher}@${version}`
export const refOf = (m) => formatRef(m.ma, m.nha_phat_hanh, m.phien_ban)

export function fileNameOf(ref) {
  const { code, publisher, version } = parseRef(ref)
  return `${code}-${publisher}-${version}.tar.gz`
}

export function compareVersions(a, b) {
  const [x, y] = [a, b].map((v) => v.split('.').map(Number))
  return x.reduce((diff, n, i) => diff || n - y[i], 0)
}

export function bumpMinor(v) {
  const [major, minor] = v.split('.').map(Number)
  return `${major}.${minor + 1}.0`
}

function parseYaml(name, bytes) {
  try {
    return parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes), { maxAliasCount: 10 })
  } catch (err) {
    throw new HttpError(400, `Tệp "${name}" trong gói không phải YAML hợp lệ: ${err.message.split('\n')[0]}`)
  }
}

function checkManifest(m) {
  const bad = (what) => { throw new HttpError(400, `manifest.yaml không hợp lệ: ${what}`) }
  if (m === null || typeof m !== 'object' || Array.isArray(m)) bad('không phải một bản ghi')
  if (m.dinh_dang !== 1) bad('dinh_dang phải là 1')
  if (typeof m.ma !== 'string' || !CODE.test(m.ma)) bad('ma')
  if (typeof m.ten !== 'string' || !m.ten.trim()) bad('ten')
  if (typeof m.phien_ban !== 'string' || !VERSION.test(m.phien_ban)) bad('phien_ban phải dạng X.Y.Z')
  if (m.lop !== 'quoc-gia' && m.lop !== 'tinh') bad('lop phải là quoc-gia hoặc tinh')
  if (typeof m.nha_phat_hanh !== 'string' || !PUBLISHER.test(m.nha_phat_hanh)) bad('nha_phat_hanh')
  if (typeof m.hieu_luc_tu !== 'string' || !isCalendarDate(m.hieu_luc_tu)) bad('hieu_luc_tu phải là ngày có thật, dạng YYYY-MM-DD')
  if (typeof m.tham_dinh !== 'boolean') bad('tham_dinh phải là true hoặc false')
  const base = m.dua_tren
  if (base === null || typeof base !== 'object') bad('dua_tren')
  for (const layer of ['quoc_gia', 'tinh']) {
    if (base[layer] !== null && base[layer] !== undefined) parseRef(base[layer])
  }
  if (m.tep === null || typeof m.tep !== 'object' || Array.isArray(m.tep)) bad('tep')
}

function checkLayout(manifest, names) {
  const allowed = manifest.lop === 'quoc-gia' ? NATIONAL_FILES : PROVINCE_FILES
  const hasNational = manifest.dua_tren.quoc_gia != null
  for (const name of names) {
    if (allowed.has(name) || PDF.test(name)) {
      if (name === 'thu-tuc.yaml' && manifest.lop === 'tinh' && hasNational) {
        throw new HttpError(400, 'Gói tỉnh dựa trên gói quốc gia không được chứa thu-tuc.yaml')
      }
      continue
    }
    const why = PROVINCE_FILES.has(name) ? `không được có trong gói ${manifest.lop}` : 'không nằm trong danh sách cho phép'
    throw new HttpError(400, `Tệp "${name}" ${why}`)
  }
}

function checkHashes(tep, files) {
  for (const name of Object.keys(tep)) {
    if (!files.has(name)) throw new HttpError(400, `Tệp "${name}" có trong manifest nhưng thiếu trong gói`)
  }
  for (const [name, bytes] of files) {
    if (!(name in tep)) throw new HttpError(400, `Tệp "${name}" có trong gói nhưng không được liệt kê trong manifest`)
    if (tep[name] !== `sha256:${sha256Hex(bytes)}`) throw new HttpError(400, `Tệp "${name}" đã bị sửa: băm không khớp manifest`)
  }
}

export function readPackage(gz) {
  if (gz.length > LIMITS.archive) throw new HttpError(400, `Gói lớn hơn ${LIMITS.archive / 1048576} MB`)
  const all = unpackTar(gz, { maxBytes: LIMITS.unpacked })
  for (const name of REQUIRED_META) {
    if (!all.has(name)) throw new HttpError(400, `Gói thiếu ${name}`)
  }
  const manifestBytes = all.get('manifest.yaml')
  const manifest = parseYaml('manifest.yaml', manifestBytes)
  checkManifest(manifest)
  const files = new Map([...all].filter(([name]) => !META.has(name)))
  checkLayout(manifest, files.keys())
  checkHashes(manifest.tep, files)
  const data = {}
  for (const [name, bytes] of files) {
    if (name.endsWith('.yaml')) data[name] = parseYaml(name, bytes)
  }
  return {
    manifest,
    files,
    data,
    manifestBytes,
    manifestSha256: `sha256:${sha256Hex(manifestBytes)}`,
    chainPem: all.has('manifest.chain.pem') ? all.get('manifest.chain.pem').toString('utf8') : null,
    signature: all.get('manifest.sig').toString('latin1').trim(),
    sha256: `sha256:${sha256Hex(gz)}`,
  }
}

export function verifySignature(pkg, publicKeyB64) {
  const raw = Buffer.from(publicKeyB64, 'base64')
  const signature = Buffer.from(pkg.signature, 'base64')
  const fail = () => { throw new HttpError(400, 'Chữ ký của gói không khớp với khoá của nhà phát hành') }
  if (raw.length !== 32 || signature.length !== 64) fail()
  const publicKey = createPublicKey({ key: Buffer.concat([SPKI_PREFIX, raw]), format: 'der', type: 'spki' })
  if (!verify(null, pkg.manifestBytes, publicKey, signature)) fail()
}

export async function verifyPackage(pkg, { trustedKey }) {
  const id = pkg.manifest.nha_phat_hanh
  if (pkg.chainPem || !isOutside(id)) {
    throw new HttpError(400, `Gói của «${id}» ký bằng chuỗi chứng thư, không còn được hỗ trợ; nhà phát hành phải dùng mã bắt đầu bằng ngoai-.`)
  }
  const publicKey = await trustedKey(id)
  if (!publicKey) {
    throw new HttpError(400, `Nhà phát hành "${id}" chưa được tin cậy. Hãy đối chiếu dấu vân tay của nhà phát hành này rồi cài lại`)
  }
  verifySignature(pkg, publicKey)
  return { path: 'dau-van-tay', publicKey, fingerprint: fingerprintOf(publicKey) }
}

const vnParts = (iso) => Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
}).formatToParts(new Date(iso)).map((p) => [p.type, p.value]))

export function formatDateVN(iso) {
  const p = vnParts(iso)
  return `${p.day}/${p.month}/${p.year}`
}

export function formatDateTimeVN(iso) {
  const p = vnParts(iso)
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}`
}
