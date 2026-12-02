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
import { createHash, randomBytes } from 'node:crypto'

// A scripted MCP client that walks the same path as Claude's connector: discovery from the 401, the browser login at
// Keycloak, the authorization code with PKCE S256, then JSON-RPC over HTTP to the stateless server.
export const CLAUDE_CALLBACK = 'https://claude.ai/api/mcp/auth_callback'

const b64url = (buf) => buf.toString('base64url')
let nextId = 1

export function decodeJwt(token) {
  return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'))
}

/** The resource_metadata URL in a `WWW-Authenticate: Bearer ...` header, or null. */
export function resourceMetadataOf(header) {
  return /resource_metadata="([^"]+)"/.exec(header ?? '')?.[1] ?? null
}

/** RFC 9728 then RFC 8414 (path-inserted form, the one clients try first), both read through the gateway. */
export async function discover(mcpUrl) {
  const res = await fetch(mcpUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
  const prmUrl = resourceMetadataOf(res.headers.get('www-authenticate'))
  if (!prmUrl) throw new Error(`no resource_metadata in the ${res.status} answer of ${mcpUrl}`)
  const prm = await (await fetch(prmUrl)).json()
  const issuer = new URL(prm.authorization_servers[0])
  const asRes = await fetch(`${new URL(mcpUrl).origin}/.well-known/oauth-authorization-server${issuer.pathname}`)
  if (!asRes.ok) throw new Error(`authorization server metadata: HTTP ${asRes.status}`)
  return { prmUrl, prm, as: await asRes.json() }
}

/**
 * Fills Keycloak's login form and, for a temporary password, its UPDATE_PASSWORD form. `done` settles once the login
 * has left Keycloak (the redirect back), so a form that never asks for a new password is told apart from a slow one.
 * Returns true if the password was changed.
 */
export async function keycloakLogin(page, { username, password, newPassword }, done) {
  await page.locator('#username').fill(username)
  await page.locator('#password').fill(password)
  await page.locator('#kc-login').click()
  const update = page.locator('#password-new')
  const asked = await withTimeout(Promise.race([update.waitFor().then(() => true), done.then(() => false)]), 20_000,
    `the login of ${username} neither finished nor asked for a new password`)
  if (!asked) return false
  if (!newPassword) throw new Error(`Keycloak asks ${username} for a new password and none was given`)
  await update.fill(newPassword)
  await page.locator('#password-confirm').fill(newPassword)
  await page.locator('#kc-passwd-update-form [type=submit]').first().click()
  return true
}

/**
 * Authorization code + PKCE S256 for a confidential client, the login done in the browser page. The redirect to
 * Claude's callback is caught before the browser follows it: only its URL (code and state) is read.
 * Returns {accessToken, refreshToken, passwordChanged}.
 */
export async function oauthLogin(page, { authUrl, tokenUrl, clientId, clientSecret, username, password, newPassword,
  scope = 'openid mcp offline_access', redirectUri = CLAUDE_CALLBACK }) {
  const verifier = b64url(randomBytes(32))
  const challenge = b64url(createHash('sha256').update(verifier).digest())
  const state = b64url(randomBytes(16))
  let landed
  const caught = new Promise((resolve) => { landed = resolve })
  // Playwright does not route a request that follows a redirect, so the redirect is read from Keycloak's own answer
  // and the browser gets a stub page instead. The Claude hosts are blocked outright: nothing reaches them.
  const keycloak = `${new URL(authUrl).origin}/**`
  const blocked = ['https://claude.ai/**', 'https://claude.com/**']
  const context = page.context()
  for (const host of blocked) await context.route(host, (route) => route.abort())
  await context.route(keycloak, async (route) => {
    const response = await route.fetch({ maxRedirects: 0 })
    const location = response.headers().location
    if (location?.startsWith(redirectUri)) {
      landed(location)
      return route.fulfill({ status: 200, contentType: 'text/plain', body: 'callback caught' })
    }
    return route.fulfill({ response })
  })
  try {
    const url = new URL(authUrl)
    url.search = new URLSearchParams({ response_type: 'code', client_id: clientId, redirect_uri: redirectUri, scope, state,
      code_challenge: challenge, code_challenge_method: 'S256' }).toString()
    await page.goto(url.toString())
    const passwordChanged = await keycloakLogin(page, { username, password, newPassword }, caught)
    const back = new URL(await withTimeout(caught, 20_000, `no redirect to ${redirectUri} after the login of ${username}`))
    if (back.searchParams.get('state') !== state) throw new Error('the callback state does not match')
    const code = back.searchParams.get('code')
    if (!code) throw new Error(`the callback carries no code: ${back.searchParams.get('error') ?? back.search}`)
    const res = await tokenRequest(tokenUrl, { clientId, clientSecret }, {
      grant_type: 'authorization_code', code, redirect_uri: redirectUri, code_verifier: verifier,
    })
    if (res.status !== 200) throw new Error(`token endpoint: HTTP ${res.status} ${JSON.stringify(res.body)}`)
    return { accessToken: res.body.access_token, refreshToken: res.body.refresh_token, passwordChanged }
  } finally {
    await context.unroute(keycloak)
    for (const host of blocked) await context.unroute(host)
  }
}

/** Basic client authentication, as a confidential connector does. Returns {status, body}. */
export async function tokenRequest(tokenUrl, { clientId, clientSecret }, form) {
  const res = await fetch(tokenUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: `Basic ${Buffer.from(`${encodeURIComponent(clientId)}:${encodeURIComponent(clientSecret)}`).toString('base64')}`,
    },
    body: new URLSearchParams(form),
  })
  return { status: res.status, body: await res.json().catch(() => null) }
}

export const refresh = (tokenUrl, client, refreshToken) => tokenRequest(tokenUrl, client, { grant_type: 'refresh_token', refresh_token: refreshToken })

/** One JSON-RPC request to the MCP endpoint; the server is stateless and answers plain JSON. Returns {status, headers, body}. */
export async function rpc(url, token, method, params) {
  const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }
  if (token) headers.Authorization = `Bearer ${token}`
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({ jsonrpc: '2.0', id: nextId++, method, ...(params === undefined ? {} : { params }) }),
  })
  const text = await res.text()
  let body = null
  try { body = JSON.parse(text) } catch { body = text }
  return { status: res.status, headers: res.headers, body }
}

/** tools/call, returning the HTTP status and the tool result ({content, structuredContent, isError}). */
export async function callTool(url, token, name, args) {
  const res = await rpc(url, token, 'tools/call', { name, arguments: args })
  return { status: res.status, error: res.body?.error ?? null, result: res.body?.result ?? null }
}

/** Polls `probe` until it returns a truthy value; returns {value, ms}, or throws after `ms`. */
export async function within(ms, probe, { every = 250, what = 'condition' } = {}) {
  const start = Date.now()
  for (;;) {
    const value = await probe()
    if (value) return { value, ms: Date.now() - start }
    if (Date.now() - start > ms) throw new Error(`${what} not met within ${ms} ms`)
    await new Promise((r) => setTimeout(r, every))
  }
}

function withTimeout(promise, ms, message) {
  let timer
  return Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(message)), ms) })])
    .finally(() => clearTimeout(timer))
}
