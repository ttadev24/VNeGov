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
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// The running stack the browser flows test (scripts/e2e-browser.sh loads .env and the ports into the environment).
const env = process.env
for (const name of ['APP_PORT', 'DEMO_USER_PASSWORD']) {
  if (!env[name]) throw new Error(`${name} is not set: run ./scripts/e2e-browser.sh`)
}
export const APP = env.E2E_BASE_URL ?? `http://localhost:${env.APP_PORT}`
export const KEYCLOAK = env.KEYCLOAK_PUBLIC_URL ?? `http://localhost:${env.KEYCLOAK_PORT ?? 8080}`
const ISSUER = `${KEYCLOAK}/realms/vnegov`
export const PASSWORD = env.DEMO_USER_PASSWORD
export const USERS = { cv: 'chuyenvien.an', ld: 'lanhdao.so' }
export const SERVICE = '1.004873'

/** Where the setup project keeps the signed-in state of a role: outside the checkout, like the traces. */
export const authFile = (role) => join(env.PW_AUTH_DIR ?? join(tmpdir(), 'vnegov-e2e-auth'), `${role}.json`)

async function token(user) {
  const res = await fetch(`${ISSUER}/protocol/openid-connect/token`, {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'password', client_id: 'vnegov-web', username: user, password: PASSWORD }),
  })
  if (!res.ok) throw new Error(`no token for ${user}: HTTP ${res.status}`)
  return (await res.json()).access_token
}

async function call(url, { method = 'GET', body, headers = {} } = {}) {
  const res = await fetch(url, { method, headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) })
  const text = await res.text()
  let parsed = text
  try { parsed = JSON.parse(text) } catch { /* not JSON: kept as text for the error message */ }
  if (!res.ok) throw new Error(`${method} ${url}: HTTP ${res.status} ${text.slice(0, 200)}`)
  return parsed
}

/** A call to /api as a demo account, for the data a test sets up or checks; the flows under test go through the screens. */
export const staffApi = async (role, path, options) => call(`${APP}/api${path}`, { ...options, headers: { Authorization: `Bearer ${await token(USERS[role])}` } })
export const publicApi = (path, options) => call(`${APP}/public${path}`, options)

/**
 * Sends a question to the Sở as "Hỏi cán bộ" does. POST /public/questions takes 5 a minute from one address and the suite sends
 * more, so a 429 is sent again after a pause, as a citizen would after the notice.
 */
export async function sendQuestion(question, context = { reason: 'no-basis' }) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await publicApi('/questions', { method: 'POST', body: { question, context } })
    } catch (e) {
      if (!/HTTP 429/.test(e.message) || attempt === 4) throw e
      await new Promise((r) => setTimeout(r, 15_000))
    }
  }
}

/**
 * An approved knowledge item made through the API, as scripts/e2e.sh scenario 2 does with its fixed draft: no LLM, so a spec
 * that needs one item does not depend on another spec having run first. Returns { code, id, knowledgeId }.
 */
export async function approvedItem({ question, title, text, citations, context }) {
  const { code } = await sendQuestion(question, context)
  const row = (await staffApi('cv', '/questions')).find((q) => q.code === code)
  if (!row) throw new Error(`question ${code} is not in the queue`)
  await staffApi('cv', `/questions/${row.id}/classify`, { method: 'POST', body: { action: 'draft' } })
  const saved = await staffApi('cv', `/questions/${row.id}/draft`, { method: 'PUT', body: { title, text, citations } })
  if (!Object.values(saved.checks).every(Boolean)) throw new Error(`the fixed draft fails its checks: ${JSON.stringify(saved.checks)}`)
  await staffApi('cv', `/questions/${row.id}/submit`, { method: 'POST', body: {} })
  const approved = await staffApi('ld', `/questions/${row.id}/approve`, { method: 'POST', body: {} })
  return { code, id: row.id, knowledgeId: approved.knowledgeId }
}

/**
 * Watches a page for what a visitor should never meet: console errors, uncaught errors, and same-origin requests that fail or
 * answer 4xx/5xx. A request the page itself cancels (navigation, AbortController) is not a failure.
 */
export function watch(page) {
  const seen = { console: [], errors: [], requests: [] }
  const ours = (url) => url.startsWith(APP)
  page.on('console', (m) => { if (m.type() === 'error') seen.console.push(`${m.text()} @ ${m.location().url}`) })
  page.on('pageerror', (e) => seen.errors.push(e.message))
  page.on('requestfailed', (r) => { if (ours(r.url()) && r.failure()?.errorText !== 'net::ERR_ABORTED') seen.requests.push(`${r.method()} ${r.url()} ${r.failure()?.errorText}`) })
  page.on('response', (r) => { if (ours(r.url()) && r.status() >= 400) seen.requests.push(`${r.request().method()} ${r.url()} ${r.status()}`) })
  return seen
}

/**
 * The text on the page whose contrast with the background behind it is under WCAG AA (4.5:1, or 3:1 for large text).
 * Runs in the page. The background is the first opaque one up the tree; text over an image or a gradient is skipped, as it
 * cannot be judged from styles.
 */
export function lowContrast() {
  // color-mix() computes to `color(srgb r g b / a)` with channels from 0 to 1; rgb() keeps 0 to 255.
  const rgb = (s) => {
    const n = (s.match(/[\d.]+/g) ?? []).map(Number)
    return s.startsWith('color(srgb') ? [...n.slice(0, 3).map((v) => v * 255), ...n.slice(3)] : n
  }
  const lum = ([r, g, b]) => {
    const c = [r, g, b].map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4 })
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
  }
  const blend = (fg, bg) => { const a = fg[3] ?? 1; return [0, 1, 2].map((i) => fg[i] * a + bg[i] * (1 - a)) }
  function background(el) {
    for (let e = el; e; e = e.parentElement) {
      const s = getComputedStyle(e)
      if (s.backgroundImage !== 'none') return null
      const c = rgb(s.backgroundColor)
      if (c.length >= 3 && (c[3] ?? 1) > 0.9) return c
    }
    return rgb(getComputedStyle(document.documentElement).backgroundColor)
  }
  const bad = []
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const el = n.parentElement
    if (!n.textContent.trim() || !el || !el.checkVisibility?.({ opacityProperty: true, visibilityProperty: true })) continue
    const s = getComputedStyle(el)
    const box = el.getBoundingClientRect()
    if (box.width < 2 || box.height < 2 || s.clip === 'rect(0px, 0px, 0px, 0px)') continue
    const bg = background(el)
    if (!bg) continue
    const fg = blend(rgb(s.color), bg)
    const [hi, lo] = [lum(fg), lum(bg)].sort((a, b) => b - a)
    const ratio = (hi + 0.05) / (lo + 0.05)
    const size = parseFloat(s.fontSize)
    const large = size >= 24 || (size >= 18.66 && Number(s.fontWeight) >= 700)
    if (ratio < (large ? 3 : 4.5)) bad.push(`${ratio.toFixed(2)} "${n.textContent.trim().slice(0, 40)}" (${s.color} on rgb(${bg.slice(0, 3).join(', ')}))`)
  }
  return [...new Set(bad)]
}
