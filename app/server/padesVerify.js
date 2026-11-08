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

import { X509Certificate, createHash, verify } from 'node:crypto'
import * as asn1js from 'asn1js'
import { Certificate, ContentInfo, SignedData } from 'pkijs'
import { splitPems } from './pades.js'
import { formatDateTimeVN, keyUsageSigns } from './trust.js'

// Checks the signatures of an uploaded PDF by themselves: no ledger, no database. Everything in the file is untrusted.
// The verdict follows docs/design/2026-11-07-chu-ky-so-openbao-design.md, mục 8.

export const SIMULATED_LABEL = 'Gốc tin cậy mô phỏng'
const MAX_SIGNATURES = 4
const MAX_CERTIFICATES = 8
const ROLES = { 'nguoi-ky': 'Người có thẩm quyền', 'co-quan': 'Cơ quan' }
const OID_MESSAGE_DIGEST = '1.2.840.113549.1.9.4'
const OID_SIGNING_CERTIFICATE_V2 = '1.2.840.113549.1.9.16.2.47'
const OID_SHA256 = '2.16.840.1.101.3.4.2.1'
const TAMPERED = 'Tệp đã bị thay đổi sau khi ký'

const sha256 = (...parts) => parts.reduce((h, p) => h.update(p), createHash('sha256')).digest()
const ab = (buf) => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
const cnOf = (cert) => cert.subject.match(/^CN=(.*)$/m)?.[1] ?? ''
const urisOf = (cert) => (cert.subjectAltName ?? '').split(',').map((s) => s.trim()).filter((s) => s.startsWith('URI:')).map((s) => s.slice(4))

function signsData(cert) {
  const spki = cert.publicKey.export({ type: 'spki', format: 'der' })
  const at = cert.raw.indexOf(spki)
  return at >= 0 && keyUsageSigns(cert.raw, at + spki.length)
}

class Rejected extends Error {}

// Every /ByteRange in the file with the signature gap it leaves. The gap must be exactly `<hex>` between the two ranges.
function signaturesIn(file) {
  const text = file.toString('latin1')
  const found = []
  for (const m of text.matchAll(/\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/g)) {
    const [start, length, after, rest] = m.slice(1).map(Number)
    const gap = text.slice(start + length, after)
    if (found.length >= MAX_SIGNATURES) throw new Rejected('Tệp có quá nhiều chữ ký')
    if (start !== 0 || after + rest > file.length || !/^<[0-9a-fA-F]+>$/.test(gap)) throw new Rejected(TAMPERED)
    found.push({ gapStart: length, gapEnd: after, end: after + rest, hex: gap.slice(1, -1) })
  }
  return found.sort((a, b) => a.gapStart - b.gapStart)
}

function parseCms(hex) {
  const bytes = Buffer.from(hex, 'hex')
  const parsed = asn1js.fromBER(ab(bytes))
  if (parsed.offset === -1) throw new Rejected('Chữ ký không đọc được')
  const content = new ContentInfo({ schema: parsed.result })
  const signed = new SignedData({ schema: content.content })
  if (signed.signerInfos.length !== 1) throw new Rejected('Chữ ký không đọc được')
  if ((signed.certificates ?? []).length > MAX_CERTIFICATES) throw new Rejected('Chữ ký mang quá nhiều chứng thư')
  return signed
}

const attributeOf = (info, type) => info.signedAttrs?.attributes.find((a) => a.type === type)?.values[0]

// The signed attributes are signed as a SET OF (tag 0x31), not as the [0] they are stored under.
const signedBytes = (info) => Buffer.from(new asn1js.Set({ value: info.signedAttrs.attributes.map((a) => a.toSchema()) }).toBER(false))

function readSigner(signed, file, sig) {
  const info = signed.signerInfos[0]
  if (info.digestAlgorithm.algorithmId !== OID_SHA256 || !info.signedAttrs) throw new Rejected('Chữ ký dùng thuật toán chưa được hỗ trợ')
  const parsed = signed.certificates.filter((c) => c instanceof Certificate)
  const mine = parsed.find((c) => c.serialNumber.isEqual(info.sid.serialNumber) && c.issuer.isEqual(info.sid.issuer))
  if (!mine) throw new Rejected('Chữ ký không kèm chứng thư của người ký')
  const certs = parsed.map((c) => new X509Certificate(Buffer.from(c.toSchema(true).toBER(false))))
  const leaf = certs[parsed.indexOf(mine)]

  const digest = attributeOf(info, OID_MESSAGE_DIGEST)?.valueBlock.valueHexView
  if (!digest || Buffer.compare(Buffer.from(digest), sha256(file.subarray(0, sig.gapStart), file.subarray(sig.gapEnd, sig.end))) !== 0) throw new Rejected(TAMPERED)

  // signing-certificate-v2 ties the signature to this certificate: SEQUENCE { SEQUENCE { SEQUENCE { certHash, ... } } }.
  const ess = attributeOf(info, OID_SIGNING_CERTIFICATE_V2)
  const hash = ess?.valueBlock.value?.[0]?.valueBlock.value?.[0]?.valueBlock.value?.[0]?.valueBlock.valueHexView
  if (!hash || Buffer.compare(Buffer.from(hash), sha256(leaf.raw)) !== 0) throw new Rejected('Chữ ký không gắn với chứng thư của người ký')

  const signature = Buffer.from(info.signature.valueBlock.valueHexView)
  if (!verify('sha256', signedBytes(info), leaf.publicKey, signature)) throw new Rejected(TAMPERED)
  return { leaf, certs }
}

// Leaf -> province CA -> a root we trust. The depth is fixed: a longer chain is not something this tree issues.
function chainOf(leaf, certs, rootPems) {
  const roots = rootPems.map((p) => new X509Certificate(p))
  const signedBy = (cert, by) => by.ca === true && cert.checkIssued(by) && cert.verify(by.publicKey)
  const ca = certs.find((c) => c !== leaf && signedBy(leaf, c))
  const root = ca && roots.find((r) => signedBy(ca, r))
  if (!ca || !root) throw new Rejected(`Chứng thư của ${cnOf(leaf)} không do gốc tin cậy nào của instance này cấp.`)
  return { ca, root }
}

function roleOf(leaf, ca) {
  const m = urisOf(leaf).length === 1 && urisOf(leaf)[0].match(/^urn:vnegov:(nguoi-ky|co-quan):([^:]+):(.+)$/)
  if (!m || leaf.ca) throw new Rejected(`Chứng thư của ${cnOf(leaf)} không phải của người ký hay cơ quan.`)
  if (!signsData(leaf)) throw new Rejected(`Chứng thư của ${cnOf(leaf)} không được dùng để ký (thiếu keyUsage digitalSignature).`)
  const [, role, instanceId] = m
  if (urisOf(ca).length !== 1 || urisOf(ca)[0] !== `urn:vnegov:tinh:${instanceId}`) {
    throw new Rejected(`${cnOf(leaf)} không do CA của ${instanceId} cấp nên không có quyền ký thay ${instanceId}.`)
  }
  return { role, instanceId }
}

const validity = (leaf, at) => (new Date(leaf.validTo) < at ? { expired: true, notAfter: new Date(leaf.validTo).toISOString() } : { expired: false, notAfter: new Date(leaf.validTo).toISOString() })

const outcome = (fields) => ({ verdict: 'khong-hop-le', label: SIMULATED_LABEL, signatures: [], messages: [], ...fields })

// rootPems: the trusted roots of this instance. `revocationOf({ leaf, ca, root })`, when given, answers
// { state: 'ok' | 'revoked' | 'unknown', name, revokedAt } (crl.js); without it revocation is not checked.
export async function verifyPdf(pdf, { rootPems, now = new Date(), revocationOf } = {}) {
  const file = Buffer.from(pdf)
  try {
    const sigs = signaturesIn(file)
    if (!sigs.length) return outcome({ messages: ['Tệp không có chữ ký số'] })
    // Whatever follows the last signature is unsigned content.
    if (Math.max(...sigs.map((s) => s.end)) !== file.length) return outcome({ messages: [TAMPERED] })
    const read = []
    for (const sig of sigs) {
      const { leaf, certs } = readSigner(parseCms(sig.hex), file, sig)
      const { ca, root } = chainOf(leaf, certs, rootPems)
      const { role, instanceId } = roleOf(leaf, ca)
      const found = revocationOf ? await revocationOf({ leaf, ca, root }) : { state: 'ok' }
      read.push({
        role, roleName: ROLES[role], instanceId, name: cnOf(leaf), caName: cnOf(ca), ca,
        revocation: found.state, revokedName: found.name, revokedAt: found.revokedAt?.toISOString() ?? null, ...validity(leaf, now),
      })
    }
    const roles = read.map((r) => r.role)
    if (roles.join() !== 'nguoi-ky,co-quan') {
      const missing = !roles.includes('nguoi-ky') ? 'chữ ký của người có thẩm quyền' : 'chữ ký của cơ quan'
      return outcome({ signatures: read.map(publicView), messages: [roles.length === 2 && roles.includes('nguoi-ky') ? 'Chữ ký cơ quan phải đứng sau chữ ký người ký' : `Thiếu ${missing}`] })
    }
    if (read[0].ca.raw.compare(read[1].ca.raw) !== 0) return outcome({ signatures: read.map(publicView), messages: ['Hai chữ ký không do cùng một CA tỉnh cấp'] })
    const messages = []
    let verdict = 'hop-le'
    for (const r of read) {
      if (r.revocation === 'revoked') { verdict = 'khong-hop-le'; messages.push(`Chứng thư của ${r.revokedName ?? r.name} đã bị thu hồi ngày ${formatDateTimeVN(r.revokedAt).slice(0, 10)}`) }
      else if (r.revocation === 'unknown' && verdict === 'hop-le') { verdict = 'canh-bao'; messages.push('Chưa kiểm được thu hồi') }
      if (r.expired && verdict === 'hop-le') {
        verdict = 'canh-bao'
        messages.push(`Chứng thư của ${r.name} đã hết hạn ngày ${formatDateTimeVN(r.notAfter).slice(0, 10)}; không có dấu thời gian nên chưa chứng minh được giấy ký lúc còn hạn`)
      }
    }
    return outcome({ verdict, signatures: read.map(publicView), messages })
  } catch (e) {
    if (e instanceof Rejected) return outcome({ messages: [e.message] })
    throw e
  }
}

const publicView = ({ ca, ...rest }) => rest
