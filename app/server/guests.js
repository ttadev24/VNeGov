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
        // The khach group carries the citizen role (realm file); one call, so a failure leaves no half-made user.
        body: { username, enabled: true, groups: ['/khach'], attributes: { expires_at: [expiresAt] }, credentials: [{ type: 'password', value: password, temporary: false }] },
      })
      const id = res.headers.get('location')?.split('/').pop()
      if (!id) throw new Error('Keycloak did not say which user it made')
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

const UPLOAD_KEY = /^[0-9a-f-]{36}\/[^/]+$/ // keys made by POST /api/files
const REVOKE_REASON = 'dữ liệu thử hết hạn'
const enc = encodeURIComponent
const done404 = (e) => { if (e?.status !== 404) throw e }

// One expired guest, in an order a failed run can resume (design mục 5): the user goes last, so the next run finds it again.
async function sweepOne(user, { gw, bffToken, deleteFile }) {
  if (!isGuest(user.username)) throw new Error(`${user.username} is not a guest`) // every delete below is keyed by this name
  const svc = await bffToken()
  const owner = { p: { owner: user.username } }
  for (const doc of await gw(svc, `/data/documents?owner=eq.${enc(user.username)}&select=id`)) {
    await gw(svc, '/data/rpc/revoke_document', { method: 'POST', body: { p: { id: doc.id, reason: REVOKE_REASON, actor: 'he-thong' } } })
      .catch((e) => { if (!String(e.detail ?? e.message).includes('đã bị thu hồi')) throw e })
  }
  for (const pid of await gw(svc, '/data/rpc/guest_requests', { method: 'POST', body: owner })) {
    // File keys are random, so the process variables are the only record of them: delete files before the process.
    const vars = (await gw(svc, `/workflow/history/historic-variable-instances?processInstanceId=${enc(pid)}&size=100`).catch((e) => { done404(e); return { data: [] } })).data
    // A request row names its process, but only the process's initiator proves it is the guest's (as GET /api/requests checks).
    if (!vars.some(({ variable: v }) => v.name === 'initiator' && v.value === user.username)) continue
    for (const { variable: v } of vars) {
      if (typeof v.value === 'string' && UPLOAD_KEY.test(v.value)) await deleteFile(v.value)
      if (v.name === 'documentId' && typeof v.value === 'string' && v.value) await deleteFile(`documents/${v.value}.pdf`)
    }
    await gw(svc, `/workflow/runtime/process-instances/${enc(pid)}`, { method: 'DELETE' }).catch(done404)
    await gw(svc, `/workflow/history/historic-process-instances/${enc(pid)}`, { method: 'DELETE' }).catch(done404)
  }
  await gw(svc, '/data/rpc/purge_guest_requests', { method: 'POST', body: owner })
  await gw(svc, `/data/support_requests?owner=eq.${enc(user.username)}`, { method: 'DELETE' }) // the conversation goes with the guest
}

// A guest that filed nothing in its first hour goes early: a few addresses could otherwise hold every place for a day.
export const GUEST_IDLE_MS = 3600e3
// A guest who only called an officer has still used the session: the officer keeps the request.
async function filedNothing(user, { gw, bffToken }) {
  const svc = await bffToken()
  if ((await gw(svc, '/data/rpc/guest_requests', { method: 'POST', body: { p: { owner: user.username } } })).length) return false
  return (await gw(svc, `/data/support_requests?owner=eq.${enc(user.username)}&select=id&limit=1`)).length === 0
}

export async function sweepGuests({ admin, gw, bffToken, deleteFile, now = new Date(), log }) {
  let removed = 0
  let failed = 0
  for (const user of await admin.list()) {
    try {
      const idle = now.getTime() - user.createdTimestamp > GUEST_IDLE_MS
      if (!expired(user, now) && !(idle && (await filedNothing(user, { gw, bffToken })))) continue
      await sweepOne(user, { gw, bffToken, deleteFile })
      await admin.remove(user.id)
      removed += 1
    } catch (e) {
      failed += 1
      log.error({ err: e, detail: e.detail, guest: user.username }, 'guest sweep failed, retried next run')
    }
  }
  return { removed, failed }
}
