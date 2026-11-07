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
import test from 'node:test'
import assert from 'node:assert/strict'
import { SignPdf, Signer } from '@signpdf/signpdf'
import { pdflibAddPlaceholder } from '@signpdf/placeholder-pdf-lib'
import { DEFAULT_SIGNATURE_LENGTH, SUBFILTER_ETSI_CADES_DETACHED } from '@signpdf/utils'
import { Null, ObjectIdentifier, OctetString, Set as Asn1Set, fromBER } from 'asn1js'
import { PDFDocument } from 'pdf-lib'
import { createHash, createSign } from 'node:crypto'
import { Attribute, AttributeTypeAndValue, Certificate, ContentInfo, EncapsulatedContentInfo, IssuerAndSerialNumber, SignedAndUnsignedAttributes, SignedData, SignerInfo, AlgorithmIdentifier } from 'pkijs'
import { parseCrl } from './crl.js'
import { addSignaturePlaceholder, signPdf, verifyPdf } from './pades.js'
import { issueCert, makeCrl, makeTree, signerOf } from './testPki.js'

const NOW = new Date('2026-11-07T00:00:00Z')
const ORG = 'VNeGov (mô phỏng)'

const blankDoc = async () => {
  const doc = await PDFDocument.create()
  doc.addPage([595, 842])
  return doc
}

const samplePdf = async ({ save = {} } = {}) => {
  const doc = await blankDoc()
  addSignaturePlaceholder(doc, { signerName: 'UBND Phường Sài Gòn', location: 'Phường Sài Gòn', signedAt: NOW, rect: [40, 40, 240, 100] })
  return Buffer.from(await doc.save(save))
}

const flip = (pdf, at) => {
  const copy = Buffer.from(pdf)
  copy[at] ^= 1
  return copy
}

const gapOf = (pdf) => {
  const [, b, c] = pdf.toString('latin1').match(/\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/).slice(1).map(Number)
  return { from: b + 1, to: c - 1 }
}

const gapBytes = (pdf) => {
  const { from, to } = gapOf(pdf)
  return Buffer.from(pdf.toString('latin1', from, to), 'hex')
}

const derLengthOf = (pdf) => 4 + gapBytes(pdf).readUInt16BE(2) // forge writes `30 82 hi lo`

// Writes one decoded byte of the signature, so the gap stays valid hex.
const withGapByte = (pdf, at, value) => {
  const copy = Buffer.from(pdf)
  copy.write(value.toString(16).padStart(2, '0'), gapOf(pdf).from + at * 2, 'latin1')
  return copy
}

const cmsOf = (pdf) => new SignedData({ schema: new ContentInfo({ schema: fromBER(gapBytes(pdf)).result }).content })

const rewriteCms = (pdf, change) => {
  const cms = cmsOf(pdf)
  change(cms)
  const der = Buffer.from(new ContentInfo({ contentType: '1.2.840.113549.1.7.2', content: cms.toSchema(true) }).toSchema().toBER())
  const { from, to } = gapOf(pdf)
  const copy = Buffer.from(pdf)
  copy.write(der.toString('hex').padEnd(to - from, '0'), from, 'latin1')
  return copy
}

const t = await makeTree({ now: NOW })
const ward = t.ward('hcm', '26740', 'Phường Sài Gòn')
const signed = await signPdf(await samplePdf(), signerOf(ward, t.hcm.ca), { signedAt: NOW })
const opts = { root: t.root.cert, revocationOf: async () => ({ status: 'ok' }), at: NOW }
const tampered = ['bi-sua', 'khong-hop-le', 'Tài liệu đã bị sửa sau khi ký']
const outcome = (v) => [v.integrity, v.verdict, v.messages[0]]

test('valid: intact, trusted, signer and ward read from the certificate', async () => {
  const v = await verifyPdf(signed, opts)
  assert.deepEqual([v.integrity, v.trusted, v.verdict, v.signer.name, v.signer.ward, v.label], ['nguyen-ven', true, 'hop-le', 'UBND Phường Sài Gòn', '26740', 'Gốc tin cậy mô phỏng'])
  assert.deepEqual(v.signer, { name: 'UBND Phường Sài Gòn', ward: '26740', province: 'Tỉnh TP.HCM (mô phỏng)', publisher: 'hcm', serial: ward.cert.serialNumber, notAfter: new Date(ward.cert.validTo) })
  assert.deepEqual(v.chain.map((c) => c.name), ['UBND Phường Sài Gòn', 'Tỉnh TP.HCM (mô phỏng)', 'VNeGov Gốc Quốc gia (mô phỏng)'])
  assert.deepEqual(v.chain[1].notAfter, new Date(t.hcm.ca.cert.validTo))
  assert.deepEqual([v.validity, v.revocation, v.messages], [null, { status: 'ok', revokedAt: null }, []])
})

test('the signature dictionary declares CAdES detached', () => {
  assert.match(signed.toString('latin1'), /\/SubFilter\s*\/ETSI\.CAdES\.detached/)
})

test('the CMS names its signer with the bytes of the certificate issuer', () => {
  const cms = cmsOf(signed)
  const [info] = cms.signerInfos
  assert.equal(cms.certificates.filter((c) => c.issuer.isEqual(info.sid.issuer) && c.serialNumber.isEqual(info.sid.serialNumber)).length, 1)
})

test('revocationOf gets the verified path and may fetch', async () => {
  const calls = []
  await verifyPdf(signed, { ...opts, revocationOf: async (...args) => (calls.push(args), { status: 'ok' }) })
  assert.deepEqual(calls.map(([path, options]) => [path.map((c) => c.serialNumber), options]), [[[ward.cert.serialNumber, t.hcm.ca.cert.serialNumber], { fetch: true }]])
})

test('a PDF saved without object streams signs and verifies too', async () => {
  const flat = await signPdf(await samplePdf({ save: { useObjectStreams: false } }), signerOf(ward, t.hcm.ca), { signedAt: NOW })
  assert.equal((await verifyPdf(flat, opts)).verdict, 'hop-le')
})

test('a byte flipped inside the signed range', async () => {
  const { from, to } = gapOf(signed)
  for (const at of [from - 100, to + 100]) {
    const v = await verifyPdf(flip(signed, at), opts)
    assert.deepEqual([v.integrity, v.verdict, v.messages[0]], tampered)
    assert.deepEqual([v.trusted, v.signer, v.chain], [false, null, []])
  }
})

test('a byte flipped inside the signature DER, not its zero padding', async () => {
  const last = derLengthOf(signed) - 1
  assert.deepEqual(outcome(await verifyPdf(withGapByte(signed, last, gapBytes(signed)[last] ^ 1), opts)), tampered)
})

test('a byte changed in the zero padding after the signature', async () => {
  assert.deepEqual(outcome(await verifyPdf(withGapByte(signed, derLengthOf(signed) + 10, 1), opts)), tampered)
})

test('the case of a hex digit changed in the signature', async () => {
  const { from, to } = gapOf(signed)
  const at = signed.subarray(from, to).findIndex((c) => c >= 0x61)
  const copy = Buffer.from(signed)
  copy[from + at] -= 0x20
  assert.deepEqual(outcome(await verifyPdf(copy, opts)), tampered)
})

test('no single changed byte of the signature DER stays valid', async () => {
  const bytes = gapBytes(signed)
  const accepted = []
  for (let at = 0; at < derLengthOf(signed); at++) {
    if ((await verifyPdf(withGapByte(signed, at, bytes[at] ^ 0x81), opts)).verdict === 'hop-le') accepted.push(at)
  }
  assert.deepEqual(accepted, [])
})

test('a CMS rearranged without touching what is signed', async () => {
  const rewrite = (change) => rewriteCms(signed, change)
  assert.equal((await verifyPdf(rewrite(() => {}), opts)).verdict, 'hop-le')
  assert.deepEqual(outcome(await verifyPdf(rewrite((cms) => cms.certificates.reverse()), opts)), tampered)
  assert.deepEqual(outcome(await verifyPdf(rewrite((cms) => cms.certificates.push(Certificate.fromBER(t.root.cert.raw))), opts)), tampered)
  assert.deepEqual(outcome(await verifyPdf(rewrite((cms) => { cms.signerInfos[0].version = 3 }), opts)), tampered)
})

test('a signature under another root', async () => {
  const v = await verifyPdf(await signPdf(await samplePdf(), signerOf(t.foreign.goi, t.foreign.ca), { signedAt: NOW }), opts)
  assert.deepEqual([v.trusted, v.verdict], [false, 'khong-hop-le'])
  assert.match(v.messages[0], /không thuộc gốc tin cậy \(mô phỏng\) của instance này$/)
  assert.deepEqual([v.integrity, v.signer, v.chain], ['nguyen-ven', null, []])
})

// A CMS built here, not by signPdf, as other signing software would: the digest and RSA signature
// are right, the layout is not ours (an unsigned attribute, extra certificates).
class ElsewhereSigner extends Signer {
  constructor(leaf, certs) {
    super()
    this.leaf = leaf
    this.certs = certs
  }

  async sign(signedBytes) {
    const { leaf, certs } = this
    const attributes = new SignedAndUnsignedAttributes({
      type: 0,
      attributes: [
        new Attribute({ type: '1.2.840.113549.1.9.4', values: [new OctetString({ valueHex: createHash('sha256').update(signedBytes).digest() })] }),
        new Attribute({ type: '1.2.840.113549.1.9.3', values: [new ObjectIdentifier({ value: '1.2.840.113549.1.7.1' })] }),
      ],
    })
    const asSet = Buffer.from(new Asn1Set({ value: attributes.toSchema().valueBlock.value }).toBER())
    const sha256 = () => new AlgorithmIdentifier({ algorithmId: '2.16.840.1.101.3.4.2.1', algorithmParams: new Null() })
    const cert = Certificate.fromBER(leaf.cert.raw)
    const cms = new SignedData({
      version: 1,
      digestAlgorithms: [sha256()],
      encapContentInfo: new EncapsulatedContentInfo({ eContentType: '1.2.840.113549.1.7.1' }),
      certificates: certs.map((c) => Certificate.fromBER(c.raw)),
      signerInfos: [new SignerInfo({
        version: 1,
        sid: new IssuerAndSerialNumber({ issuer: cert.issuer, serialNumber: cert.serialNumber }),
        digestAlgorithm: sha256(),
        signedAttrs: attributes,
        unsignedAttrs: new SignedAndUnsignedAttributes({ type: 1, attributes: [new Attribute({ type: '1.2.840.113549.1.9.16.2.14', values: [new OctetString({ valueHex: Buffer.from('x') })] })] }),
        signatureAlgorithm: new AlgorithmIdentifier({ algorithmId: '1.2.840.113549.1.1.1', algorithmParams: new Null() }),
        signature: new OctetString({ valueHex: createSign('sha256').update(asSet).sign(leaf.key) }),
      })],
    })
    return Buffer.from(new ContentInfo({ contentType: '1.2.840.113549.1.7.2', content: cms.toSchema(true) }).toSchema().toBER())
  }
}

const signedElsewhere = async (leaf, certs) => new SignPdf().sign(await samplePdf(), new ElsewhereSigner(leaf, certs), NOW)

test('a CMS from other software under another root is foreign, not tampered', async () => {
  const { foreign } = t
  for (const certs of [[foreign.goi.cert, foreign.ca.cert], [foreign.ca.cert, foreign.goi.cert, foreign.root.cert], [foreign.goi.cert], [foreign.goi.cert, foreign.ca.cert, foreign.ca.cert, foreign.root.cert]]) {
    const v = await verifyPdf(await signedElsewhere(foreign.goi, certs), opts)
    assert.deepEqual([v.integrity, v.trusted, v.verdict], ['nguyen-ven', false, 'khong-hop-le'], `${certs.length} certificates`)
    assert.match(v.messages[0], /không thuộc gốc tin cậy \(mô phỏng\) của instance này$/)
  }
})

test('more than eight embedded certificates are refused before any is read', async () => {
  const { foreign } = t
  // A roomy placeholder, so that nine certificates still fit the signature.
  const roomy = async () => {
    const doc = await blankDoc()
    pdflibAddPlaceholder({ pdfDoc: doc, reason: 'x', contactInfo: '', name: 'x', location: 'x', signingTime: NOW, subFilter: SUBFILTER_ETSI_CADES_DETACHED, widgetRect: [40, 40, 240, 100], signatureLength: 3 * DEFAULT_SIGNATURE_LENGTH })
    return Buffer.from(await doc.save())
  }
  const chain = (n) => [foreign.goi.cert, foreign.ca.cert, ...Array(n - 2).fill(foreign.root.cert)]
  const signedWith = async (n) => new SignPdf().sign(await roomy(), new ElsewhereSigner(foreign.goi, chain(n)), NOW)
  assert.equal((await verifyPdf(await signedWith(8), opts)).integrity, 'nguyen-ven')
  assert.deepEqual(outcome(await verifyPdf(await signedWith(9), opts)), tampered)
})

test('a CMS from other software under our root stays tampered', async () => {
  assert.deepEqual(outcome(await verifyPdf(await signedElsewhere(ward, [t.hcm.ca.cert, ward.cert]), opts)), tampered)
})

test('an expired certificate is a warning, with its date', async () => {
  const v = await verifyPdf(signed, { ...opts, at: new Date(Date.parse(ward.cert.validTo) + 86400e3) })
  assert.equal(v.verdict, 'canh-bao')
  assert.match(v.messages[0], /^Chứng thư hết hạn lúc \d{2}\/\d{2}\/\d{4}$/)
  assert.deepEqual(v.validity, { reason: 'het-han', at: new Date(ward.cert.validTo) })
})

test('a certificate not valid yet is a warning, with its name', async () => {
  const v = await verifyPdf(signed, { ...opts, at: new Date(Date.parse(ward.cert.validFrom) - 86400e3) })
  assert.deepEqual([v.verdict, v.messages], ['canh-bao', ['Chứng thư của UBND Phường Sài Gòn chưa có hiệu lực']])
  assert.deepEqual(v.validity, { reason: 'chua-hieu-luc', at: new Date(ward.cert.validFrom) })
})

test('a revoked certificate read from a real CRL', async () => {
  const crl = parseCrl(makeCrl({ issuer: t.hcm.ca, revoked: [{ serial: ward.cert.serialNumber, at: NOW }], thisUpdate: NOW, nextUpdate: new Date(Date.parse(NOW) + 7 * 86400e3) }), t.hcm.ca.cert)
  const v = await verifyPdf(signed, { ...opts, revocationOf: async () => ({ status: crl.revoked.has(ward.cert.serialNumber) ? 'thu-hoi' : 'ok', revokedAt: NOW }) })
  assert.equal(v.verdict, 'khong-hop-le')
  assert.match(v.messages[0], /^Chứng thư đã bị thu hồi lúc /)
  assert.equal(v.messages[0], 'Chứng thư đã bị thu hồi lúc 07/11/2026 07:00')
  assert.deepEqual([v.trusted, v.revocation], [true, { status: 'thu-hoi', revokedAt: NOW }])
})

test('revoked outranks expired, and the worst message comes first', async () => {
  const late = new Date(Date.parse(ward.cert.validTo) + 86400e3)
  const v = await verifyPdf(signed, { ...opts, at: late, revocationOf: async () => ({ status: 'thu-hoi', revokedAt: NOW }) })
  assert.equal(v.verdict, 'khong-hop-le')
  assert.match(v.messages[0], /^Chứng thư đã bị thu hồi lúc /)
  assert.match(v.messages[1], /^Chứng thư hết hạn lúc /)
})

test('unchecked revocation is never green', async () => {
  const v = await verifyPdf(signed, { ...opts, revocationOf: async () => ({ status: 'chua-kiem' }) })
  assert.deepEqual(v.messages, ['Chưa kiểm được thu hồi'])
  assert.deepEqual([v.verdict, v.trusted, v.revocation], ['canh-bao', true, { status: 'chua-kiem', revokedAt: null }])
})

test('bytes appended after signing, as an incremental update would', async () => {
  assert.deepEqual(outcome(await verifyPdf(Buffer.concat([signed, Buffer.from('\n')]), opts)), tampered)
})

test('a second signature dictionary appended after the first', async () => {
  const second = Buffer.from(`\n9 0 obj\n<< /Type /Sig /ByteRange [0 10 20 ${signed.length}] >>\nendobj\n`)
  assert.deepEqual(outcome(await verifyPdf(Buffer.concat([signed, second]), opts)), tampered)
})

test('a malformed ByteRange', async () => {
  const text = signed.toString('latin1')
  assert.deepEqual(outcome(await verifyPdf(Buffer.from(text.replace(/\/ByteRange \[0 /, '/ByteRange [1 '), 'latin1'), opts)), tampered)
  assert.deepEqual(outcome(await verifyPdf(await samplePdf(), opts)), tampered)
})

test('a PDF without a signature', async () => {
  const v = await verifyPdf(Buffer.from(await (await blankDoc()).save()), opts)
  assert.deepEqual([v.integrity, v.trusted, v.signer, v.verdict, v.messages, v.label], ['khong-co-chu-ky', false, null, 'khong-hop-le', ['Tệp không có chữ ký số'], 'Gốc tin cậy mô phỏng'])
})

test('a package certificate cannot sign a document', async () => {
  const v = await verifyPdf(await signPdf(await samplePdf(), signerOf(t.hcm.goi, t.hcm.ca), { signedAt: NOW }), opts)
  assert.deepEqual([v.trusted, v.verdict, v.messages], [false, 'khong-hop-le', ['Chứng thư của Sở TP.HCM không dùng để ký giấy']])
})

test('an altered envelope under our root is tampered even when the role is refused', async () => {
  const package_ = await signPdf(await samplePdf(), signerOf(t.hcm.goi, t.hcm.ca), { signedAt: NOW })
  const refused = await verifyPdf(package_, opts)
  assert.deepEqual([refused.integrity, refused.messages], ['nguyen-ven', ['Chứng thư của Sở TP.HCM không dùng để ký giấy']])
  assert.deepEqual(outcome(await verifyPdf(rewriteCms(package_, (cms) => { cms.signerInfos[0].version = 3 }), opts)), tampered)
  assert.deepEqual(outcome(await verifyPdf(rewriteCms(package_, (cms) => cms.certificates.reverse()), opts)), tampered)
})

test('an altered envelope under our root is tampered when the publisher is wrong', async () => {
  const wrongCa = { ...t.dongNai.ca }
  const mismatched = issueCert({ issuer: t.dongNai.ca, subject: { cn: 'UBND Phường Sài Gòn', o: ORG, ou: ['nha-phat-hanh:hcm', 'vai-tro:giay'], serialNumber: 'phuong:26740' } })
  const pdf = await signPdf(await samplePdf(), signerOf(mismatched, wrongCa), { signedAt: NOW })
  assert.match((await verifyPdf(pdf, opts)).messages[0], /^Chứng thư của .* không do nhà phát hành/)
  assert.deepEqual(outcome(await verifyPdf(rewriteCms(pdf, (cms) => { cms.signerInfos[0].version = 3 }), opts)), tampered)
})

test('revocationOf is not called when the chain does not reach the root', async () => {
  let calls = 0
  const foreign = await signPdf(await samplePdf(), signerOf(t.foreign.goi, t.foreign.ca), { signedAt: NOW })
  await verifyPdf(foreign, { ...opts, revocationOf: async () => (calls++, { status: 'ok' }) })
  assert.equal(calls, 0)
})

test('the signature of a two-certificate chain fits the default placeholder', async () => {
  const subject = (cn, ou) => ({ cn, o: ORG, ou })
  const notBefore = new Date(Date.parse(NOW) - 86400e3)
  const notAfter = new Date(Date.parse(NOW) + 365 * 86400e3)
  const root = issueCert({ bits: 4096, subject: subject('VNeGov Gốc Quốc gia (mô phỏng)'), ca: true, notBefore, notAfter })
  const ca = issueCert({ bits: 4096, issuer: root, subject: subject('Tỉnh TP.HCM (mô phỏng)', 'nha-phat-hanh:hcm'), ca: true, crlUrl: 'http://app-dong-nai:8000/pki/root/crl' })
  const leaf = issueCert({
    issuer: ca,
    subject: { ...subject('UBND Phường Sài Gòn', ['nha-phat-hanh:hcm', 'vai-tro:giay']), serialNumber: 'phuong:26740' },
    crlUrl: 'http://app-dong-nai:8000/pki/dong-nai/crl',
  })
  // OpenBao may hand back the root too; it costs bytes and the verifier does not need it.
  const pdf = await signPdf(await samplePdf(), { ...signerOf(leaf, ca), path: [leaf.cert, ca.cert, root.cert] }, { signedAt: NOW })
  assert.equal(cmsOf(pdf).certificates.length, 2)
  assert.ok(derLengthOf(pdf) * 2 <= DEFAULT_SIGNATURE_LENGTH, `${derLengthOf(pdf)} DER bytes`)
  assert.equal((await verifyPdf(pdf, { ...opts, root: root.cert })).verdict, 'hop-le')
})
