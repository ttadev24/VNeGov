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
import { HttpError } from './forms.js'
import { createQueue } from './llmQueue.js'
import { ReadError } from './readErrors.js'

// Prompt plus answer that nearly fill the window means the window was full: with shift and truncate off Ollama then ends with
// done_reason "length", and a server that ignores those fields would have dropped part of the document without an error.
const OVERFLOW_SHARE = 0.98

// Compose passes unset variables as empty strings, so anything that is not a whole number of at least 1 takes the default.
// Fractions round down: a concurrency of 1.5 would otherwise let the queue run two jobs.
const positive = (value, fallback) => {
  const n = Math.floor(Number(value))
  return Number.isSafeInteger(n) && n >= 1 ? n : fallback
}

export function readerConfig(env = process.env) {
  return {
    base: env.OLLAMA_URL || (env.LLM_URL || 'http://ollama:11434/v1').replace(/\/v1\/?$/, ''),
    model: env.READER_MODEL || env.LLM_MODEL || 'qwen3:4b-instruct',
    context: positive(env.READER_CONTEXT, 8192),
    timeoutMs: positive(env.READER_TIMEOUT_SECONDS, 120) * 1000,
    concurrency: positive(env.READER_CONCURRENCY, 1),
    maxChars: positive(env.READER_MAX_CHARS, 18000),
    maxPages: positive(env.MAX_DOC_PAGES, 50),
    extractTimeoutMs: positive(env.EXTRACT_TIMEOUT_SECONDS, 10) * 1000,
  }
}

const unavailable = (cause) => Object.assign(new ReadError(cause?.status === 404 ? 'ai-no-model' : 'ai-unavailable'), { cause })

// The SyntaxError message quotes the start of the bad line, which is model output built from the document.
const parseLine = (line) => {
  try {
    return JSON.parse(line)
  } catch {
    throw new Error('Ollama sent a line that is not JSON')
  }
}

/** Yields one parsed object per NDJSON line; a read or parse failure goes through `fail`. */
async function* ndjsonLines(body, fail) {
  const decoder = new TextDecoder()
  let buffer = ''
  try {
    for await (const chunk of body) {
      buffer += decoder.decode(chunk, { stream: true })
      let nl
      while ((nl = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, nl).trim()
        buffer = buffer.slice(nl + 1)
        if (line) yield parseLine(line)
      }
    }
    const rest = (buffer + decoder.decode()).trim()
    if (rest) yield parseLine(rest)
  } catch (err) {
    throw fail(err)
  }
}

/**
 * Returns readerChat(messages, { schema, signal, onContent }): one streaming call to Ollama's native /api/chat on the
 * reader's own queue. The stream is read inside the queued job, so the slot is held until the answer ends, fails or is
 * aborted. Errors thrown by onContent pass through unchanged.
 */
export function createReaderChat({ fetch = globalThis.fetch, config = readerConfig(), queue = createQueue(config.concurrency, 10, 30_000) } = {}) {
  const read = async (messages, { schema, signal, onContent }) => {
    const started = performance.now()
    const timeout = AbortSignal.timeout(config.timeoutMs)
    // Ends the request when reading stops early (an error line, onContent threw), so Ollama stops generating.
    const stop = new AbortController()
    const fail = (err) => {
      if (signal?.aborted) return new DOMException('Aborted', 'AbortError')
      if (timeout.aborted) return new ReadError('ai-timeout', { seconds: config.timeoutMs / 1000 })
      return unavailable(err)
    }
    try {
      let res
      try {
        res = await fetch(`${config.base}/api/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            // Ollama defaults both to true: a full window would drop the start of the document and the system prompt, and keep going.
            model: config.model, messages, stream: true, format: schema, think: false, shift: false, truncate: false,
            options: { temperature: 0.2, num_ctx: config.context },
          }),
          signal: AbortSignal.any([signal, timeout, stop.signal].filter(Boolean)),
        })
        if (!res.ok) {
          await res.body?.cancel()
          throw Object.assign(new Error(`Ollama answered HTTP ${res.status}`), { status: res.status })
        }
      } catch (err) {
        throw fail(err)
      }
      let content = ''
      let final = null
      for await (const line of ndjsonLines(res.body, fail)) {
        if (line.error) throw unavailable(new Error(line.error))
        const text = line.message?.content
        if (text) {
          content += text
          onContent?.(text)
        }
        if (line.done) final = line
      }
      if (!final) throw unavailable(new Error('Ollama stream ended without a done line'))
      const used = (final.prompt_eval_count ?? 0) + (final.eval_count ?? 0)
      if (used >= OVERFLOW_SHARE * config.context || final.done_reason === 'length') throw new ReadError('too-long')
      return {
        content, promptTokens: final.prompt_eval_count ?? null, evalTokens: final.eval_count ?? null, doneReason: final.done_reason,
        model: config.model, seconds: Math.round((performance.now() - started) / 100) / 10,
      }
    } finally {
      stop.abort()
    }
  }
  return async (messages, { schema, signal, onContent } = {}) => {
    try {
      return await queue(() => read(messages, { schema, signal, onContent }), { signal })
    } catch (err) {
      if (err instanceof HttpError && err.status === 503) throw new ReadError('busy')
      throw err
    }
  }
}

export const readerChat = createReaderChat({})
