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
import { createRemoteJWKSet, jwtVerify } from 'jose'
import { HttpError } from './forms.js'
import { encodePath, signS3 } from './sigv4.js'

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
    return { token, username: payload.preferred_username, name: payload.name ?? null, email: payload.email ?? null, roles: payload.realm_access?.roles ?? [] }
  } catch {
    throw new HttpError(401, 'Phiên đăng nhập không hợp lệ')
  }
}

// A service token (client credentials), for the /internal routes: every BFF path is reachable from the Internet through Traefik,
// so the signature and the client the token was issued to (azp) are the only gate. No token or a bad one is 401; another client is 403.
export function createClientVerifier({ keys, issuer = () => process.env.TOKEN_ISSUER }) {
  return async function verifyClient(header, azp) {
    const token = header?.startsWith('Bearer ') ? header.slice(7) : null
    if (!token) throw new HttpError(401, 'Thiếu mã truy cập dịch vụ')
    const { payload } = await jwtVerify(token, keys, { issuer: issuer() }).catch(() => { throw new HttpError(401, 'Mã truy cập dịch vụ không hợp lệ') })
    if (payload.azp !== azp) throw new HttpError(403, 'Mã truy cập không dành cho tuyến này')
    return payload
  }
}
export const verifyClient = createClientVerifier({ keys: jwks })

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
// The system secrets come from OpenBao KV (secrets.js) at start-up, not from the container environment.
const credentials = {}
export function setCredentials({ bffClientSecret, s3AccessKey, s3SecretKey }) {
  if (![bffClientSecret, s3AccessKey, s3SecretKey].every((v) => typeof v === 'string' && v)) throw new Error('Bí mật hệ thống chưa đủ')
  Object.assign(credentials, { bffClientSecret, s3AccessKey, s3SecretKey })
}
const need = (name) => credentials[name] ?? (() => { throw new Error('Bí mật hệ thống chưa được nạp từ OpenBao') })()
export const bffToken = async () => serviceToken('vnegov-bff', need('bffClientSecret'))

// A refused write to a question may quote the row in the answer (a check constraint's "Failing row contains (...)"), address
// included, and the error log would carry it: the detail of those writes keeps only the method, the path and the status.
const writesQuestion = (method, path) => method !== 'GET' && /^\/data\/questions(\?|$)/.test(path)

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
    err.detail = `${method} ${path} -> ${res.status}${writesQuestion(method, path) ? '' : ` ${text.slice(0, 300)}`}`
    throw err
  }
  return text ? JSON.parse(text) : null
}

// Every S3 call is signed with the app's own identity (SeaweedFS -s3.config), limited to this bucket.
// shortcut: the content type is not part of the signature; sign it too if S3 ever serves content from untrusted callers.
function s3Fetch(method, path, { body, type } = {}) {
  const url = `${S3}${encodePath(path)}`
  const signed = signS3({ method, url, body, accessKey: need('s3AccessKey'), secretKey: need('s3SecretKey') })
  return fetch(url, { method, body, headers: { ...signed, ...(type ? { 'Content-Type': type } : {}) } })
}

export async function ensureBucket() {
  const res = await s3Fetch('PUT', `/${BUCKET}`)
  if (!res.ok && res.status !== 409) throw new Error(`create bucket: HTTP ${res.status}`)
}

// Defence in depth for the routes' own checks: no empty, "." or ".." segment, raw or percent-encoded, and no encoded separator.
function checkKey(key) {
  const bad = key.split('/').some((seg) => {
    try { const d = decodeURIComponent(seg); return d === '' || d === '.' || d === '..' || /[/\\]/.test(d) } catch { return true }
  })
  if (bad) throw new HttpError(404, 'Không tìm thấy tệp')
}

// The attachments bucket answers a signed HEAD: the file store is up and the app's credentials still work.
export const fileStoreReady = () => s3Fetch('HEAD', `/${BUCKET}`).then((r) => r.ok)

export async function putFile(key, body, type) {
  checkKey(key)
  const res = await s3Fetch('PUT', `/${BUCKET}/${key}`, { body, type })
  if (!res.ok) throw new Error(`S3 put: HTTP ${res.status}`)
}

export async function getFile(key) {
  checkKey(key)
  const res = await s3Fetch('GET', `/${BUCKET}/${key}`)
  if (res.status === 404) throw new HttpError(404, 'Không tìm thấy tệp')
  if (!res.ok) throw new Error(`S3 get: HTTP ${res.status}`)
  return res
}
