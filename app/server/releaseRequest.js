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
import { randomUUID } from 'node:crypto'

export const SKEW_MS = 5 * 60_000
// Twice the skew: a request is accepted while its `at` is within 5 minutes of the clock, so a nonce recorded at any
// moment of that window must outlive it.
export const NONCE_KEEP_MS = 2 * SKEW_MS
export const NONCE_MAX = 10_000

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
