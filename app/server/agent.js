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
  return (await res.json()).choices[0].message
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
