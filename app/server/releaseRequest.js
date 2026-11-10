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
import { X509Certificate, randomUUID } from 'node:crypto'
import { pemChain, rootOf } from './crl.js'
import { PUBLISHER } from './package.js'
import { verifyChainSigned } from './trust.js'

export const SKEW_MS = 5 * 60_000
// Twice the skew: a request is accepted while its `at` is within 5 minutes of the clock, so a nonce recorded at any
// moment of that window must outlive it.
export const NONCE_KEEP_MS = 2 * SKEW_MS
export const NONCE_MAX = 10_000
const MAX_CHAIN = 16_384
const MAX_SIGNATURE = 1024
const NONCE = /^[A-Za-z0-9-]{12,64}$/
const AT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/

// Short sentences only: the chain checks name certificates and CAs, which a caller has no use for.
export const REASONS = {
  signature: 'Chữ ký hoặc chuỗi chứng thư của yêu cầu không hợp lệ',
  revoked: 'Chứng thư của nhà phát hành đã bị thu hồi hoặc chưa kiểm được việc thu hồi',
  publisher: 'Nhà phát hành này không được phép phát hành lớp quốc gia',
  body: 'Thân yêu cầu không phải JSON hợp lệ hoặc thiếu request.nonce, request.at',
  clock: 'Yêu cầu quá cũ hoặc giờ máy lệch quá 5 phút',
  replay: 'Yêu cầu này đã được gửi trước đó',
  busy: 'Nguồn quốc gia đang nhận quá nhiều yêu cầu, thử lại sau ít phút',
}

const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)

/**
 * The nonces seen in the last NONCE_KEEP_MS, at most `max`. A full set refuses rather than forgets: dropping an entry still
 * inside its window would let that request be replayed.
 */
export function createNonces({ max = NONCE_MAX, keepMs = NONCE_KEEP_MS } = {}) {
  const seen = new Map() // nonce -> ms, in the order recorded
  return {
    /** 'ok' records the nonce; 'seen' and 'full' leave the set as it was. Synchronous, so no two requests share a nonce. */
    claim(nonce, nowMs) {
      for (const [n, ms] of seen) {
        // Kept through the whole window: at exactly keepMs the request is still within the skew, so it stays.
        if (ms >= nowMs - keepMs) break
        seen.delete(n)
      }
      if (seen.has(nonce)) return 'seen'
      if (seen.size >= max) return 'full'
      seen.set(nonce, nowMs)
      return 'ok'
    },
  }
}

/**
 * The bytes an instance sends to POST /releases and the headers that prove who sent them.
 * @param {{ code, version, effectiveFrom, overrides, request?: { approvedBy } }} body
 * @param {{ signer: { sign: (bytes: Buffer) => Promise<string> | string, chainPem: string }, now?: () => Date, nonce?: string }} options
 * @returns {Promise<{ headers: object, payload: string }>} the payload is sent as is: the signature covers these bytes
 */
export async function signRelease(body, { signer, now = () => new Date(), nonce = randomUUID() }) {
  const request = { nonce, at: now().toISOString(), approvedBy: body.request?.approvedBy }
  const payload = JSON.stringify({ code: body.code, version: body.version, effectiveFrom: body.effectiveFrom, overrides: body.overrides, request })
  const signature = await signer.sign(Buffer.from(payload))
  return {
    payload,
    headers: { 'Content-Type': 'application/json', 'X-Signature': signature, 'X-Chain': Buffer.from(signer.chainPem).toString('base64') },
  }
}

const header = (headers, name) => {
  const key = Object.keys(headers ?? {}).find((k) => k.toLowerCase() === name)
  const value = key === undefined ? undefined : headers[key]
  return typeof value === 'string' ? value : undefined
}

// The publisher id the CA wrote into the leaf, never its CN, which the holder of the key chooses.
function publisherOf(chainPem) {
  try {
    const [leaf] = chainPem.match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/) ?? []
    const uris = (new X509Certificate(leaf).subjectAltName ?? '').split(',').map((s) => s.trim()).filter((s) => s.startsWith('URI:'))
    const id = uris.length === 1 ? uris[0].slice('URI:urn:vnegov:nha-phat-hanh:'.length) : ''
    return uris[0]?.startsWith('URI:urn:vnegov:nha-phat-hanh:') && PUBLISHER.test(id) ? id : null
  } catch {
    return null
  }
}

/**
 * Checks a release request in the order of design D11: chain and signature over the raw bytes, revocation, the allow-list,
 * the clock, then the nonce, which is recorded only once everything before it has passed.
 * @param {{ payload: Buffer, headers: object, rootPems: string[], crl: { check: Function }, publishers: string[],
 *   nonces: ReturnType<typeof createNonces>, now?: () => Date, notBefore?: number }} input notBefore: ms before which no
 *   request is taken (the start of the process, whose nonce set is empty)
 * @returns {Promise<{ ok: true, publisherId: string, body: object } | { ok: false, status: number, reason: string }>}
 */
export async function verifyRelease({ payload, headers, rootPems, crl, publishers, nonces, now = () => new Date(), notBefore = -Infinity }) {
  const refuse = (status, key) => ({ ok: false, status, reason: REASONS[key] })
  const signature = header(headers, 'x-signature')
  const chainB64 = header(headers, 'x-chain')
  if (!signature || signature.length > MAX_SIGNATURE || !BASE64.test(signature)) return refuse(401, 'signature')
  if (!chainB64 || chainB64.length > MAX_CHAIN || !BASE64.test(chainB64)) return refuse(401, 'signature')
  const chainPem = Buffer.from(chainB64, 'base64').toString('utf8')
  const publisherId = publisherOf(chainPem)
  if (!publisherId) return refuse(401, 'signature')
  try {
    verifyChainSigned({ bytes: payload, signature, chainPem, publisherId, rootPems, now: now(), what: 'Yêu cầu phát hành' })
  } catch {
    return refuse(401, 'signature')
  }
  // Only a chain that verified is asked about: the list addresses come from the certificates themselves.
  const [leaf, ca] = pemChain(chainPem)
  const root = ca && rootOf(ca, rootPems)
  let state = 'unknown'
  try {
    if (root) state = (await crl.check({ leaf, ca, root }))?.state ?? 'unknown'
  } catch {
    state = 'unknown'
  }
  if (state !== 'ok') return refuse(403, 'revoked')
  if (!publishers.includes(publisherId)) return refuse(403, 'publisher')
  let body
  try {
    body = JSON.parse(payload.toString('utf8'))
  } catch {
    return refuse(400, 'body')
  }
  const { nonce, at } = isRecord(body) && isRecord(body.request) ? body.request : {}
  if (typeof nonce !== 'string' || !NONCE.test(nonce) || typeof at !== 'string' || !AT.test(at) || !Number.isFinite(Date.parse(at))) return refuse(400, 'body')
  const nowMs = now().getTime()
  if (Math.abs(Date.parse(at) - nowMs) > SKEW_MS || Date.parse(at) < notBefore) return refuse(400, 'clock')
  const claimed = nonces.claim(nonce, nowMs)
  if (claimed === 'seen') return refuse(409, 'replay')
  if (claimed === 'full') return refuse(429, 'busy')
  return { ok: true, publisherId, body }
}
