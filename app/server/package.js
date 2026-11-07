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
import { createHash, verify } from 'node:crypto'
import { parse, stringify } from 'yaml'
import { CODE } from './designer.js'
import { HttpError, isCalendarDate } from './forms.js'
import { isCanonical, packTar, unpackTar } from './tar.js'
import { TrustError, canonicalChain, fingerprintOf, parseChain, subjectOf, verifyChain } from './trust.js'

export const FORMAT = 2
export const LIMITS = { archive: 10485760, unpacked: 31457280 }
export const NATIONAL = { id: 'quoc-gia', name: 'Bộ Tư pháp (mô phỏng)' }

const PUBLISHER = /^[a-z0-9-]{2,30}$/
const VERSION = /^\d+\.\d+\.\d+$/
const REF = /^([^/@]+)\/([^/@]+)@([^/@]+)$/
const PDF = /^nguon\/[a-z0-9][a-z0-9.-]*\.pdf$/
const NATIONAL_FILES = new Set(['thu-tuc.yaml'])
const PROVINCE_FILES = new Set(['thu-tuc.yaml', 'luong.yaml', 'to-khai.yaml', 'giay-ket-qua.yaml', 'ghi-de.yaml', 'thu-tuc.jsonld'])
const CHAIN = 'manifest.chain.pem'
const META = new Set(['manifest.yaml', 'manifest.sig', CHAIN])
const VALIDITY = { 'het-han': 'đã hết hạn', 'chua-hieu-luc': 'chưa có hiệu lực' }

const sha256Hex = (bytes) => createHash('sha256').update(bytes).digest('hex')

// Shared with readPackage, which rebuilds this list to compare it with what arrived.
const entriesOf = ({ manifestBytes, signature, chainPem, files }) => [
  ['manifest.yaml', manifestBytes],
  ['manifest.sig', Buffer.from(`${signature}\n`)],
  [CHAIN, Buffer.from(chainPem)],
  ...[...files.keys()].sort().map((name) => [name, files.get(name)]),
]

export function buildPackage(manifest, files, signer) {
  const tep = {}
  for (const name of [...files.keys()].sort()) tep[name] = `sha256:${sha256Hex(files.get(name))}`
  const manifestBytes = Buffer.from(stringify({ ...manifest, tep }, { lineWidth: 0 }))
  return packTar(entriesOf({ manifestBytes, signature: signer.sign(manifestBytes), chainPem: canonicalChain(signer.chainPem), files }))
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
  if (m.dinh_dang !== FORMAT) bad(`dinh_dang phải là ${FORMAT}`)
  if (typeof m.ma !== 'string' || !CODE.test(m.ma)) bad('ma')
  if (typeof m.ten !== 'string' || !m.ten.trim()) bad('ten')
  if (typeof m.phien_ban !== 'string' || !VERSION.test(m.phien_ban)) bad('phien_ban phải dạng X.Y.Z')
  if (m.lop !== 'quoc-gia' && m.lop !== 'tinh') bad('lop phải là quoc-gia hoặc tinh')
  if (typeof m.nha_phat_hanh !== 'string' || !PUBLISHER.test(m.nha_phat_hanh)) bad('nha_phat_hanh')
  if (m.lop === 'quoc-gia' && m.nha_phat_hanh !== NATIONAL.id) bad('lop quoc-gia chỉ dành cho nhà phát hành quoc-gia')
  if (m.lop !== 'quoc-gia' && m.nha_phat_hanh === NATIONAL.id) bad('nhà phát hành quoc-gia chỉ phát hành lop quoc-gia')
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

const tampered = (name) => new HttpError(400, `Chữ ký không hợp lệ: gói đã bị thay đổi sau khi ${name} ký`)

function trustedChain(chainPem, root, at) {
  try {
    return verifyChain(parseChain(chainPem), root, { role: 'goi', at })
  } catch (err) {
    if (err instanceof TrustError) throw new HttpError(400, err.message)
    throw err
  }
}

export function verifySignature({ manifestBytes, signature, chainPem }, { root, at = null }) {
  const { signer, subject, publisher, path, validity } = trustedChain(chainPem, root, at)
  if (!verify('sha256', manifestBytes, signer.publicKey, Buffer.from(signature, 'base64'))) throw tampered(subject.cn)
  if (validity) throw new HttpError(400, `Chứng thư của ${subjectOf(validity.cert).cn} ${VALIDITY[validity.reason]}`)
  return {
    signer: { name: subject.cn, publisher, serial: signer.serialNumber, fingerprint: fingerprintOf(signer), notAfter: new Date(signer.validTo).toISOString(), chainPem },
    path,
  }
}

// The order decides the message: nothing in the manifest is read before its signature holds.
export function readPackage(gz, { root, at = null }) {
  if (gz.length > LIMITS.archive) throw new HttpError(400, `Gói lớn hơn ${LIMITS.archive / 1048576} MB`)
  const all = unpackTar(gz, { maxBytes: LIMITS.unpacked })
  if (!all.has(CHAIN)) throw new HttpError(400, 'Gói theo định dạng cũ, hãy ký lại bằng chứng thư mới')
  for (const name of META) {
    if (!all.has(name)) throw new HttpError(400, `Gói thiếu ${name}`)
  }
  const manifestBytes = all.get('manifest.yaml')
  const signature = all.get('manifest.sig').toString('latin1').trim()
  const chainPem = all.get(CHAIN).toString('utf8')
  const { signer, path } = verifySignature({ manifestBytes, signature, chainPem }, { root, at })
  const files = new Map([...all].filter(([name]) => !META.has(name)))
  // The signature covers the manifest alone, and a sha256 that differs on a harmless byte turns the genuine copy away at isHeld.
  const written = entriesOf({ manifestBytes, signature: Buffer.from(signature, 'base64').toString('base64'), chainPem: canonicalChain(chainPem), files })
  if (!isCanonical(gz, written, { maxBytes: LIMITS.unpacked })) throw tampered(signer.name)
  const manifest = parseYaml('manifest.yaml', manifestBytes)
  checkManifest(manifest)
  checkLayout(manifest, files.keys())
  checkHashes(manifest.tep, files)
  if (manifest.nha_phat_hanh !== signer.publisher) throw new HttpError(400, `Gói tự nhận là ${manifest.nha_phat_hanh} nhưng được ký bởi ${signer.publisher}`)
  const data = {}
  for (const [name, bytes] of files) {
    if (name.endsWith('.yaml')) data[name] = parseYaml(name, bytes)
  }
  return { manifest, files, data, manifestBytes, signature, chainPem, sha256: `sha256:${sha256Hex(gz)}`, signer, path }
}
