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
import { createHash, verify } from 'node:crypto'
import { Certificate, CertificateRevocationList, id_CRLDistributionPoints } from 'pkijs'
import { TrustError, parseChain, subjectOf, verifyChain } from './trust.js'

const SHA256_WITH_RSA = '1.2.840.113549.1.1.11'
const URI_NAME = 6
const FETCH_MS = 5000
const MAX_CRL_BYTES = 1048576
const HOUR_MS = 3600000
const PKI_PATH = '/pki/'
// /public/verify/:id fetches on every page view, so a dead address must not cost one try per view.
const RETRY_AFTER_MS = 300000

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

const sha256Of = (cert) => createHash('sha256').update(cert.raw).digest('hex')

async function readCapped(res) {
  const chunks = []
  let size = 0
  for await (const chunk of res.body ?? []) {
    size += chunk.length
    if (size > MAX_CRL_BYTES) throw new Error('CRL vượt quá 1 MB')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

/**
 * pki reads this instance's own files from OpenBao: a certificate holds the public port, which
 * answers nothing inside the container when APP_PORT is remapped. ownPaths are [leaf, ca] pairs.
 */
export function createCrlCache({
  gw, bffToken, root, fetch = globalThis.fetch, now = () => new Date(), maxAgeHours = Number(process.env.CRL_CACHE_HOURS ?? 24),
  ownPaths = [], pki, ownBase = process.env.PKI_BASE_URL, log = console,
}) {
  const maxAgeMs = maxAgeHours * HOUR_MS
  // The table holds only an issuer's hash, and refresh needs the certificate to verify with.
  const issuers = new Map([[sha256Of(root), root]])
  const failedAt = new Map()
  // A row this process did not store can predate a revoke that a refresh, not yet knowing its
  // issuer, skipped; its first online check fetches instead of trusting fetched_at.
  const renewed = new Set()
  const pairsOf = ([leaf, ca]) => [[leaf, ca], [ca, root]]
  const isDead = (crl, fetchedAt) => now() > (crl.nextUpdate ?? new Date(fetchedAt.getTime() + maxAgeMs))
  const failedLately = (url) => failedAt.has(url) && now() - failedAt.get(url) < RETRY_AFTER_MS

  async function download(url) {
    const own = ownBase ? `${ownBase}${PKI_PATH}` : null
    if (own && url.startsWith(own)) {
      // Fresh, because what is read here is kept for hours, and peers read the refilled copy.
      const found = await pki(url.slice(own.length), { fresh: true })
      if (!found) throw new Error('OpenBao không có CRL này')
      return found.body
    }
    const { protocol } = new URL(url)
    if (protocol !== 'http:' && protocol !== 'https:') throw new Error('CRL chỉ tải qua http hoặc https')
    const res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(FETCH_MS) })
    if (!res.ok) {
      await res.body?.cancel()
      throw new Error(`Địa chỉ CRL trả về ${res.status}`)
    }
    return readCapped(res)
  }

  async function rowOf(url) {
    const [row] = await gw(await bffToken(), `/data/crl_cache?url=eq.${encodeURIComponent(url)}&select=issuer_sha256,der_base64,this_update,fetched_at`)
    return row
  }

  async function fetchAndStore(url, issuer) {
    try {
      const der = await download(url)
      const crl = parseCrl(der, issuer)
      const fetchedAt = now()
      if (isDead(crl, fetchedAt)) throw new Error('CRL đã quá nextUpdate')
      const held = await rowOf(url)
      // An older copy is still validly signed, and would take a revoked serial off the list again.
      if (held?.issuer_sha256 === sha256Of(issuer) && crl.thisUpdate < new Date(held.this_update)) throw new Error('CRL cũ hơn bản đã đệm')
      await gw(await bffToken(), '/data/crl_cache?on_conflict=url', {
        method: 'POST',
        prefer: 'resolution=merge-duplicates',
        body: [{
          url, issuer_sha256: sha256Of(issuer), der_base64: der.toString('base64'), this_update: crl.thisUpdate.toISOString(),
          next_update: crl.nextUpdate?.toISOString() ?? null, fetched_at: fetchedAt.toISOString(),
        }],
      })
      failedAt.delete(url)
      renewed.add(url)
      return crl
    } catch (err) {
      failedAt.set(url, now())
      renewed.delete(url)
      throw err
    }
  }

  // The stored bytes are parsed again, so a changed row reads as no row.
  async function readCached(url, issuer) {
    const row = await rowOf(url)
    if (row?.issuer_sha256 !== sha256Of(issuer)) return null
    const crl = parseCrl(Buffer.from(row.der_base64, 'base64'), issuer)
    const fetchedAt = new Date(row.fetched_at)
    return isDead(crl, fetchedAt) ? null : { crl, aged: now() - fetchedAt > maxAgeMs }
  }

  async function crlFor(url, issuer, mayFetch) {
    const cached = await readCached(url, issuer).catch((err) => {
      log.warn({ url, err: err.message }, 'cached CRL could not be used')
      return null
    })
    const current = cached && !cached.aged && renewed.has(url)
    if (!mayFetch || current || failedLately(url)) return cached
    try {
      return { crl: await fetchAndStore(url, issuer), aged: false }
    } catch (err) {
      log.warn({ url, err: err.message }, 'CRL fetch failed')
      return cached
    }
  }

  async function statusOf(cert, issuer, mayFetch) {
    issuers.set(sha256Of(issuer), issuer)
    try {
      for (const url of crlUrlsOf(cert)) {
        const found = await crlFor(url, issuer, mayFetch)
        const revokedAt = found?.crl.revoked.get(cert.serialNumber)
        if (revokedAt) return { status: 'thu-hoi', revokedAt }
        // Past CRL_CACHE_HOURS a list only proves a revoke: whatever was revoked since is not on it.
        if (found && !found.aged) return { status: 'ok' }
      }
    } catch (err) {
      log.warn({ err: err.message }, 'distribution points could not be read')
    }
    return { status: 'chua-kiem' }
  }

  // Callers pass a path already verified up to the root: URLs are read from nothing else.
  async function revocationOf(path, { fetch: mayFetch = false } = {}) {
    const results = await Promise.all(pairsOf(path).map(([cert, issuer]) => statusOf(cert, issuer, mayFetch)))
    return results.find((r) => r.status === 'thu-hoi') ?? results.find((r) => r.status === 'chua-kiem') ?? { status: 'ok' }
  }

  function heldPaths(rows) {
    return [...new Set(rows.map((row) => row.signer.chainPem))].flatMap((pem) => {
      try {
        return [verifyChain(parseChain(pem), root, { role: 'goi' }).path]
      } catch (err) {
        // Held from before the root was replaced: nothing vouches for its URLs any more.
        if (err instanceof TrustError) return []
        throw err
      }
    })
  }

  // Ignores failedAt: an explicit refresh has to see a CRL rotated a moment ago.
  async function refresh() {
    const svc = await bffToken()
    const [cached, held] = await Promise.all([gw(svc, '/data/crl_cache?select=url,issuer_sha256'), gw(svc, '/data/packages?signer=not.is.null&select=signer')])
    const targets = new Map()
    for (const path of [...ownPaths, ...heldPaths(held)]) {
      for (const [cert, issuer] of pairsOf(path)) {
        issuers.set(sha256Of(issuer), issuer)
        for (const url of crlUrlsOf(cert)) targets.set(url, issuer)
      }
    }
    for (const { url, issuer_sha256: hash } of cached) if (!targets.has(url)) targets.set(url, issuers.get(hash))
    return Promise.all([...targets].map(async ([url, issuer]) => {
      try {
        // shortcut: after a restart a URL met only in a PDF has no known issuer here, and waits for the next PDF check to fetch it; upgrade by storing the issuer certificate.
        if (!issuer) throw new Error('Chưa biết CA phát CRL này')
        await fetchAndStore(url, issuer)
        return { url, ok: true, error: null }
      } catch (err) {
        return { url, ok: false, error: err.message }
      }
    }))
  }

  return { revocationOf, refresh }
}
