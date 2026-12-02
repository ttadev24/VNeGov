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
import { createItemScanner } from './jsonItems.js'

const SIMPLE = '{"buoc":[{"ten":"a"},{"ten":"b"}]}'

test('every split point yields both items and completes', () => {
  for (let i = 0; i <= SIMPLE.length; i++) {
    const s = createItemScanner('buoc')
    const items = [...s.push(SIMPLE.slice(0, i)), ...s.push(SIMPLE.slice(i))]
    assert.deepEqual(items, [{ ten: 'a' }, { ten: 'b' }], `split ${i}`)
    assert.equal(s.complete(), true, `split ${i}`)
  }
})

test('char-by-char feeding yields the same items', () => {
  const s = createItemScanner('buoc')
  const items = [...SIMPLE].flatMap((c) => s.push(c))
  assert.deepEqual(items, [{ ten: 'a' }, { ten: 'b' }])
  assert.equal(s.complete(), true)
})

test('first item is returned as soon as its closing brace arrives', () => {
  const s = createItemScanner('buoc')
  assert.deepEqual(s.push('{"buoc":[{"ten":"a"'), [])
  assert.deepEqual(s.push('}'), [{ ten: 'a' }])
  assert.equal(s.complete(), false)
})

test('braces, quotes and escapes inside strings, nested arrays, whitespace', () => {
  const text = '{\n "buoc" : [\n {"ten":"a } [ \\" {", "options":["Nam","Nữ"]} ,\n {"ten":"a\\\\"}\n ]\n}\n'
  const s = createItemScanner('buoc')
  const items = [...text].flatMap((c) => s.push(c))
  assert.deepEqual(items, [
    { ten: 'a } [ " {', options: ['Nam', 'Nữ'] },
    { ten: 'a\\' }
  ])
  assert.equal(s.complete(), true)
})

test('arrays under other keys are ignored', () => {
  const s = createItemScanner('buoc')
  const items = s.push('{"khac":[{"x":1}],"buoc":[{"ten":"c"}]}')
  assert.deepEqual(items, [{ ten: 'c' }])
  assert.equal(s.complete(), true)
})

test('a stream cut mid-way is not complete', () => {
  const s = createItemScanner('buoc')
  s.push('{"buoc":[{"ten":"a"},{"te')
  assert.equal(s.complete(), false)
})

test('a closed object whose array never closed is not complete', () => {
  const s = createItemScanner('buoc')
  s.push('{"khac":1}')
  assert.equal(s.complete(), false)
})

test('an unparsable complete item throws SyntaxError', () => {
  const s = createItemScanner('buoc')
  assert.throws(() => s.push('{"buoc":[{"ten":}'), SyntaxError)
})

test('multi-byte text split at every position', () => {
  const text = '{"buoc":[{"ten":"Nộp hồ sơ – Đà Nẵng ✓"},{"ten":"Nhận kết quả"}]}'
  for (let i = 0; i <= text.length; i++) {
    const s = createItemScanner('buoc')
    const items = [...s.push(text.slice(0, i)), ...s.push(text.slice(i))]
    assert.deepEqual(items, [{ ten: 'Nộp hồ sơ – Đà Nẵng ✓' }, { ten: 'Nhận kết quả' }], `split ${i}`)
  }
})

test('an escaped key matches arrayKey', () => {
  const s = createItemScanner('buoc')
  assert.deepEqual(s.push('{"bu\\u006fc":[{"ten":"a"}]}'), [{ ten: 'a' }])
  assert.equal(s.complete(), true)
})

test('only arrayKey emits when two arrays are present', () => {
  const s = createItemScanner('buoc')
  const items = s.push('{"buoc":[{"ten":"a"}],"sau":[{"ten":"z"}]}')
  assert.deepEqual(items, [{ ten: 'a' }])
})

test('scalar and nested-array items are skipped', () => {
  const s = createItemScanner('buoc')
  const items = s.push('{"buoc":[1,"x",[{"n":1}],{"ten":"a"}]}')
  assert.deepEqual(items, [{ ten: 'a' }])
  assert.equal(s.complete(), true)
})

test('an item that never closes hits maxItemChars', () => {
  const s = createItemScanner('buoc', { maxItemChars: 50 })
  s.push('{"buoc":[{"ten":"')
  assert.throws(() => s.push('x'.repeat(100)), RangeError)
})

test('the default item cap is 100000 characters', () => {
  const s = createItemScanner('buoc')
  s.push('{"buoc":[{"ten":"')
  assert.throws(() => s.push('x'.repeat(100001)), RangeError)
})

test('a stream that never closes a brace hits maxTotalChars', () => {
  const s = createItemScanner('buoc', { maxTotalChars: 100 })
  s.push('{"buoc":[')
  assert.throws(() => s.push('{'.repeat(200)), RangeError)
})

test('the scanner is dead after a throw', () => {
  const s = createItemScanner('buoc')
  assert.throws(() => s.push('{"buoc":[{"ten":}'), SyntaxError)
  assert.throws(() => s.push('{"ten":"a"}'), SyntaxError)
  assert.equal(s.complete(), false)
})

test('push rejects non-strings', () => {
  const s = createItemScanner('buoc')
  assert.throws(() => s.push(Buffer.from('{}')), TypeError)
})
