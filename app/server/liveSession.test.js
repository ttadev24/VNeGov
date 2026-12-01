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
import { createLiveSession } from './liveSession.js'
import { parseWav } from './voice.js'

// 16 kHz mono 16-bit PCM of a tone, `seconds` long.
const pcm = (seconds, level = 0.2) => {
  const b = Buffer.alloc(Math.round(seconds * 16000) * 2)
  for (let i = 0; i < b.length; i += 2) b.writeInt16LE(Math.round((i % 4 ? -1 : 1) * level * 32767), i)
  return b
}
function setup(transcribe) {
  const sent = []
  const calls = []
  const asr = { transcribe: async (wav) => { calls.push(wav); return transcribe(wav, calls.length) } }
  return { sent, calls, session: createLiveSession({ asr, send: (m) => sent.push(m) }) }
}

test('a tick with less than 0.3 s of audio does not call the recogniser', async () => {
  const { session, calls } = setup(async () => 'x')
  session.push(pcm(0.2))
  await session.tick()
  assert.equal(calls.length, 0)
})

test('a tick sends the text heard so far, from a valid WAV of everything received', async () => {
  const { session, calls, sent } = setup(async () => 'đăng ký')
  session.push(pcm(0.5))
  session.push(pcm(0.5))
  await session.tick()
  assert.equal(calls.length, 1)
  assert.ok(Math.abs(parseWav(calls[0]).seconds - 1) < 0.01)
  assert.deepEqual(sent, [{ type: 'partial', text: 'đăng ký' }])
})

test('a tick with no new audio, or the same text again, sends nothing more', async () => {
  const { session, calls, sent } = setup(async () => 'đăng ký')
  session.push(pcm(1))
  await session.tick()
  await session.tick()
  assert.equal(calls.length, 1)
  session.push(pcm(0.5))
  await session.tick()
  assert.equal(calls.length, 2)
  assert.equal(sent.length, 1)
})

test('a tick while a recognition is still running does not start another', async () => {
  let release
  const { session, calls } = setup(() => new Promise((r) => { release = () => r('x') }))
  session.push(pcm(1))
  const first = session.tick()
  session.push(pcm(1))
  await session.tick()
  assert.equal(calls.length, 1)
  release()
  await first
})

test('a failed partial is dropped quietly and tried again on the next tick', async () => {
  const { session, calls, sent } = setup(async (_w, n) => { if (n === 1) throw new HttpError(503, 'Hệ thống đang bận'); return 'xin chào' })
  session.push(pcm(1))
  await session.tick()
  assert.deepEqual(sent, [])
  session.push(pcm(0.5))
  await session.tick()
  assert.equal(calls.length, 2)
  assert.deepEqual(sent, [{ type: 'partial', text: 'xin chào' }])
})

test('finish waits for a running recognition, then sends the final text', async () => {
  let release
  const { session, sent } = setup((_w, n) => (n === 1 ? new Promise((r) => { release = () => r('đăng') }) : 'đăng ký khai sinh'))
  session.push(pcm(1))
  const tick = session.tick()
  session.push(pcm(1))
  const done = session.finish()
  release()
  await Promise.all([tick, done])
  assert.deepEqual(sent.at(-1), { type: 'final', text: 'đăng ký khai sinh' })
})

test('finish reports the refusal in the user\'s words', async () => {
  const { session, sent } = setup(async () => { throw new HttpError(422, 'Chưa nghe rõ, bạn nói lại hoặc gõ câu hỏi nhé') })
  session.push(pcm(1))
  await session.finish()
  assert.deepEqual(sent, [{ type: 'error', message: 'Chưa nghe rõ, bạn nói lại hoặc gõ câu hỏi nhé' }])
})

test('finish with no usable audio says nothing was heard, without calling the recogniser', async () => {
  const { session, calls, sent } = setup(async () => 'x')
  session.push(pcm(0.1))
  await session.finish()
  assert.equal(calls.length, 0)
  assert.equal(sent[0].type, 'error')
  assert.match(sent[0].message, /Chưa nghe thấy tiếng/)
})

test('audio beyond 30 seconds is refused', () => {
  const { session } = setup(async () => 'x')
  assert.equal(session.push(pcm(20)), true)
  assert.equal(session.push(pcm(10.5)), false)
  assert.equal(session.push(pcm(1)), false)
})

test('an odd-sized frame is refused instead of splitting a sample', () => {
  const { session } = setup(async () => 'x')
  assert.equal(session.push(Buffer.alloc(3)), false)
})
