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
import { HttpError } from './forms.js'
import { createQueue, BUSY_MESSAGE } from './llmQueue.js'
import { ReadError, readMessage } from './readErrors.js'
import { createReaderChat, readerConfig } from './readerLlm.js'

const encoder = new TextEncoder()
const schema = { type: 'object', properties: { buoc: { type: 'array' } }, required: ['buoc'] }
const messages = [{ role: 'system', content: 'Đọc quy trình' }, { role: 'user', content: '<<< Bước 1 >>>' }]
const piece = (content) => ({ model: 'm', message: { role: 'assistant', content }, done: false })
const done = (extra = {}) => ({ model: 'm', message: { role: 'assistant', content: '' }, done: true, done_reason: 'stop', prompt_eval_count: 3000, eval_count: 120, ...extra })
const PIECES = ['{"buoc":[', '{"ten":"Tiếp nhận hồ sơ"}', ']}']
const ndjson = (lines) => lines.map((l) => JSON.stringify(l) + '\n').join('')

// Like undici's fetch, the body errors with the signal's reason once the request signal aborts. The text goes out in
// 7-byte chunks, so lines and multibyte Vietnamese characters are split across reads. An open stream holds a timer as a
// real socket holds the event loop: AbortSignal.timeout does not, so on Node 22 the test would end before the timeout fires.
function streamReply(text, { open = false } = {}) {
  return (signal) => {
    const bytes = encoder.encode(text)
    const hold = open ? setInterval(() => {}, 1000) : null
    const body = new ReadableStream({
      start(controller) {
        signal.addEventListener('abort', () => {
          clearInterval(hold)
          controller.error(signal.reason)
        }, { once: true })
        for (let i = 0; i < bytes.length; i += 7) controller.enqueue(bytes.slice(i, i + 7))
        if (!open) controller.close()
      },
      cancel() { clearInterval(hold) },
    })
    return new Response(body, { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } })
  }
}
const okReply = (lines = [...PIECES.map(piece), done()]) => streamReply(ndjson(lines))

function fakeOllama(...replies) {
  const calls = []
  const fetch = async (url, init) => {
    const reply = replies[calls.length]
    calls.push({ url, init, body: JSON.parse(init.body) })
    init.signal.throwIfAborted()
    return reply(init.signal)
  }
  return { fetch, calls }
}

const config = (extra = {}) => ({ ...readerConfig({}), model: 'qwen3:8b', base: 'http://ollama.test:11434', ...extra })
const readError = (code, params = {}) => (err) => {
  assert.ok(err instanceof ReadError, `expected ReadError, got ${err?.name}: ${err?.message}`)
  assert.equal(err.code, code)
  assert.deepEqual(err.params, params)
  return true
}
const abortError = (err) => err.name === 'AbortError'

test('sends a streaming native chat request with the schema, think off and the reader context', async () => {
  const ollama = fakeOllama(okReply())
  const chat = createReaderChat({ fetch: ollama.fetch, config: config() })
  await chat(messages, { schema })
  const [{ url, init, body }] = ollama.calls
  assert.equal(url, 'http://ollama.test:11434/api/chat')
  assert.equal(init.method, 'POST')
  assert.equal(body.model, 'qwen3:8b')
  assert.equal(body.stream, true)
  assert.equal(body.think, false)
  assert.deepEqual(body.format, schema)
  assert.deepEqual(body.options, { temperature: 0.2, num_ctx: 8192 })
  // Ollama's defaults would drop the start of a full window and keep generating, so the request turns both off.
  assert.equal(body.shift, false)
  assert.equal(body.truncate, false)
  assert.deepEqual(body.messages, messages)
})

test('passes each content piece to onContent in order and returns the joined content and counts', async () => {
  const ollama = fakeOllama(okReply())
  const seen = []
  const result = await createReaderChat({ fetch: ollama.fetch, config: config() })(messages, { schema, onContent: (t) => seen.push(t) })
  assert.deepEqual(seen, PIECES)
  assert.equal(result.content, PIECES.join(''))
  assert.equal(result.promptTokens, 3000)
  assert.equal(result.evalTokens, 120)
  assert.equal(result.doneReason, 'stop')
  assert.equal(result.model, 'qwen3:8b')
  assert.equal(typeof result.seconds, 'number')
})

test('a last line without a newline still counts', async () => {
  const ollama = fakeOllama(streamReply(ndjson([piece('{"buoc":[]}'), done()]).trimEnd()))
  const result = await createReaderChat({ fetch: ollama.fetch, config: config() })(messages, { schema })
  assert.equal(result.content, '{"buoc":[]}')
  assert.equal(result.doneReason, 'stop')
})

test('readerConfig falls back on empty or invalid values', () => {
  const c = readerConfig({ READER_MODEL: '', LLM_MODEL: 'm1', OLLAMA_URL: '', LLM_URL: 'http://x:1/v1', READER_CONTEXT: 'abc' })
  assert.equal(c.model, 'm1')
  assert.equal(c.base, 'http://x:1')
  assert.equal(c.context, 8192)
  assert.deepEqual(readerConfig({ READER_TIMEOUT_SECONDS: '0', READER_CONCURRENCY: '-2', READER_MAX_CHARS: '' }), readerConfig({}))
  assert.deepEqual(readerConfig({ READER_TIMEOUT_SECONDS: '0.5', READER_CONCURRENCY: '0.9', READER_CONTEXT: 'Infinity', MAX_DOC_PAGES: '1e400' }), readerConfig({}))
})

test('readerConfig rounds fractions down, so a fractional concurrency cannot run an extra job', () => {
  const c = readerConfig({ READER_CONCURRENCY: '1.5', READER_CONTEXT: '8192.7', READER_TIMEOUT_SECONDS: '90.9' })
  assert.equal(c.concurrency, 1)
  assert.equal(c.context, 8192)
  assert.equal(c.timeoutMs, 90_000)
})

test('readerConfig defaults and explicit values', () => {
  assert.deepEqual(readerConfig({}), {
    base: 'http://ollama:11434', model: 'qwen3:4b-instruct', context: 8192, timeoutMs: 120_000, concurrency: 1,
    maxChars: 18000, maxPages: 50, extractTimeoutMs: 10_000,
  })
  assert.deepEqual(readerConfig({
    OLLAMA_URL: 'http://gpu:11434', LLM_URL: 'http://x:1/v1', READER_MODEL: 'qwen3:8b', LLM_MODEL: 'm1', READER_CONTEXT: '16384',
    READER_TIMEOUT_SECONDS: '90', READER_CONCURRENCY: '2', READER_MAX_CHARS: '20000', MAX_DOC_PAGES: '30', EXTRACT_TIMEOUT_SECONDS: '5',
  }), {
    base: 'http://gpu:11434', model: 'qwen3:8b', context: 16384, timeoutMs: 90_000, concurrency: 2,
    maxChars: 20000, maxPages: 30, extractTimeoutMs: 5000,
  })
})

test('a prompt that filled 98% of the context or a cut answer is too-long without numbers', async () => {
  for (const last of [done({ prompt_eval_count: 8100 }), done({ done_reason: 'length' })]) {
    const ollama = fakeOllama(okReply([piece('{"buoc":['), last]))
    await assert.rejects(createReaderChat({ fetch: ollama.fetch, config: config() })(messages, { schema }), (err) => {
      readError('too-long')(err)
      assert.equal(err.message, readMessage('too-long'))
      return true
    })
  }
  const ollama = fakeOllama(okReply([piece('{"buoc":[]}'), done({ prompt_eval_count: 8028, eval_count: 0 })]))
  assert.equal((await createReaderChat({ fetch: ollama.fetch, config: config() })(messages, { schema })).promptTokens, 8028)
})

test('a prompt and answer that together filled 98% of the context are too-long, even when Ollama says stop', async () => {
  const ollama = fakeOllama(okReply([piece('{"buoc":['), done({ prompt_eval_count: 6000, eval_count: 2200 })]))
  await assert.rejects(createReaderChat({ fetch: ollama.fetch, config: config() })(messages, { schema }), readError('too-long'))
  const under = fakeOllama(okReply([piece('{"buoc":[]}'), done({ prompt_eval_count: 6000, eval_count: 2000 })]))
  assert.equal((await createReaderChat({ fetch: under.fetch, config: config() })(messages, { schema })).evalTokens, 2000)
})

test('HTTP errors, network errors, error lines and a stream cut before done are ai-unavailable', async () => {
  const replies = [
    () => new Response('{"error":"boom"}', { status: 500 }),
    () => { throw new TypeError('fetch failed') },
    okReply([{ error: 'model not found' }]),
    okReply([piece('{"buoc":[')]),
    streamReply('{"model":"m","message":\n'),
  ]
  for (const reply of replies) {
    const ollama = fakeOllama(reply)
    await assert.rejects(createReaderChat({ fetch: ollama.fetch, config: config() })(messages, { schema }), readError('ai-unavailable'))
  }
})

test('a stream past timeoutMs is ai-timeout and the queue serves the next call', async () => {
  const ollama = fakeOllama(streamReply(ndjson([piece('{"buoc":[')]), { open: true }), okReply())
  const chat = createReaderChat({ fetch: ollama.fetch, config: config({ timeoutMs: 50, concurrency: 1 }) })
  await assert.rejects(chat(messages, { schema }), readError('ai-timeout', { seconds: 0.05 }))
  assert.ok(ollama.calls[0].init.signal.aborted)
  assert.equal((await chat(messages, { schema })).content, PIECES.join(''))
})

test('the caller aborting mid-stream rethrows AbortError, aborts the request and frees the queue', async () => {
  const ollama = fakeOllama(streamReply(ndjson([piece('{"buoc":[')]), { open: true }), okReply())
  const chat = createReaderChat({ fetch: ollama.fetch, config: config({ concurrency: 1 }) })
  const caller = new AbortController()
  await assert.rejects(chat(messages, { schema, signal: caller.signal, onContent: () => caller.abort() }), abortError)
  assert.ok(ollama.calls[0].init.signal.aborted)
  assert.equal((await chat(messages, { schema })).content, PIECES.join(''))
})

test('a call that finds the queue full is busy', async () => {
  const ollama = fakeOllama(streamReply(ndjson([piece('{"buoc":[')]), { open: true }))
  const chat = createReaderChat({ fetch: ollama.fetch, config: config(), queue: createQueue(1, 0, 10) })
  const first = new AbortController()
  const running = chat(messages, { schema, signal: first.signal })
  await assert.rejects(chat(messages, { schema }), (err) => readError('busy')(err) && err.message === BUSY_MESSAGE)
  first.abort()
  await assert.rejects(running, abortError)
})

test('an error thrown by onContent passes through unchanged and ends the request', async () => {
  const ollama = fakeOllama(streamReply(ndjson([piece('{"buoc":[')]), { open: true }))
  const scannerError = new RangeError('JSON stream exceeds 400000 characters')
  const chat = createReaderChat({ fetch: ollama.fetch, config: config() })
  await assert.rejects(chat(messages, { schema, onContent: () => { throw scannerError } }), (err) => err === scannerError)
  assert.ok(ollama.calls[0].init.signal.aborted)
})

test('a line that is not JSON leaves no model output in the error cause', async () => {
  // V8 quotes the start of a bad input in its SyntaxError message, which here would be document text.
  for (const line of ['Nguyễn Văn A, CCCD 079123456789\n', '{"message":{"content":"Nguyễn Văn A, CCCD 079\n']) {
    const ollama = fakeOllama(streamReply(line))
    await assert.rejects(createReaderChat({ fetch: ollama.fetch, config: config() })(messages, { schema }), (err) => {
      readError('ai-unavailable')(err)
      assert.doesNotMatch(`${err.message} ${err.cause?.message} ${err.cause?.stack}`, /Nguyễn|079|position/)
      return true
    })
  }
})

test('only the queue 503 is busy; an error that merely reads like it passes through', async () => {
  const busyQueue = () => Promise.reject(new HttpError(503, 'đầy'))
  await assert.rejects(createReaderChat({ fetch: fakeOllama().fetch, config: config(), queue: busyQueue })(messages, { schema }), readError('busy'))
  const lookalike = new Error(BUSY_MESSAGE)
  const oddQueue = () => Promise.reject(lookalike)
  await assert.rejects(createReaderChat({ fetch: fakeOllama().fetch, config: config(), queue: oddQueue })(messages, { schema }), (err) => err === lookalike)
})

test('aborting a call that waits in the queue frees its place and never reaches Ollama', async () => {
  const ollama = fakeOllama(streamReply(ndjson([piece('{"buoc":[')]), { open: true }), okReply())
  const chat = createReaderChat({ fetch: ollama.fetch, config: config(), queue: createQueue(1, 1, 30_000) })
  const first = new AbortController()
  const running = chat(messages, { schema, signal: first.signal })
  const waiter = new AbortController()
  const waiting = chat(messages, { schema, signal: waiter.signal })
  waiter.abort()
  await assert.rejects(waiting, abortError)
  // The single waiting place is free again, so this call queues instead of being busy.
  const next = chat(messages, { schema })
  first.abort()
  await assert.rejects(running, abortError)
  assert.equal((await next).content, PIECES.join(''))
  assert.equal(ollama.calls.length, 2)
})

test('a server that never sends headers is cut by the timeout and the next call runs', async () => {
  const silent = (signal) => new Promise((_resolve, reject) => {
    const hold = setInterval(() => {}, 1000) // a real socket would keep the event loop alive, see streamReply
    signal.addEventListener('abort', () => {
      clearInterval(hold)
      reject(signal.reason)
    }, { once: true })
  })
  const ollama = fakeOllama(silent, okReply())
  const chat = createReaderChat({ fetch: ollama.fetch, config: config({ timeoutMs: 50, concurrency: 1 }) })
  await assert.rejects(chat(messages, { schema }), readError('ai-timeout', { seconds: 0.05 }))
  assert.equal((await chat(messages, { schema })).content, PIECES.join(''))
})

test('a done line without prompt_eval_count is accepted', async () => {
  const ollama = fakeOllama(okReply([piece('{"buoc":[]}'), done({ prompt_eval_count: undefined, eval_count: undefined })]))
  const result = await createReaderChat({ fetch: ollama.fetch, config: config() })(messages, { schema })
  assert.equal(result.content, '{"buoc":[]}')
  assert.equal(result.promptTokens, null)
  assert.equal(result.evalTokens, null)
})

test('blank lines before and between lines are skipped', async () => {
  const ollama = fakeOllama(streamReply('\n\n \n' + ndjson([piece('{"buoc":')]) + '\n\r\n' + ndjson([piece('[]}'), done()])))
  const result = await createReaderChat({ fetch: ollama.fetch, config: config() })(messages, { schema })
  assert.equal(result.content, '{"buoc":[]}')
})

test('a model Ollama does not have is ai-no-model; other HTTP errors keep their status for the log', async () => {
  const missing = fakeOllama(() => new Response('{"error":"model \'qwen3:8b\' not found"}', { status: 404 }))
  await assert.rejects(createReaderChat({ fetch: missing.fetch, config: config() })(messages, { schema }), (err) => {
    readError('ai-no-model')(err)
    assert.equal(err.message, 'Máy AI chưa có mô hình đọc tài liệu. Hãy báo quản trị viên.')
    assert.equal(err.cause?.status, 404)
    return true
  })
  const down = fakeOllama(() => new Response('{"error":"boom"}', { status: 502 }))
  await assert.rejects(createReaderChat({ fetch: down.fetch, config: config() })(messages, { schema }), (err) => readError('ai-unavailable')(err) && err.cause?.status === 502)
})
