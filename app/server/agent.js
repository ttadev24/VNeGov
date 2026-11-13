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
import { enqueue } from './llmQueue.js'

export const LLM_URL = process.env.LLM_URL ?? 'http://ollama:11434/v1'
const MODEL = process.env.LLM_MODEL ?? 'qwen3:4b-instruct'

/**
 * Every LLM call waits its turn in the shared queue (see llmQueue.js). options.temperature (default 0.2) and options.seed
 * are sent; other options are not.
 */
export const chat = (messages, tools, options) => enqueue(() => post(messages, tools, options))

async function post(messages, tools, { temperature = 0.2, seed } = {}) {
  const res = await fetch(`${LLM_URL}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    // Optional, e.g. LLM_REASONING_EFFORT=none turns thinking off for reasoning models such as qwen3:8b; read per call.
    body: JSON.stringify({ model: MODEL, messages, tools, temperature, seed, reasoning_effort: process.env.LLM_REASONING_EFFORT || undefined }),
    signal: AbortSignal.timeout(60_000),
  })
  if (!res.ok) throw new Error(`LLM HTTP ${res.status}`)
  // A parse error would quote the start of the body, which can be model output or the OCR text it was given.
  const body = await res.json().catch(() => { throw new Error(`LLM HTTP ${res.status}, body is not JSON`) })
  return withTextToolCall(body.choices[0].message, tools)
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
