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
import { randomBytes } from 'node:crypto'
import { HttpError } from './forms.js'

// The group carries the realm role of the same name; vnegov-guest cannot read realm roles, so the role rides on the group.
// Never taken from input: manage-users could otherwise put an account into any group.
const GROUP = 'mcp-khach'
export const USERNAME_PREFIX = 'mcp.'
const MAX_TEXT = 80
// The account name is `mcp.` + email, and the MCP event log keeps usernames of at most 100 characters (routes/mcp.js).
const MAX_EMAIL = 96
const EMAIL = /^[^\s@<>\p{Cc}]+@[^\s@<>\p{Cc}]+\.[^\s@<>\p{Cc}]+$/u
const UNSAFE = /[\p{Cc}<>]/u
const enc = encodeURIComponent
const UNAVAILABLE = 'Không cập nhật được quyền, thử lại sau'

export const usernameFor = (email) => USERNAME_PREFIX + String(email).toLowerCase()

function text(value, label) {
  const v = typeof value === 'string' ? value.trim() : ''
  if (!v) throw new HttpError(400, `${label} không được để trống`)
  if (v.length > MAX_TEXT) throw new HttpError(400, `${label} tối đa ${MAX_TEXT} ký tự`)
  if (UNSAFE.test(v)) throw new HttpError(400, `${label} có ký tự không hợp lệ`)
  return v
}

export function validateGrant(body) {
  const b = body !== null && typeof body === 'object' ? body : {}
  const name = text(b.name, 'Họ tên')
  const unit = text(b.unit, 'Đơn vị')
  const email = typeof b.email === 'string' ? b.email.trim().toLowerCase() : ''
  if (email.length > MAX_EMAIL || !EMAIL.test(email)) throw new HttpError(400, 'Email không hợp lệ')
  return { name, email, unit }
}

// Keycloak's default user profile requires firstName and lastName, and a missing one sends the first login to «Update
// Account Information». A Vietnamese name puts the family name first, so it becomes lastName and the rest firstName;
// a one-word name keeps lastName '-', which displayName drops again, so the list shows what was submitted.
const NO_LAST_NAME = '-'
function splitName(name) {
  const [, last, first] = name.match(/^(\S+)\s+(.+)$/) ?? []
  return last ? { lastName: last, firstName: first } : { lastName: NO_LAST_NAME, firstName: name }
}
const displayName = (u) => [u.lastName === NO_LAST_NAME ? '' : u.lastName, u.firstName].filter(Boolean).join(' ')

// 18 random bytes: 24 URL-safe characters. The caller shows it once; it is never logged or stored here.
const tempPassword = () => randomBytes(18).toString('base64url')

// MCP access through the vnegov-guest service account (design D3, contract C5).
export function createMcpAdmin({ secret, fetch = globalThis.fetch, keycloak = process.env.KEYCLOAK_URL ?? 'http://keycloak:8080' }) {
  const realm = `${keycloak}/realms/vnegov`
  const admin = `${keycloak}/admin/realms/vnegov`
  let cached = null
  let groupId = null

  // The detail is for the server log only, as with gw; it holds no request body, so no password.
  const fail = async (res, what) => {
    const err = new HttpError(502, UNAVAILABLE)
    err.upstreamStatus = res.status
    err.detail = `${what}: HTTP ${res.status} ${(await res.text().catch(() => '')).slice(0, 300)}`
    return err
  }
  async function token() {
    if (cached && Date.now() < cached.exp) return cached.token
    const res = await fetch(`${realm}/protocol/openid-connect/token`, {
      method: 'POST',
      body: new URLSearchParams({ grant_type: 'client_credentials', client_id: 'vnegov-guest', client_secret: secret }),
    })
    if (!res.ok) throw await fail(res, 'mcp service token')
    const t = await res.json()
    cached = { token: t.access_token, exp: Date.now() + (t.expires_in - 30) * 1000 }
    return cached.token
  }
  async function call(method, path, { body, ok = [] } = {}) {
    let res
    try {
      const headers = { Authorization: `Bearer ${await token()}` }
      if (body !== undefined) headers['Content-Type'] = 'application/json'
      res = await fetch(admin + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
    } catch (e) {
      if (e instanceof HttpError) throw e
      throw Object.assign(new HttpError(502, UNAVAILABLE), { detail: `${method} ${path.split('?')[0]}: ${e.message}` })
    }
    if (!res.ok && !ok.includes(res.status)) throw await fail(res, `${method} ${path.split('?')[0]}`)
    return res
  }
  async function group() {
    if (groupId) return groupId
    const found = await (await call('GET', `/groups?search=${GROUP}&exact=true`)).json()
    const hit = found.find((g) => g.name === GROUP)
    if (!hit) throw Object.assign(new HttpError(502, UNAVAILABLE), { detail: `group ${GROUP} not found` })
    groupId = hit.id
    return groupId
  }
  const itemOf = (u, granted) => ({
    id: u.id,
    username: u.username,
    name: displayName(u),
    email: u.email ?? '',
    unit: u.attributes?.donvi?.[0] ?? '',
    enabled: u.enabled !== false,
    granted,
  })
  // Only accounts made here carry mcp_account: the grant and revoke ids come from the browser.
  async function account(id) {
    const res = await call('GET', `/users/${enc(id)}`, { ok: [404] })
    const user = res.ok ? await res.json() : null
    if (!user || user.attributes?.mcp_account?.[0] !== 'true') throw new HttpError(404, 'Không tìm thấy tài khoản MCP')
    return user
  }

  return {
    group: GROUP,
    // Capped at 500 accounts (the Keycloak `max` below); a longer list needs paging here and in the screen.
    async list() {
      const [users, members] = await Promise.all([
        call('GET', '/users?q=mcp_account:true&max=500&briefRepresentation=false').then((r) => r.json()),
        group().then((gid) => call('GET', `/groups/${enc(gid)}/members?max=500`)).then((r) => r.json()),
      ])
      const inGroup = new Set(members.map((m) => m.id))
      return users.map((u) => itemOf(u, inGroup.has(u.id)))
    },
    async create(input) {
      const { name, email, unit } = validateGrant(input)
      const username = usernameFor(email)
      const password = tempPassword()
      let res
      try {
        res = await call('POST', '/users', {
          body: {
            username,
            email,
            ...splitName(name),
            enabled: true,
            groups: [GROUP],
            attributes: { donvi: [unit], mcp_account: ['true'] },
            credentials: [{ type: 'password', value: password, temporary: true }],
          },
        })
      } catch (e) {
        if (e.upstreamStatus === 409) throw new HttpError(409, 'Tài khoản với email này đã tồn tại')
        throw e
      }
      const id = res.headers.get('location')?.split('/').pop()
      if (!id) throw Object.assign(new HttpError(502, UNAVAILABLE), { detail: 'Keycloak did not say which user it made' })
      return { id, username, tempPassword: password }
    },
    async grant(id) {
      const user = await account(id)
      await call('PUT', `/users/${enc(id)}/groups/${enc(await group())}`)
      return itemOf(user, true)
    },
    // Leaving the group drops the role from introspection at once; the consents are what kill offline refresh tokens (design D4).
    async revoke(id) {
      const user = await account(id)
      await call('DELETE', `/users/${enc(id)}/groups/${enc(await group())}`, { ok: [404] })
      const consents = await (await call('GET', `/users/${enc(id)}/consents`)).json()
      await Promise.all(consents.map(({ clientId }) => call('DELETE', `/users/${enc(id)}/consents/${enc(clientId)}`, { ok: [404] })))
      await call('POST', `/users/${enc(id)}/logout`)
      return itemOf(user, false)
    },
  }
}
