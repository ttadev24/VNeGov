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
