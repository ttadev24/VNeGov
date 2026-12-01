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
import { createHash } from 'node:crypto'
import { HttpError } from './forms.js'
import { createQueue } from './llmQueue.js'
import { asr as speechRecognition, wavFromPcm } from './voice.js'

const HEALTH_TTL_MS = 30_000
const CALL_TIMEOUT_MS = 60_000
const REJECT_TTL_MS = 60_000
const BUSY = 'Máy đọc đang bận, mời bạn đọc trên màn hình'
const NOT_CHECKED = 'Câu này mời bạn đọc trên màn hình'

// Spoken number words: if asr hears a different one, the sentence says a different amount, date or deadline.
const NUMBER_WORDS = new Set('không một hai ba bốn năm sáu bảy tám chín mười mươi mốt lăm tư trăm nghìn ngàn triệu tỷ linh lẻ phẩy'.split(' '))

const words = (text) => text.toLocaleLowerCase('vi').replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean)

function editDistance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    prev = row
  }
  return prev[b.length]
}

/** { sameNumbers, wer } of what asr heard against the words that were meant (design section 8). */
export function compareSpeech(heard, expected) {
  const h = words(heard)
  const e = words(expected)
  const numbers = (list) => list.filter((w) => NUMBER_WORDS.has(w)).join(' ')
  return { sameNumbers: numbers(h) === numbers(e), wer: e.length ? editDistance(h, e) / e.length : 1, words: e.length }
}

/** True when asr heard the same number words and at most `maxWer` of the other words are wrong. */
export function matchesSpeech(heard, expected, maxWer) {
  const { sameNumbers, wer } = compareSpeech(heard, expected)
  return sameNumbers && wer <= maxWer
}

/** 48 kHz 16-bit mono PCM down to 16 kHz for asr: the mean of every three samples (a low-pass as well). */
export function pcm48to16(pcm) {
  const out = Buffer.alloc(Math.floor(pcm.length / 6) * 2)
  for (let i = 0; i < out.length / 2; i++) {
    out.writeInt16LE(Math.round((pcm.readInt16LE(i * 6) + pcm.readInt16LE(i * 6 + 2) + pcm.readInt16LE(i * 6 + 4)) / 3), i * 2)
  }
  return out
}

/**
 * Client of the local speech service (voice/tts/server.py). A sentence is played only after asr has heard it back as the words
 * that were meant; `enqueue` limits how many sentences are generated at once. Speech already made is kept in a size-limited
 * least-recently-used cache, apart from sentences `warm` pins.
 */
export function createTts({ url, fetch: fetchFn = fetch, enqueue, asr, maxWer, retries, cacheBytes = 20_000_000, log = (l) => console.warn(JSON.stringify(l)) }) {
  let health = { at: 0, ok: false }
  const cache = new Map() // sha256(spoken) -> { pcm, pinned }, oldest first
  const rejected = new Map() // sha256(spoken) -> when it may be tried again: replaying a failing token must not cost a full round of tts and asr each time
  let held = 0

  const remember = (key, pcm, pinned = false) => {
    held += pcm.length - (cache.get(key)?.pcm.length ?? 0)
    cache.delete(key)
    cache.set(key, { pcm, pinned })
    for (const [k, v] of cache) {
      if (held <= cacheBytes) break
      if (!v.pinned) { cache.delete(k); held -= v.pcm.length }
    }
  }

  const post = async (path, text, signal) => {
    try {
      const res = await fetchFn(`${url}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }), signal: AbortSignal.any([AbortSignal.timeout(CALL_TIMEOUT_MS), ...(signal ? [signal] : [])]) })
      if (res.status >= 400 && res.status < 500) throw new HttpError(422, NOT_CHECKED) // the service refused this very sentence (too long)
      if (!res.ok) throw new Error(`tts ${res.status}`)
      return res
    } catch (err) {
      if (signal?.aborted || err instanceof HttpError) throw err
      throw new HttpError(503, BUSY)
    }
  }

  const say = async (spoken, { signal } = {}) => {
    const key = createHash('sha256').update(spoken).digest('hex')
    const hit = cache.get(key)
    if (hit) { remember(key, hit.pcm, hit.pinned); return hit.pcm }
    if (rejected.get(key) > Date.now()) throw new HttpError(422, NOT_CHECKED)
    let expected
    for (let attempt = 0; attempt <= retries; attempt++) {
      const pcm = await enqueue(async () => {
        if (expected === undefined) {
          const { text } = await (await post('/normalize', spoken, signal)).json().catch(() => ({}))
          if (typeof text !== 'string' || !text) throw new HttpError(503, BUSY)
          expected = text
        }
        return Buffer.from(await (await post('/speak', spoken, signal)).arrayBuffer())
      }, { signal })
      let heard
      try {
        heard = await asr.transcribe(wavFromPcm(pcm48to16(pcm)), { first: true })
      } catch (err) {
        if (!(err.status >= 400 && err.status < 500)) throw new HttpError(503, BUSY) // asr is down: it cannot be checked, so it is not said
        heard = '' // too quiet or too short to hear: counts as a miss
      }
      const { sameNumbers, wer, words: n } = compareSpeech(heard, expected)
      if (sameNumbers && wer <= maxWer) { remember(key, pcm); return pcm }
      log({ kind: 'speech-rejected', words: n, wer: Math.round(wer * 100) / 100, sameNumbers }) // never the words: they may name a person
    }
    if (rejected.size >= 500) rejected.clear()
    rejected.set(key, Date.now() + REJECT_TTL_MS)
    throw new HttpError(422, NOT_CHECKED)
  }

  return {
    async available() {
      if (Date.now() - health.at < HEALTH_TTL_MS) return health.ok
      const ok = await fetchFn(`${url}/`, { signal: AbortSignal.timeout(2000) }).then((r) => r.ok, () => false)
      health = { at: Date.now(), ok }
      return ok
    },
    say,
    /** Says each fixed sentence now and keeps it for good, so the busiest replies cost nothing at the counter. */
    async warm(fixed) {
      for (const spoken of fixed) {
        const pcm = await say(spoken)
        remember(createHash('sha256').update(spoken).digest('hex'), pcm, true)
      }
    },
  }
}

// A setting that is not a number falls back to its default: NaN would fail every sentence.
const number = (name, fallback) => (process.env[name]?.trim() && Number.isFinite(Number(process.env[name])) && Number(process.env[name]) >= 0 ? Number(process.env[name]) : fallback)
const env = (name, fallback) => Math.max(1, Number(process.env[name]) || fallback)
export const tts = createTts({
  url: process.env.TTS_URL ?? 'http://tts:8080',
  enqueue: createQueue(env('TTS_CONCURRENCY', 1), 50, env('VOICE_MAX_WAIT_SECONDS', 30) * 1000),
  asr: speechRecognition,
  maxWer: number('TTS_VERIFY_MAX_WER', 0.15),
  retries: number('TTS_RETRIES', 2),
})
