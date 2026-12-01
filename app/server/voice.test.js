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
import { parseWav, cleanTranscript, createAsr } from './voice.js'

// A PCM WAV; the header fields are what parseWav checks. `level` is the amplitude of a square wave (0 is silence).
function wav({ rate = 16000, channels = 1, bits = 16, seconds = 1, level = 0.2 } = {}) {
  const data = Buffer.alloc(Math.round(rate * channels * (bits / 8) * seconds))
  if (bits === 16) for (let i = 0; i + 1 < data.length; i += 2) data.writeInt16LE(Math.round((i % 4 ? -1 : 1) * level * 32767), i)
  const head = Buffer.alloc(44)
  head.write('RIFF', 0)
  head.writeUInt32LE(36 + data.length, 4)
  head.write('WAVEfmt ', 8)
  head.writeUInt32LE(16, 16)
  head.writeUInt16LE(1, 20)
  head.writeUInt16LE(channels, 22)
  head.writeUInt32LE(rate, 24)
  head.writeUInt32LE(rate * channels * (bits / 8), 28)
  head.writeUInt16LE(channels * (bits / 8), 32)
  head.writeUInt16LE(bits, 34)
  head.write('data', 36)
  head.writeUInt32LE(data.length, 40)
  return Buffer.concat([head, data])
}
const json = (body, status = 200) => ({ ok: status < 300, status, json: async () => body })
const passThrough = (fn) => fn()

test('parseWav accepts 16 kHz mono 16-bit PCM and reports its length', () => {
  assert.ok(Math.abs(parseWav(wav({ seconds: 1 })).seconds - 1) < 0.01)
})

test('parseWav reports how loud the audio is', () => {
  assert.ok(Math.abs(parseWav(wav({ level: 0.2 })).rms - 0.2) < 0.01)
  assert.equal(parseWav(wav({ level: 0 })).rms, 0)
})

test('parseWav rejects anything else with a 400', () => {
  for (const bad of [wav({ rate: 44100 }), wav({ channels: 2 }), wav({ bits: 8 }), wav({ seconds: 0.2 }), wav({ seconds: 31 }), Buffer.from('hello'), Buffer.alloc(0)]) {
    assert.throws(() => parseWav(bad), (e) => e.status === 400 && e.message === 'Âm thanh không hợp lệ')
  }
})

test('cleanTranscript drops bracketed noise labels, squeezes spaces and caps at 500 characters', () => {
  assert.equal(cleanTranscript('  [âm nhạc]  Đăng ký   khai sinh (tiếng ồn) '), 'Đăng ký khai sinh')
  assert.equal(cleanTranscript('a'.repeat(600)).length, 500)
})

test('transcribe posts the WAV body to /transcribe and returns the cleaned text', async () => {
  const calls = []
  const asr = createAsr({ url: 'http://asr:8080', enqueue: passThrough, fetch: async (url, opts) => { calls.push({ url, opts }); return json({ text: ' Đăng ký khai sinh ' }) } })
  assert.equal(await asr.transcribe(wav()), 'Đăng ký khai sinh')
  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, 'http://asr:8080/transcribe')
  assert.equal(calls[0].opts.headers['Content-Type'], 'audio/wav')
  assert.ok(Buffer.isBuffer(calls[0].opts.body))
})

test('cleanTranscript turns the model\'s ALL CAPS into a sentence', () => {
  assert.equal(cleanTranscript('ĐĂNG KÝ KHAI SINH CẦN GIẤY TỜ GÌ'), 'Đăng ký khai sinh cần giấy tờ gì')
  assert.equal(cleanTranscript('Đăng ký KHAI SINH'), 'Đăng ký KHAI SINH')
})

test('transcribe refuses a bad WAV without calling the service', async () => {
  let called = false
  const asr = createAsr({ url: 'http://asr:8080', enqueue: passThrough, fetch: async () => { called = true; return json({ text: 'x' }) } })
  await assert.rejects(asr.transcribe(Buffer.from('not a wav')), (e) => e.status === 400)
  assert.equal(called, false)
})

test('transcribe answers 422 for silent audio without calling the service, which would invent words', async () => {
  let called = false
  const asr = createAsr({ url: 'http://asr:8080', enqueue: passThrough, fetch: async () => { called = true; return json({ text: 'tuy nhiên không phải ai cũng có thể' }) } })
  await assert.rejects(asr.transcribe(wav({ level: 0 })), (e) => e.status === 422 && e.message.includes('nói lại'))
  assert.equal(called, false)
})

test('transcribe answers 422 when only a noise label came back', async () => {
  const asr = createAsr({ url: 'http://asr:8080', enqueue: passThrough, fetch: async () => json({ text: '[âm nhạc]' }) })
  await assert.rejects(asr.transcribe(wav()), (e) => e.status === 422 && e.message.includes('nói lại'))
})

test('transcribe answers 503 when the service fails or is unreachable', async () => {
  const down = createAsr({ url: 'http://asr:8080', enqueue: passThrough, fetch: async () => { throw new Error('ECONNREFUSED') } })
  await assert.rejects(down.transcribe(wav()), (e) => e.status === 503)
  const broken = createAsr({ url: 'http://asr:8080', enqueue: passThrough, fetch: async () => json({}, 500) })
  await assert.rejects(broken.transcribe(wav()), (e) => e.status === 503)
})

test('available reflects the service and is cached for 30 seconds', async () => {
  let n = 0
  const up = createAsr({ url: 'http://asr:8080', enqueue: passThrough, fetch: async () => { n++; return json({}) } })
  assert.equal(await up.available(), true)
  assert.equal(await up.available(), true)
  assert.equal(n, 1)
  const down = createAsr({ url: 'http://asr:8080', enqueue: passThrough, fetch: async () => { throw new Error('down') } })
  assert.equal(await down.available(), false)
})
