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
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { HttpError } from '../forms.js'

async function appWith(asr) {
  const { buildApp } = await import('../index.js')
  return buildApp({ logger: false, asr, bffToken: async () => 'service', gw: async () => [] })
}
const wav = Buffer.from('RIFF....WAVE')
const post = (app, payload = wav, type = 'audio/wav') => app.inject({ method: 'POST', url: '/public/transcribe', headers: { 'content-type': type }, payload })

test('POST /public/transcribe returns the recognised text', async () => {
  const app = await appWith({ transcribe: async (buf) => { assert.deepEqual(buf, wav); return 'Đăng ký khai sinh' }, available: async () => true })
  const r = await post(app)
  assert.equal(r.statusCode, 200)
  assert.deepEqual(r.json(), { text: 'Đăng ký khai sinh' })
  await app.close()
})

test('POST /public/transcribe takes only audio/wav up to 1 MB', async () => {
  const app = await appWith({ transcribe: async () => 'x', available: async () => true })
  assert.equal((await post(app, '{}', 'application/json')).statusCode, 415)
  assert.equal((await post(app, Buffer.alloc(1_000_001))).statusCode, 413)
  await app.close()
})

test('POST /public/transcribe passes the service refusal through', async () => {
  const app = await appWith({ transcribe: async () => { throw new HttpError(422, 'Chưa nghe rõ, bạn nói lại hoặc gõ câu hỏi nhé') }, available: async () => true })
  const r = await post(app)
  assert.equal(r.statusCode, 422)
  assert.equal(r.json().message, 'Chưa nghe rõ, bạn nói lại hoặc gõ câu hỏi nhé')
  await app.close()
})

test('POST /public/transcribe is limited to 10 calls a minute', async () => {
  const app = await appWith({ transcribe: async () => 'x', available: async () => true })
  for (let i = 0; i < 10; i++) assert.equal((await post(app)).statusCode, 200, `call ${i + 1}`)
  assert.equal((await post(app)).statusCode, 429)
  await app.close()
})

test('GET /public/voice says whether speech recognition is up', async () => {
  for (const up of [true, false]) {
    const app = await appWith({ transcribe: async () => 'x', available: async () => up })
    assert.deepEqual((await app.inject({ method: 'GET', url: '/public/voice' })).json(), { asr: up })
    await app.close()
  }
})

// A 16 kHz mono 16-bit tone, as the browser streams it.
const tone = (seconds) => {
  const b = Buffer.alloc(Math.round(seconds * 16000) * 2)
  for (let i = 0; i < b.length; i += 2) b.writeInt16LE((i % 4 ? -1 : 1) * 6000, i)
  return b
}
const until = async (check, ms = 3000) => {
  const t0 = Date.now()
  while (!check()) {
    if (Date.now() - t0 > ms) assert.fail('timed out waiting')
    await new Promise((r) => setTimeout(r, 25))
  }
}
async function live(asr) {
  const app = await appWith(asr)
  await app.ready()
  const ws = await app.injectWS('/public/transcribe/live')
  const got = []
  ws.on('message', (d) => got.push(JSON.parse(d.toString())))
  const closed = new Promise((r) => ws.on('close', r))
  return { app, ws, got, closed }
}

test('the live socket sends the text while the person speaks, then the final text on "end"', async () => {
  const heard = []
  const { app, ws, got, closed } = await live({ transcribe: async (wav) => { heard.push(wav.length); return 'đăng ký' }, available: async () => true })
  ws.send(tone(1))
  await until(() => got.some((m) => m.type === 'partial'))
  assert.deepEqual(got[0], { type: 'partial', text: 'đăng ký' })
  ws.send('end')
  await until(() => got.some((m) => m.type === 'final'))
  assert.deepEqual(got.at(-1), { type: 'final', text: 'đăng ký' })
  await closed
  assert.ok(heard.every((n) => n === 44 + 32000), 'each recognition got a WAV of the whole second')
  await app.close()
})

test('the live socket reports a refusal as an error message and closes', async () => {
  const { app, ws, got, closed } = await live({ transcribe: async () => { throw new HttpError(422, 'Chưa nghe rõ, bạn nói lại hoặc gõ câu hỏi nhé') }, available: async () => true })
  ws.send(tone(1))
  ws.send('end')
  await closed
  assert.deepEqual(got.at(-1), { type: 'error', message: 'Chưa nghe rõ, bạn nói lại hoặc gõ câu hỏi nhé' })
  await app.close()
})

test('the live socket answers with what it has and closes once 30 seconds are full', async () => {
  const { app, ws, got, closed } = await live({ transcribe: async () => 'đủ rồi', available: async () => true })
  for (let i = 0; i < 310; i++) ws.send(tone(0.1)) // 31 seconds in the 100 ms frames the browser sends
  await closed
  assert.deepEqual(got.at(-1), { type: 'final', text: 'đủ rồi' })
  await app.close()
})

test('the live socket closes a frame larger than 64 KB', async () => {
  const { app, ws, closed } = await live({ transcribe: async () => 'x', available: async () => true })
  ws.send(Buffer.alloc(70_000))
  assert.equal(await closed, 1009)
  await app.close()
})

test('the live socket takes 10 connections a minute and refuses the 11th', async () => {
  const app = await appWith({ transcribe: async () => 'x', available: async () => true })
  await app.ready()
  for (let i = 0; i < 10; i++) (await app.injectWS('/public/transcribe/live')).close()
  await assert.rejects(app.injectWS('/public/transcribe/live'), /429/)
  await app.close()
})
