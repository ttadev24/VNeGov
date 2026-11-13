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
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as agent from './agent.js'

test('LLM_REASONING_EFFORT is sent when set and left out otherwise', async (t) => {
  const bodies = []
  t.mock.method(globalThis, 'fetch', async (_url, opts) => {
    bodies.push(JSON.parse(opts.body))
    return new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }))
  })
  const was = process.env.LLM_REASONING_EFFORT
  t.after(() => { if (was === undefined) delete process.env.LLM_REASONING_EFFORT; else process.env.LLM_REASONING_EFFORT = was })
  delete process.env.LLM_REASONING_EFFORT
  await agent.chat([{ role: 'user', content: 'x' }])
  process.env.LLM_REASONING_EFFORT = 'none'
  await agent.chat([{ role: 'user', content: 'x' }])
  assert.deepEqual(bodies.map((b) => b.reasoning_effort), [undefined, 'none'])
})

test('chat sends temperature 0.2 and no seed by default, and the sampling options a caller gives', async (t) => {
  const bodies = []
  t.mock.method(globalThis, 'fetch', async (_url, opts) => {
    bodies.push(JSON.parse(opts.body))
    return new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }))
  })
  await agent.chat([{ role: 'user', content: 'x' }], [])
  await agent.chat([{ role: 'user', content: 'x' }], [], { temperature: 0, seed: 7, signal: AbortSignal.timeout(1000) })
  assert.deepEqual(bodies.map((b) => [b.temperature, b.seed]), [[0.2, undefined], [0, 7]])
  assert.equal(bodies[1].signal, undefined)
})

// Recorded from qwen3:4b-instruct on draft-ai for out-of-scope questions (11 of 15 runs): the tool call came back as the
// message text, with no tool_calls.
const RECORDED = [
  'answer{"text":"Không có thông tin về thủ tục đăng ký xe máy mới mua trong các căn cứ đã cung cấp.","citations":[]}',
  'answer({"text":"Câu hỏi của bạn liên quan đến việc cấp giấy phép lái xe hạng B lần đầu, nhưng không có căn cứ nào.","citations":[]})',
  '<tool_call>\n{"name": "answer", "arguments": {"text": "Không có căn cứ.", "citations": []}}\n</tool_call>',
]
const tool = (name) => ({ type: 'function', function: { name, parameters: { type: 'object' } } })
async function replyWith(t, content, tools) {
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({ choices: [{ message: { role: 'assistant', content } }] })))
  return agent.chat([{ role: 'user', content: 'x' }], tools)
}

test('a tool call written as text is read as that call, only for a tool that was offered', async (t) => {
  for (const content of RECORDED) {
    const message = await replyWith(t, content, [tool('answer'), tool('hoi_lai')])
    assert.equal(agent.toolArgs(message, 'answer').citations.length, 0, content)
    assert.match(agent.toolArgs(message, 'answer').text, /căn cứ/)
    t.mock.restoreAll()
    for (const tools of [[tool('hoi_lai')], [], undefined]) {
      const refused = await replyWith(t, content, tools)
      assert.equal(refused.tool_calls, undefined, 'not offered')
      assert.throws(() => agent.toolArgs(refused, 'answer'), /Invalid AI tool call/)
      t.mock.restoreAll()
    }
  }
})

test('a tool call written as text under a name that was not offered is refused', async (t) => {
  for (const content of ['tra_loi{"text":"x","citations":[]}', '<tool_call>{"name": "tra_loi", "arguments": {"text": "x"}}</tool_call>']) {
    const message = await replyWith(t, content, [tool('answer')])
    assert.equal(message.tool_calls, undefined)
    assert.throws(() => agent.toolArgs(message, 'answer'), /Invalid AI tool call/)
    t.mock.restoreAll()
  }
})

test('a tool call written as text with partial or trailing JSON is refused', async (t) => {
  for (const content of [
    'answer{"text":"x","citations":[',
    'answer({"text":"x","citations":[]}',
    'answer{"text":"x","citations":[]} và thêm chữ',
    'Đây là câu trả lời: answer{"text":"x","citations":[]}',
    'answer["x"]',
    '<tool_call>{"name": "answer", "arguments": {"text": "x"}</tool_call>',
    '<tool_call>{"name": "answer", "arguments": "x"}</tool_call>',
  ]) {
    const message = await replyWith(t, content, [tool('answer')])
    assert.equal(message.tool_calls, undefined, content)
    t.mock.restoreAll()
  }
})

test('a real tool call and plain text are passed on unchanged', async (t) => {
  const call = { role: 'assistant', content: '', tool_calls: [{ function: { name: 'answer', arguments: '{"text":"x","citations":[]}' } }] }
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({ choices: [{ message: call }] })))
  assert.deepEqual(await agent.chat([{ role: 'user', content: 'x' }], [tool('answer')]), call)
  t.mock.restoreAll()
  assert.deepEqual(await replyWith(t, 'Bạn vui lòng chỉ rõ thủ tục nào.', [tool('answer')]), { role: 'assistant', content: 'Bạn vui lòng chỉ rõ thủ tục nào.' })
})

test('a body that is not JSON fails without quoting the body', async (t) => {
  const body = 'Họ tên: Nguyễn Văn Bình, số 079123456789'
  t.mock.method(globalThis, 'fetch', async () => new Response(body, { status: 200 }))
  await assert.rejects(agent.chat([{ role: 'user', content: 'x' }]), (err) => {
    // A parse error quotes only the first characters, so the start of the body is what to look for.
    assert.ok(!String(err.message).includes('Họ tên'), err.message)
    return true
  })
})
