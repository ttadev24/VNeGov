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
import { verify } from 'node:crypto'
import { Certificate, CertificateRevocationList, id_CRLDistributionPoints } from 'pkijs'
import { subjectOf } from './trust.js'

const SHA256_WITH_RSA = '1.2.840.113549.1.1.11'
const URI_NAME = 6

// X509Certificate.serialNumber has no sign byte: DER keeps a 00 before a high first bit.
const serialOf = (integer) => Buffer.from(integer.valueBlock.valueHexView).toString('hex').toUpperCase().replace(/^00(?=[89A-F])/, '')

export function parseCrl(der, issuer) {
  const crl = CertificateRevocationList.fromBER(der)
  if (!Certificate.fromBER(issuer.raw).subject.isEqual(crl.issuer)) throw new Error(`CRL không do ${subjectOf(issuer).cn} phát`)
  // node:crypto, because pkijs's verify() is async and this stays a plain parser.
  const signature = Buffer.from(crl.signatureValue.valueBlock.valueHexView)
  if (crl.signatureAlgorithm.algorithmId !== SHA256_WITH_RSA || !verify('sha256', crl.tbsView, issuer.publicKey, signature)) throw new Error('Chữ ký CRL không hợp lệ')
  return {
    thisUpdate: crl.thisUpdate.value,
    nextUpdate: crl.nextUpdate?.value ?? null,
    revoked: new Map((crl.revokedCertificates ?? []).map((entry) => [serialOf(entry.userCertificate), entry.revocationDate.value])),
  }
}

export function crlUrlsOf(cert) {
  const extension = Certificate.fromBER(cert.raw).extensions?.find((e) => e.extnID === id_CRLDistributionPoints)
  const points = extension?.parsedValue?.distributionPoints ?? []
  return points.flatMap((point) => point.distributionPoint ?? []).filter((name) => name.type === URI_NAME).map((name) => name.value)
}
