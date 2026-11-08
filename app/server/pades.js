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
import * as asn1js from 'asn1js'
import { Attribute, Certificate, ContentInfo, EncapsulatedContentInfo, IssuerAndSerialNumber, SignedAndUnsignedAttributes, SignedData, SignerInfo, AlgorithmIdentifier } from 'pkijs'
import { PDFContext, PDFHexString, PDFName, PDFString } from 'pdf-lib'

// Two PAdES-B-B signatures (Nghị định 30/2020/NĐ-CP, Điều 5): the person with authority signs first, then the agency,
// each in its own incremental update so the first signature stays valid. The private keys stay in OpenBao transit:
// this module only builds the CMS and asks a signer ({ chainPem, sign(bytes) -> base64 DER }) to sign its attributes.

// A CMS with a three-certificate chain is about 3 KB; the gap is fixed so the file can be signed without moving a byte.
export const SIGNATURE_BYTES = 8192
const UNSET = 9999999999
const RANGE_PLACEHOLDER = `/ByteRange [ 0 ${UNSET} ${UNSET} ${UNSET} ]` // as pdf-lib writes the array
export const FIELD_PERSON = 'nguoi-ky'
export const FIELD_AGENCY = 'co-quan'

const OID = {
  data: '1.2.840.113549.1.7.1',
  signedData: '1.2.840.113549.1.7.2',
  contentType: '1.2.840.113549.1.9.3',
  messageDigest: '1.2.840.113549.1.9.4',
  signingCertificateV2: '1.2.840.113549.1.9.16.2.47',
  sha256: '2.16.840.1.101.3.4.2.1',
  ecdsaSha256: '1.2.840.10045.4.3.2',
}

const sha256 = (...parts) => parts.reduce((h, p) => h.update(p), createHash('sha256')).digest()
const ab = (buf) => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
const der = (pem) => Buffer.from(pem.replace(/-----[^-]+-----|\s/g, ''), 'base64')
export const splitPems = (text) => String(text ?? '').match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g) ?? []

function signatureDict(context, { name, signedAt }) {
  return context.obj({
    Type: 'Sig',
    Filter: 'Adobe.PPKLite',
    SubFilter: 'ETSI.CAdES.detached',
    ByteRange: [0, UNSET, UNSET, UNSET],
    Contents: PDFHexString.of('0'.repeat(SIGNATURE_BYTES * 2)),
    Name: PDFHexString.fromText(name),
    M: PDFString.fromDate(signedAt),
  })
}

// Both signature fields go into the file before the first signature, so an empty field is all the second update has to fill.
export function addSignatureFields(pdf, page, { person, agency, signedAt }) {
  const { context } = pdf
  const widget = (name, rect, value) => context.register(context.obj({
    Type: 'Annot', Subtype: 'Widget', FT: 'Sig', T: PDFString.of(name), Rect: rect, F: 132, P: page.ref,
    ...(value ? { V: value } : {}),
  }))
  const first = widget(FIELD_PERSON, person.rect, context.register(signatureDict(context, { name: person.name, signedAt })))
  const second = widget(FIELD_AGENCY, agency.rect)
  page.node.set(PDFName.of('Annots'), context.obj([first, second]))
  pdf.catalog.set(PDFName.of('AcroForm'), context.obj({ Fields: [first, second], SigFlags: 3 }))
}

const set = (items) => new asn1js.Set({ value: items })
const attribute = (type, value) => new Attribute({ type, values: [value] })

// signing-certificate-v2 binds the signature to one certificate: SEQUENCE { SEQUENCE { SEQUENCE { certHash } } } (SHA-256 is the default algorithm).
const signingCertificateV2 = (certDer) => new asn1js.Sequence({
  value: [new asn1js.Sequence({ value: [new asn1js.Sequence({ value: [new asn1js.OctetString({ valueHex: ab(sha256(certDer)) })] })] })],
})

// DER wants a SET OF in ascending byte order; the signature covers exactly these bytes.
function signedAttributes(digest, leafDer) {
  const attrs = [
    attribute(OID.contentType, new asn1js.ObjectIdentifier({ value: OID.data })),
    attribute(OID.messageDigest, new asn1js.OctetString({ valueHex: ab(digest) })),
    attribute(OID.signingCertificateV2, signingCertificateV2(leafDer)),
  ]
  return attrs
    .map((a) => ({ a, bytes: Buffer.from(a.toSchema().toBER(false)) }))
    .sort((x, y) => Buffer.compare(x.bytes, y.bytes))
    .map((x) => x.a)
}

export async function buildCms({ digest, signer }) {
  const certs = splitPems(signer.chainPem).map((pem) => Certificate.fromBER(ab(der(pem))))
  const attrs = signedAttributes(digest, der(splitPems(signer.chainPem)[0]))
  const toSign = Buffer.from(set(attrs.map((a) => a.toSchema())).toBER(false))
  const signature = Buffer.from(await signer.sign(toSign), 'base64')
  const info = new SignerInfo({
    version: 1,
    sid: new IssuerAndSerialNumber({ issuer: certs[0].issuer, serialNumber: certs[0].serialNumber }),
    digestAlgorithm: new AlgorithmIdentifier({ algorithmId: OID.sha256 }),
    signedAttrs: new SignedAndUnsignedAttributes({ type: 0, attributes: attrs }),
    signatureAlgorithm: new AlgorithmIdentifier({ algorithmId: OID.ecdsaSha256 }),
    signature: new asn1js.OctetString({ valueHex: ab(signature) }),
  })
  const signed = new SignedData({
    version: 1,
    digestAlgorithms: [new AlgorithmIdentifier({ algorithmId: OID.sha256 })],
    encapContentInfo: new EncapsulatedContentInfo({ eContentType: OID.data }),
    certificates: certs,
    signerInfos: [info],
  })
  return Buffer.from(new ContentInfo({ contentType: OID.signedData, content: signed.toSchema(true) }).toSchema().toBER(false))
}

// Fills the first unsigned signature: the gap is the only part of the file no hash covers.
async function fill(file, signer) {
  const rangeAt = file.indexOf(RANGE_PLACEHOLDER)
  if (rangeAt < 0) throw new Error('Không còn trường chữ ký trống')
  const gapStart = file.indexOf('/Contents <', rangeAt) + '/Contents '.length
  const gapEnd = gapStart + 1 + SIGNATURE_BYTES * 2 + 1
  const range = `/ByteRange [ 0 ${gapStart} ${gapEnd} ${file.length - gapEnd} ]`.padEnd(RANGE_PLACEHOLDER.length)
  file.write(range, rangeAt, 'latin1')
  const cms = await buildCms({ digest: sha256(file.subarray(0, gapStart), file.subarray(gapEnd)), signer })
  const hex = cms.toString('hex')
  if (hex.length > SIGNATURE_BYTES * 2) throw new Error('Chữ ký vượt chỗ dành sẵn')
  file.write(hex.padEnd(SIGNATURE_BYTES * 2, '0'), gapStart + 1, 'latin1')
  return file
}

const objectOf = (text, field) => {
  for (const m of text.matchAll(/(\d+) 0 obj\n<<\n([\s\S]*?)>>\nendobj/g)) {
    if (m[2].includes(`/T (${field})`)) return { number: Number(m[1]), body: m[2] }
  }
  throw new Error(`Không thấy trường ${field}`)
}

// The incremental update that attaches the second signature: a new signature dictionary, the empty field
// rewritten with /V, and an xref section chained to the previous one.
function attachSecond(file, { name, signedAt }) {
  const text = file.toString('latin1')
  const previous = Number(text.match(/startxref\s+(\d+)\s+%%EOF\s*$/)[1])
  const trailer = text.slice(text.lastIndexOf('trailer'))
  const size = Number(trailer.match(/\/Size (\d+)/)[1])
  const root = trailer.match(/\/Root (\d+) 0 R/)[1]
  const info = trailer.match(/\/Info (\d+) 0 R/)?.[1]
  const field = objectOf(text, FIELD_AGENCY)
  const dict = signatureDict(PDFContext.create(), { name, signedAt })
  const objects = [
    { number: field.number, body: `${field.number} 0 obj\n<<\n/V ${size} 0 R\n${field.body}>>\nendobj\n` },
    { number: size, body: `${size} 0 obj\n${dict.toString()}\nendobj\n` },
  ]
  let at = file.length + 1
  const entries = objects.map((o) => { const entry = { ...o, at }; at += Buffer.byteLength(o.body, 'latin1'); return entry })
  const xref = 'xref\n' + entries.map((e) => `${e.number} 1\n${String(e.at).padStart(10, '0')} 00000 n \n`).join('')
  const tail = `trailer\n<<\n/Size ${size + 1}\n/Root ${root} 0 R\n${info ? `/Info ${info} 0 R\n` : ''}/Prev ${previous}\n>>\nstartxref\n${at}\n%%EOF\n`
  return Buffer.concat([file, Buffer.from('\n'), Buffer.from(entries.map((e) => e.body).join('') + xref + tail, 'latin1')])
}

// pdf must come from renderConfirmation with the two fields added; the names are the ones shown beside each signature.
export async function signPdf(pdf, { person, agency, agencyName, signedAt }) {
  const first = await fill(Buffer.from(pdf), person)
  return fill(attachSecond(first, { name: agencyName, signedAt }), agency)
}
