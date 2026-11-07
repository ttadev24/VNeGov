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
// ============================================================================
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { gunzipSync, gzipSync } from 'node:zlib'
import { isCanonical, packTar, unpackTar } from './tar.js'

// Builds a gzip'd tar by hand so tests can produce what packTar refuses to.
// `size` overrides the size field, `end: false` drops the end-of-archive blocks.
function rawTar({ name, type = '0', data = Buffer.alloc(0), size = data.length.toString(8), badChecksum = false, end = true }) {
  const header = Buffer.alloc(512)
  header.write(name, 0)
  header.write(size.padStart(11, '0'), 124)
  header.write(type, 156)
  header.write('ustar\0' + '00', 257)
  header.fill(' ', 148, 156)
  const sum = header.reduce((a, b) => a + b, 0) + (badChecksum ? 1 : 0)
  header.write(sum.toString(8).padStart(6, '0') + '\0 ', 148)
  const pad = Buffer.alloc((512 - (data.length % 512)) % 512)
  return gzipSync(Buffer.concat([header, data, pad, Buffer.alloc(end ? 1024 : 0)]))
}

const files = () => [['manifest.yaml', Buffer.from('ma: x\n')], ['nguon/a.pdf', Buffer.alloc(1000, 1)]]
const read = (gz) => unpackTar(gz, { maxBytes: 1e6 })

test('round trip keeps names and bytes', () => {
  const out = read(packTar(files()))
  assert.deepEqual([...out.keys()], ['manifest.yaml', 'nguon/a.pdf'])
  assert.ok(out.get('nguon/a.pdf').equals(Buffer.alloc(1000, 1)))
})
test('packing the same files twice gives the same bytes', () => {
  assert.ok(packTar(files()).equals(packTar(files())))
})
test('the gzip header is fixed and the archive is still plain gzip', () => {
  const gz = packTar(files())
  assert.equal(gz.subarray(0, 10).toString('hex'), '1f8b0800000000000203')
  assert.equal(gunzipSync(gz).length, 512 + 512 + 512 + 1024 + 1024)
})
test('isCanonical accepts what packTar wrote and nothing else', () => {
  const gz = packTar(files())
  const limits = { maxBytes: 1e6 }
  assert.equal(isCanonical(gz, files(), limits), true)
  assert.equal(isCanonical(gz, files().reverse(), limits), false)
  assert.equal(isCanonical(Buffer.concat([gz, Buffer.alloc(1)]), files(), limits), false)
})
test('only the first gzip member is read', () => {
  const gz = packTar(files())
  assert.deepEqual([...read(Buffer.concat([gz, Buffer.from('x')])).keys()], ['manifest.yaml', 'nguon/a.pdf'])
})
test('reads a hand-built regular entry', () => {
  assert.equal(read(rawTar({ name: 'a', data: Buffer.from('hi') })).get('a').toString(), 'hi')
})
test('accepts an empty archive', () => {
  assert.equal(read(packTar([])).size, 0)
})
for (const name of ['../x', '/etc/passwd', 'a/../b', 'a\\b', 'A', 'a//b', 'a/', '.hidden', '']) {
  test(`rejects the entry name "${name}"`, () => { assert.throws(() => read(rawTar({ name })), { status: 400 }) })
}
test('rejects packing an invalid name', () => {
  assert.throws(() => packTar([['../x', Buffer.alloc(1)]]), { status: 400 })
})
for (const type of ['1', '2', '3', '4', '5', '6', 'x', 'g']) {
  test(`rejects typeflag ${type}`, () => { assert.throws(() => read(rawTar({ name: 'a', type })), { status: 400 }) })
}
test('accepts a NUL typeflag as a regular file', () => {
  assert.ok(read(rawTar({ name: 'a', type: '\0' })).has('a'))
})
test('rejects a duplicate name', () => { assert.throws(() => read(packTar([['a', Buffer.alloc(1)], ['a', Buffer.alloc(1)]])), { status: 400 }) })
test('rejects a bad header checksum', () => { assert.throws(() => read(rawTar({ name: 'a', badChecksum: true })), { status: 400 }) })
test('rejects an entry whose size runs past the archive', () => {
  assert.throws(() => read(rawTar({ name: 'a', size: '77777777777' })), { status: 400 })
})
test('rejects a size that is not octal', () => {
  assert.throws(() => read(rawTar({ name: 'a', size: '1x' })), { status: 400 })
})
test('rejects an archive without the end blocks', () => {
  assert.throws(() => read(rawTar({ name: 'a', end: false })), { status: 400 })
})
test('rejects a compression bomb', () => { assert.throws(() => read(packTar([['a', Buffer.alloc(2e6)]])), { status: 400 }) })
test('rejects bytes that are not gzip', () => { assert.throws(() => read(Buffer.from('nope')), { status: 400 }) })
