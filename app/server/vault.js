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

export class VaultError extends Error {
  constructor(message, status = null) {
    super(message)
    this.name = 'VaultError'
    this.status = status
  }
}

const TIMEOUT_MS = 10_000

export function createVault({ url, roleId, secretId, fetch: doFetch = fetch }) {
  let token = null
  let loginPromise = null

  // Messages carry only method, path and status: never the token, the secret id or a body.
  async function send(method, path, body, headers = {}) {
    try {
      return await doFetch(`${url}/v1/${path}`, {
        method,
        headers: { ...headers, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
    } catch (e) {
      throw new VaultError(`OpenBao ${method} ${path}: request failed (${e?.name ?? 'Error'}${e?.cause?.code ? ` ${e.cause.code}` : ''})`)
    }
  }

  // One shared promise so concurrent first calls log in once.
  function login() {
    loginPromise ??= (async () => {
      const res = await send('POST', 'auth/approle/login', { role_id: roleId, secret_id: secretId })
      if (!res.ok) throw new VaultError(`OpenBao AppRole login: HTTP ${res.status}`, res.status)
      let fresh
      try {
        fresh = (await res.json()).auth?.client_token
      } catch {
        throw new VaultError('OpenBao AppRole login: invalid JSON in the response', res.status)
      }
      if (!fresh) throw new VaultError('OpenBao AppRole login: no client token in the response')
      token = fresh
      return fresh
    })().finally(() => { loginPromise = null })
    return loginPromise
  }

  async function call(method, path, body, relogged = false) {
    const used = token ?? await login()
    const res = await send(method, path, body, { 'X-Vault-Token': used })
    if (res.status === 403 && !relogged) {
      // A concurrent call may already have replaced the rejected token: keep the fresh one.
      if (token === used) token = null
      return call(method, path, body, true)
    }
    if (method === 'GET' && res.status === 404) return null
    if (!res.ok) throw new VaultError(`OpenBao ${method} ${path}: HTTP ${res.status}`, res.status)
    if (res.status === 204) return {}
    try {
      return await res.json()
    } catch {
      throw new VaultError(`OpenBao ${method} ${path}: invalid JSON in the response`, res.status)
    }
  }

  return {
    read: (path) => call('GET', path),
    write: (path, body = {}) => call('POST', path, body),
  }
}

export function vaultFromEnv(env = process.env) {
  if (!env.BAO_APP_ROLE_ID || !env.BAO_APP_SECRET_ID) {
    throw new Error('BAO_APP_ROLE_ID và BAO_APP_SECRET_ID phải có trong .env: chạy scripts/init-env.sh')
  }
  return createVault({
    url: env.OPENBAO_URL ?? 'http://openbao:8200',
    roleId: env.BAO_APP_ROLE_ID,
    secretId: env.BAO_APP_SECRET_ID,
  })
}
