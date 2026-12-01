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
import { HttpError } from '../forms.js'
import { NO_BASIS } from '../assistant.js'

test('the request log does not keep the words of a speech token', async () => {
  const { logRequest } = await import('../index.js')
  const req = (url) => logRequest({ method: 'GET', url, host: 'h', ip: '1.2.3.4', socket: { remotePort: 1 } })
  assert.equal(req('/public/speech/eyJ0IjoiVMOqbiJ9.abc').url, '/public/speech/…')
  assert.equal(req('/public/ask').url, '/public/ask')
})

test('the request log does not keep a PCB code', async () => {
  const { logRequest } = await import('../index.js')
  const req = (url) => logRequest({ method: 'GET', url, host: 'h', ip: '1.2.3.4', socket: { remotePort: 1 } })
  assert.equal(req('/public/checklists/PCB-7K2Q-9M').url, '/public/checklists/…')
  assert.equal(req('/public/checklists/PCB-7K2Q-9M/pdf').url, '/public/checklists/…/pdf')
  assert.equal(req('/public/checklists/PCB-7K2Q-9M/qr.svg?x=1').url, '/public/checklists/…/qr.svg?x=1')
  assert.equal(req('/public/checklists').url, '/public/checklists')
})

async function appWith(asr, extra = {}) {
  const { buildApp } = await import('../index.js')
  return buildApp({ logger: false, asr, bffToken: async () => 'service', gw: async () => [], ...extra })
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

test('GET /public/voice says what is up, and speaks only when both asr and tts are', async () => {
  for (const [a, t] of [[true, true], [true, false], [false, true], [false, false]]) {
    const app = await appWith({ transcribe: async () => 'x', available: async () => a }, { tts: { available: async () => t } })
    assert.deepEqual((await app.inject({ method: 'GET', url: '/public/voice' })).json(), { asr: a, tts: t, speak: a && t })
    await app.close()
  }
})

const sentence = 'Lệ phí là năm mươi nghìn đồng.'
async function speechApp(tts) {
  const { createSigner } = await import('../speechToken.js')
  const signer = createSigner()
  const app = await appWith({ available: async () => true }, { tts: { available: async () => true, ...tts }, signer })
  return { app, signer }
}
const get = (app, token) => app.inject({ method: 'GET', url: `/public/speech/${token}` })

test('GET /public/speech/:token says the signed sentence as 48 kHz PCM that is not cached', async () => {
  const seen = []
  const pcm = Buffer.from([1, 2, 3, 4])
  const { app, signer } = await speechApp({ say: async (spoken, opts) => { seen.push([spoken, opts.signal]); return pcm } })
  const r = await get(app, signer.sign(sentence))
  assert.equal(r.statusCode, 200)
  assert.equal(r.headers['content-type'], 'audio/L16;rate=48000;channels=1')
  assert.equal(r.headers['cache-control'], 'no-store')
  assert.deepEqual(r.rawPayload, pcm)
  assert.equal(seen[0][0], sentence)
  assert.ok(seen[0][1] instanceof AbortSignal, 'the sentence is dropped from the line when the listener leaves')
  await app.close()
})

test('GET /public/speech refuses an altered or foreign token with 404 and never calls tts', async () => {
  let called = false
  const { app, signer } = await speechApp({ say: async () => { called = true; return Buffer.alloc(2) } })
  const [body, mac] = signer.sign(sentence).split('.')
  const altered = `${Buffer.from(Buffer.from(body, 'base64url').toString().replace('năm', 'sáu')).toString('base64url')}.${mac}`
  for (const token of [altered, 'abc', `${body}.AAAA`]) {
    const r = await get(app, token)
    assert.equal(r.statusCode, 404, token.slice(0, 20))
    assert.equal(r.json().message, 'Câu này đã hết hạn nghe lại, bạn hỏi lại nhé')
  }
  assert.equal(called, false)
  await app.close()
})

test('there is no route that turns text from the browser into speech', async () => {
  const { app } = await speechApp({ say: async () => Buffer.alloc(2) })
  for (const [method, url] of [['POST', '/public/speech'], ['POST', '/public/speech/abc'], ['PUT', '/public/speech/abc'], ['GET', '/public/speech']]) {
    const r = await app.inject({ method, url, payload: { text: 'x' } })
    assert.equal(r.statusCode, 404, `${method} ${url}`)
  }
  await app.close()
})

test('GET /public/speech passes a refusal of tts through and answers 503 when tts is down', async () => {
  const refused = await speechApp({ say: async () => { throw new HttpError(422, 'Câu này mời bạn đọc trên màn hình') } })
  const r = await get(refused.app, refused.signer.sign(sentence))
  assert.equal(r.statusCode, 422)
  assert.equal(r.json().message, 'Câu này mời bạn đọc trên màn hình')
  await refused.app.close()
  const down = await speechApp({ available: async () => false, say: async () => { throw new Error('must not be called') } })
  const d = await get(down.app, down.signer.sign(sentence))
  assert.equal(d.statusCode, 503)
  assert.equal(d.json().message, 'Máy đọc đang bận, mời bạn đọc trên màn hình')
  await down.app.close()
})

const SAIGON = [{ code: '26740', name: 'Phường Sài Gòn' }]
const legacy = [
  { code: '25741', name: 'Phường Hiệp Thành', district: 'Thành phố Thủ Dầu Một', province: 'Thành phố Hồ Chí Minh', new_code: '25750', is_default: true },
  { code: '25741', name: 'Phường Hiệp Thành', district: 'Thành phố Thủ Dầu Một', province: 'Thành phố Hồ Chí Minh', new_code: '25747', is_default: false },
]
const knowledge = (extra = {}) => ({
  gw: async (_t, path) => (path.startsWith('/data/areas') ? [...SAIGON, { code: '25747', name: 'Phường Thủ Dầu Một' }, { code: '25750', name: 'Phường Phú Lợi' }]
    : path.startsWith('/data/legacy_areas') ? legacy : path.startsWith('/data/laws') ? [{ slug: 'x', number: '1/2000/QH10', title: 'Luật' }] : [{}]),
  retrieve: async () => [],
  chat: async () => ({}),
  ...extra,
})
const ask = (app, question) => app.inject({ method: 'POST', url: '/public/ask', payload: { question } })

test('POST /public/ask gives every answer sentences to read, placed in its text', async () => {
  const { createSigner } = await import('../speechToken.js')
  const signer = createSigner()
  const app = await appWith({ available: async () => true }, { ...knowledge(), signer, tts: { available: async () => true } })
  for (const question of ['Phường Phúc Xá làm khai sinh', 'Phường Hiệp Thành làm khai sinh', 'khai sinh cần gì?']) {
    const r = (await ask(app, question)).json()
    assert.ok(r.text && r.speech.length > 0, question)
    for (const { start, end, token } of r.speech) {
      assert.ok(r.text.slice(start, end).trim().length > 0)
      assert.equal(typeof signer.verify(token), 'string')
    }
  }
  const noBasis = (await ask(app, 'khai sinh cần gì?')).json()
  const parts = noBasis.speech.map((s) => signer.verify(s.token))
  assert.equal(parts.length, 2, 'one part per sentence')
  assert.equal(parts.join(' '), NO_BASIS)
  await app.close()
})

test('POST /public/ask carries speech for the busy sentence when the line is full', async () => {
  const { createSigner } = await import('../speechToken.js')
  const { BUSY_MESSAGE } = await import('../llmQueue.js')
  const signer = createSigner()
  const retrieve = async () => { throw new HttpError(503, BUSY_MESSAGE) }
  const app = await appWith({ available: async () => true }, { ...knowledge({ retrieve }), signer, tts: { available: async () => true } })
  const r = await ask(app, 'khai sinh cần gì?')
  assert.equal(r.statusCode, 503)
  assert.equal(r.json().message, BUSY_MESSAGE)
  assert.deepEqual(r.json().speech.map((s) => signer.verify(s.token)), [BUSY_MESSAGE])
  await app.close()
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
