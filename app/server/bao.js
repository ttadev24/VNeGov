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
import { readFileSync } from 'node:fs'

const CAS_CONFLICT = 'check-and-set parameter did not match the current version'
const REQUEST_TIMEOUT_MS = 10000

// `errors` is what OpenBao answered; the request, and with it the token, never goes in.
export class BaoError extends Error {
  constructor(status, errors) {
    super(`OpenBao trả về ${status}${errors.length ? `: ${errors.join('; ')}` : ''}`)
    this.status = status
    this.errors = errors
  }
}

export const isCasConflict = (err) => err instanceof BaoError && err.status === 400 && err.errors.some((e) => e.includes(CAS_CONFLICT))

// OpenBao's pki/cert/<serial> takes lowercase byte pairs joined by "-" (or ":"), not the
// plain uppercase hex of X509Certificate.serialNumber.
export const baoSerial = (serial) => serial.toLowerCase().match(/../g).join('-')

// Read on every call: each initialisation issues a new app token into the file.
const readToken = () => process.env.OPENBAO_TOKEN || readFileSync(process.env.OPENBAO_TOKEN_FILE ?? '/pki/app-token', 'utf8').trim()

const orElse = (fallback) => (err) => {
  if (err instanceof BaoError && err.status === 404) return fallback
  throw err
}

async function errorsOf(res) {
  try {
    const body = JSON.parse(await res.text())
    return Array.isArray(body.errors) ? body.errors : []
  } catch {
    // A proxy answering with HTML has no OpenBao errors; the status still says what failed.
    return []
  }
}

export function createBao({ addr = process.env.OPENBAO_ADDR ?? 'http://openbao:8200', token = readToken, fetch = globalThis.fetch } = {}) {
  async function call(method, path, { body, auth = true } = {}) {
    const res = await fetch(`${addr}/v1/${path}`, {
      method,
      headers: { ...(auth && { 'X-Vault-Token': token() }), ...(body !== undefined && { 'Content-Type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    if (!res.ok) throw new BaoError(res.status, await errorsOf(res))
    return res
  }
  const json = async (...args) => {
    const res = await call(...args)
    return res.status === 204 ? {} : res.json()
  }

  return {
    read: (path) => json('GET', path).then((r) => r.data ?? null, orElse(null)),
    write: (path, body) => json('POST', path, { body }).then((r) => r.data ?? null),
    list: (path) => json('GET', `${path}?list=true`).then((r) => r.data?.keys ?? [], orElse([])),
    kvGet: (path) => json('GET', `kv/data/${path}`).then((r) => ({ data: r.data.data, version: r.data.metadata.version }), orElse(null)),
    kvPut: (path, data, { cas } = {}) => json('POST', `kv/data/${path}`, { body: { ...(cas !== undefined && { options: { cas } }), data } }).then((r) => r.data.version),
    raw: (path) => call('GET', path, { auth: false }).then(async (res) => Buffer.from(await res.arrayBuffer()), orElse(null)),
    // sealedcode and uninitcode make a sealed or fresh server answer 200 with its state, not 503/501.
    health: () => json('GET', 'sys/health?standbyok=true&sealedcode=200&uninitcode=200', { auth: false }).then(({ initialized, sealed }) => ({ initialized, sealed })),
    renewSelf: () => json('POST', 'auth/token/renew-self').then(() => undefined),
  }
}

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export async function waitForBao(bao, { seconds = Number(process.env.OPENBAO_WAIT_SECONDS ?? 120), intervalMs = 2000, sleep = pause } = {}) {
  for (let waited = 0; ; waited += intervalMs) {
    try {
      const { initialized, sealed } = await bao.health()
      if (initialized && !sealed) return
    } catch {
      // Still starting, which is the case being waited for; the bounded wait below reports it.
    }
    if (waited >= seconds * 1000) throw new Error(`OpenBao chưa sẵn sàng sau ${seconds} giây, app dừng`)
    await sleep(intervalMs)
  }
}
