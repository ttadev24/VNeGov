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
import { AGENT_FILES_PER_USER, AGENT_FILE_TTL_MINUTES, createRunFiles } from './files.js'

const FILE = { name: 'to-khai.docx', label: 'to-khai', body: Buffer.from('PK'), docKind: 'docx' }

function setup(options) {
  const clock = { ms: Date.parse('2026-11-25T00:00:00Z') }
  return { clock, files: createRunFiles({ now: () => clock.ms, ...options }) }
}

test('a file is read back by its owner only, in the shape the tools take', () => {
  const { files } = setup()
  const id = files.put({ ...FILE, user: 'cv1' })
  assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  assert.notEqual(files.put({ ...FILE, user: 'cv1' }), id)
  assert.deepEqual(files.get(id, 'cv1'), FILE)
  assert.equal(files.get(id, 'cv2'), null)
  assert.equal(files.get(id), null)
  assert.equal(files.get('unknown', 'cv1'), null)
  files.get(id, 'cv1').name = 'changed'
  assert.equal(files.get(id, 'cv1').name, FILE.name)
})

test('a file without an owner is refused', () => {
  const { files } = setup()
  for (const user of [undefined, '', { username: 'cv1' }]) assert.throws(() => files.put({ ...FILE, user }), TypeError)
})

test('a file is gone ttlMinutes after it was put, however often it was read', () => {
  const { files, clock } = setup({ ttlMinutes: 10 })
  const id = files.put({ ...FILE, user: 'cv1' })
  clock.ms += 10 * 60_000 - 1
  assert.deepEqual(files.get(id, 'cv1'), FILE)
  clock.ms += 1
  assert.equal(files.get(id, 'cv1'), null)
})

test('sweep and put drop the expired files and keep the rest', () => {
  const { files, clock } = setup({ ttlMinutes: 10 })
  const old = files.put({ ...FILE, user: 'cv1' })
  clock.ms += 5 * 60_000
  const young = files.put({ ...FILE, user: 'cv1' })
  clock.ms += 5 * 60_000
  files.sweep()
  // Turning the clock back shows what is still held.
  clock.ms -= 5 * 60_000
  assert.equal(files.get(old, 'cv1'), null)
  assert.deepEqual(files.get(young, 'cv1'), FILE)
  clock.ms += 60 * 60_000
  files.put({ ...FILE, user: 'cv1' })
  clock.ms -= 60 * 60_000
  assert.equal(files.get(young, 'cv1'), null)
})

test('an officer holds at most 10 files: a new one lets go of their oldest, and nobody else\'s', () => {
  assert.equal(AGENT_FILES_PER_USER, 10)
  const { files } = setup()
  const theirs = files.put({ ...FILE, user: 'cv2' })
  const mine = Array.from({ length: 12 }, () => files.put({ ...FILE, user: 'cv1' }))
  assert.deepEqual(mine.map((id) => files.get(id, 'cv1') !== null), [false, false, ...Array(10).fill(true)])
  assert.deepEqual(files.get(theirs, 'cv2'), FILE)
})

test('expired files of an officer do not count towards the files held', () => {
  const { files, clock } = setup({ ttlMinutes: 10 })
  for (let i = 0; i < 5; i++) files.put({ ...FILE, user: 'cv1' })
  clock.ms += 10 * 60_000
  const fresh = Array.from({ length: 10 }, () => files.put({ ...FILE, user: 'cv1' }))
  assert.ok(fresh.every((id) => files.get(id, 'cv1')))
})

test('the default time a file is held is 120 minutes, and a Date clock works too', () => {
  assert.equal(AGENT_FILE_TTL_MINUTES, Number(process.env.AGENT_FILE_TTL_MINUTES) || 120)
  let ms = 0
  const files = createRunFiles({ now: () => new Date(ms) })
  const id = files.put({ ...FILE, user: 'cv1' })
  ms = AGENT_FILE_TTL_MINUTES * 60_000
  assert.equal(files.get(id, 'cv1'), null)
})
