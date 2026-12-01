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
export const RECENT_KEY = 'vnegov.hoi-ma'
const MAX_CODES = 5

// Reading localStorage itself can throw (blocked site data), so the device's storage is only reached inside each try.
const DEVICE = Symbol('localStorage')
const open = (storage) => (storage === DEVICE ? globalThis.localStorage : storage)

/** The codes on this device, newest first: only each code and the day it was sent, at most 5. [] when storage is missing or broken. */
export function recentCodes(storage = DEVICE) {
  try {
    const list = JSON.parse(open(storage)?.getItem(RECENT_KEY) ?? '[]')
    if (!Array.isArray(list)) return []
    const seen = new Set()
    return list
      .filter((e) => typeof e?.code === 'string' && e.code && typeof e.at === 'string' && !seen.has(e.code) && seen.add(e.code))
      .map(({ code, at }) => ({ code, at }))
      .slice(0, MAX_CODES)
  } catch {
    return []
  }
}

/** Puts a code first in the list (once), with the day it was sent; an unreadable day becomes now. A failing storage is ignored. */
export function rememberCode(code, at, storage = DEVICE) {
  const kept = typeof code === 'string' ? code.trim() : ''
  if (!kept) return
  const day = Number.isNaN(Date.parse(at)) ? new Date().toISOString() : at
  const list = [{ code: kept, at: day }, ...recentCodes(storage).filter((e) => e.code !== kept)].slice(0, MAX_CODES)
  try {
    open(storage)?.setItem(RECENT_KEY, JSON.stringify(list))
  } catch { /* private mode or blocked: the list is a convenience, the code is still on screen */ }
}

/** Clears the list from this device. */
export function forgetCodes(storage = DEVICE) {
  try {
    open(storage)?.removeItem(RECENT_KEY)
  } catch { /* nothing kept that could not be cleared */ }
}
