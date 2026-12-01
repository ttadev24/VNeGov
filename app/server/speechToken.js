// ============================================================================
// VNeGov — Trợ Lý Thủ Tục Số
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
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

const DAY_MS = 86_400_000
const MAX_TOKEN = 2000

/**
 * Signs the words of a sentence to read aloud, so GET /public/speech/:token can say only what the server itself wrote
 * (no endpoint turns text from the browser into speech). A token is base64url({ t: words, e: expiry }) + "." + its HMAC-SHA256.
 * The default key is random per process: after a restart old tokens fail and the person asks again.
 */
export function createSigner({ key = randomBytes(32), now = Date.now, ttlMs = DAY_MS, maxToken = MAX_TOKEN } = {}) {
  const mac = (body) => createHmac('sha256', key).update(body).digest()
  return {
    sign(spoken) {
      const body = Buffer.from(JSON.stringify({ t: spoken, e: now() + ttlMs })).toString('base64url')
      return `${body}.${mac(body).toString('base64url')}`
    },
    /** The words, or null for anything forged, altered, expired or not a token at all. */
    verify(token) {
      if (typeof token !== 'string' || token.length > maxToken) return null
      const parts = token.split('.')
      if (parts.length !== 2) return null
      const given = Buffer.from(parts[1], 'base64url')
      const expected = mac(parts[0])
      if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null
      try {
        const { t, e } = JSON.parse(Buffer.from(parts[0], 'base64url').toString())
        return typeof t === 'string' && typeof e === 'number' && now() < e ? t : null
      } catch {
        return null
      }
    },
  }
}
