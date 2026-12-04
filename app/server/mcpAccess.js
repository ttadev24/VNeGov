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
// Edit-level accounts are in this group too (they stay in GROUP): the realm role of the same name lets the MCP service allow the draft tools.
const WRITE_GROUP = 'mcp-sua-thu-tuc'
const LEVELS = ['doc', 'sua']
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
  const level = b.level === undefined ? 'doc' : b.level
  if (!LEVELS.includes(level)) throw new HttpError(400, 'Mức quyền không hợp lệ')
  return { name, email, unit, level }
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
  const groupIds = new Map()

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
  // optional: a realm made before the edit level has no such group, and nobody can be in it.
  async function group(name = GROUP, { optional = false } = {}) {
    if (groupIds.has(name)) return groupIds.get(name)
    const found = await (await call('GET', `/groups?search=${name}&exact=true`)).json()
    const hit = found.find((g) => g.name === name)
    if (!hit && optional) return null
    if (!hit) throw Object.assign(new HttpError(502, UNAVAILABLE), { detail: `group ${name} not found` })
    groupIds.set(name, hit.id)
    return hit.id
  }
  const members = async (name, opts) => {
    const id = await group(name, opts)
    return id === null ? [] : (await call('GET', `/groups/${enc(id)}/members?max=500`)).json()
  }
  const itemOf = (u, granted, level = 'doc') => ({
    id: u.id,
    username: u.username,
    name: displayName(u),
    email: u.email ?? '',
    unit: u.attributes?.donvi?.[0] ?? '',
    enabled: u.enabled !== false,
    granted,
    level,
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
      const [users, readers, editors] = await Promise.all([
        call('GET', '/users?q=mcp_account:true&max=500&briefRepresentation=false').then((r) => r.json()),
        members(GROUP),
        members(WRITE_GROUP, { optional: true }),
      ])
      const inGroup = new Set(readers.map((m) => m.id))
      const canEdit = new Set(editors.map((m) => m.id))
      return users.map((u) => itemOf(u, inGroup.has(u.id), canEdit.has(u.id) ? 'sua' : 'doc'))
    },
    async create(input) {
      const { name, email, unit, level } = validateGrant(input)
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
            groups: level === 'sua' ? [GROUP, WRITE_GROUP] : [GROUP],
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
    // Granting again gives read-only: revoke left both groups, so an old edit level never comes back by itself.
    async grant(id) {
      const user = await account(id)
      await call('PUT', `/users/${enc(id)}/groups/${enc(await group())}`)
      return itemOf(user, true)
    },
    // Leaving the groups drops the roles from introspection at once; the consents are what kill offline refresh tokens (design D4).
    async revoke(id) {
      const user = await account(id)
      // Both ids first: a lookup that fails after the read group is gone would leave consents and sessions alive.
      const [readId, writeId] = [await group(), await group(WRITE_GROUP, { optional: true })]
      await call('DELETE', `/users/${enc(id)}/groups/${enc(readId)}`, { ok: [404] })
      if (writeId !== null) await call('DELETE', `/users/${enc(id)}/groups/${enc(writeId)}`, { ok: [404] })
      const consents = await (await call('GET', `/users/${enc(id)}/consents`)).json()
      await Promise.all(consents.map(({ clientId }) => call('DELETE', `/users/${enc(id)}/consents/${enc(clientId)}`, { ok: [404] })))
      await call('POST', `/users/${enc(id)}/logout`)
      return itemOf(user, false)
    },
    // Only for an account that still has read access: the edit group alone grants nothing, and a revoked account must not look editable.
    async setLevel(id, level) {
      if (!LEVELS.includes(level)) throw new HttpError(400, 'Mức quyền không hợp lệ')
      const user = await account(id)
      const names = (await (await call('GET', `/users/${enc(id)}/groups`)).json()).map((g) => g.name)
      if (!names.includes(GROUP)) throw new HttpError(409, 'Tài khoản đã bị thu hồi')
      await call(level === 'sua' ? 'PUT' : 'DELETE', `/users/${enc(id)}/groups/${enc(await group(WRITE_GROUP))}`, { ok: level === 'sua' ? [] : [404] })
      return { id: user.id, username: user.username, level }
    },
    // The level the MCP service trusts for a call: null unless this is an MCP account made here that still has read access.
    async levelOf(username) {
      if (typeof username !== 'string' || !username.startsWith(USERNAME_PREFIX)) return null
      const found = await (await call('GET', `/users?username=${enc(username)}&exact=true&briefRepresentation=false`)).json()
      const user = found.find((u) => u.username === username)
      if (user?.attributes?.mcp_account?.[0] !== 'true') return null
      const names = (await (await call('GET', `/users/${enc(user.id)}/groups`)).json()).map((g) => g.name)
      if (!names.includes(GROUP)) return null
      return names.includes(WRITE_GROUP) ? 'sua' : 'doc'
    },
  }
}
