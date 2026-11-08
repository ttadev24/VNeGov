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

import { X509Certificate, createPrivateKey, createPublicKey, generateKeyPairSync, sign as nodeSign, webcrypto } from 'node:crypto'
import * as asn1js from 'asn1js'
import { PDFDocument } from 'pdf-lib'
import { AttributeTypeAndValue, BasicConstraints, Certificate, CertificateRevocationList, CRLDistributionPoints, DistributionPoint, Extension, GeneralName, GeneralNames, RevokedCertificate, Time } from 'pkijs'
import { addSignatureFields, signPdf } from './pades.js'

// Test-only certificate tree: ECDSA P-256 certificates built with pkijs, so a test can ask for
// any signer (person, ward, province) without a stored CA key. Never used outside tests.

const toPem = (der) => `-----BEGIN CERTIFICATE-----\n${Buffer.from(der).toString('base64').match(/.{1,64}/g).join('\n')}\n-----END CERTIFICATE-----\n`
const name = (target, cn) => target.typesAndValues.push(new AttributeTypeAndValue({ type: '2.5.4.3', value: new asn1js.Utf8String({ value: cn }) }))
const bits = (byte, unused) => new asn1js.BitString({ valueHex: new Uint8Array([byte]).buffer, unusedBits: unused })
const ext = (extnID, critical, value) => new Extension({ extnID, critical, extnValue: (value.toSchema?.() ?? value).toBER(false) })

let serial = 1

async function issue({ cn, uri, isCa, issuer, cdp, notBefore = new Date(Date.now() - 86400e3), notAfter = new Date(Date.now() + 365 * 86400e3) }) {
  const pair = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
  const cert = new Certificate()
  cert.version = 2
  cert.serialNumber = new asn1js.Integer({ value: serial++ })
  name(cert.subject, cn)
  name(cert.issuer, issuer ? issuer.cn : cn)
  cert.notBefore.value = notBefore
  cert.notAfter.value = notAfter
  cert.extensions = [
    ext('2.5.29.19', true, new BasicConstraints({ cA: isCa })),
    ext('2.5.29.15', true, isCa ? bits(0x06, 1) : bits(0x80, 7)),
  ]
  if (uri) {
    const san = new GeneralNames({ names: [new GeneralName({ type: 6, value: uri })] })
    cert.extensions.push(ext('2.5.29.17', false, san))
  }
  if (cdp) {
    const points = new CRLDistributionPoints({ distributionPoints: [new DistributionPoint({ distributionPoint: [new GeneralName({ type: 6, value: cdp })] })] })
    cert.extensions.push(ext('2.5.29.31', false, points))
  }
  await cert.subjectPublicKeyInfo.importKey(pair.publicKey)
  await cert.sign(issuer ? issuer.cryptoKey : pair.privateKey, 'SHA-256')
  const privateKey = createPrivateKey({ key: Buffer.from(await webcrypto.subtle.exportKey('pkcs8', pair.privateKey)), format: 'der', type: 'pkcs8' })
  return { cn, cert, pem: toPem(cert.toSchema(true).toBER(false)), cryptoKey: pair.privateKey, privateKey }
}

// The shape of pki.js createSigner: the key never leaves the signer, only sign(bytes) is offered.
const signerOf = (leaf, chain) => ({
  chainPem: [leaf.pem, ...chain.map((c) => c.pem)].join(''),
  cn: leaf.cn,
  notAfter: new Date(Date.now() + 365 * 86400e3).toISOString(),
  sign: async (bytes) => nodeSign('sha256', bytes, { key: leaf.privateKey, dsaEncoding: 'der' }).toString('base64'),
})

export const CA_CRL_URL = 'http://ca.test/tinh.crl'
export const ROOT_CRL_URL = 'http://root.test/goc.crl'

// A signed CRL (DER) from `issuer` listing the serials of the given certificates (PEM).
async function crlFrom(issuer, revoked, { thisUpdate = new Date(Date.now() - 3600e3), nextUpdate = new Date(Date.now() + 72 * 3600e3), revokedAt = new Date() } = {}) {
  const crl = new CertificateRevocationList({
    version: 1,
    issuer: issuer.cert.subject,
    thisUpdate: new Time({ type: 0, value: thisUpdate }),
    nextUpdate: new Time({ type: 0, value: nextUpdate }),
    revokedCertificates: revoked.map((pem) => new RevokedCertificate({
      userCertificate: new asn1js.Integer({ value: Number.parseInt(new X509Certificate(pem).serialNumber, 16) }),
      revocationDate: new Time({ type: 0, value: revokedAt }),
    })),
  })
  await crl.sign(issuer.cryptoKey, 'SHA-256')
  return Buffer.from(crl.toSchema(true).toBER(false))
}

export async function testTree(instanceId = 'hcm') {
  const root = await issue({ cn: 'Gốc VNeGov (mô phỏng)', isCa: true })
  const ca = await issue({ cn: `CA ${instanceId} (mô phỏng)`, uri: `urn:vnegov:tinh:${instanceId}`, isCa: true, issuer: root, cdp: ROOT_CRL_URL })
  const leaf = async (cn, uri, options = {}) => signerOf(await issue({ cn, uri, isCa: false, issuer: options.issuer ?? ca, cdp: CA_CRL_URL, ...options }), [options.issuer ?? ca])
  return {
    rootPem: root.pem,
    caPem: ca.pem,
    caCrl: (revoked, options) => crlFrom(ca, revoked, options),
    rootCrl: (revoked, options) => crlFrom(root, revoked, options),
    caCrl: (revoked, options) => crlFrom(ca, revoked, options),
    rootCrl: (revoked, options) => crlFrom(root, revoked, options),
    person: (username = 'lanh-dao', cn = 'Nguyễn Văn A') => leaf(cn, `urn:vnegov:nguoi-ky:${instanceId}:${username}`),
    agency: (ward = '26734', cn = 'UBND phường Sài Gòn') => leaf(cn, `urn:vnegov:co-quan:${instanceId}:${ward}`),
    leaf,
    // A second province under the same root, to check that one CA cannot sign for another.
    province: async (id) => {
      const other = await issue({ cn: `CA ${id} (mô phỏng)`, uri: `urn:vnegov:tinh:${id}`, isCa: true, issuer: root })
      return {
        caPem: other.pem,
        person: async (username, cn) => signerOf(await issue({ cn, uri: `urn:vnegov:nguoi-ky:${id}:${username}`, isCa: false, issuer: other }), [other]),
        agency: async (ward, cn) => signerOf(await issue({ cn, uri: `urn:vnegov:co-quan:${id}:${ward}`, isCa: false, issuer: other }), [other]),
      }
    },
  }
}

export const SAMPLE_AGENCY = 'UBND phường Sài Gòn'
export const SAMPLE_SIGNED_AT = new Date('2026-11-08T01:00:00Z')

// A one-page PDF with the two empty signature fields, as renderConfirmation leaves it.
export async function unsignedSample() {
  const pdf = await PDFDocument.create()
  const page = pdf.addPage([595, 842])
  page.drawText('Giay xac nhan', { x: 50, y: 700 })
  addSignatureFields(pdf, page, {
    person: { rect: [350, 300, 520, 360], name: 'Nguyễn Văn A' }, agency: { rect: [250, 280, 400, 380], name: SAMPLE_AGENCY }, signedAt: SAMPLE_SIGNED_AT,
  })
  return pdf.save({ useObjectStreams: false })
}

export async function signedSample(tree, person, agency) {
  return signPdf(await unsignedSample(), {
    person: person ?? await tree.person(), agency: agency ?? await tree.agency(), agencyName: SAMPLE_AGENCY, signedAt: SAMPLE_SIGNED_AT,
  })
}
