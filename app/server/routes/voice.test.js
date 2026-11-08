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
