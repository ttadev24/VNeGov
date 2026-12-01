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
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { anthropicChat } from './llmAnthropic.js'

const fakeClient = (response) => {
  const sent = []
  return { sent, messages: { create: async (body) => { sent.push(body); return response } } }
}
const TOOL = { type: 'function', function: { name: 'answer', description: 'Trả lời', parameters: { type: 'object', properties: { text: { type: 'string' } } } } }

test('the system message becomes the system parameter and tools take the Anthropic shape', async () => {
  const client = fakeClient({ model: 'claude-haiku-5-5', content: [{ type: 'text', text: 'ok' }] })
  await anthropicChat([{ role: 'system', content: 'Quy tắc' }, { role: 'user', content: 'Hỏi 1' }, { role: 'user', content: 'Hỏi 2' }], [TOOL], { client, model: 'claude-haiku-5-5' })
  const [body] = client.sent
  assert.equal(body.model, 'claude-haiku-5-5')
  assert.equal(body.system, 'Quy tắc')
  assert.deepEqual(body.messages, [{ role: 'user', content: 'Hỏi 1' }, { role: 'user', content: 'Hỏi 2' }])
  assert.deepEqual(body.tools, [{ name: 'answer', description: 'Trả lời', input_schema: TOOL.function.parameters }])
  assert.deepEqual(body.tool_choice, { type: 'auto' })
  assert.deepEqual(body.output_config, { effort: 'low' })
  assert.equal(body.max_tokens, 4096)
  for (const key of ['temperature', 'top_p', 'seed']) assert.ok(!(key in body), key)
})

test('without tools no tools or tool_choice are sent, and without a system message no system', async () => {
  const client = fakeClient({ model: 'claude-haiku-5-5', content: [{ type: 'text', text: 'ok' }] })
  await anthropicChat([{ role: 'user', content: 'x' }], undefined, { client, model: 'claude-haiku-5-5' })
  await anthropicChat([{ role: 'user', content: 'x' }], [], { client, model: 'claude-haiku-5-5' })
  for (const body of client.sent) for (const key of ['tools', 'tool_choice', 'system']) assert.ok(!(key in body), key)
})

test('a tool_use block becomes an OpenAI tool call and text blocks the content', async () => {
  const input = { text: 'Cần 2 bản sao', citations: ['service:1.004873'] }
  const client = fakeClient({ model: 'claude-haiku-5-5-20261101', content: [{ type: 'text', text: 'Đây ' }, { type: 'text', text: 'là' }, { type: 'tool_use', id: 'toolu_1', name: 'answer', input }] })
  const message = await anthropicChat([{ role: 'user', content: 'x' }], [TOOL], { client, model: 'claude-haiku-5-5' })
  assert.equal(message.role, 'assistant')
  assert.equal(message.content, 'Đây là')
  assert.equal(message.tool_calls.length, 1)
  assert.equal(message.tool_calls[0].type, 'function')
  assert.equal(message.tool_calls[0].function.name, 'answer')
  assert.equal(message.tool_calls[0].function.arguments, JSON.stringify(input))
  assert.equal(message.model, 'claude-haiku-5-5-20261101')
})

test('a reply with text only has no tool_calls, and the configured model stands in for a missing one', async () => {
  const client = fakeClient({ content: [{ type: 'text', text: 'Bạn hỏi thủ tục nào?' }] })
  const message = await anthropicChat([{ role: 'user', content: 'x' }], [TOOL], { client, model: 'claude-haiku-5-5' })
  assert.deepEqual(message, { role: 'assistant', content: 'Bạn hỏi thủ tục nào?', model: 'claude-haiku-5-5' })
})

test('toolChoice forces that tool, and array content (image blocks) goes through whole', async () => {
  const client = fakeClient({ model: 'claude-haiku-5-5', content: [{ type: 'text', text: 'ok' }] })
  const content = [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AAAA' } }, { type: 'text', text: 'Đọc' }]
  await anthropicChat([{ role: 'user', content }], [TOOL], { client, model: 'claude-haiku-5-5', toolChoice: 'answer' })
  assert.deepEqual(client.sent[0].tool_choice, { type: 'tool', name: 'answer' })
  assert.deepEqual(client.sent[0].messages, [{ role: 'user', content }])
})

test('toolChoice without tools sends no tool_choice', async () => {
  const client = fakeClient({ model: 'claude-haiku-5-5', content: [{ type: 'text', text: 'ok' }] })
  await anthropicChat([{ role: 'user', content: 'x' }], [], { client, model: 'claude-haiku-5-5', toolChoice: 'answer' })
  assert.ok(!('tool_choice' in client.sent[0]))
})
