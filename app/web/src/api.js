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
import Keycloak from 'keycloak-js'

export const kc = new Keycloak({
  url: import.meta.env.VITE_KEYCLOAK_URL ?? 'http://localhost:8080',
  realm: 'vnegov',
  clientId: 'vnegov-web',
})

// Back to the given hash route of this page (default: where the citizen is now).
export const login = (hash = location.hash) => kc.login({ redirectUri: `${location.origin}${location.pathname}${hash}` })

const RATE_LIMITED = 'Bạn hỏi hơi nhanh, vui lòng đợi một phút.'

async function request(url, { method = 'GET', body, headers = {} } = {}) {
  const isJson = body !== undefined && !(body instanceof Blob)
  const res = await fetch(url, {
    method,
    headers: { ...(isJson && { 'Content-Type': 'application/json' }), ...headers },
    body: isJson ? JSON.stringify(body) : body,
  })
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    const message = res.status === 429 ? RATE_LIMITED : body?.message ?? `Lỗi ${res.status}`
    // The designer's validation answers a list of problems; anything else has none.
    const errors = Array.isArray(body?.errors) ? body.errors.filter((e) => typeof e === 'string') : []
    throw Object.assign(new Error(message), { status: res.status, errors })
  }
  return res.headers.get('content-type')?.includes('json') ? res.json() : res.blob()
}

/** Signed-in call to /api; a visitor who is not signed in is sent to log in first. */
export async function api(path, options = {}) {
  if (!kc.authenticated) {
    await login()
    throw new Error('Cần đăng nhập')
  }
  await kc.updateToken(30)
  return request(`/api${path}`, { ...options, headers: { Authorization: `Bearer ${kc.token}`, ...options.headers } })
}

/** Call to /public: no token, works for visitors. */
export const publicApi = (path, options) => request(`/public${path}`, options)

/** Uploads a file the citizen picked and returns its storage key. */
export async function uploadFile(file) {
  const { key } = await api('/files', { method: 'POST', body: file, headers: { 'Content-Type': file.type, 'X-File-Name': encodeURI(file.name) } })
  return key
}

let graph = null
/** The whole public knowledge graph (/id/graph.jsonld), fetched once per page load; a failed fetch is retried next time. */
export function linkedGraph() {
  graph ??= request('/id/graph.jsonld', { headers: { Accept: 'application/ld+json' } }).catch((e) => { graph = null; throw e })
  return graph
}
