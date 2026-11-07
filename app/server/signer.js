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
import { createPrivateKey, sign } from 'node:crypto'
import { baoSerial, isCasConflict } from './bao.js'
import { HttpError } from './forms.js'
import { parseChain, subjectOf } from './trust.js'

export const RENEW_DAYS = 30
const DAY = 86400000

// Calls for one kvPath share the running promise, so one process never issues twice.
const running = new Map()

export function ensureSigner(bao, options) {
  const { kvPath } = options
  if (!running.has(kvPath)) running.set(kvPath, load(bao, options).finally(() => running.delete(kvPath)))
  return running.get(kvPath)
}

async function load(bao, { role, kvPath, commonName, serialNumber = null, now = () => new Date() }) {
  const stored = await bao.kvGet(kvPath)
  if (stored) {
    const signer = toSigner(stored.data)
    if (await usable(bao, signer, now())) return signer
  }
  const issued = await bao.write(`pki/issue/${role}`, {
    common_name: commonName,
    exclude_cn_from_sans: true,
    private_key_format: 'pkcs8',
    ...(serialNumber && { serial_number: serialNumber }),
  })
  const record = {
    key: issued.private_key,
    cert: issued.certificate,
    chain: [issued.certificate, ...issued.ca_chain].map((pem) => pem.trim()).join('\n') + '\n',
  }
  try {
    await bao.kvPut(kvPath, record, { cas: stored?.version ?? 0 })
  } catch (err) {
    if (!isCasConflict(err)) throw err
    // Another process stored its certificate first; ours, key included, is dropped.
    const winner = await bao.kvGet(kvPath)
    if (!winner) throw err
    return toSigner(winner.data)
  }
  return toSigner(record)
}

async function usable(bao, signer, at) {
  if (signer.notAfter.getTime() - at.getTime() < RENEW_DAYS * DAY) return false
  const found = await bao.read(`pki/cert/${baoSerial(signer.serial)}`)
  return !(found?.revocation_time > 0)
}

function toSigner({ key, cert, chain }) {
  const path = parseChain(chain)
  const leaf = path[0]
  const privateKey = createPrivateKey(key)
  if (!leaf.checkPrivateKey(privateKey)) throw new Error('Khoá đã lưu không khớp chứng thư của người ký')
  return {
    key: privateKey,
    cert: leaf,
    certPem: cert,
    chainPem: chain,
    path,
    serial: leaf.serialNumber,
    notAfter: new Date(leaf.validTo),
    sign: (bytes) => sign('sha256', bytes, privateKey).toString('base64'),
  }
}

export const signManifest = (bytes, signer) => signer.sign(bytes)

export async function wardSigner(bao, { code, name }) {
  if (!/^\d{5}$/.test(code)) throw new Error(`Mã phường không hợp lệ: ${code}`)
  return ensureSigner(bao, { role: 'giay', kvPath: `signers/giay/${code}`, commonName: `UBND ${name}`, serialNumber: `phuong:${code}` })
}

async function statusOf(bao, kind, kvPath, at) {
  const stored = await bao.kvGet(kvPath)
  if (!stored) return null
  const leaf = parseChain(stored.data.chain)[0]
  const subject = subjectOf(leaf)
  const notAfter = new Date(leaf.validTo)
  const found = await bao.read(`pki/cert/${baoSerial(leaf.serialNumber)}`)
  const revokedAt = found?.revocation_time > 0 ? new Date(found.revocation_time * 1000) : null
  let status = 'hieu-luc'
  if (revokedAt) status = 'da-thu-hoi'
  else if (notAfter < at) status = 'het-han'
  else if (notAfter.getTime() - at.getTime() < RENEW_DAYS * DAY) status = 'sap-het-han'
  return { kind, name: subject.cn, ward: subject.ward, serial: leaf.serialNumber, notAfter: notAfter.toISOString(), status, revokedAt: revokedAt?.toISOString() ?? null }
}

// Reads what is stored and issues nothing: a page listing signers must not mint one.
export async function listSigners(bao, { now = () => new Date() } = {}) {
  const at = now()
  const codes = await bao.list('kv/metadata/signers/giay')
  const rows = await Promise.all([
    statusOf(bao, 'goi', 'signers/goi', at),
    ...codes.map((code) => statusOf(bao, 'giay', `signers/giay/${code}`, at)),
  ])
  return rows.filter(Boolean)
}

const SERIAL = /^[0-9A-F]+$/

export async function revokeSigner(bao, serial, { log = console } = {}) {
  if (typeof serial !== 'string' || !SERIAL.test(serial)) throw new HttpError(400, 'Số sê-ri không hợp lệ')
  const found = (await listSigners(bao)).find((s) => s.serial === serial)
  if (!found) throw new HttpError(404, 'Instance này không giữ chứng thư có số sê-ri đó')
  if (found.kind === 'goi') throw new HttpError(400, 'Chứng thư ký gói chỉ thu hồi được bằng scripts/pki-revoke.sh')
  const revoked = await bao.write('pki/revoke', { serial_number: baoSerial(serial) })
  // With auto_rebuild the CRL is not rebuilt on revoke, only when it nears expiry. The revoke stands
  // whatever happens here, so a failure is reported to the caller instead of thrown.
  let crlRotated = true
  try {
    await bao.read('pki/crl/rotate')
  } catch (err) {
    crlRotated = false
    log.warn({ err }, 'CRL rotation after a revoke failed')
  }
  return { revokedAt: new Date(revoked.revocation_time * 1000).toISOString(), crlRotated }
}
