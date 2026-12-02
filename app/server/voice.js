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

const MIN_SECONDS = 0.3
const MAX_SECONDS = 30
const MAX_TEXT = 500
// Below this root-mean-square level (about -50 dBFS) the audio is silence; Whisper invents sentences for it.
const MIN_RMS = 0.003
const CALL_TIMEOUT_MS = 60_000
const HEALTH_TTL_MS = 30_000
const badAudio = () => new HttpError(400, 'Âm thanh không hợp lệ')

/** Accepts only 16 kHz mono 16-bit PCM WAV of 0.3 to 30 seconds, the format the browser sends; anything else is a 400. Returns its length and loudness (rms, 0 to 1). */
export function parseWav(buf) {
  if (buf.length < 12 || buf.toString('latin1', 0, 4) !== 'RIFF' || buf.toString('latin1', 8, 12) !== 'WAVE') throw badAudio()
  let fmt = null
  for (let at = 12; at + 8 <= buf.length;) {
    const id = buf.toString('latin1', at, at + 4)
    const size = buf.readUInt32LE(at + 4)
    const body = at + 8
    if (id === 'fmt ' && size >= 16 && body + 16 <= buf.length) {
      fmt = { format: buf.readUInt16LE(body), channels: buf.readUInt16LE(body + 2), rate: buf.readUInt32LE(body + 4), bits: buf.readUInt16LE(body + 14) }
    } else if (id === 'data') {
      if (!fmt || fmt.format !== 1 || fmt.channels !== 1 || fmt.rate !== 16000 || fmt.bits !== 16) throw badAudio()
      const bytes = Math.min(size, buf.length - body) & ~1
      const seconds = bytes / (fmt.rate * 2)
      if (seconds < MIN_SECONDS || seconds > MAX_SECONDS) throw badAudio()
      let sum = 0
      for (let i = 0; i < bytes; i += 2) sum += (buf.readInt16LE(body + i) / 32768) ** 2
      return { seconds, rms: Math.sqrt(sum / (bytes / 2)) }
    }
    at = body + size + (size % 2)
  }
  throw badAudio()
}

/** A 16 kHz mono 16-bit WAV around raw PCM, the form the recognition service takes. */
export function wavFromPcm(pcm) {
  const head = Buffer.alloc(44)
  head.write('RIFF', 0)
  head.writeUInt32LE(36 + pcm.length, 4)
  head.write('WAVEfmt ', 8)
  head.writeUInt32LE(16, 16)
  head.writeUInt16LE(1, 20)
  head.writeUInt16LE(1, 22)
  head.writeUInt32LE(16000, 24)
  head.writeUInt32LE(32000, 28)
  head.writeUInt16LE(2, 32)
  head.writeUInt16LE(16, 34)
  head.write('data', 36)
  head.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([head, pcm])
}

/** Drops bracketed labels such as [âm nhạc], tidies spaces, caps the length, and turns the model's ALL CAPS into a sentence. */
export function cleanTranscript(text) {
  const t = String(text ?? '').replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT)
  if (t === t.toLocaleLowerCase('vi') || t !== t.toLocaleUpperCase('vi')) return t // only text that is entirely capitals is rewritten
  return t.toLocaleLowerCase('vi').replace(/^./u, (c) => c.toLocaleUpperCase('vi'))
}

/** Client of the local speech recognition service (services/voice/asr/server.py); `enqueue` limits how many recognitions run at once. */
export function createAsr({ url, fetch: fetchFn = fetch, enqueue }) {
  let health = { at: 0, ok: false }
  return {
    async available() {
      if (Date.now() - health.at < HEALTH_TTL_MS) return health.ok
      const ok = await fetchFn(`${url}/`, { signal: AbortSignal.timeout(2000) }).then((r) => r.ok, () => false)
      health = { at: Date.now(), ok }
      return ok
    },
    async transcribe(wav, { first = false } = {}) {
      if (parseWav(wav).rms < MIN_RMS) throw new HttpError(422, 'Chưa nghe rõ, bạn nói lại hoặc gõ câu hỏi nhé')
      const heard = await enqueue(async () => {
        try {
          const res = await fetchFn(`${url}/transcribe`, { method: 'POST', headers: { 'Content-Type': 'audio/wav' }, body: wav, signal: AbortSignal.timeout(CALL_TIMEOUT_MS) })
          if (!res.ok) throw new Error(`asr ${res.status}`)
          return (await res.json()).text
        } catch {
          throw new HttpError(503, 'Chưa nhận được giọng nói, bạn hãy gõ câu hỏi')
        }
      }, { first }) // first: a sentence waiting to be played jumps ahead of people still speaking
      const text = cleanTranscript(heard)
      if (!text) throw new HttpError(422, 'Chưa nghe rõ, bạn nói lại hoặc gõ câu hỏi nhé')
      return text
    },
  }
}

const env = (name, fallback) => Math.max(1, Number(process.env[name]) || fallback)
export const asr = createAsr({
  url: process.env.ASR_URL ?? 'http://asr:8080',
  enqueue: createQueue(env('ASR_CONCURRENCY', 1), 50, env('VOICE_MAX_WAIT_SECONDS', 30) * 1000),
})
