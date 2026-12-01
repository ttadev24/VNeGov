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
import Keycloak from 'keycloak-js'
import { splitFrames } from './agentEvents.js'
import { splitLines } from './ndjson.js'
import { guarded, startCall } from './viewDay.js'

export const kc = new Keycloak({
  url: process.env.NEXT_PUBLIC_KEYCLOAK_URL ?? 'http://localhost:8080',
  realm: 'vnegov',
  clientId: 'vnegov-web',
})

// Back to the given page (default: where the citizen is now).
export const login = (path = location.pathname) => kc.login({ redirectUri: `${location.origin}${path}` })

const RATE_LIMITED = 'Bạn hỏi hơi nhanh, vui lòng đợi một phút.'
// The rate limiter's own 429 says this; any other 429 message is one a route wrote for the person (the e-mail quota).
const LIMITER_MESSAGE = /^Rate limit exceeded/

// What a non-2xx answer becomes: an Error with the server's message, status and list of problems.
async function failure(res) {
  const body = await res.json().catch(() => null)
  const ours = typeof body?.message === 'string' && !(res.status === 429 && LIMITER_MESSAGE.test(body.message))
  const message = res.status === 429 && !ours ? RATE_LIMITED : body?.message ?? `Lỗi ${res.status}`
  // The designer's validation answers a list of problems; anything else has none.
  const errors = Array.isArray(body?.errors) ? body.errors.filter((e) => typeof e === 'string') : []
  // A 409 with overwrite is a question the page may ask the user and send again; other 409s are plain refusals.
  return Object.assign(new Error(message), { status: res.status, errors, overwrite: body?.overwrite === true })
}

// A Blob is sent as it is, with the caller's Content-Type; any other body goes as JSON.
function bodyOf(body) {
  const isJson = body !== undefined && !(body instanceof Blob)
  return { type: isJson ? { 'Content-Type': 'application/json' } : {}, body: isJson ? JSON.stringify(body) : body }
}

// The token of a signed-in user, fresh for at least 30 seconds; a visitor who is not signed in is sent to log in first.
async function signedIn() {
  if (!kc.authenticated) {
    await login()
    throw new Error('Cần đăng nhập')
  }
  await kc.updateToken(30)
  return kc.token
}

async function request(url, { method = 'GET', body, headers = {}, signal } = {}) {
  const sent = bodyOf(body)
  const res = await fetch(url, { method, headers: { ...sent.type, ...headers }, body: sent.body, signal })
  if (!res.ok) throw await failure(res)
  return res.headers.get('content-type')?.includes('json') ? res.json() : res.blob()
}

/**
 * Signed-in call to /api; a visitor who is not signed in is sent to log in first. A call whose answer depends on the day viewed
 * ("Xem như ngày", see viewDay.js) carries it and is cancelled when the day changes: it then throws an error with superseded: true.
 */
export async function api(path, options = {}) {
  const token = await signedIn()
  const call = startCall(path, options)
  return guarded(call, () => request(`/api${call.path}`, { ...call.options, headers: { Authorization: `Bearer ${token}`, ...options.headers } }))
}

// Reads a streamed answer to its end: split(text) gives the complete parts of a buffer and the unfinished rest, onPart
// sees each part as it arrives, and the rest left at the end is returned.
async function readParts(res, split, onPart) {
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  try {
    for (;;) {
      const { done, value } = await reader.read()
      buffer += decoder.decode(value, { stream: !done })
      const { parts, rest } = split(buffer)
      buffer = rest
      parts.forEach(onPart)
      if (done) return buffer
    }
  } finally {
    // Closes the connection when onPart or split threw; after a full read it does nothing. It rejects when the stream had
    // already broken, and that error is the one being thrown, so the rejection is safe to ignore.
    await reader.cancel().catch(() => {})
  }
}

const lineParts = (text) => {
  const { lines, rest } = splitLines(text)
  return { parts: lines, rest }
}

const frameParts = (text) => {
  const { frames, rest } = splitFrames(text)
  return { parts: frames, rest }
}

/** Signed-in POST to /api whose answer is JSON lines; onLine sees each line as it arrives. A non-2xx answer throws like api(). A Blob body is sent as it is, with the caller's headers. Aborting signal stops the request and the reading. */
export async function apiStream(path, { body, headers = {}, signal } = {}, onLine) {
  const token = await signedIn()
  const sent = bodyOf(body)
  const res = await fetch(`/api${path}`, { method: 'POST', headers: { ...sent.type, ...headers, Authorization: `Bearer ${token}` }, body: sent.body, signal })
  if (!res.ok) throw await failure(res)
  const tail = await readParts(res, lineParts, onLine)
  // A last line without a newline still counts.
  if (tail.trim()) splitLines(`${tail}\n`).lines.forEach(onLine)
}

/** Signed-in GET of an event stream under /api, from after the event `after`; onFrame sees each frame as it arrives. A non-2xx answer throws like api(). Aborting signal stops the request and the reading. */
export async function apiEvents(path, { after = 0, signal } = {}, onFrame) {
  const token = await signedIn()
  const headers = { Authorization: `Bearer ${token}`, ...(after > 0 && { 'Last-Event-ID': String(after) }) }
  const res = await fetch(`/api${path}`, { headers, signal })
  if (!res.ok) throw await failure(res)
  // A frame cut off by the end is dropped: the stream opened again sends it whole.
  await readParts(res, frameParts, onFrame)
}

/** Call to /public: no token, works for visitors. Carries the viewed day, and is cancelled by a change of it, like api(). */
export function publicApi(path, options) {
  const call = startCall(path, options)
  return guarded(call, () => request(`/public${call.path}`, call.options))
}

let graph = null
/** The whole public knowledge graph (/id/graph.jsonld), fetched once per page load; a failed fetch is retried next time. */
export function linkedGraph() {
  graph ??= request('/id/graph.jsonld', { headers: { Accept: 'application/ld+json' } }).catch((e) => { graph = null; throw e })
  return graph
}
