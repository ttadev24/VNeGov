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
import { createRemoteJWKSet, jwtVerify } from 'jose'
import { HttpError } from './forms.js'

const GATEWAY = process.env.GATEWAY_URL ?? 'http://gateway:9080'
const REALM = `${process.env.KEYCLOAK_URL ?? 'http://keycloak:8080'}/realms/vnegov`
const S3 = process.env.S3_URL ?? 'http://storage:8333'
const BUCKET = 'attachments'

const jwks = createRemoteJWKSet(new URL(`${REALM}/protocol/openid-connect/certs`))

export async function verifyUser(header) {
  const token = header?.startsWith('Bearer ') ? header.slice(7) : null
  if (!token) throw new HttpError(401, 'Chưa đăng nhập')
  try {
    const { payload } = await jwtVerify(token, jwks, { issuer: process.env.TOKEN_ISSUER })
    // name and chuc_vu (position) are printed on the certificates this officer approves.
    return { token, username: payload.preferred_username, name: payload.name ?? null, title: payload.chuc_vu ?? null, roles: payload.realm_access?.roles ?? [], wardCode: payload.ward_code ?? null }
  } catch {
    throw new HttpError(401, 'Phiên đăng nhập không hợp lệ')
  }
}

// Client-credentials tokens for the BFF (workflow), cached until near expiry.
const cache = new Map()
export async function serviceToken(clientId, secret) {
  const hit = cache.get(clientId)
  if (hit && Date.now() < hit.exp) return hit.token
  const res = await fetch(`${REALM}/protocol/openid-connect/token`, {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: clientId, client_secret: secret }),
  })
  if (!res.ok) throw new Error(`token for ${clientId}: HTTP ${res.status}`)
  const t = await res.json()
  cache.set(clientId, { token: t.access_token, exp: Date.now() + (t.expires_in - 30) * 1000 })
  return t.access_token
}
export const bffToken = () => serviceToken('vnegov-bff', process.env.BFF_CLIENT_SECRET)

export async function gw(token, path, { method = 'GET', body, form, prefer } = {}) {
  const headers = { Authorization: `Bearer ${token}` }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (prefer) headers.Prefer = prefer
  else if (path.startsWith('/data/') && method === 'POST') headers.Prefer = 'return=representation'
  const res = await fetch(GATEWAY + path, {
    method,
    headers,
    body: form ?? (body === undefined ? undefined : JSON.stringify(body)),
  })
  const text = await res.text()
  if (!res.ok) {
    const err = new HttpError(res.status === 404 || res.status === 403 ? res.status : 502, 'Nền tảng từ chối yêu cầu')
    err.detail = `${method} ${path} -> ${res.status} ${text.slice(0, 300)}`
    throw err
  }
  return text ? JSON.parse(text) : null
}

// shortcut: S3 is reached inside the Docker network without signing (Tier 1 storage has no auth yet);
// switch to signed S3 requests when storage gets an identity config.
export async function ensureBucket() {
  const res = await fetch(`${S3}/${BUCKET}`, { method: 'PUT' })
  if (!res.ok && res.status !== 409) throw new Error(`create bucket: HTTP ${res.status}`)
}

// Defence in depth for the routes' own checks: no empty, "." or ".." segment, raw or percent-encoded, and no encoded separator.
function checkKey(key) {
  const bad = key.split('/').some((seg) => {
    try { const d = decodeURIComponent(seg); return d === '' || d === '.' || d === '..' || /[/\\]/.test(d) } catch { return true }
  })
  if (bad) throw new HttpError(404, 'Không tìm thấy tệp')
}

export async function putFile(key, body, type) {
  checkKey(key)
  const res = await fetch(`${S3}/${BUCKET}/${key}`, { method: 'PUT', body, headers: { 'Content-Type': type } })
  if (!res.ok) throw new Error(`S3 put: HTTP ${res.status}`)
}

export async function getFile(key) {
  checkKey(key)
  const res = await fetch(`${S3}/${BUCKET}/${key}`)
  if (res.status === 404) throw new HttpError(404, 'Không tìm thấy tệp')
  if (!res.ok) throw new Error(`S3 get: HTTP ${res.status}`)
  return res
}
