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
import { createDownsampler } from './pcm.js'

const flat = (n, v) => new Float32Array(n).fill(v)

test('48 kHz becomes 16 kHz: a third as many samples, level kept', () => {
  const out = createDownsampler(48000).push(flat(4800, 0.5))
  assert.equal(out.length, 1600)
  assert.ok(out.every((x) => Math.abs(x - 16384) <= 1))
})

test('44.1 kHz becomes 16 kHz without drifting: one second in, about 16000 samples out', () => {
  const out = createDownsampler(44100).push(flat(44100, 0.25))
  assert.ok(out.length === 16000 || out.length === 15999, String(out.length))
  assert.ok(out.every((x) => Math.abs(x - 8192) <= 1))
})

test('16 kHz passes through unchanged', () => {
  const input = Float32Array.from([0, 0.5, -0.5, 1])
  assert.deepEqual([...createDownsampler(16000).push(input)], [0, 16384, -16384, 32767])
})

test('pushing in odd-sized pieces gives the same samples as pushing at once', () => {
  const input = Float32Array.from({ length: 4800 }, (_, i) => Math.sin(i / 20) * 0.8)
  const whole = createDownsampler(48000).push(input)
  const pieces = createDownsampler(48000)
  const parts = []
  for (let at = 0, size = 7; at < input.length; at += size, size = (size * 3) % 211 + 1) parts.push(...pieces.push(input.slice(at, at + size)))
  assert.deepEqual(parts, [...whole])
})

test('samples beyond full scale are clipped, not wrapped', () => {
  const out = createDownsampler(16000).push(Float32Array.from([2, -2]))
  assert.deepEqual([...out], [32767, -32768])
})

test('averaging acts as a low-pass: a 24 kHz tone, which 16 kHz audio cannot hold, is flattened', () => {
  const tone = Float32Array.from({ length: 4800 }, (_, i) => (i % 2 ? -1 : 1))
  const out = createDownsampler(48000).push(tone)
  assert.ok(Math.max(...out.map(Math.abs)) < 12000)
})
