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
export const SUPPORT_KEY = 'vnegov.support'
const TRACK_CODE = /^[a-z0-9]{16}$/ // the server's shape (server/support.js); web and server do not import each other

// The tracking code lives in this browser only. Blocked storage just means the page cannot offer to reopen the request.
export function loadTrackCode(storage = globalThis.localStorage) {
  try {
    const code = storage?.getItem(SUPPORT_KEY)
    return TRACK_CODE.test(code) ? code : null
  } catch {
    return null
  }
}

export function saveTrackCode(code, storage = globalThis.localStorage) {
  try {
    storage?.setItem(SUPPORT_KEY, code)
  } catch { /* the request is sent; the page just cannot offer to reopen it */ }
}

export function clearTrackCode(storage = globalThis.localStorage) {
  try {
    storage?.removeItem(SUPPORT_KEY)
  } catch { /* nothing to clear */ }
}

// What the page the person is on knows, kept in memory for the call dialog; each page adds only what it has.
const EMPTY = { conversation: '', wardCode: null, requestId: null }
let context = { ...EMPTY }
export const setSupportContext = (part) => { context = { ...context, ...part } }
export const getSupportContext = () => ({ ...context })
export const resetSupportContext = () => { context = { ...EMPTY } }

export const SUPPORT_STEPS = [
  { status: 'moi', label: 'Đã gửi' },
  { status: 'da-nhan', label: 'Cán bộ đã nhận' },
  { status: 'xong', label: 'Đã xong' },
]

// The server keeps the last 2000 characters; sending only those keeps a long chat inside its body limit.
const lastChars = (text, n) => { const chars = Array.from(text); return chars.length <= n ? text : chars.slice(-n).join('') }

/** The body of POST /public/support: empty parts are left out; a ward chosen in the dialog beats the page's. */
export function supportBody(ctx, { phone, wardCode }) {
  const ward = wardCode || ctx.wardCode
  return {
    ...(ctx.conversation && { conversation: lastChars(ctx.conversation, 2000) }),
    ...(phone.trim() && { phone: phone.trim() }),
    ...(ward && { wardCode: ward }),
    ...(Number.isSafeInteger(ctx.requestId) && { requestId: ctx.requestId }),
  }
}
