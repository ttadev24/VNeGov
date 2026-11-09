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
import { randomBytes } from 'node:crypto'

// A support request is a citizen asking one-stop staff for direct help (CONTEXT.md "Yêu cầu hỗ trợ").
export const SUPPORT_PHONE_MS = 24 * 3600e3 // a call-back number is kept a day, or until the request is done
export const SUPPORT_KEEP_MS = 30 * 24 * 3600e3 // a finished request is kept a month
const MAX_CONVERSATION = 2000
const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789'

export const TRACK_CODE = /^[a-z0-9]{16}$/

const positive = (value, fallback) => (/^\d+$/.test(String(value ?? '')) && Number(value) > 0 ? Number(value) : fallback)
export const supportLimits = (env = process.env) => ({ perIpHour: positive(env.SUPPORT_PER_IP_HOUR, 60) })

// 16 characters from 36 (about 82 bits): nobody can guess another person's code. The modulo bias is irrelevant at this size.
export const newTrackCode = (random = randomBytes) => {
  const bytes = random(16)
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('')
}

/** null: no number given; a string 0xxxxxxxxx: a number; undefined: not a Vietnamese phone number. */
export function cleanPhone(text) {
  if (text === undefined || text === null) return null
  if (typeof text !== 'string') return undefined
  const bare = text.replace(/[\s.-]/g, '')
  if (!bare) return null
  const local = bare.replace(/^(\+84|84)/, '0')
  return /^0\d{9}$/.test(local) ? local : undefined
}

/** The last 2000 characters; counted as characters so an emoji is never cut in two. */
export function cleanConversation(text) {
  if (typeof text !== 'string') return ''
  const chars = Array.from(text)
  return chars.length <= MAX_CONVERSATION ? text : chars.slice(-MAX_CONVERSATION).join('')
}

// What anyone holding the code may see: never the conversation, the number or who sent it. The route fills wardName.
/**
 * Every 5 minutes (see startGuestSweeper): a number goes when its request is done or a day old, the row a month after it was done.
 * The two steps are independent, so one failing does not hold the other back; the first failure is raised at the end for the log.
 */
export async function sweepSupport({ gw, bffToken, now = new Date() }) {
  const svc = await bffToken()
  const before = (ms) => new Date(now.getTime() - ms).toISOString()
  const table = '/data/support_requests'
  let failure
  let phonesCleared = 0
  let rowsDeleted = 0
  try {
    phonesCleared = (await gw(svc, `${table}?phone=not.is.null&or=(status.eq.xong,created_at.lt.${before(SUPPORT_PHONE_MS)})`, { method: 'PATCH', body: { phone: null }, prefer: 'return=representation' })).length
  } catch (e) {
    failure = e
  }
  try {
    rowsDeleted = (await gw(svc, `${table}?done_at=lt.${before(SUPPORT_KEEP_MS)}`, { method: 'DELETE', prefer: 'return=representation' })).length
  } catch (e) {
    failure ??= e
  }
  if (failure) throw failure
  return { phonesCleared, rowsDeleted }
}

export const publicStatus = (row) => ({ status: row.status, wardName: null, createdAt: row.created_at, acceptedAt: row.accepted_at, doneAt: row.done_at })
