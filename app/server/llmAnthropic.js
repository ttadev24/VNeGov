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
import { ReadError } from './readErrors.js'

const toAnthropicTool = ({ function: { name, description, parameters } }) => ({ name, ...(description ? { description } : {}), input_schema: parameters })

/**
 * One Messages API call for OpenAI-style messages and tools; the reply comes back in the OpenAI shape agent.js returns
 * for Ollama, with the model that answered. System messages become the system parameter. No temperature, top_p or seed:
 * Claude Haiku 5.5 refuses values other than its defaults. toolChoice names a tool the model must call; content given as
 * an array of blocks (images) goes through as it is.
 */
const split = (messages) => {
  const system = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n')
  return { ...(system ? { system } : {}), messages: messages.filter((m) => m.role !== 'system').map(({ role, content }) => ({ role, content })) }
}

export async function anthropicChat(messages, tools, { client, model, toolChoice }) {
  const request = {
    model,
    max_tokens: 4096,
    ...split(messages),
    ...(tools?.length ? { tools: tools.map(toAnthropicTool), tool_choice: toolChoice ? { type: 'tool', name: toolChoice } : { type: 'auto' } } : {}),
    output_config: { effort: 'low' },
  }
  const response = await client.messages.create(request)
  const content = response.content.filter((b) => b.type === 'text').map((b) => b.text).join('')
  const calls = response.content.filter((b) => b.type === 'tool_use')
    .map((b) => ({ type: 'function', function: { name: b.name, arguments: JSON.stringify(b.input) } }))
  return { role: 'assistant', content, ...(calls.length ? { tool_calls: calls } : {}), model: response.model ?? model }
}

// Structured outputs need additionalProperties:false on every object; the caller's schema is copied, not changed.
const closed = (node) => {
  if (Array.isArray(node)) return node.map(closed)
  if (!node || typeof node !== 'object') return node
  const copy = Object.fromEntries(Object.entries(node).map(([k, v]) => [k, closed(v)]))
  return copy.type === 'object' ? { ...copy, additionalProperties: false } : copy
}

/**
 * One streaming Messages API call whose answer must follow the JSON schema (output_config.format). onContent gets every
 * text delta; a signal aborts the request. Returns what readerChat returns: { content, model, seconds, promptTokens }.
 */
export async function anthropicStream(messages, { client, model, schema, signal, onContent }) {
  const started = performance.now()
  const stream = client.messages.stream({
    model,
    max_tokens: 8192,
    ...split(messages),
    output_config: { effort: 'low', format: { type: 'json_schema', schema: closed(schema) } },
  }, { signal })
  if (onContent) stream.on('text', (delta) => onContent(delta))
  const final = await stream.finalMessage()
  // A cut-off answer is not a sketch: too long for Claude is too long here as well, a refusal may still be read locally.
  if (final.stop_reason === 'max_tokens') throw new ReadError('too-long')
  if (final.stop_reason === 'refusal') throw new Error('Claude refused the request')
  return {
    content: final.content.filter((b) => b.type === 'text').map((b) => b.text).join(''),
    model: final.model ?? model,
    seconds: Math.round((performance.now() - started) / 100) / 10,
    promptTokens: final.usage?.input_tokens ?? null,
  }
}
