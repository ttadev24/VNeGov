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
import { encodeWav, rms, createSilenceTracker } from './wav.js'

test('encodeWav writes a 16 kHz mono 16-bit PCM header and clamps samples', () => {
  const buf = Buffer.from(encodeWav(new Float32Array([0, 1, -1, 2]), 16000))
  assert.equal(buf.length, 44 + 8)
  assert.equal(buf.toString('latin1', 0, 4), 'RIFF')
  assert.equal(buf.toString('latin1', 8, 12), 'WAVE')
  assert.equal(buf.readUInt16LE(20), 1)
  assert.equal(buf.readUInt16LE(22), 1)
  assert.equal(buf.readUInt32LE(24), 16000)
  assert.equal(buf.readUInt16LE(34), 16)
  assert.equal(buf.readUInt32LE(40), 8)
  assert.deepEqual([0, 1, 2, 3].map((i) => buf.readInt16LE(44 + i * 2)), [0, 32767, -32768, 32767])
})

test('rms is the root mean square of the samples', () => {
  assert.equal(rms(new Float32Array([0, 0, 0])), 0)
  assert.ok(Math.abs(rms(new Float32Array([0.5, -0.5])) - 0.5) < 1e-6)
})

test('the tracker never stops early on silence alone, and gives up at the maximum', () => {
  const t = createSilenceTracker()
  assert.equal(t.update(0, 0), 'continue')
  assert.equal(t.update(0, 5000), 'continue')
  assert.equal(t.update(0, 29999), 'continue')
  assert.equal(t.update(0, 30000), 'stop')
  assert.equal(t.heardSpeech(), false)
})

test('the tracker stops after two seconds of silence that follow speech', () => {
  const t = createSilenceTracker()
  t.update(0.1, 0)
  t.update(0.1, 1000)
  assert.equal(t.update(0, 1100), 'continue')
  assert.equal(t.update(0, 2900), 'continue')
  assert.equal(t.update(0, 3000), 'stop')
  assert.equal(t.heardSpeech(), true)
})

test('the tracker restarts the silence clock when speech resumes', () => {
  const t = createSilenceTracker()
  t.update(0.1, 0)
  t.update(0, 1500)
  t.update(0.1, 2500)
  assert.equal(t.update(0, 4400), 'continue')
  assert.equal(t.update(0, 4500), 'stop')
})

test('the tracker stops continuous speech at 30 seconds', () => {
  const t = createSilenceTracker()
  for (let ms = 0; ms < 30000; ms += 1000) assert.equal(t.update(0.2, ms), 'continue')
  assert.equal(t.update(0.2, 30000), 'stop')
})
