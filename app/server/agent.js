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
import Anthropic from '@anthropic-ai/sdk'
import { enqueue } from './llmQueue.js'
import { anthropicChat, anthropicStream } from './llmAnthropic.js'
import { ReadError } from './readErrors.js'
import { readerChat, readerConfig } from './readerLlm.js'
import { redact } from './redact.js'
import { todayVN } from './lawTime.js'

export const LLM_URL = process.env.LLM_URL ?? 'http://ollama:11434/v1'
const MODEL = process.env.LLM_MODEL ?? 'qwen3:4b-instruct'
export const LOCAL_MODEL = MODEL
const DAILY_CALLS = 2000

// An unset or empty value means the default; trimmed and lower-cased so ' Ollama ' in a .env still chooses Ollama.
const choice = (value) => String(value ?? '').trim().toLowerCase()

/** The configured provider for chat, before the key check: Claude unless LLM_PROVIDER=ollama (ADR 0034). */
export const llmProvider = (env = process.env) => (choice(env.LLM_PROVIDER) === 'ollama' ? 'ollama' : 'anthropic')

/** The configured reader for paper photos, before the key check: Claude unless PAPER_PROVIDER=local (ADR 0034). */
export const paperChoice = (env = process.env) => (choice(env.PAPER_PROVIDER) === 'local' ? 'local' : 'anthropic')

if (choice(process.env.LLM_PROVIDER) && !['anthropic', 'ollama'].includes(choice(process.env.LLM_PROVIDER))) {
  console.warn(`LLM_PROVIDER=${choice(process.env.LLM_PROVIDER)} is not anthropic or ollama: the assistant uses the default, anthropic`)
}
if (choice(process.env.PAPER_PROVIDER) && !['anthropic', 'local'].includes(choice(process.env.PAPER_PROVIDER))) {
  console.warn(`PAPER_PROVIDER=${choice(process.env.PAPER_PROVIDER)} is not anthropic or local: paper reading uses the default, anthropic`)
}
if ((llmProvider() === 'anthropic' || paperChoice() === 'anthropic') && !process.env.ANTHROPIC_API_KEY) {
  console.warn('Claude is the default provider but ANTHROPIC_API_KEY is empty: the assistant and paper reading run on this machine (Ollama, Tesseract)')
}

/**
 * Every Ollama call waits its turn in the shared queue (see llmQueue.js). options.temperature (default 0.2),
 * options.seed and options.maxTokens (sent as max_tokens, no cap when left out) are sent; other options are not. options.signal cancels the call: it takes a waiting job out of the queue and
 * cuts a running fetch, so a caller that gave up leaves nothing behind in the shared GPU queue. For the flows whose data must stay on this machine: paper reading, law
 * mapping and rule suggestions.
 */
export const localChat = (messages, tools, options) => enqueue(() => post(messages, tools, options), { signal: options?.signal })

// The provider variables are read per call, as LLM_REASONING_EFFORT is.
const useAnthropic = () => llmProvider() === 'anthropic' && Boolean(process.env.ANTHROPIC_API_KEY)
const anthropicModel = () => process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5'

/** The provider and model chat answers with when nothing goes wrong. */
export const providerInfo = () => (useAnthropic() ? { provider: 'anthropic', model: anthropicModel() } : { provider: 'ollama', model: MODEL })

/** Who reads paper photos: Claude by default when a key is set, this machine with PAPER_PROVIDER=local or no key (ADR 0031, 0034); read per call. */
export const paperProvider = () => (paperChoice() === 'anthropic' && process.env.ANTHROPIC_API_KEY ? 'anthropic' : 'local')

/** How many files one chat turn may carry; PAPER_MAX_FILES, default 4. */
export const paperMaxFiles = () => {
  const n = Number(process.env.PAPER_MAX_FILES)
  return Number.isInteger(n) && n > 0 ? n : 4
}

let client = null
let injected = null // the fake client of a test; the real chat client (20 s) must never serve a sketch
let count = { day: '', calls: 0 }

/** Tests only: replaces the Anthropic client (null: build it from the key again) and starts a new daily count. */
export function useAnthropicClient(fake) {
  client = fake
  injected = fake
  count = { day: '', calls: 0 }
}

const dailyLimit = () => {
  const n = Number.parseInt(process.env.ANTHROPIC_DAILY_CALLS, 10)
  return Number.isInteger(n) && n >= 0 ? n : DAILY_CALLS
}

// Counted in memory, so a restart starts the day again; the day turns at midnight in Vietnam.
function takeCall() {
  const day = todayVN()
  if (count.day !== day) count = { day, calls: 0 }
  if (count.calls >= dailyLimit()) return false
  count.calls++
  return true
}

// One client for chat() and visionChat(). No retries and a short bound: a failed or hung call falls back at once, well inside the MCP's 70 s wait.
const anthropicClient = () => (client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: 20_000, maxRetries: 0 }))

// A workflow sketch reads a whole document, so it gets its own client with a longer bound than the 20 s of chat().
let sketchClient = null
const streamClient = () => injected ?? (sketchClient ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: 90_000, maxRetries: 0 }))

// The error message can quote the request, so only its class and status are logged.
export const describe = (err) => `${err?.constructor?.name ?? 'Error'}${err?.status ? ` ${err.status}` : ''}`

const redacted = (messages) => messages.map((m) => (m.role === 'system' || typeof m.content !== 'string' ? m : { ...m, content: redact(m.content) }))

/**
 * The assistant's model: Claude by default (unless LLM_PROVIDER=ollama) when a key is set and today's
 * ANTHROPIC_DAILY_CALLS are not used up, else Ollama through localChat. Claude gets the user turns redacted and the system message (public legal text) as
 * it is; it does not wait in the GPU queue, and any error answers the same turn with Ollama. The message carries the
 * model that answered. options.signal reaches only the Ollama call; Claude keeps its own 20 s bound.
 */
export async function chat(messages, tools, options) {
  if (!useAnthropic() || !takeCall()) return localChat(messages, tools, options)
  try {
    return await anthropicChat(redacted(messages), tools, { client: anthropicClient(), model: anthropicModel() })
  } catch (err) {
    console.warn(`Anthropic call failed (${describe(err)}): this turn answers with Ollama`)
    return localChat(messages, tools, options)
  }
}

/**
 * Reads paper photos with Claude, the default when a key is set (ADR 0031, 0034): the messages carry image blocks and the model must call the tool toolName.
 * Nothing is redacted, since redact() cannot reach into an image. The count is chat()'s. Returns null when the paper
 * provider is local, today's calls are used up, or Claude fails or takes over 20 s; the caller then reads the text with
 * Tesseract and localChat().
 */
export async function visionChat(messages, tools, { toolName }) {
  // Without a name the call would silently leave the tool to the model.
  if (!toolName) throw new TypeError('visionChat needs the toolName to force')
  if (paperProvider() !== 'anthropic' || !takeCall()) return null
  try {
    return await anthropicChat(messages, tools, { client: anthropicClient(), model: anthropicModel(), toolChoice: toolName })
  } catch (err) {
    console.warn(`Anthropic paper call failed (${describe(err)}): this photo is read on this machine`)
    return null
  }
}

async function post(messages, tools, { temperature = 0.2, seed, maxTokens, signal } = {}) {
  const res = await fetch(`${LLM_URL}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    // Optional, e.g. LLM_REASONING_EFFORT=none turns thinking off for reasoning models such as qwen3:8b; read per call.
    body: JSON.stringify({ model: MODEL, messages, tools, temperature, seed, max_tokens: maxTokens, reasoning_effort: process.env.LLM_REASONING_EFFORT || undefined }),
    signal: signal ? AbortSignal.any([AbortSignal.timeout(60_000), signal]) : AbortSignal.timeout(60_000),
  })
  if (!res.ok) throw new Error(`LLM HTTP ${res.status}`)
  // A parse error would quote the start of the body, which can be model output or the OCR text it was given.
  const body = await res.json().catch(() => { throw new Error(`LLM HTTP ${res.status}, body is not JSON`) })
  return { ...withTextToolCall(body.choices[0].message, tools), model: MODEL }
}

const TOOL_CALL_TAG = /^<tool_call>([\s\S]*)<\/tool_call>$/
const NAMED_CALL = /^([A-Za-z_][A-Za-z0-9_]*)(\(?)([\s\S]*?)(\)?)$/

const jsonObject = (text) => {
  try {
    const value = JSON.parse(text)
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null
  } catch {
    return null // not one whole JSON object: not a call
  }
}

/**
 * qwen3:4b-instruct sometimes writes its tool call as the message text and sends no tool_calls: `answer{…}`,
 * `answer({…})` or `<tool_call>{"name": …, "arguments": {…}}</tool_call>`, and nothing else around it. Such a text
 * becomes that one call when its name is one of the offered tools and its arguments are one whole JSON object; any
 * other text stays text, so a caller that wanted a tool call still refuses it. The arguments then go through the
 * caller's own checks, unchanged.
 */
function withTextToolCall(message, tools) {
  if (message?.tool_calls?.length || typeof message?.content !== 'string' || !tools?.length) return message
  const offered = new Set(tools.map((t) => t.function?.name))
  const content = message.content.trim()
  let call = null
  const tagged = TOOL_CALL_TAG.exec(content)
  if (tagged) {
    const value = jsonObject(tagged[1].trim())
    const keys = value ? Object.keys(value).sort().join() : ''
    if (keys === 'arguments,name' && typeof value.name === 'string' && jsonObject(JSON.stringify(value.arguments))) {
      call = { name: value.name, args: value.arguments }
    }
  } else {
    const named = NAMED_CALL.exec(content)
    // An opening bracket needs its closing one, and neither may stand alone.
    if (named && named[2].length === named[4].length) {
      const args = jsonObject(named[3])
      if (args) call = { name: named[1], args }
    }
  }
  if (!call || !offered.has(call.name)) return message
  return { ...message, content: '', tool_calls: [{ type: 'function', function: { name: call.name, arguments: JSON.stringify(call.args) } }] }
}

export const args = (call) => {
  const a = call.function.arguments
  return typeof a === 'string' ? JSON.parse(a || '{}') : (a ?? {})
}

export function toolArgs(message, name) {
  const calls = message?.tool_calls
  if (!Array.isArray(calls) || calls.length !== 1 || calls[0]?.function?.name !== name) throw new Error('Invalid AI tool call')
  const value = args(calls[0])
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid AI tool arguments')
  return value
}

/**
 * How much of a document a workflow sketch may read: SKETCH_MAX_CHARS (default 120000) with Claude, the reader's limit with Ollama.
 * `timeoutMs` bounds a whole sketch: SKETCH_TIMEOUT_SECONDS (default 180).
 */
export function sketchConfig(env = process.env) {
  const seconds = Number(env.SKETCH_TIMEOUT_SECONDS)
  const timeoutMs = Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 180_000
  if (llmProvider(env) === 'ollama' || !env.ANTHROPIC_API_KEY) return { maxChars: readerConfig(env).maxChars, timeoutMs }
  const n = Math.floor(Number(env.SKETCH_MAX_CHARS))
  return { maxChars: Number.isSafeInteger(n) && n >= 1 ? n : 120000, timeoutMs }
}

/**
 * Streams a workflow sketch: Claude when it is the provider and today's calls are not used up, else (or when Claude
 * fails, even mid-stream) Ollama through readerChat. onFallback() runs once before Ollama starts a fresh stream through
 * the same onContent. Errors from onContent and an aborted signal pass through without a fallback. `reader` is for tests.
 */
export async function sketchChat(messages, { schema, signal: caller, onContent, onFallback, reader = readerChat } = {}) {
  // A stalled stream must free the caller's per-user lock, so the whole sketch has a bound of its own.
  const signal = AbortSignal.any([caller, AbortSignal.timeout(sketchConfig().timeoutMs)].filter(Boolean))
  if (useAnthropic() && takeCall()) {
    const stop = new AbortController()
    let callbackError = null
    const forward = onContent && ((text) => {
      try {
        onContent(text)
      } catch (err) {
        callbackError = err
        stop.abort()
      }
    })
    try {
      const answer = await anthropicStream(redacted(messages), {
        client: streamClient(), model: anthropicModel(), schema, onContent: forward,
        signal: AbortSignal.any([signal, stop.signal].filter(Boolean)),
      })
      return { ...answer, provider: 'anthropic' }
    } catch (err) {
      if (callbackError) throw callbackError
      if (signal?.aborted || err instanceof ReadError) throw err
      console.warn(`Anthropic sketch failed (${describe(err)}): this sketch is read with Ollama`)
      onFallback?.()
    }
  }
  return { ...(await reader(messages, { schema, signal, onContent })), provider: 'ollama' }
}
