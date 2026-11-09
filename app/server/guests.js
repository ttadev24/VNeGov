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

// A guest is a temporary citizen account (CONTEXT.md "Khách"). Only the BFF makes these names: the realm has no self-registration.
export const GUEST_PREFIX = 'khach-'
export const GUEST_TTL_MS = 24 * 3600e3
const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789'

export const isGuest = (username) => typeof username === 'string' && username.startsWith(GUEST_PREFIX)

// 8 characters from 36; the modulo bias is irrelevant for a name that only has to be unique.
export const guestUsername = (random = randomBytes) => GUEST_PREFIX + [...random(8)].map((b) => ALPHABET[b % ALPHABET.length]).join('')

const positive = (value, fallback) => (/^\d+$/.test(String(value ?? '')) && Number(value) > 0 ? Number(value) : fallback)
export const guestLimits = (env = process.env) => ({
  perIpHour: positive(env.GUEST_PER_IP_HOUR, 60),
  maxActive: positive(env.GUEST_MAX_ACTIVE, 500),
  maxCases: positive(env.GUEST_MAX_CASES, 3),
})

// A guest whose expires_at was dropped still expires, a day after it was made.
export function expired({ expiresAt, createdTimestamp }, now) {
  const end = expiresAt ? Date.parse(expiresAt) : createdTimestamp + GUEST_TTL_MS
  return !(end > now.getTime())
}

// Keycloak Admin API as the vnegov-guest service account (manage-users and view-users of this realm only).
export function createGuestAdmin({ secret, fetch = globalThis.fetch, keycloak = process.env.KEYCLOAK_URL ?? 'http://keycloak:8080' }) {
  const realm = `${keycloak}/realms/vnegov`
  const admin = `${keycloak}/admin/realms/vnegov`
  let cached = null

  const fail = async (res, what) => {
    const err = new Error(`${what}: HTTP ${res.status}`)
    err.detail = (await res.text().catch(() => '')).slice(0, 300)
    return err
  }
  const grant = async (params, what) => {
    const res = await fetch(`${realm}/protocol/openid-connect/token`, { method: 'POST', body: new URLSearchParams(params) })
    if (!res.ok) throw await fail(res, what)
    return res.json()
  }
  async function token() {
    if (cached && Date.now() < cached.exp) return cached.token
    const t = await grant({ grant_type: 'client_credentials', client_id: 'vnegov-guest', client_secret: secret }, 'guest service token')
    cached = { token: t.access_token, exp: Date.now() + (t.expires_in - 30) * 1000 }
    return cached.token
  }
  async function call(method, path, { body, ok = [] } = {}) {
    const headers = { Authorization: `Bearer ${await token()}` }
    if (body !== undefined) headers['Content-Type'] = 'application/json'
    const res = await fetch(admin + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
    if (!res.ok && !ok.includes(res.status)) throw await fail(res, `${method} ${path.split('?')[0]}`)
    return res
  }

  return {
    async count() {
      return (await call('GET', `/users/count?search=${GUEST_PREFIX}`)).json()
    },
    async create({ username, password, expiresAt }) {
      const res = await call('POST', '/users', {
        body: { username, enabled: true, attributes: { expires_at: [expiresAt] }, credentials: [{ type: 'password', value: password, temporary: false }] },
      })
      const id = res.headers.get('location')?.split('/').pop()
      if (!id) throw new Error('Keycloak did not say which user it made')
      const role = await (await call('GET', '/roles/citizen')).json()
      await call('POST', `/users/${encodeURIComponent(id)}/role-mappings/realm`, { body: [{ id: role.id, name: role.name }] })
      return id
    },
    async signIn(username, password) {
      const t = await grant({ grant_type: 'password', client_id: 'vnegov-web', scope: 'openid offline_access', username, password }, 'guest sign-in')
      return { token: t.access_token, refreshToken: t.refresh_token, idToken: t.id_token }
    },
    async list() {
      const users = await (await call('GET', `/users?search=${GUEST_PREFIX}&max=500&briefRepresentation=false`)).json()
      return users.filter((u) => isGuest(u.username))
        .map((u) => ({ id: u.id, username: u.username, expiresAt: u.attributes?.expires_at?.[0] ?? null, createdTimestamp: u.createdTimestamp }))
    },
    async remove(id) {
      await call('DELETE', `/users/${encodeURIComponent(id)}`, { ok: [404] })
    },
  }
}
