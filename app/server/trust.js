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
import { X509Certificate, createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

export const SIMULATED_LABEL = 'Gốc tin cậy mô phỏng'

const MESSAGES = {
  'ngoai-goc': (name) => `Chứng thư của ${name} không thuộc gốc tin cậy (mô phỏng) của instance này`,
  'sai-vai-tro': (name, role) => `Chứng thư của ${name} không dùng để ký ${role === 'giay' ? 'giấy' : 'gói'}`,
  'sai-nha-phat-hanh': (name) => `Chứng thư của ${name} không do nhà phát hành của nó cấp`,
}

// `name` is the common name to show, which is why it replaces Error's own name.
export class TrustError extends Error {
  constructor(code, name, role = null, options = undefined) {
    super(MESSAGES[code](name, role), options)
    this.code = code
    this.name = name
  }
}

export const noRevocationData = async () => ({ status: 'chua-kiem' })

const PEM_BLOCK = /-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g

export function loadRoot(env = process.env, { readFile = readFileSync } = {}) {
  const inline = env.NATIONAL_ROOT_CERT
  const name = inline ? 'NATIONAL_ROOT_CERT' : 'NATIONAL_ROOT_CERT_FILE'
  let root
  try {
    root = new X509Certificate(inline ? inline.replaceAll('\\n', '\n') : readFile(env.NATIONAL_ROOT_CERT_FILE || '/pki/root.pem', 'utf8'))
  } catch (err) {
    throw new Error(`${name} không phải chứng thư gốc hợp lệ`, { cause: err })
  }
  if (!root.ca || !root.checkIssued(root) || !root.verify(root.publicKey)) throw new Error(`${name} không phải chứng thư gốc hợp lệ`)
  return root
}

export function parseChain(pem) {
  const blocks = String(pem).match(PEM_BLOCK) ?? []
  if (blocks.length === 0 || blocks.length > 3) throw new TrustError('ngoai-goc', '?')
  try {
    return blocks.map((block) => new X509Certificate(block))
  } catch (err) {
    throw new TrustError('ngoai-goc', '?', null, { cause: err })
  }
}

// PEM text can change while the certificates stay the same, so a signed archive holds this one spelling.
export const canonicalChain = (pem) => parseChain(pem).map(String).join('')

// Walks the printed subject once: a backslash takes the next character literally, and an
// unescaped newline or " + " (the multi-valued RDN OpenBao issues) ends an attribute.
function attributesOf(printed) {
  const out = []
  let current = ''
  for (let i = 0; i < printed.length; i++) {
    const c = printed[i]
    const separator = c === '\n' ? 1 : c === ' ' && printed.startsWith(' + ', i) ? 3 : 0
    if (separator) {
      out.push(current)
      current = ''
      i += separator - 1
    } else if (c === '\\') current += printed[++i] ?? ''
    else current += c
  }
  out.push(current)
  return out.filter(Boolean).map((a) => [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)])
}

// A value that appears twice is ambiguous, so it reads as absent and the checks refuse it.
const only = (values) => (values.length === 1 ? values[0] : null)

export function subjectOf(cert) {
  const attrs = attributesOf(cert.subject)
  const all = (key) => attrs.filter(([k]) => k === key).map(([, v]) => v)
  const units = all('OU').sort()
  const withPrefix = (prefix) => only(units.filter((u) => u.startsWith(prefix)).map((u) => u.slice(prefix.length)))
  const role = withPrefix('vai-tro:')
  const serialNumber = all('serialNumber')[0] ?? null
  return {
    org: all('O')[0] ?? null,
    units,
    cn: all('CN')[0] ?? null,
    serialNumber,
    publisher: withPrefix('nha-phat-hanh:'),
    role: role === 'goi' || role === 'giay' ? role : null,
    ward: serialNumber?.startsWith('phuong:') ? serialNumber.slice('phuong:'.length) : null,
  }
}

export function fingerprintOf(cert) {
  return createHash('sha256').update(cert.raw).digest('hex').slice(0, 16).match(/.{4}/g).join(':')
}

// shortcut: the depth is fixed at signer + one CA under the root (X509Certificate cannot read
// pathLen, so CA flag and depth are checked by hand); upgrade when a real root with a deeper tree is used.
export function verifyChain(chain, root, { role, at = null }) {
  const certs = chain.length > 0 && chain.at(-1).raw.equals(root.raw) ? chain.slice(0, -1) : chain
  const nameOf = (cert) => (cert ? subjectOf(cert).cn : null) ?? '?'
  if (certs.length !== 2) throw new TrustError('ngoai-goc', nameOf(certs[0]))
  const [signer, ca] = certs
  const foreign = () => new TrustError('ngoai-goc', nameOf(signer))
  if (signer.ca || !ca.ca) throw foreign()
  for (const [cert, issuer] of [[signer, ca], [ca, root]]) {
    // A self-signed certificate inside the chain is another root, not a link.
    if (cert.checkIssued(cert)) throw foreign()
    if (!cert.checkIssued(issuer) || !cert.verify(issuer.publicKey)) throw foreign()
  }
  const subject = subjectOf(signer)
  const publisher = subjectOf(ca).publisher
  // The identity comes from the CA, whose subject was fixed at the ceremony.
  if (publisher === null || subject.publisher !== publisher) throw new TrustError('sai-nha-phat-hanh', nameOf(signer))
  if (subject.role !== role) throw new TrustError('sai-vai-tro', nameOf(signer), role)
  return { signer, ca, path: [signer, ca], subject, publisher, validity: at === null ? null : validityAt(at, [signer, ca, root]) }
}

function validityAt(at, certs) {
  // A string or an Invalid Date compares false both ways, which would pass every certificate.
  if (!(at instanceof Date) || Number.isNaN(at.getTime())) throw new TypeError(`Thời điểm kiểm hạn không hợp lệ: ${at}`)
  for (const cert of certs) {
    if (at < new Date(cert.validFrom)) return { cert, reason: 'chua-hieu-luc' }
    if (at > new Date(cert.validTo)) return { cert, reason: 'het-han' }
  }
  return null
}
