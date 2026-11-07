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
import { X509Certificate, verify } from 'node:crypto'
import { HttpError } from './forms.js'
import { cnOf, pemToDerB64 } from './pki.js'

const PEM_RE = /-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g
const MAX_CERTS = 4
const KEY_USAGE_OID = Buffer.from([0x06, 0x03, 0x55, 0x1d, 0x0f])
const refuse = (message) => new HttpError(400, message)

export const isOutside = (id) => id.startsWith('ngoai-')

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

// X509Certificate has no keyUsage: read it from the DER. Extension = SEQUENCE { OID, optional critical BOOLEAN,
// OCTET STRING holding a BIT STRING whose first content byte after "unused bits" has digitalSignature at 0x80 }.
// `from` skips what comes before the extensions, so a subject holding the same bytes cannot stand in for one.
export function keyUsageSigns(der, from = 0) {
  for (let i = der.indexOf(KEY_USAGE_OID, from); i >= 0; i = der.indexOf(KEY_USAGE_OID, i + 1)) {
    if (i < from + 2 || der[i - 2] !== 0x30) continue
    let j = i + KEY_USAGE_OID.length
    if (der[j] === 0x01) j += 2 + der[j + 1]
    if (der[j] !== 0x04 || der[j + 2] !== 0x03 || der[j + 3] < 2) return false
    return (der[j + 5] & 0x80) !== 0
  }
  return false
}
function hasDigitalSignature(cert) {
  const spki = cert.publicKey.export({ type: 'spki', format: 'der' })
  const at = cert.raw.indexOf(spki)
  return at >= 0 && keyUsageSigns(cert.raw, at + spki.length)
}

const urisOf = (cert) => (cert.subjectAltName ?? '').split(',').map((s) => s.trim()).filter((s) => s.startsWith('URI:'))
const onlyUri = (cert, want) => {
  const uris = urisOf(cert)
  return uris.length === 1 && uris[0] === `URI:${want}`
}
// checkIssued ignores basicConstraints when keyUsage is absent, so require CA:true explicitly.
const issued = (cert, by) => by.ca === true && cert.checkIssued(by) && cert.verify(by.publicKey)

// Leaf, intermediates and root, checked for everything but the signature; throws HttpError(400).
function checkChain({ chainPem, publisherId, rootPems, now = new Date(), checkExpiry = true }) {
  const pems = (typeof chainPem === 'string' && chainPem.match(PEM_RE)) || []
  if (!pems.length) throw refuse('Không có chứng thư nào trong chuỗi chứng thư của gói.')
  if (pems.length > MAX_CERTS) throw refuse(`Chuỗi chứng thư quá dài: ${pems.length} chứng thư, tối đa ${MAX_CERTS}.`)
  const rootDers = new Set(rootPems.map(pemToDerB64))
  const certs = []
  for (const pem of pems) {
    if (rootDers.has(pemToDerB64(pem))) continue
    try {
      certs.push({ pem, cert: new X509Certificate(pem) })
    } catch {
      throw refuse('Chuỗi chứng thư có một khối PEM không đọc được.')
    }
  }
  if (!certs.length) throw refuse('Chuỗi chứng thư chỉ có gốc, thiếu chứng thư của người ký.')
  if (isOutside(publisherId)) throw refuse(`Mã «${publisherId}» dành cho nhà phát hành ngoài gốc, không ký bằng chứng thư.`)

  const [leaf, ...rest] = certs
  const leafCn = cnOf(leaf.pem)
  const roots = rootPems.map((pem) => ({ pem, cert: new X509Certificate(pem) }))
  const path = [leaf]
  for (;;) {
    const top = path.at(-1).cert
    const root = roots.find((r) => issued(top, r.cert))
    if (root) {
      path.push(root)
      break
    }
    const next = rest.findIndex((c) => issued(top, c.cert))
    if (next < 0) throw refuse(`Chứng thư của ${leafCn} không do gốc tin cậy nào của instance này cấp.`)
    path.push(...rest.splice(next, 1))
  }

  if (checkExpiry) {
    for (const { pem, cert } of path) {
      if (now < new Date(cert.validFrom)) throw refuse(`Chứng thư của ${cnOf(pem)} chưa có hiệu lực đến ngày ${formatDateVN(cert.validFrom)}.`)
      if (now > new Date(cert.validTo)) throw refuse(`Chứng thư của ${cnOf(pem)} đã hết hạn ngày ${formatDateVN(cert.validTo)}.`)
    }
  }
  if (!hasDigitalSignature(leaf.cert)) throw refuse(`Chứng thư của ${leafCn} không được dùng để ký (thiếu keyUsage digitalSignature).`)

  const noRight = refuse(`${leafCn} không có quyền phát hành gói của ${publisherId}.`)
  // A CA certificate issues certificates; it never signs packages itself.
  if (leaf.cert.ca || !onlyUri(leaf.cert, `urn:vnegov:nha-phat-hanh:${publisherId}`)) throw noRight
  // Rule 6.3.3: the national publisher hangs off the root itself, any other one off its own province CA.
  const middle = path.slice(1, -1)
  const inScope = publisherId === 'quoc-gia'
    ? middle.length === 0
    : middle.length === 1 && onlyUri(middle[0].cert, `urn:vnegov:tinh:${publisherId}`)
  if (!inScope) throw noRight

  return {
    leaf: leaf.cert,
    cn: leafCn,
    chain: path.map((c) => cnOf(c.pem)),
    notAfter: new Date(leaf.cert.validTo).toISOString(),
  }
}

export function verifyChainSigned({ bytes, signature, what = 'Gói', ...opts }) {
  const { leaf, cn, chain, notAfter } = checkChain(opts)
  let ok = false
  try {
    ok = verify('sha256', bytes, leaf.publicKey, Buffer.from(signature, 'base64'))
  } catch {
    // A malformed signature is a signature that does not match.
  }
  if (!ok) throw refuse(`${what} đã bị thay đổi sau khi ${cn} ký.`)
  return { path: 'chung-thu', cn, chain, notAfter }
}

export function chainStatus({ chainPem, publisherId, rootPems, now }) {
  try {
    const { cn, chain, notAfter } = checkChain({ chainPem, publisherId, rootPems, now })
    return { ok: true, cn, chain, notAfter }
  } catch (e) {
    return { ok: false, reason: e instanceof HttpError ? e.message : 'Không đọc được chuỗi chứng thư.' }
  }
}
