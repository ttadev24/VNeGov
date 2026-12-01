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
const clip = (x) => Math.max(-32768, Math.min(32767, Math.round(x * (x < 0 ? 32768 : 32767))))

/**
 * Turns microphone samples (Float32, any rate) into 16 kHz 16-bit samples, a piece at a time. Each output sample is the
 * average of the input samples it covers, which also filters out what 16 kHz audio cannot hold (aliasing).
 */
export function createDownsampler(inRate, outRate = 16000) {
  const ratio = inRate / outRate
  let carry = new Float32Array(0) // input not yet used
  let next = 0 // where the next output sample starts, in input samples counted from the start of carry
  return {
    push(input) {
      const buf = new Float32Array(carry.length + input.length)
      buf.set(carry)
      buf.set(input, carry.length)
      const out = []
      while (next + ratio <= buf.length + 1e-9) {
        const end = next + ratio
        let sum = 0
        for (let i = Math.floor(next); i < end && i < buf.length; i++) sum += buf[i] * (Math.min(i + 1, end) - Math.max(i, next))
        out.push(clip(sum / ratio))
        next = end
      }
      const used = Math.min(Math.floor(next), buf.length)
      carry = buf.slice(used)
      next -= used
      return Int16Array.from(out)
    },
  }
}
