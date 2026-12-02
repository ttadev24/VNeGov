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
import { compareSpeech, pcm48to16, createTts } from './tts.js'
import { HttpError } from './forms.js'

test('compareSpeech tells when a number word differs, even if the rest is the same', () => {
  assert.equal(compareSpeech('lệ phí là năm trăm nghìn đồng', 'lệ phí là năm mươi nghìn đồng').sameNumbers, false)
  assert.deepEqual(compareSpeech('lệ phí là năm mươi nghìn đồng', 'lệ phí là năm mươi nghìn đồng'), { sameNumbers: true, wer: 0, words: 7 })
})

test('compareSpeech counts wrong ordinary words against the words meant', () => {
  const expected = 'bạn cần nộp tờ khai tại phường nơi cư trú của mình'
  assert.equal(compareSpeech('bạn cần nộp tờ khai tại phường nơi cư trú của mày', expected).wer, 1 / 12)
  assert.equal(compareSpeech('bạn cần nộp tờ khai tại phường nơi ở của mày', expected).wer, 3 / 12)
})

test('compareSpeech ignores case and punctuation, and nothing heard is all wrong', () => {
  assert.deepEqual(compareSpeech('LỆ PHÍ, LÀ MỘT TRIỆU!', 'lệ phí là một triệu.'), { sameNumbers: true, wer: 0, words: 5 })
  assert.deepEqual(compareSpeech('', 'một'), { sameNumbers: false, wer: 1, words: 1 })
})

test('pcm48to16 takes the mean of every three samples', () => {
  const pcm = Buffer.alloc(12)
  ;[3, 6, 9, -3, -6, -9].forEach((v, i) => pcm.writeInt16LE(v, i * 2))
  const out = pcm48to16(pcm)
  assert.equal(out.length, 4)
  assert.deepEqual([out.readInt16LE(0), out.readInt16LE(2)], [6, -6])
})

// A tts and asr that answer from lists; `spoken` is what the normalizer says, `heard` what asr hears on each try.
function setup({ heard = ['lệ phí là năm mươi nghìn đồng'], speakStatus = 200, cacheBytes = 20_000_000, asrError } = {}) {
  const calls = { speak: 0, normalize: 0, transcribe: 0 }
  const fetch = async (url) => {
    if (url.endsWith('/normalize')) { calls.normalize++; return Response.json({ text: 'lệ phí là năm mươi nghìn đồng' }) }
    if (url.endsWith('/speak')) { calls.speak++; return speakStatus === 200 ? new Response(Buffer.alloc(120)) : new Response('x', { status: speakStatus }) }
    return Response.json({ ok: true })
  }
  const asr = {
    transcribe: async (_wav, opts) => {
      const n = calls.transcribe++
      calls.firstFlag = opts?.first
      if (asrError) throw asrError
      return heard[Math.min(n, heard.length - 1)]
    },
  }
  const logs = []
  const tts = createTts({ url: 'http://tts:8080', fetch, enqueue: (fn) => fn(), asr, maxWer: 0.15, retries: 2, cacheBytes, log: (l) => logs.push(l) })
  return { tts, calls, logs }
}

test('say returns the speech when asr hears the same words, and asks asr to go first', async () => {
  const { tts, calls } = setup()
  const pcm = await tts.say('Lệ phí là 50.000 đồng')
  assert.equal(pcm.length, 120)
  assert.equal(calls.firstFlag, true)
})

test('say tries again when asr hears something else, up to retries', async () => {
  const { tts, calls } = setup({ heard: ['lệ phí là năm trăm nghìn đồng', 'lệ phí là năm trăm nghìn đồng', 'lệ phí là năm mươi nghìn đồng'] })
  assert.equal((await tts.say('a')).length, 120)
  assert.equal(calls.speak, 3)
})

test('say gives up with 422 after retries + 1 tries, and logs without the words', async () => {
  const { tts, calls, logs } = setup({ heard: ['sai hoàn toàn rồi'] })
  await assert.rejects(tts.say('a'), (e) => e.status === 422 && e.message === 'Câu này mời bạn đọc trên màn hình')
  assert.equal(calls.speak, 3)
  assert.equal(logs.length, 3)
  assert.equal(logs[0].kind, 'speech-rejected')
  assert.ok(!JSON.stringify(logs).includes('sai hoàn toàn'))
})

test('say counts a silent recording (asr 422) as a miss', async () => {
  const { tts } = setup({ asrError: new HttpError(422, 'Chưa nghe rõ') })
  await assert.rejects(tts.say('a'), (e) => e.status === 422 && e.message === 'Câu này mời bạn đọc trên màn hình')
})

test('say answers 503 when tts is down, or when asr cannot be reached to check', async () => {
  await assert.rejects(setup({ speakStatus: 500 }).tts.say('a'), (e) => e.status === 503 && e.message === 'Máy đọc đang bận, mời bạn đọc trên màn hình')
  await assert.rejects(setup({ asrError: new HttpError(503, 'x') }).tts.say('a'), (e) => e.status === 503)
})

test('a sentence said once is not generated again', async () => {
  const { tts, calls } = setup()
  await tts.say('Lệ phí')
  await tts.say('Lệ phí')
  assert.equal(calls.speak, 1)
})

test('a warmed sentence stays when other sentences fill the cache', async () => {
  const { tts, calls } = setup({ cacheBytes: 300 })
  await tts.warm(['cố định'])
  for (const s of ['một', 'hai', 'ba', 'bốn']) await tts.say(s)
  const before = calls.speak
  await tts.say('cố định')
  assert.equal(calls.speak, before)
  await tts.say('một')
  assert.equal(calls.speak, before + 1)
})

test('say passes the signal to the queue, so a cancelled sentence never starts', async () => {
  const seen = []
  const tts = createTts({ url: 'x', fetch: async () => Response.json({}), enqueue: async (fn, o) => { seen.push(o); throw new DOMException('Aborted', 'AbortError') }, asr: {}, maxWer: 0.15, retries: 0 })
  const ctl = new AbortController()
  await assert.rejects(tts.say('a', { signal: ctl.signal }), (e) => e.name === 'AbortError')
  assert.equal(seen[0].signal, ctl.signal)
})

test('available asks the service once per 30 seconds', async () => {
  let n = 0
  const tts = createTts({ url: 'http://tts:8080', fetch: async () => { n++; return Response.json({ ok: true }) }, enqueue: (fn) => fn(), asr: {}, maxWer: 0.15, retries: 0 })
  assert.equal(await tts.available(), true)
  assert.equal(await tts.available(), true)
  assert.equal(n, 1)
  const down = createTts({ url: 'x', fetch: async () => { throw new Error('ECONNREFUSED') }, enqueue: (fn) => fn(), asr: {}, maxWer: 0.15, retries: 0 })
  assert.equal(await down.available(), false)
})

test('say answers 422, not "busy", when the speech service refuses the sentence itself', async () => {
  await assert.rejects(setup({ speakStatus: 400 }).tts.say('a'), (e) => e.status === 422 && e.message === 'Câu này mời bạn đọc trên màn hình')
})

test('a sentence that failed the check is refused at once on the next ask, without asking tts or asr again', async () => {
  const { tts, calls } = setup({ heard: ['sai hoàn toàn rồi'] })
  await assert.rejects(tts.say('a'), (e) => e.status === 422)
  const spoken = calls.speak
  await assert.rejects(tts.say('a'), (e) => e.status === 422)
  assert.equal(calls.speak, spoken)
})

test('say answers 503 when /normalize returns no text', async () => {
  const fetch = async () => Response.json({})
  const tts = createTts({ url: 'x', fetch, enqueue: (fn) => fn(), asr: { transcribe: async () => 'a' }, maxWer: 0.15, retries: 0 })
  await assert.rejects(tts.say('a'), (e) => e.status === 503)
})
