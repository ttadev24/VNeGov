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

import { X509Certificate } from 'node:crypto'
import * as asn1js from 'asn1js'
import { Certificate, CertificateRevocationList } from 'pkijs'

// Revocation by CRL. The URL is read only from a certificate that already chains to a trusted root, so a package or a
// PDF cannot name a URL of its own. A download follows no redirect and is cut at 1 MB and 5 seconds. When the list
// cannot be read the answer is 'unknown' (a warning), never a refusal; a revoked certificate is refused.

const MAX_BYTES = 1_000_000
const TIMEOUT_MS = 5_000
const SKEW_MS = 5 * 60_000
const OID_CRL_DISTRIBUTION_POINTS = '2.5.29.31'

const ab = (buf) => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
const derOf = (pem) => Buffer.from(pem.replace(/-----[^-]+-----|\s/g, ''), 'base64')
const asCert = (c) => (c instanceof X509Certificate ? c : new X509Certificate(c))
const serialOf = (cert) => BigInt(`0x${cert.serialNumber}`)
export const cnOf = (cert) => cert.subject.match(/^CN=(.*)$/m)?.[1] ?? ''

export function crlUrls(cert) {
  const parsed = Certificate.fromBER(ab(cert.raw))
  const ext = parsed.extensions?.find((e) => e.extnID === OID_CRL_DISTRIBUTION_POINTS)
  return (ext?.parsedValue?.distributionPoints ?? [])
    .flatMap((dp) => (Array.isArray(dp.distributionPoint) ? dp.distributionPoint : []))
    .filter((name) => name.type === 6 && /^https?:\/\//.test(name.value))
    .map((name) => name.value)
}

export function createCrlChecker({ fetch: doFetch = fetch, now = () => new Date(), freshMs = 30_000 } = {}) {
  const cache = new Map() // url -> { crl, fetchedAt }

  async function download(url) {
    const res = await doFetch(url, { redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS) })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    if (Number(res.headers.get('content-length')) > MAX_BYTES) throw new Error('CRL quá lớn')
    const bytes = Buffer.from(await res.arrayBuffer())
    if (bytes.length > MAX_BYTES) throw new Error('CRL quá lớn')
    const parsed = asn1js.fromBER(ab(bytes))
    if (parsed.offset === -1) throw new Error('CRL không đọc được')
    return new CertificateRevocationList({ schema: parsed.result })
  }

  const current = (crl) => {
    const at = now().getTime()
    return crl.thisUpdate.value.getTime() <= at + SKEW_MS && (!crl.nextUpdate || crl.nextUpdate.value.getTime() >= at)
  }

  // The newest list we can trust: a fresh download, else the copy we hold while it has not run out.
  async function listFor(url, issuer) {
    const hit = cache.get(url)
    if (hit && now().getTime() - hit.fetchedAt < freshMs) return hit.crl
    try {
      const crl = await download(url)
      const issuerCert = Certificate.fromBER(ab(issuer.raw))
      if (!crl.issuer.isEqual(issuerCert.subject) || !(await crl.verify({ issuerCertificate: issuerCert }))) throw new Error('CRL không do CA cấp')
      if (!current(crl)) throw new Error('CRL hết hạn')
      // An older list than the one we hold is a replay.
      if (hit && current(hit.crl) && crl.thisUpdate.value < hit.crl.thisUpdate.value) throw new Error('CRL cũ hơn bản đang giữ')
      cache.set(url, { crl, fetchedAt: now().getTime() })
      return crl
    } catch {
      if (hit && current(hit.crl)) return hit.crl
      return null
    }
  }

  // 'ok' | 'revoked' | 'unknown' for one certificate against its issuer's list.
  async function one(cert, issuer) {
    const urls = crlUrls(cert)
    if (!urls.length) return { state: 'unknown' }
    for (const url of urls) {
      const crl = await listFor(url, issuer)
      if (!crl) continue
      const entry = (crl.revokedCertificates ?? []).find((r) => BigInt(`0x${Buffer.from(r.userCertificate.valueBlock.valueHexView).toString('hex') || '0'}`) === serialOf(cert))
      return entry ? { state: 'revoked', revokedAt: entry.revocationDate.value, name: cnOf(cert) } : { state: 'ok' }
    }
    return { state: 'unknown' }
  }

  return {
    // leaf -> province CA -> root, each against its issuer's list; a revoked link settles it.
    async check({ leaf, ca, root }) {
      const [l, c, r] = [leaf, ca, root].map(asCert)
      let state = 'ok'
      for (const [cert, issuer] of [[l, c], [c, r]]) {
        const found = await one(cert, issuer)
        if (found.state === 'revoked') return found
        if (found.state === 'unknown') state = 'unknown'
      }
      return { state }
    },
    // Warms the cache with the lists a chain points to, so a later outage of their server still finds a copy.
    async prefetch({ ca, root }) {
      const [c, r] = [ca, root].map(asCert)
      await one(c, r)
    },
  }
}

export const pemChain = (chainPem) => (String(chainPem).match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g) ?? []).map(derOf).map((der) => new X509Certificate(der))

// The list OpenBao keeps for a mount; it answers without a token, as the public endpoint of a CA does.
export async function openBaoCrl(mount, { url = process.env.OPENBAO_URL ?? 'http://openbao:8200', fetch: doFetch = fetch } = {}) {
  const res = await doFetch(`${url}/v1/${mount}/crl`, { redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS) })
  if (!res.ok) throw new Error(`OpenBao CRL ${mount}: HTTP ${res.status}`)
  return Buffer.from(await res.arrayBuffer())
}

// The trusted root that issued `ca`, or undefined.
export const rootOf = (ca, rootPems) => rootPems.map((pem) => new X509Certificate(pem)).find((root) => ca.checkIssued(root) && ca.verify(root.publicKey))
