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
import { X509Certificate, createPrivateKey, generateKeyPairSync, randomBytes, sign } from 'node:crypto'
import { BitString, Integer, Null } from 'asn1js'
import forge from 'node-forge'
import { AlgorithmIdentifier, Certificate, CertificateRevocationList, RevokedCertificate, Time } from 'pkijs'

const { asn1, pki } = forge
const DAY = 86400000
const OID = { cn: '2.5.4.3', serialNumber: '2.5.4.5', o: '2.5.4.10', ou: '2.5.4.11' }
const ORG = 'VNeGov (mô phỏng)'

const attrsOf = ({ cn, o, ou, serialNumber }) => [
  [OID.o, o], ...[].concat(ou ?? []).map((v) => [OID.ou, v]), [OID.cn, cn], [OID.serialNumber, serialNumber],
].filter(([, value]) => value).map(([type, value]) => ({ type, value, valueTagClass: asn1.Type.UTF8 }))

const derOf = (node) => Buffer.from(asn1.toDer(node).getBytes(), 'binary')
const oidOf = (rdn) => asn1.derToOid(rdn.value[0].value[0].value)

// OpenBao puts both OUs of a signer in one multi-valued RDN, which forge cannot build, so
// the TBS is rewritten to match. A SET OF is DER-sorted, hence the printed order differs
// from the order given.
function mergeOus(subject) {
  const ous = subject.value.filter((rdn) => oidOf(rdn) === OID.ou)
  if (ous.length < 2) return
  const members = ous.map((rdn) => rdn.value[0]).sort((a, b) => Buffer.compare(derOf(a), derOf(b)))
  const at = subject.value.indexOf(ous[0])
  subject.value = subject.value.filter((rdn) => !ous.includes(rdn))
  subject.value.splice(at, 0, asn1.create(asn1.Class.UNIVERSAL, asn1.Type.SET, true, members))
}

const crlExtension = (url) => ({
  id: '2.5.29.31',
  value: asn1.toDer(asn1.create(asn1.Class.UNIVERSAL, asn1.Type.SEQUENCE, true, [
    asn1.create(asn1.Class.UNIVERSAL, asn1.Type.SEQUENCE, true, [
      asn1.create(asn1.Class.CONTEXT_SPECIFIC, 0, true, [
        asn1.create(asn1.Class.CONTEXT_SPECIFIC, 0, true, [asn1.create(asn1.Class.CONTEXT_SPECIFIC, 6, false, url)]),
      ]),
    ]),
  ])).getBytes(),
})

// Without an issuer the certificate signs itself. Dates default to the issuer's own window.
export function issueCert({ issuer = null, subject, ca = false, notBefore, notAfter, crlUrl = null, bits = 2048, serial = `01${randomBytes(15).toString('hex')}` }) {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: bits })
  const cert = pki.createCertificate()
  cert.publicKey = pki.publicKeyFromPem(publicKey.export({ type: 'spki', format: 'pem' }))
  cert.serialNumber = serial
  cert.validity.notBefore = notBefore ?? new Date(issuer.cert.validFrom)
  cert.validity.notAfter = notAfter ?? new Date(issuer.cert.validTo)
  cert.setSubject(attrsOf(subject))
  cert.setIssuer(attrsOf(subject))
  cert.setExtensions([
    { name: 'basicConstraints', cA: ca, critical: ca },
    ca
      ? { name: 'keyUsage', keyCertSign: true, cRLSign: true, critical: true }
      : { name: 'keyUsage', digitalSignature: true, nonRepudiation: true, critical: true },
    ...(crlUrl ? [crlExtension(crlUrl)] : []),
  ])
  cert.signatureOid = cert.siginfo.algorithmOid = pki.oids.sha256WithRSAEncryption
  const tbs = pki.getTBSCertificate(cert)
  mergeOus(tbs.value[5])
  // Copied byte for byte from the issuer's subject so Node's checkIssued matches the names.
  tbs.value[3] = issuer ? asn1.fromDer(forge.util.createBuffer(issuer.cert.raw.toString('binary'))).value[0].value[5] : tbs.value[5]
  cert.tbsCertificate = tbs
  // Node signs: forge's pure-JS RSA private-key operation is slow.
  cert.signature = sign('sha256', derOf(tbs), issuer ? issuer.key : privateKey).toString('binary')
  const pem = pki.certificateToPem(cert)
  return { cert: new X509Certificate(pem), pem, key: createPrivateKey(privateKey.export({ type: 'pkcs8', format: 'pem' })) }
}

export function signerOf(leaf, ca) {
  return {
    key: leaf.key,
    cert: leaf.cert,
    certPem: leaf.pem,
    chainPem: leaf.pem + ca.pem,
    path: [leaf.cert, ca.cert],
    serial: leaf.cert.serialNumber,
    notAfter: new Date(leaf.cert.validTo),
    sign: (bytes) => sign('sha256', bytes, leaf.key).toString('base64'),
  }
}

const utcTime = (value) => new Time({ type: 0, value })

// A DER INTEGER is signed, so a serial with its high bit set needs a leading zero byte.
const serialInteger = (serial) => new Integer({ valueHex: Buffer.from(`${/^[89a-f]/i.test(serial) ? '00' : ''}${serial}`, 'hex') })

// Node signs here too: pkijs's own sign() is async and takes a WebCrypto key.
export function makeCrl({ issuer, revoked, thisUpdate, nextUpdate = null }) {
  const algorithm = new AlgorithmIdentifier({ algorithmId: '1.2.840.113549.1.1.11', algorithmParams: new Null() })
  const crl = new CertificateRevocationList({
    version: 1,
    signature: algorithm,
    signatureAlgorithm: algorithm,
    issuer: Certificate.fromBER(issuer.cert.raw).subject,
    thisUpdate: utcTime(thisUpdate),
    ...(nextUpdate && { nextUpdate: utcTime(nextUpdate) }),
    ...(revoked.length > 0 && {
      revokedCertificates: revoked.map(({ serial, at }) => new RevokedCertificate({ userCertificate: serialInteger(serial), revocationDate: utcTime(at) })),
    }),
  })
  crl.tbsView = new Uint8Array(crl.encodeTBS().toBER())
  crl.signatureValue = new BitString({ valueHex: sign('sha256', crl.tbsView, issuer.key) })
  return Buffer.from(crl.toSchema().toBER())
}

export async function makeTree({ now = new Date('2026-11-07T00:00:00Z') } = {}) {
  const at = (days) => new Date(now.getTime() + days * DAY)
  const root = (cn) => issueCert({ subject: { cn, o: ORG }, ca: true, notBefore: at(-365), notAfter: at(3650) })
  const province = (top, id, caCn, signerCn) => {
    const ca = issueCert({ issuer: top, subject: { cn: caCn, o: ORG, ou: `nha-phat-hanh:${id}` }, ca: true, notBefore: at(-180), notAfter: at(1825) })
    const goi = issueCert({ issuer: ca, subject: { cn: signerCn, o: ORG, ou: [`nha-phat-hanh:${id}`, 'vai-tro:goi'] }, notBefore: at(-30), notAfter: at(365) })
    return { ca, goi }
  }
  const top = root('VNeGov Gốc Quốc gia (mô phỏng)')
  const foreignTop = root('Gốc lạ (mô phỏng)')
  const hcm = province(top, 'hcm', 'Tỉnh TP.HCM (mô phỏng)', 'Sở TP.HCM')
  const dongNai = province(top, 'dong-nai', 'Tỉnh Đồng Nai (mô phỏng)', 'Sở Đồng Nai')
  const caOf = { hcm: hcm.ca, 'dong-nai': dongNai.ca }
  return {
    root: top,
    national: province(top, 'quoc-gia', 'Bộ Tư pháp (mô phỏng)', 'Bộ Tư pháp (mô phỏng)'),
    hcm,
    dongNai,
    // Claims to be hcm, but hangs under another root.
    foreign: { root: foreignTop, ...province(foreignTop, 'hcm', 'Tỉnh TP.HCM (mô phỏng)', 'Sở TP.HCM') },
    ward: (province, code, name) => issueCert({
      issuer: caOf[province],
      subject: { cn: `UBND ${name}`, o: ORG, ou: [`nha-phat-hanh:${province}`, 'vai-tro:giay'], serialNumber: `phuong:${code}` },
      notBefore: at(-30),
      notAfter: at(365),
    }),
  }
}
