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
import { LLM_URL } from './agent.js'
import { fileStoreReady } from './platform.js'

// Named by what each service does for people, in the order the portal lists them.
export const SERVICES = [
  { id: 'database', name: 'Cơ sở dữ liệu' },
  { id: 'login', name: 'Đăng nhập' },
  { id: 'signing', name: 'Khoá ký số' },
  { id: 'workflow', name: 'Luồng xử lý hồ sơ' },
  { id: 'files', name: 'Kho tệp' },
  { id: 'assistant', name: 'Trợ lý AI' },
  { id: 'asr', name: 'Nhận giọng nói' },
  { id: 'tts', name: 'Đọc to' },
  { id: 'ocr', name: 'Đọc giấy tờ' },
  { id: 'mcp', name: 'Cổng MCP cho AI ngoài' },
]

/** compose.mcp.yml turns the MCP plug-in on; anything but the exact string "true" leaves it off. */
export const mcpOn = (env = process.env) => env.MCP_ENABLED === 'true'

/** The optional services this instance runs without, set by compose.no-llm.yml, compose.no-voice.yml and compose.no-ocr.yml. */
export function offFromEnv(env = process.env) {
  const off = new Set()
  if (env.LLM_ENABLED === 'false') off.add('assistant')
  if (env.VOICE_ENABLED === 'false') ['asr', 'tts'].forEach((id) => off.add(id))
  if (env.OCR_ENABLED === 'false') off.add('ocr')
  if (!mcpOn(env)) off.add('mcp')
  return off
}

/** One probe per service: true when it answers. Each fetch stops at the timeout itself, so a hung service frees its socket. */
export function defaultProbes({ gw, bffToken, asr, tts, fetch = globalThis.fetch, env = process.env, timeoutMs = 2000 }) {
  const answers = (url) => fetch(url, { signal: AbortSignal.timeout(timeoutMs) }).then((r) => r.ok)
  const keycloak = env.KEYCLOAK_URL ?? 'http://keycloak:8080'
  const openbao = env.OPENBAO_URL ?? 'http://openbao:8200'
  return {
    database: async () => Array.isArray(await gw(await bffToken(), '/data/areas?select=code&limit=1')),
    login: () => answers(`${keycloak}/realms/vnegov/.well-known/openid-configuration`),
    // 200 only when initialised, unsealed and active: a sealed vault cannot sign.
    signing: () => answers(`${openbao}/v1/sys/health`),
    workflow: async () => Boolean(await gw(await bffToken(), '/workflow/management/engine')),
    files: () => fileStoreReady(),
    assistant: () => answers(`${LLM_URL}/models`),
    asr: () => asr.available(),
    tts: () => tts.available(),
    ocr: () => answers(`${env.OCR_URL ?? 'http://ocr:8000'}/health`),
    mcp: () => answers(`${env.MCP_URL ?? 'http://mcp:3100'}/healthz`),
  }
}

const within = (promise, ms) => {
  let timer
  const late = new Promise((resolve) => { timer = setTimeout(() => resolve(false), ms) })
  return Promise.race([promise, late]).finally(() => clearTimeout(timer))
}

/**
 * The portal's "Hệ thống đang chạy": each service up, down or off, and the enabled federated sources.
 * Only names and states leave the server: no address, version or error text.
 */
export function createStatus({ probes, sources, off = new Set(), timeoutMs = 2000, ttlMs = 30_000, now = Date.now }) {
  let cached = null
  let at = -Infinity
  let running = null
  const single = new Map()

  async function service({ id, name }) {
    if (off.has(id)) return { id, name, state: 'off' }
    const ok = await within(Promise.resolve().then(probes[id]).then(Boolean, () => false), timeoutMs)
    return { id, name, state: ok ? 'up' : 'down' }
  }

  async function federated() {
    try {
      return (await sources.list()).filter((s) => s.enabled).map((s) => ({
        name: s.name,
        publisherId: s.publisher_id,
        state: s.last_ok_at && !s.last_error ? 'up' : 'down',
        lastReadAt: s.last_ok_at ?? null,
        signed: Boolean(s.catalog_signed),
      }))
    } catch {
      return null
    }
  }

  async function check() {
    const [services, peers] = await Promise.all([Promise.all(SERVICES.map(service)), federated()])
    return { checkedAt: new Date(now()).toISOString(), services, sources: peers }
  }

  return {
    async read() {
      if (cached && now() - at < ttlMs) return cached
      // Callers that arrive while a check runs share it, so a busy hall never multiplies the probes.
      running ??= check().then((result) => { cached = result; at = now(); return result }).finally(() => { running = null })
      return running
    },
    // One service on its own, for a screen that needs only that one: the same timeout, cached as long as read().
    readOne(id) {
      const hit = single.get(id)
      if (hit && (hit.at === null || now() - hit.at < ttlMs)) return hit.result
      const entry = { at: null, result: service(SERVICES.find((s) => s.id === id)) }
      entry.result.then(() => { entry.at = now() })
      single.set(id, entry)
      return entry.result
    },
  }
}
