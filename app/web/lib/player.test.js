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
import { pcmToFloat, createPlayer } from './player.js'

const tick = () => new Promise((r) => setImmediate(r))
const until = async (cond) => { for (let i = 0; i < 50 && !cond(); i++) await tick() }

// 480 samples of 48 kHz PCM, 10 ms
const pcm = () => { const b = new Int16Array(480).fill(1000); return b.buffer }

function world({ status = {}, contextState = 'running' } = {}) {
  const urls = []
  const signals = []
  const w = { urls, signals, sources: [], states: [] }
  w.fetch = (url, { signal }) => new Promise((resolve, reject) => {
    const n = urls.push(url)
    signals.push(signal)
    signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
    const code = status[n] ?? 200
    queueMicrotask(() => resolve(code === 200 ? new Response(pcm()) : Response.json({ message: `lỗi ${code}` }, { status: code })))
  })
  w.AudioContext = class {
    constructor() { this.state = contextState; this.destination = {}; this.currentTime = 0; w.ctx = this }
    createGain() { return { connect() {}, disconnect() {} } }
    createBuffer(channels, length, rate) { return { duration: length / rate, rate, length, copyToChannel(data) { this.data = data } } }
    createBufferSource() {
      const s = { connect() {}, start() { w.sources.push(s) }, stop() { s.stopped = true; s.onended?.() } }
      return s
    }
    resume() { return Promise.resolve() }
    suspend() { this.state = 'suspended'; return Promise.resolve() }
    close() { this.state = 'closed'; w.closed = true; return Promise.resolve() }
  }
  return w
}
const handlers = (w) => {
  const log = { sentences: [], skips: [], states: [] }
  return { log, on: { sentence: (i) => log.sentences.push(i), skip: (i, m) => log.skips.push([i, m]), state: (s) => log.states.push(s) } }
}
const finish = async (w, n) => { await until(() => w.sources.length >= n); w.sources[n - 1].onended() }

test('pcmToFloat reads 16-bit little-endian samples as numbers between -1 and 1', () => {
  const buf = new Int16Array([0, 32767, -32768]).buffer
  const out = pcmToFloat(buf)
  assert.equal(out[0], 0)
  assert.ok(Math.abs(out[1] - 1) < 0.001)
  assert.equal(out[2], -1)
})

test('play asks for the next sentence while the first one is still playing', async () => {
  const w = world()
  const p = createPlayer({ fetch: w.fetch, AudioContext: w.AudioContext })
  const { log, on } = handlers(w)
  p.unlock()
  p.play([{ token: 'a' }, { token: 'b' }, { token: 'c' }], on)
  await until(() => w.sources.length === 1)
  await until(() => w.urls.length === 2)
  assert.deepEqual(w.urls, ['/public/speech/a', '/public/speech/b'])
  assert.deepEqual(log.sentences, [0])
  await finish(w, 1)
  await finish(w, 2)
  await finish(w, 3)
  await until(() => log.states.at(-1) === 'idle')
  assert.deepEqual(log.sentences, [0, 1, 2, null], 'the last event clears the highlight')
  assert.equal(log.states.at(-1), 'idle')
})

test('a sentence the service refuses is skipped with its message and the next one is still read', async () => {
  const w = world({ status: { 2: 422 } })
  const p = createPlayer({ fetch: w.fetch, AudioContext: w.AudioContext })
  const { log, on } = handlers(w)
  p.unlock()
  p.play([{ token: 'a' }, { token: 'b' }, { token: 'c' }], on)
  await finish(w, 1)
  await finish(w, 2)
  assert.deepEqual(log.skips, [[1, 'lỗi 422']])
  assert.deepEqual(log.sentences.slice(0, 2), [0, 2])
})

test('an expired token (404) is reported and ends the reading', async () => {
  const w = world({ status: { 1: 404 } })
  const p = createPlayer({ fetch: w.fetch, AudioContext: w.AudioContext })
  const { log, on } = handlers(w)
  p.unlock()
  p.play([{ token: 'a' }, { token: 'b' }], on)
  await until(() => log.states.at(-1) === 'idle')
  assert.deepEqual(log.skips, [[0, 'lỗi 404']])
  assert.equal(w.urls.length, 1, 'the second sentence is not asked for')
})

test('stop cancels the request in flight, silences the sound and calls nothing more', async () => {
  const w = world()
  const p = createPlayer({ fetch: w.fetch, AudioContext: w.AudioContext })
  const { log, on } = handlers(w)
  p.unlock()
  p.play([{ token: 'a' }, { token: 'b' }, { token: 'c' }], on)
  await until(() => w.sources.length === 1 && w.urls.length === 2)
  p.stop()
  assert.equal(w.sources[0].stopped, true)
  assert.ok(w.signals.every((s) => s.aborted))
  const seen = log.sentences.length
  await tick(); await tick()
  assert.equal(log.sentences.length, seen)
  assert.equal(w.urls.length, 2)
  assert.equal(log.states.at(-1), 'idle')
})

test('a new play stops the old one first', async () => {
  const w = world()
  const p = createPlayer({ fetch: w.fetch, AudioContext: w.AudioContext })
  const first = handlers(w)
  const second = handlers(w)
  p.unlock()
  p.play([{ token: 'a' }], first.on)
  await until(() => w.sources.length === 1)
  p.play([{ token: 'z' }], second.on)
  assert.equal(w.sources[0].stopped, true)
  await until(() => w.sources.length === 2)
  assert.deepEqual(second.log.sentences, [0])
  assert.notEqual(first.log.states.at(-1), 'playing')
})

test('a context the browser keeps suspended means "blocked", not silence', async () => {
  const w = world({ contextState: 'suspended' })
  const p = createPlayer({ fetch: w.fetch, AudioContext: w.AudioContext })
  const { log, on } = handlers(w)
  p.unlock()
  p.play([{ token: 'a' }], on)
  await until(() => log.states.includes('blocked'))
  assert.equal(w.sources.length, 0)
  assert.equal(log.states.at(-1), 'blocked')
})

test('pause and resume suspend and resume the context', async () => {
  const w = world()
  const p = createPlayer({ fetch: w.fetch, AudioContext: w.AudioContext })
  const { log, on } = handlers(w)
  p.unlock()
  p.play([{ token: 'a' }], on)
  await until(() => w.sources.length === 1)
  p.pause()
  assert.equal(log.states.at(-1), 'paused')
  assert.equal(w.ctx.state, 'suspended')
  p.resume()
  assert.equal(log.states.at(-1), 'playing')
})

test('without Web Audio, unlock and play do nothing and report blocked', () => {
  const p = createPlayer({ fetch: async () => { throw new Error('no') }, AudioContext: undefined })
  const states = []
  p.unlock()
  p.play([{ token: 'a' }], { sentence() {}, skip() {}, state: (s) => states.push(s) })
  assert.equal(states.at(-1), 'blocked')
})

test('a context the browser interrupted (a phone call, Siri) is blocked too, not "playing" forever', async () => {
  const w = world({ contextState: 'interrupted' })
  const p = createPlayer({ fetch: w.fetch, AudioContext: w.AudioContext })
  const { log, on } = handlers(w)
  p.unlock()
  p.play([{ token: 'a' }], on)
  await until(() => log.states.includes('blocked'))
  assert.equal(w.sources.length, 0)
})

test('a blocked reading leaves nothing to pause or resume', async () => {
  const w = world({ contextState: 'suspended' })
  const p = createPlayer({ fetch: w.fetch, AudioContext: w.AudioContext })
  const { log, on } = handlers(w)
  p.unlock()
  p.play([{ token: 'a' }], on)
  await until(() => log.states.includes('blocked'))
  p.pause()
  assert.equal(log.states.at(-1), 'blocked')
})

test('close silences the player for good and frees its context; later play and unlock do nothing', async () => {
  const w = world()
  const p = createPlayer({ fetch: w.fetch, AudioContext: w.AudioContext })
  const { log, on } = handlers(w)
  p.unlock()
  p.play([{ token: 'a' }, { token: 'b' }], on)
  await until(() => w.sources.length === 1)
  p.close()
  assert.equal(w.sources[0].stopped, true)
  assert.equal(w.closed, true)
  const urls = w.urls.length
  p.unlock()
  p.play([{ token: 'z' }], on)
  await tick(); await tick()
  assert.equal(w.urls.length, urls, 'nothing is asked for after close')
  assert.equal(w.sources.length, 1)
  assert.equal(log.states.at(-1), 'idle')
})

test('the request for the sentence after the last one played is cancelled when reading ends', async () => {
  const w = world({ status: { 2: 404 } })
  const p = createPlayer({ fetch: w.fetch, AudioContext: w.AudioContext })
  const { log, on } = handlers(w)
  p.unlock()
  p.play([{ token: 'a' }, { token: 'b' }], on)
  await finish(w, 1)
  await until(() => log.states.at(-1) === 'idle')
  assert.ok(w.signals.every((s) => s.aborted))
})
