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
import { spawnSync } from 'node:child_process'
import Anthropic from '@anthropic-ai/sdk'
import * as agent from './agent.js'

const LLM_MODEL = process.env.LLM_MODEL ?? 'qwen3:4b-instruct'

test('LLM_REASONING_EFFORT is sent when set and left out otherwise', async (t) => {
  const bodies = []
  t.mock.method(globalThis, 'fetch', async (_url, opts) => {
    bodies.push(JSON.parse(opts.body))
    return new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }))
  })
  const was = process.env.LLM_REASONING_EFFORT
  t.after(() => { if (was === undefined) delete process.env.LLM_REASONING_EFFORT; else process.env.LLM_REASONING_EFFORT = was })
  useProvider(t, { LLM_PROVIDER: 'ollama' })
  delete process.env.LLM_REASONING_EFFORT
  await agent.chat([{ role: 'user', content: 'x' }])
  process.env.LLM_REASONING_EFFORT = 'none'
  await agent.chat([{ role: 'user', content: 'x' }])
  assert.deepEqual(bodies.map((b) => b.reasoning_effort), [undefined, 'none'])
})

test('chat sends temperature 0.2 and no seed by default, and the sampling options a caller gives', async (t) => {
  useProvider(t, { LLM_PROVIDER: 'ollama' })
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
  useProvider(t, { LLM_PROVIDER: 'ollama' })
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
  useProvider(t, { LLM_PROVIDER: 'ollama' })
  for (const content of ['tra_loi{"text":"x","citations":[]}', '<tool_call>{"name": "tra_loi", "arguments": {"text": "x"}}</tool_call>']) {
    const message = await replyWith(t, content, [tool('answer')])
    assert.equal(message.tool_calls, undefined)
    assert.throws(() => agent.toolArgs(message, 'answer'), /Invalid AI tool call/)
    t.mock.restoreAll()
  }
})

test('a tool call written as text with partial or trailing JSON is refused', async (t) => {
  useProvider(t, { LLM_PROVIDER: 'ollama' })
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
  useProvider(t, { LLM_PROVIDER: 'ollama' })
  const call = { role: 'assistant', content: '', tool_calls: [{ function: { name: 'answer', arguments: '{"text":"x","citations":[]}' } }] }
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({ choices: [{ message: call }] })))
  assert.deepEqual(await agent.chat([{ role: 'user', content: 'x' }], [tool('answer')]), { ...call, model: LLM_MODEL })
  t.mock.restoreAll()
  assert.deepEqual(await replyWith(t, 'Bạn vui lòng chỉ rõ thủ tục nào.', [tool('answer')]), { role: 'assistant', content: 'Bạn vui lòng chỉ rõ thủ tục nào.', model: LLM_MODEL })
})

test('a body that is not JSON fails without quoting the body', async (t) => {
  useProvider(t, { LLM_PROVIDER: 'ollama' })
  const body = 'Họ tên: Nguyễn Văn Bình, số 079123456789'
  t.mock.method(globalThis, 'fetch', async () => new Response(body, { status: 200 }))
  await assert.rejects(agent.chat([{ role: 'user', content: 'x' }]), (err) => {
    // A parse error quotes only the first characters, so the start of the body is what to look for.
    assert.ok(!String(err.message).includes('Họ tên'), err.message)
    return true
  })
})

const PROVIDER_ENV = ['LLM_PROVIDER', 'ANTHROPIC_API_KEY', 'ANTHROPIC_MODEL', 'ANTHROPIC_DAILY_CALLS', 'PAPER_PROVIDER', 'PAPER_MAX_FILES']

// Sets the provider variables for one test and gives it a fake Anthropic client; npm test never reaches the network.
function useProvider(t, env, create = async () => ({ model: 'claude-haiku-5-5', content: [{ type: 'text', text: 'từ Claude' }] })) {
  const was = Object.fromEntries(PROVIDER_ENV.map((k) => [k, process.env[k]]))
  t.after(() => {
    for (const [k, v] of Object.entries(was)) { if (v === undefined) delete process.env[k]; else process.env[k] = v }
    agent.useAnthropicClient(null)
  })
  for (const k of PROVIDER_ENV) delete process.env[k]
  Object.assign(process.env, env)
  const sent = []
  agent.useAnthropicClient({ messages: { create: async (body) => { sent.push(body); return create(body) } } })
  return sent
}
const ollamaSays = (t, content = 'từ Ollama') => {
  const bodies = []
  t.mock.method(globalThis, 'fetch', async (_url, opts) => {
    bodies.push(JSON.parse(opts.body))
    return new Response(JSON.stringify({ choices: [{ message: { role: 'assistant', content } }] }))
  })
  return bodies
}
const ANTHROPIC = { LLM_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'test-key' }

test('with LLM_PROVIDER=anthropic and a key, chat asks Claude with the question and history redacted', async (t) => {
  const sent = useProvider(t, ANTHROPIC)
  const bodies = ollamaSays(t)
  const message = await agent.chat([
    { role: 'system', content: 'Căn cứ [1] service:1.004873' },
    { role: 'user', content: 'Tôi tên Bình, CCCD 079123456789' },
    { role: 'user', content: 'Gọi 0901234567 hoặc mail binh@example.vn' },
  ], [tool('answer')])
  assert.equal(message.content, 'từ Claude')
  assert.equal(message.model, 'claude-haiku-5-5')
  assert.equal(bodies.length, 0, 'Ollama is not called')
  const out = JSON.stringify(sent)
  for (const secret of ['079123456789', '0901234567', 'binh@example.vn']) assert.ok(!out.includes(secret), secret)
  assert.equal(sent[0].system, 'Căn cứ [1] service:1.004873')
  assert.deepEqual(sent[0].messages.map((m) => m.content), ['Tôi tên Bình, CCCD [đã ẩn]', 'Gọi [đã ẩn] hoặc mail [đã ẩn]'])
  assert.equal(sent[0].model, 'claude-haiku-5-5')
})

test('ANTHROPIC_MODEL names the Claude model', async (t) => {
  const sent = useProvider(t, { ...ANTHROPIC, ANTHROPIC_MODEL: 'claude-sonnet-5-5' }, async () => ({ content: [{ type: 'text', text: 'x' }] }))
  const message = await agent.chat([{ role: 'user', content: 'x' }])
  assert.equal(sent[0].model, 'claude-sonnet-5-5')
  assert.equal(message.model, 'claude-sonnet-5-5')
  assert.deepEqual(agent.providerInfo(), { provider: 'anthropic', model: 'claude-sonnet-5-5' })
})

test('a Claude error answers the same turn with Ollama and logs only the error class and status', async (t) => {
  const errors = [
    new Anthropic.RateLimitError(429, { type: 'error', error: { type: 'rate_limit_error', message: 'CCCD 079123456789' } }, 'CCCD 079123456789', new Headers()),
    new Anthropic.APIError(500, undefined, 'boom', new Headers()),
    new Anthropic.APIConnectionTimeoutError(),
    new Anthropic.APIConnectionError({ message: 'offline' }),
  ]
  for (const err of errors) {
    const sent = useProvider(t, ANTHROPIC, async () => { throw err })
    const warnings = []
    t.mock.method(console, 'warn', (...line) => warnings.push(line.join(' ')))
    const bodies = ollamaSays(t)
    const messages = [{ role: 'system', content: 'S' }, { role: 'user', content: 'CCCD 079123456789' }]
    const message = await agent.chat(messages, [tool('answer')], { temperature: 0 })
    assert.equal(sent.length, 1)
    assert.equal(message.content, 'từ Ollama')
    assert.equal(message.model, LLM_MODEL)
    assert.deepEqual(bodies[0].messages, messages, 'Ollama, on this machine, gets the turn as it was asked')
    assert.equal(bodies[0].temperature, 0)
    assert.equal(warnings.length, 1)
    assert.ok(warnings[0].includes(err.constructor.name), warnings[0])
    if (err.status) assert.ok(warnings[0].includes(String(err.status)), warnings[0])
    assert.ok(!warnings[0].includes('079123456789') && !warnings[0].includes('boom') && !warnings[0].includes('offline'), warnings[0])
    t.mock.restoreAll()
  }
})

test('without a key, without LLM_PROVIDER=anthropic, or with Ollama chosen, chat uses Ollama and never Claude', async (t) => {
  for (const env of [{}, { ANTHROPIC_API_KEY: 'test-key' }, { LLM_PROVIDER: 'anthropic' }, { LLM_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: '' }, { LLM_PROVIDER: 'ollama', ANTHROPIC_API_KEY: 'test-key' }]) {
    const sent = useProvider(t, env)
    ollamaSays(t)
    const message = await agent.chat([{ role: 'user', content: 'x' }])
    assert.equal(sent.length, 0, JSON.stringify(env))
    assert.equal(message.model, LLM_MODEL)
    assert.deepEqual(agent.providerInfo(), { provider: 'ollama', model: LLM_MODEL })
    t.mock.restoreAll()
  }
})

test('with a key and LLM_PROVIDER=anthropic, chat asks Claude', async (t) => {
  const sent = useProvider(t, ANTHROPIC)
  await agent.chat([{ role: 'user', content: 'x' }])
  assert.equal(sent.length, 1)
  assert.deepEqual(agent.providerInfo(), { provider: 'anthropic', model: 'claude-haiku-5-5' })
})

test('the provider defaults to this machine; only anthropic chooses Claude', () => {
  for (const [v, want] of [[undefined, 'ollama'], ['', 'ollama'], ['anthropic', 'anthropic'], [' Anthropic ', 'anthropic'], ['ollama', 'ollama'], ['openai', 'ollama']]) {
    assert.equal(agent.llmProvider(v === undefined ? {} : { LLM_PROVIDER: v }), want, String(v))
  }
  for (const [v, want] of [[undefined, 'local'], ['', 'local'], ['local', 'local'], [' LOCAL ', 'local'], ['anthropic', 'anthropic'], ['cloud', 'local']]) {
    assert.equal(agent.paperChoice(v === undefined ? {} : { PAPER_PROVIDER: v }), want, String(v))
  }
})

test('past ANTHROPIC_DAILY_CALLS a turn uses Ollama, and the count starts again on the next day in Vietnam', async (t) => {
  const sent = useProvider(t, { ...ANTHROPIC, ANTHROPIC_DAILY_CALLS: '2' })
  ollamaSays(t)
  // 16:59 UTC is 23:59 in Vietnam; 17:00 UTC is already the next day there.
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-11-14T16:59:00Z') })
  const models = []
  for (let i = 0; i < 3; i++) models.push((await agent.chat([{ role: 'user', content: 'x' }])).model)
  t.mock.timers.setTime(new Date('2026-11-14T17:00:00Z').getTime())
  models.push((await agent.chat([{ role: 'user', content: 'x' }])).model)
  assert.deepEqual(models, ['claude-haiku-5-5', 'claude-haiku-5-5', LLM_MODEL, 'claude-haiku-5-5'])
  assert.equal(sent.length, 3)
})

test('ANTHROPIC_DAILY_CALLS defaults to 2000 when empty or not a number', async (t) => {
  for (const value of ['', 'nhiều']) {
    const sent = useProvider(t, { ...ANTHROPIC, ANTHROPIC_DAILY_CALLS: value })
    await agent.chat([{ role: 'user', content: 'x' }])
    assert.equal(sent.length, 1, JSON.stringify(value))
  }
})

test('localChat always uses Ollama, whatever the provider', async (t) => {
  const sent = useProvider(t, ANTHROPIC)
  const bodies = ollamaSays(t)
  const message = await agent.localChat([{ role: 'user', content: 'Số 079123456789' }], [tool('answer')], { temperature: 0, seed: 7 })
  assert.equal(sent.length, 0)
  assert.equal(message.model, LLM_MODEL)
  assert.deepEqual([bodies[0].temperature, bodies[0].seed, bodies[0].messages[0].content], [0, 7, 'Số 079123456789'])
})

test('localChat caps the answer only when a caller gives maxTokens', async (t) => {
  useProvider(t, ANTHROPIC)
  const bodies = ollamaSays(t)
  await agent.localChat([{ role: 'user', content: 'x' }], [tool('answer')])
  await agent.localChat([{ role: 'user', content: 'x' }], [tool('answer')], { maxTokens: 1024 })
  assert.deepEqual(bodies.map((b) => b.max_tokens), [undefined, 1024])
})

const PAPER_CLOUD = { PAPER_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'test-key' }
const PAPER_TOOL = tool('paper_read')
const PHOTO = { role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'AAAA' } }, { type: 'text', text: 'Đọc giấy này' }] }

test('paperProvider is anthropic only with PAPER_PROVIDER=anthropic and a key, local otherwise', async (t) => {
  for (const [env, want] of [[{ ANTHROPIC_API_KEY: 'k' }, 'local'], [{ PAPER_PROVIDER: 'local', ANTHROPIC_API_KEY: 'k' }, 'local'], [{}, 'local'],
    [{ PAPER_PROVIDER: 'anthropic' }, 'local'], [{ PAPER_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: '' }, 'local'], [PAPER_CLOUD, 'anthropic'],
    [{ ...PAPER_CLOUD, LLM_PROVIDER: 'ollama' }, 'anthropic']]) {
    useProvider(t, env)
    assert.equal(agent.paperProvider(), want, JSON.stringify(env))
  }
})

test('paperMaxFiles defaults to 4 and takes a positive whole PAPER_MAX_FILES', async (t) => {
  for (const [value, want] of [[undefined, 4], ['', 4], ['nhiều', 4], ['0', 4], ['-1', 4], ['2.5', 4], ['6', 6]]) {
    useProvider(t, value === undefined ? {} : { PAPER_MAX_FILES: value })
    assert.equal(agent.paperMaxFiles(), want, String(value))
  }
})

test('visionChat returns null when PAPER_PROVIDER is local', async (t) => {
  const sent = useProvider(t, { ANTHROPIC_API_KEY: 'test-key', PAPER_PROVIDER: 'local' })
  assert.equal(await agent.visionChat([PHOTO], [PAPER_TOOL], { toolName: 'paper_read' }), null)
  assert.equal(sent.length, 0)
})

test('visionChat returns null without a key', async (t) => {
  const sent = useProvider(t, { PAPER_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: '' })
  assert.equal(await agent.visionChat([PHOTO], [PAPER_TOOL], { toolName: 'paper_read' }), null)
  assert.equal(sent.length, 0)
})

test('visionChat returns null when the daily calls are used up', async (t) => {
  const sent = useProvider(t, { ...PAPER_CLOUD, ANTHROPIC_DAILY_CALLS: '0' })
  assert.equal(await agent.visionChat([PHOTO], [PAPER_TOOL], { toolName: 'paper_read' }), null)
  assert.equal(sent.length, 0)
})

test('visionChat shares the daily count with chat', async (t) => {
  const sent = useProvider(t, { ...PAPER_CLOUD, LLM_PROVIDER: 'anthropic', ANTHROPIC_DAILY_CALLS: '2' })
  ollamaSays(t)
  await agent.chat([{ role: 'user', content: 'x' }])
  assert.ok(await agent.visionChat([PHOTO], [PAPER_TOOL], { toolName: 'paper_read' }))
  assert.equal(await agent.visionChat([PHOTO], [PAPER_TOOL], { toolName: 'paper_read' }), null)
  assert.equal(sent.length, 2)
})

test('visionChat returns null when Claude throws, logging only the error class and status', async (t) => {
  useProvider(t, PAPER_CLOUD, async () => { throw Object.assign(new Error('CCCD 079123456789'), { status: 529 }) })
  const warnings = []
  t.mock.method(console, 'warn', (...line) => warnings.push(line.join(' ')))
  assert.equal(await agent.visionChat([PHOTO], [PAPER_TOOL], { toolName: 'paper_read' }), null)
  assert.equal(warnings.length, 1)
  assert.ok(warnings[0].includes('529') && warnings[0].includes('Error'), warnings[0])
  assert.ok(!warnings[0].includes('079123456789'), warnings[0])
})

test('visionChat forces the tool and sends the image blocks and the text untouched', async (t) => {
  const sent = useProvider(t, PAPER_CLOUD, async () => ({ model: 'claude-haiku-5-5', content: [{ type: 'tool_use', id: 't', name: 'paper_read', input: { kind: 'paper' } }] }))
  const bodies = ollamaSays(t)
  const message = await agent.visionChat([{ role: 'system', content: 'S' }, PHOTO], [PAPER_TOOL], { toolName: 'paper_read' })
  assert.deepEqual(sent[0].tool_choice, { type: 'tool', name: 'paper_read' })
  assert.deepEqual(sent[0].messages, [PHOTO], 'the image block is not redacted or rebuilt')
  assert.equal(sent[0].system, 'S')
  assert.equal(message.tool_calls[0].function.name, 'paper_read')
  assert.equal(message.model, 'claude-haiku-5-5')
  assert.equal(bodies.length, 0, 'Ollama is not called')
})

test('visionChat without a toolName throws instead of leaving the tool to the model', async (t) => {
  const sent = useProvider(t, PAPER_CLOUD)
  await assert.rejects(agent.visionChat([PHOTO], [PAPER_TOOL], {}), TypeError)
  assert.equal(sent.length, 0)
})

test('visionChat does not redact the text of the turn', async (t) => {
  const sent = useProvider(t, PAPER_CLOUD)
  await agent.visionChat([{ role: 'user', content: [{ type: 'text', text: 'Số 079123456789' }] }], [PAPER_TOOL], { toolName: 'paper_read' })
  assert.equal(sent[0].messages[0].content[0].text, 'Số 079123456789')
})

test('an aborted signal takes a waiting job out and cuts the fetch', async (t) => {
  useProvider(t, { LLM_PROVIDER: 'ollama' })
  const seen = []
  t.mock.method(globalThis, 'fetch', (_url, opts) => new Promise((_resolve, reject) => {
    seen.push(opts.signal)
    const abort = () => reject(new DOMException('Aborted', 'AbortError'))
    if (opts.signal.aborted) abort()
    else opts.signal.addEventListener('abort', abort, { once: true })
  }))
  const c = new AbortController()
  const p = agent.localChat([{ role: 'user', content: 'x' }], undefined, { signal: c.signal })
  c.abort()
  await assert.rejects(p, { name: 'AbortError' })
  assert.equal(seen.length, 1)
  assert.equal(seen[0].aborted, true)
})

test('an already aborted signal rejects without calling fetch', async (t) => {
  useProvider(t, { LLM_PROVIDER: 'ollama' })
  const fetched = t.mock.method(globalThis, 'fetch', async () => new Response('{}'))
  await assert.rejects(agent.localChat([{ role: 'user', content: 'x' }], undefined, { signal: AbortSignal.abort() }), { name: 'AbortError' })
  assert.equal(fetched.mock.callCount(), 0)
})

test('chat hands the signal to the Ollama fallback when Claude fails', async (t) => {
  useProvider(t, ANTHROPIC, async () => { throw new Error('boom') })
  t.mock.method(console, 'warn', () => {})
  const fetched = t.mock.method(globalThis, 'fetch', async () => new Response('{}'))
  await assert.rejects(agent.chat([{ role: 'user', content: 'x' }], undefined, { signal: AbortSignal.abort() }), { name: 'AbortError' })
  assert.equal(fetched.mock.callCount(), 0)
})

test('start-up warns once per condition: Claude chosen without a key, an unknown provider value', () => {
  const load = (env) => spawnSync(process.execPath, ['--input-type=module', '-e', "await import('./agent.js')"], { cwd: import.meta.dirname, env: { ...process.env, LLM_PROVIDER: '', PAPER_PROVIDER: '', ANTHROPIC_API_KEY: '', ...env }, encoding: 'utf8' })
  assert.equal(load({}).stderr, '')
  const noKey = load({ LLM_PROVIDER: 'anthropic', PAPER_PROVIDER: 'anthropic' })
  assert.equal(noKey.status, 0, noKey.stderr)
  assert.match(noKey.stderr, /ANTHROPIC_API_KEY/)
  assert.equal(noKey.stderr.trim().split('\n').length, 1, noKey.stderr)
  assert.match(load({ PAPER_PROVIDER: 'anthropic' }).stderr, /ANTHROPIC_API_KEY/)
  assert.equal(load({ LLM_PROVIDER: 'ollama', PAPER_PROVIDER: 'local' }).stderr, '')
  assert.match(load({ LLM_PROVIDER: 'gpt', ANTHROPIC_API_KEY: 'k' }).stderr, /LLM_PROVIDER/)
  assert.match(load({ PAPER_PROVIDER: 'cloud', ANTHROPIC_API_KEY: 'k' }).stderr, /PAPER_PROVIDER/)
  assert.equal(load({ ANTHROPIC_API_KEY: 'k' }).stderr, '')
})
