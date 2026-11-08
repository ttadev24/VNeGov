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
/** 16-bit PCM mono WAV from float samples in [-1, 1]. */
export function encodeWav(samples, sampleRate) {
  const out = new ArrayBuffer(44 + samples.length * 2)
  const view = new DataView(out)
  const text = (at, s) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)))
  text(0, 'RIFF'); view.setUint32(4, 36 + samples.length * 2, true); text(8, 'WAVE')
  text(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true)
  view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true)
  text(36, 'data'); view.setUint32(40, samples.length * 2, true)
  samples.forEach((x, i) => view.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, x)) * (x < 0 ? 32768 : 32767)), true))
  return out
}

export const rms = (samples) => (samples.length ? Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length) : 0)

/**
 * Decides when to stop recording. Time runs from the first update(); stop comes after `silenceMs` of quiet that
 * follows the last speech, or at `maxMs`. A recording that never heard speech is not sent (heardSpeech() is false).
 */
export function createSilenceTracker({ threshold = 0.02, silenceMs = 2000, maxMs = 30000 } = {}) {
  let start = null
  let lastSpeech = null
  return {
    update(level, nowMs) {
      start ??= nowMs
      if (level >= threshold) lastSpeech = nowMs
      if (nowMs - start >= maxMs) return 'stop'
      return lastSpeech !== null && nowMs - lastSpeech >= silenceMs ? 'stop' : 'continue'
    },
    heardSpeech: () => lastSpeech !== null,
  }
}
