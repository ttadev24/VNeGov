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
import { X509Certificate, createHash, randomBytes, verify } from 'node:crypto'
import { pdflibAddPlaceholder } from '@signpdf/placeholder-pdf-lib'
import { P12Signer } from '@signpdf/signer-p12'
import { SignPdf } from '@signpdf/signpdf'
import { SUBFILTER_ETSI_CADES_DETACHED } from '@signpdf/utils'
import { Null, fromBER } from 'asn1js'
import forge from 'node-forge'
import { AlgorithmIdentifier, ContentInfo, EncapsulatedContentInfo, IssuerAndSerialNumber, SignedData, SignerInfo, id_ContentType_Data, id_ContentType_SignedData, id_sha256 } from 'pkijs'
import { formatDate } from './documents.js'
import { SIMULATED_LABEL, TrustError, subjectOf, verifyChain } from './trust.js'

const BYTE_RANGE = /\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/
const MESSAGE_DIGEST = '1.2.840.113549.1.9.4'
const RSA_ENCRYPTION = '1.2.840.113549.1.1.1'
const TAMPERED = 'Tài liệu đã bị sửa sau khi ký'

export function addSignaturePlaceholder(pdfDoc, { signerName, location, signedAt, rect }) {
  pdflibAddPlaceholder({
    pdfDoc,
    reason: 'Ký giấy kết quả',
    contactInfo: '',
    name: signerName,
    location,
    signingTime: signedAt,
    subFilter: SUBFILTER_ETSI_CADES_DETACHED,
    widgetRect: rect,
  })
}

const readContentInfo = (der) => new ContentInfo({ schema: fromBER(der).result })

// forge encodes the issuer a second time from attributes that already hold UTF-8, so a CA
// with a Vietnamese name stops matching its certificate and no verifier can find the signer.
// The field is outside the signed attributes, so it can be put right after signing.
class CadesSigner extends P12Signer {
  async sign(pdf, signingTime) {
    const cms = new SignedData({ schema: readContentInfo(await super.sign(pdf, signingTime)).content })
    const [info] = cms.signerInfos
    info.sid.issuer = cms.certificates.find((cert) => cert.serialNumber.isEqual(info.sid.serialNumber)).issuer
    return Buffer.from(new ContentInfo({ contentType: id_ContentType_SignedData, content: cms.toSchema(true) }).toSchema().toBER())
  }
}

export async function signPdf(pdf, signer, { signedAt }) {
  const key = forge.pki.privateKeyFromPem(signer.key.export({ type: 'pkcs8', format: 'pem' }))
  // P12Signer only reads encrypted key bags. The file never leaves this function.
  const passphrase = randomBytes(24).toString('base64')
  // The root is left out: the verifier has its own, and the placeholder holds only 4096 bytes.
  const p12 = forge.pkcs12.toPkcs12Asn1(key, signer.path.slice(0, 2).map(String), passphrase, { algorithm: '3des' })
  return new SignPdf().sign(pdf, new CadesSigner(Buffer.from(forge.asn1.toDer(p12).getBytes(), 'binary'), { passphrase }), signedAt)
}

const result = (fields) => ({
  trusted: false,
  signer: null,
  chain: [],
  validity: null,
  revocation: { status: 'chua-kiem', revokedAt: null },
  verdict: 'khong-hop-le',
  label: SIMULATED_LABEL,
  ...fields,
})

const unsigned = () => result({ integrity: 'khong-co-chu-ky', messages: ['Tệp không có chữ ký số'] })
export const tampered = () => result({ integrity: 'bi-sua', messages: [TAMPERED] })

// The two answers below belong to a route that knows the ledger; verifyPdf itself never gives them.
export const issuedBeforeSigning = () => result({ integrity: 'khong-co-chu-ky', verdict: 'canh-bao', messages: ['Giấy cấp trước khi có chữ ký số'] })
export const notChecked = () => result({ integrity: null, verdict: 'canh-bao', messages: ['Chưa kiểm được chữ ký số'] })

// A real chain has three or four; the limit keeps an upload from making the server parse thousands.
const MAX_CERTIFICATES = 8

const algorithm = (algorithmId) => new AlgorithmIdentifier({ algorithmId, algorithmParams: new Null() })

// Signatures cover only the signed attributes and the certificates, so everything else in the
// CMS could change unnoticed. It is rebuilt here as signPdf writes it, and must match byte for byte.
// It runs for every chain that reaches our root, even one refused for its role or publisher.
// shortcut: a chain off our root is called foreign only when the CMS is RSA with SHA-256 and signed
// attributes, in lowercase hex; anything else reads as tampered. A CMS from other signing software
// under our root reads as tampered too. Upgrade when such files have to verify here.
function isOwnCms({ der, info, certificates }) {
  const [leaf] = certificates
  if (certificates.length !== 2) return false
  const expected = new ContentInfo({
    contentType: id_ContentType_SignedData,
    content: new SignedData({
      version: 1,
      digestAlgorithms: [algorithm(id_sha256)],
      encapContentInfo: new EncapsulatedContentInfo({ eContentType: id_ContentType_Data }),
      certificates,
      signerInfos: [new SignerInfo({
        version: 1,
        sid: new IssuerAndSerialNumber({ issuer: leaf.issuer, serialNumber: leaf.serialNumber }),
        digestAlgorithm: algorithm(id_sha256),
        signedAttrs: info.signedAttrs,
        signatureAlgorithm: algorithm(RSA_ENCRYPTION),
        signature: info.signature,
      })],
    }).toSchema(true),
  })
  return Buffer.from(expected.toSchema().toBER()).equals(der)
}

// The gap is the one part of the file no hash covers, so its padding and the case of its hex
// digits are held to what signPdf writes too.
function readSignature(gap) {
  if (!/^(?:[0-9a-f]{2})+$/.test(gap)) return null
  const bytes = Buffer.from(gap, 'hex')
  try {
    const { offset, result } = fromBER(bytes)
    if (offset === -1 || bytes.subarray(offset).some(Boolean)) return null
    const content = new ContentInfo({ schema: result })
    if (content.contentType !== id_ContentType_SignedData) return null
    // Counted in the raw ASN.1: pkijs decodes every certificate in the SignedData constructor, at about 0.4 ms each.
    const certificateSet = content.content.valueBlock.value.find((part) => part.idBlock.tagClass === 3 && part.idBlock.tagNumber === 0)
    if (certificateSet && certificateSet.valueBlock.value.length > MAX_CERTIFICATES) return null
    const cms = new SignedData({ schema: content.content })
    if (cms.signerInfos.length !== 1 || !cms.certificates) return null
    const [info] = cms.signerInfos
    const leaf = cms.certificates.find((cert) => cert.issuer.isEqual(info.sid.issuer) && cert.serialNumber.isEqual(info.sid.serialNumber))
    if (!leaf) return null
    const certificates = [leaf, ...cms.certificates.filter((cert) => cert !== leaf)]
    const path = certificates.map((cert) => new X509Certificate(Buffer.from(cert.toSchema().toBER())))
    // publicKey decodes on first read: read it here, or a damaged key throws later, past this guard.
    path.forEach((cert) => cert.publicKey)
    return { info, path, certificates, der: bytes.subarray(0, offset) }
  } catch (err) {
    // The bytes come from whoever uploaded the file; not parsing is the answer, not a fault.
    return null
  }
}

function signatureHolds(info, leaf, signed) {
  if (!info.signedAttrs || leaf.publicKey.asymmetricKeyType !== 'rsa') return false
  const digests = info.signedAttrs.attributes.filter((attribute) => attribute.type === MESSAGE_DIGEST)
  if (digests.length !== 1) return false
  if (!Buffer.from(digests[0].values[0]?.valueBlock.valueHexView ?? []).equals(createHash('sha256').update(signed).digest())) return false
  // RFC 5652 5.4: the signature covers the attributes as a SET, not as the [0] on the wire.
  const attributes = Buffer.from(info.signedAttrs.encodedValue)
  attributes[0] = 0x31
  return verify('sha256', attributes, leaf.publicKey, Buffer.from(info.signature.valueBlock.valueHexView))
}

const summary = (cert) => ({ name: subjectOf(cert).cn, notAfter: new Date(cert.validTo) })

const dateTime = (value) => `${formatDate(value)} ${value.toLocaleTimeString('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}`

function validityOf(found) {
  if (!found) return { validity: null, message: [] }
  const { cert, reason } = found
  return reason === 'het-han'
    ? { validity: { reason, at: new Date(cert.validTo) }, message: [`Chứng thư hết hạn lúc ${formatDate(new Date(cert.validTo))}`] }
    : { validity: { reason, at: new Date(cert.validFrom) }, message: [`Chứng thư của ${subjectOf(cert).cn} chưa có hiệu lực`] }
}

function worstOf({ validity, revoked, unchecked }) {
  if (revoked) return 'khong-hop-le'
  return validity || unchecked ? 'canh-bao' : 'hop-le'
}

export async function verifyPdf(pdf, { root, revocationOf, at = new Date() }) {
  const text = pdf.toString('latin1')
  const ranges = text.split('/ByteRange').length - 1
  if (ranges === 0) return unsigned()
  if (ranges > 1) return tampered()
  const match = text.match(BYTE_RANGE)
  if (!match) return tampered()
  const [a, b, c, d] = match.slice(1).map(Number)
  // Anything outside [0, b) and [c, end) would be unsigned, an incremental update included.
  if (a !== 0 || b <= 0 || c <= b + 1 || c + d !== pdf.length || text[b] !== '<' || text[c - 1] !== '>') return tampered()
  const signature = readSignature(text.slice(b + 1, c - 1))
  if (!signature || !signatureHolds(signature.info, signature.path[0], Buffer.concat([pdf.subarray(0, b), pdf.subarray(c)]))) return tampered()

  let chain
  try {
    chain = verifyChain(signature.path, root, { role: 'giay', at })
  } catch (err) {
    if (!(err instanceof TrustError)) throw err
    if (err.code !== 'ngoai-goc' && !isOwnCms(signature)) return tampered()
    return result({ integrity: 'nguyen-ven', messages: [err.message] })
  }
  if (!isOwnCms(signature)) return tampered()

  const { status, revokedAt = null } = await revocationOf(chain.path, { fetch: true })
  const { validity, message } = validityOf(chain.validity)
  const revoked = status === 'thu-hoi'
  const unchecked = !revoked && status !== 'ok'
  return result({
    integrity: 'nguyen-ven',
    trusted: true,
    signer: {
      name: chain.subject.cn,
      ward: chain.subject.ward,
      province: subjectOf(chain.ca).cn,
      publisher: chain.publisher,
      serial: chain.signer.serialNumber,
      notAfter: new Date(chain.signer.validTo),
    },
    chain: [chain.signer, chain.ca, root].map(summary),
    validity,
    revocation: { status, revokedAt },
    verdict: worstOf({ validity, revoked, unchecked }),
    messages: [
      // A source may know a certificate is revoked without knowing when: no date is better than the epoch.
      ...(revoked ? [revokedAt ? `Chứng thư đã bị thu hồi lúc ${dateTime(new Date(revokedAt))}` : 'Chứng thư đã bị thu hồi'] : []),
      ...message,
      ...(unchecked ? ['Chưa kiểm được thu hồi'] : []),
    ],
  })
}
