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
export const GUEST_KEY = 'vnegov.guest'
const ENDED_KEY = 'vnegov.guestEnded'
const local = () => globalThis.localStorage

// A guest is a temporary citizen account (CONTEXT.md "Khách"); the same rule as server/guests.js, which web/ may not import.
export const isGuest = (username) => typeof username === 'string' && username.startsWith('khach-')
export const guestLabel = (username) => `Khách ${String(username).slice(-4).toUpperCase()}`

// Storage can be blocked (private window, cleared site data): then there is simply no guest session.
export function loadGuest(storage = local(), now = new Date()) {
  try {
    const s = JSON.parse(storage.getItem(GUEST_KEY))
    const valid = ['token', 'refreshToken', 'idToken', 'expiresAt'].every((k) => typeof s?.[k] === 'string') && Date.parse(s.expiresAt) > now.getTime()
    return valid ? s : null
  } catch {
    return null
  }
}
export function saveGuest(session, storage = local()) {
  try { storage.setItem(GUEST_KEY, JSON.stringify(session)) } catch { /* blocked storage: the session lasts until the page closes */ }
}
export function clearGuest(storage = local()) {
  try { storage.removeItem(GUEST_KEY) } catch { /* nothing stored */ }
}

export const hoursLeft = (expiresAt, now = new Date()) => Math.max(0, Math.ceil((Date.parse(expiresAt) - now.getTime()) / 3600e3))

// keycloak-js can be initialised only once per page, so a new guest session takes effect on the next load.
export function initOptions(saved, origin = globalThis.location?.origin) {
  const common = { pkceMethod: 'S256', checkLoginIframe: false }
  if (saved) return { ...common, token: saved.token, refreshToken: saved.refreshToken, idToken: saved.idToken }
  return { ...common, onLoad: 'check-sso', silentCheckSsoRedirectUri: `${origin}/silent-check-sso.html` }
}

// The guest was swept (Keycloak refused the refresh token): forget it and reload signed out, once, with a notice for the
// next page. A refresh that only failed (network down, Keycloak restarting) keeps the session for the next try.
export function onRefreshError({ refused, storage = local(), reload = () => location.reload() } = {}) {
  if (!refused) return
  try {
    if (storage.getItem(GUEST_KEY) === null) return
    storage.removeItem(GUEST_KEY)
    storage.setItem(ENDED_KEY, '1')
  } catch {
    return
  }
  reload()
}
export function takeEndedNotice(storage = local()) {
  try {
    const ended = storage.getItem(ENDED_KEY) !== null
    storage.removeItem(ENDED_KEY)
    return ended
  } catch {
    return false
  }
}

// Asks the BFF for a guest session and reloads so keycloak-js starts from it. `remember` keeps the chosen procedure across the reload.
export async function becomeGuest(remember = () => {}) {
  const res = await fetch('/public/guest', { method: 'POST' })
  const body = await res.json().catch(() => null)
  if (!res.ok) throw new Error(res.status === 429 ? 'Đã tạo quá nhiều phiên khách từ mạng này, vui lòng thử lại sau.' : body?.message ?? `Lỗi ${res.status}`)
  saveGuest(body)
  remember()
  location.reload()
}
