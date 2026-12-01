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
import { createSigner } from './speechToken.js'
import { speechFor } from './speech.js'

const key = Buffer.alloc(32, 7)
const sign = (text, opts) => createSigner({ key, ...opts }).sign(text)

test('a signed sentence verifies to the same words', () => {
  const s = createSigner({ key })
  assert.equal(s.verify(s.sign('Lệ phí là năm mươi nghìn đồng.')), 'Lệ phí là năm mươi nghìn đồng.')
})

test('a token with one character of its words changed is refused', () => {
  const s = createSigner({ key })
  const [body, mac] = s.sign('Lệ phí là 50.000 đồng').split('.')
  const flipped = Buffer.from(body, 'base64url').toString().replace('5', '6')
  assert.equal(s.verify(`${Buffer.from(flipped).toString('base64url')}.${mac}`), null)
})

test('the words of one token with the signature of another are refused', () => {
  const s = createSigner({ key })
  const [bodyA] = s.sign('Câu A').split('.')
  const [, macB] = s.sign('Câu B').split('.')
  assert.equal(s.verify(`${bodyA}.${macB}`), null)
})

test('a token from another key is refused', () => {
  assert.equal(createSigner({ key: Buffer.alloc(32, 8) }).verify(sign('Xin chào')), null)
})

test('a token expires after its time to live', () => {
  let now = 1_000
  const s = createSigner({ key, now: () => now, ttlMs: 500 })
  const token = s.sign('Xin chào')
  now = 1_499
  assert.equal(s.verify(token), 'Xin chào')
  now = 1_500
  assert.equal(s.verify(token), null)
})

test('junk is refused without throwing', () => {
  const s = createSigner({ key })
  for (const junk of ['', 'abc', '.', 'a.b.c', '%%%.%%%', 'x'.repeat(2001), null, undefined, 42, `${Buffer.from('{').toString('base64url')}.AAAA`]) {
    assert.equal(s.verify(junk), null, String(junk))
  }
})

test('speechFor signs the words to say, not the text on screen', () => {
  const s = createSigner({ key })
  const text = 'Lệ phí 50.000 đồng [1]. Căn cứ Nghị định 123/2015/NĐ-CP.'
  const got = speechFor(text, s)
  assert.equal(got.length, 2)
  assert.equal(text.slice(got[0].start, got[0].end), 'Lệ phí 50.000 đồng [1].')
  assert.equal(s.verify(got[0].token), 'Lệ phí 50.000 đồng.')
  assert.equal(s.verify(got[1].token), 'Căn cứ Nghị định số 123 năm 2015 của Chính phủ.')
})

test('speechFor leaves out a piece with nothing to say', () => {
  assert.deepEqual(speechFor('[1]. Có.', createSigner({ key })).map(({ start, end }) => [start, end]), [[5, 8]])
})

test('the longest token a signer takes is an option', () => {
  const long = 'ệ'.repeat(600)
  assert.equal(createSigner({ key }).verify(sign(long)), null, 'over the default length')
  const s = createSigner({ key, maxToken: 8000 })
  assert.equal(s.verify(s.sign(long)), long)
})
