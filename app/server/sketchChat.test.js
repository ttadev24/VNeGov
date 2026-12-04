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
import * as agent from './agent.js'
import { ReadError } from './readErrors.js'

const KEYS = ['SKETCH_TIMEOUT_SECONDS', 'LLM_PROVIDER', 'ANTHROPIC_API_KEY', 'ANTHROPIC_DAILY_CALLS', 'SKETCH_MAX_CHARS']
const SCHEMA = { type: 'object' }
const MESSAGES = [{ role: 'system', content: 'sys' }, { role: 'user', content: 'tai lieu' }]

// A fake Messages client: stream() hands back an emitter-like object; `fail` throws after that many deltas.
function fakeClient(deltas, { failAfter, stop_reason } = {}) {
  const sent = []
  const client = {
    messages: {
      stream(body, opts) {
        sent.push({ body, opts })
        const handlers = []
        return {
          on: (event, fn) => { if (event === 'text') handlers.push(fn) },
          async finalMessage() {
            for (const [i, d] of deltas.entries()) {
              if (failAfter === i) throw new Error('boom')
              handlers.forEach((fn) => fn(d))
            }
            return { content: [{ type: 'text', text: deltas.join('') }], model: 'claude-x', stop_reason, usage: { input_tokens: 7 } }
          },
        }
      },
    },
  }
  return { client, sent }
}

function setup(t, env, client) {
  const saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]))
  KEYS.forEach((k) => delete process.env[k])
  Object.assign(process.env, env)
  agent.useAnthropicClient(client)
  t.after(() => {
    KEYS.forEach((k) => (saved[k] === undefined ? delete process.env[k] : (process.env[k] = saved[k])))
    agent.useAnthropicClient(null)
  })
}

const reader = (calls) => async (messages, opts) => {
  calls.push(messages)
  opts.onContent('o1')
  return { content: 'o1', model: 'qwen', seconds: 1, promptTokens: 3 }
}

test('Claude streams three deltas through onContent', async (t) => {
  const { client, sent } = fakeClient(['a', 'b', 'c'])
  setup(t, { LLM_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'k' }, client)
  const got = []
  const out = await agent.sketchChat(MESSAGES, { schema: SCHEMA, onContent: (x) => got.push(x), onFallback: () => assert.fail('no fallback') })
  assert.deepEqual(got, ['a', 'b', 'c'])
  assert.equal(out.provider, 'anthropic')
  assert.equal(out.content, 'abc')
  assert.equal(out.promptTokens, 7)
  assert.equal(sent[0].body.max_tokens, 8192)
  assert.deepEqual(sent[0].body.output_config, { effort: 'low', format: { type: 'json_schema', schema: { ...SCHEMA, additionalProperties: false } } })
  assert.equal(sent[0].body.system, 'sys')
})

test('Claude failing mid-stream calls onFallback once, then Ollama streams again', async (t) => {
  const { client } = fakeClient(['a', 'b', 'c'], { failAfter: 2 })
  setup(t, { LLM_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'k' }, client)
  const events = []
  const calls = []
  const out = await agent.sketchChat(MESSAGES, {
    schema: SCHEMA, onContent: (x) => events.push(x), onFallback: () => events.push('FALLBACK'), reader: reader(calls),
  })
  assert.deepEqual(events, ['a', 'b', 'FALLBACK', 'o1'])
  assert.equal(calls.length, 1)
  assert.equal(out.provider, 'ollama')
})

test('LLM_PROVIDER=ollama never touches the Claude client', async (t) => {
  setup(t, { LLM_PROVIDER: 'ollama', ANTHROPIC_API_KEY: 'k' }, { get messages() { assert.fail('client used') } })
  const out = await agent.sketchChat(MESSAGES, { schema: SCHEMA, onContent() {}, onFallback: () => assert.fail('no fallback'), reader: reader([]) })
  assert.equal(out.provider, 'ollama')
})

test('an aborted signal stops Claude without a fallback', async (t) => {
  const client = { messages: { stream: (_b, { signal }) => ({ on() {}, finalMessage: () => new Promise((_, rej) => signal.addEventListener('abort', () => rej(new Error('aborted')))) }) } }
  setup(t, { LLM_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'k' }, client)
  const ctl = new AbortController()
  const p = agent.sketchChat(MESSAGES, { schema: SCHEMA, signal: ctl.signal, onFallback: () => assert.fail('no fallback'), reader: () => assert.fail('no ollama') })
  ctl.abort()
  await assert.rejects(p, /aborted/)
})

test('an error thrown by onContent passes through without a fallback', async (t) => {
  setup(t, { LLM_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'k' }, null)
  const stop = new Error('stop')
  const client2 = { messages: { stream: (_b, { signal }) => {
    let h
    return { on: (_e, fn) => { h = fn }, finalMessage: async () => { h('a'); if (signal.aborted) throw new Error('aborted'); return {} } }
  } } }
  agent.useAnthropicClient(client2)
  await assert.rejects(
    agent.sketchChat(MESSAGES, { schema: SCHEMA, onContent: () => { throw stop }, onFallback: () => assert.fail('no fallback'), reader: () => assert.fail('no ollama') }),
    (err) => err === stop,
  )
})

test('sketchConfig: Claude gets SKETCH_MAX_CHARS (default 120000), Ollama the reader limit', () => {
  assert.equal(agent.sketchConfig({ LLM_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'k', SKETCH_MAX_CHARS: '' }).maxChars, 120000)
  assert.equal(agent.sketchConfig({ LLM_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'k', SKETCH_MAX_CHARS: '5000' }).maxChars, 5000)
  assert.equal(agent.sketchConfig({ LLM_PROVIDER: 'ollama', ANTHROPIC_API_KEY: 'k', SKETCH_MAX_CHARS: '5000' }).maxChars, 18000)
  assert.equal(agent.sketchConfig({}).maxChars, 18000)
})

const NESTED = {
  type: 'object',
  properties: { steps: { type: 'array', items: { type: 'object', properties: { next: { type: 'array', items: { type: 'object', properties: { to: { type: 'string' } } } } } } } },
}

test('stop_reason max_tokens throws too-long and does not fall back', async (t) => {
  const { client } = fakeClient(['a'], { stop_reason: 'max_tokens' })
  setup(t, { LLM_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'k' }, client)
  await assert.rejects(
    agent.sketchChat(MESSAGES, { schema: SCHEMA, onFallback: () => assert.fail('no fallback'), reader: () => assert.fail('no ollama') }),
    (err) => err instanceof ReadError && err.code === 'too-long',
  )
})

test('stop_reason refusal falls back to Ollama', async (t) => {
  const { client } = fakeClient(['a'], { stop_reason: 'refusal' })
  setup(t, { LLM_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'k' }, client)
  let fell = 0
  const out = await agent.sketchChat(MESSAGES, { schema: SCHEMA, onContent() {}, onFallback: () => fell++, reader: reader([]) })
  assert.equal(fell, 1)
  assert.equal(out.provider, 'ollama')
})

test('the schema sent to Claude has additionalProperties:false on every object, and the caller schema is untouched', async (t) => {
  const { client, sent } = fakeClient(['a'])
  setup(t, { LLM_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'k' }, client)
  await agent.sketchChat(MESSAGES, { schema: NESTED })
  const objects = []
  const walk = (n) => { if (n && typeof n === 'object') { if (n.type === 'object') objects.push(n); Object.values(n).forEach(walk) } }
  walk(sent[0].body.output_config.format.schema)
  assert.equal(objects.length, 3)
  assert.ok(objects.every((o) => o.additionalProperties === false))
  assert.equal(NESTED.additionalProperties, undefined)
})

test('no key and a used-up daily count go to Ollama without onFallback or the client', async (t) => {
  const touched = { get messages() { assert.fail('client used') } }
  for (const env of [{}, { ANTHROPIC_API_KEY: 'k', ANTHROPIC_DAILY_CALLS: '0' }]) {
    setup(t, env, touched)
    const out = await agent.sketchChat(MESSAGES, { schema: SCHEMA, onContent() {}, onFallback: () => assert.fail('no fallback'), reader: reader([]) })
    assert.equal(out.provider, 'ollama')
  }
})

// AbortSignal.timeout does not keep the event loop alive, so a test waiting on it holds the loop open itself.
const keepAlive = (t) => { const id = setInterval(() => {}, 20); t.after(() => clearInterval(id)) }
const onAbort = (signal, fail) => new Promise((_, rej) => signal.addEventListener('abort', () => rej(fail)))

test('SKETCH_TIMEOUT_SECONDS cuts a stalled Claude stream without a fallback', { timeout: 3000 }, async (t) => {
  keepAlive(t)
  const client = { messages: { stream: (_b, { signal }) => ({ on() {}, finalMessage: () => onAbort(signal, new Error('aborted')) }) } }
  setup(t, { LLM_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'k', SKETCH_TIMEOUT_SECONDS: '0.05' }, client)
  await assert.rejects(agent.sketchChat(MESSAGES, { schema: SCHEMA, onFallback: () => assert.fail('no fallback'), reader: () => assert.fail('no ollama') }), /aborted/)
})

test('the same bound cuts Ollama when Claude has failed fast', { timeout: 3000 }, async (t) => {
  keepAlive(t)
  const { client } = fakeClient(['a'], { failAfter: 0 })
  setup(t, { LLM_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'k', SKETCH_TIMEOUT_SECONDS: '0.05' }, client)
  let fell = 0
  const stalled = (_m, { signal }) => onAbort(signal, new Error('stalled'))
  await assert.rejects(agent.sketchChat(MESSAGES, { schema: SCHEMA, onFallback: () => fell++, reader: stalled }), /stalled/)
  assert.equal(fell, 1)
})
