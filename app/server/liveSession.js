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
import { wavFromPcm } from './voice.js'

const BYTES_PER_SECOND = 32000
const MIN_BYTES = 0.3 * BYTES_PER_SECOND
const NOTHING_HEARD = 'Chưa nghe thấy tiếng, bạn thử lại nhé.'
const UNAVAILABLE = 'Chưa nhận được giọng nói, bạn hãy gõ câu hỏi'

/**
 * One person speaking over a WebSocket. The browser pushes 16 kHz mono 16-bit PCM; tick() runs every half second and sends
 * the text of everything heard so far, so words appear while the person is still talking. The recogniser is fast enough
 * to read the whole recording again each time, and its answer for the earlier words can improve as more context arrives.
 * finish() sends the last text. send() receives { type: 'partial' | 'final', text } or { type: 'error', message }.
 */
export function createLiveSession({ asr, send, maxSeconds = 30 }) {
  const chunks = []
  let bytes = 0
  let decodedAt = 0 // bytes covered by the last successful recognition
  let lastText = ''
  let running = null
  let full = false // once a frame was refused for length, later frames are too: audio with a gap would be misheard
  const wav = () => wavFromPcm(Buffer.concat(chunks))

  return {
    /** False when the frame is refused: not whole samples, or over maxSeconds in total. */
    push(frame) {
      if (frame.length % 2 || full) return false
      if (bytes + frame.length > maxSeconds * BYTES_PER_SECOND) {
        full = true
        return false
      }
      chunks.push(frame)
      bytes += frame.length
      return true
    },
    async tick() {
      if (running || bytes === decodedAt || bytes < MIN_BYTES) return
      const at = bytes
      running = (async () => {
        try {
          const text = await asr.transcribe(wav())
          decodedAt = at
          if (text !== lastText) { lastText = text; send({ type: 'partial', text }) }
        } catch {
          // A partial that fails (busy queue, silence so far) is skipped; the next tick tries again.
        } finally {
          running = null
        }
      })()
      await running
    },
    async finish() {
      await running
      if (bytes < MIN_BYTES) return send({ type: 'error', message: NOTHING_HEARD })
      try {
        send({ type: 'final', text: await asr.transcribe(wav()) })
      } catch (e) {
        send({ type: 'error', message: e.status ? e.message : UNAVAILABLE })
      }
    },
  }
}
