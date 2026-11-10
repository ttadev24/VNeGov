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
import { isDeepStrictEqual } from 'node:util'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { THU_TUC_KEYS } from './layers.js'
import { readSnapshots } from './snapshots.js'
import { readData, articleId } from './seed.js'

const SERVICES = new URL('../data/services/', import.meta.url).pathname
const NATIONAL_ONLY = new URL('../data/national/services/', import.meta.url).pathname
const CODES = ['1.000894', '1.004873', '2.000635', '2.000815']
const ALLOWED = new Set(['@type', 'identifier', 'name', ...THU_TUC_KEYS])

const tmpDir = (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'snapshots-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}
const valid = (code) => ({ '@type': 'GovernmentService', identifier: code, name: 'Thủ tục thử', legislation: ['nd-23-2015/dieu-5'] })

test('readSnapshots returns the four bundled codes, marked as unreviewed and unlocked', () => {
  const snapshots = readSnapshots()
  assert.deepEqual([...snapshots.keys()].sort(), CODES)
  for (const s of snapshots.values()) {
    assert.equal(s.source, 'snapshot')
    assert.equal(s.locked, false)
    assert.equal(s.reviewed, false)
  }
})

test('every snapshot key equals the national key in the source file and nothing else is kept', () => {
  for (const [code, snap] of readSnapshots()) {
    const sourceFile = `${SERVICES}${code}.jsonld`
    if (!existsSync(sourceFile)) continue
    const source = JSON.parse(readFileSync(sourceFile, 'utf8'))
    for (const key of Object.keys(snap)) {
      if (['source', 'locked', 'reviewed'].includes(key)) continue
      assert.ok(ALLOWED.has(key), `${code}: unexpected key ${key}`)
    }
    for (const key of ['@type', 'identifier', 'name', ...THU_TUC_KEYS]) {
      assert.ok(isDeepStrictEqual(snap[key], source[key]), `${code}: ${key} differs from app/data/services/${code}.jsonld`)
    }
  }
})

test('the national-only procedure snapshot equals its national source file, key for key', () => {
  const snap = readSnapshots().get('2.000635')
  assert.ok(snap, 'no snapshot for 2.000635')
  const source = JSON.parse(readFileSync(`${NATIONAL_ONLY}2.000635.jsonld`, 'utf8'))
  assert.ok(!existsSync(`${SERVICES}2.000635.jsonld`), 'a national-only procedure must not be in services/, seed would publish it')
  for (const key of ['@type', 'identifier', 'name', ...THU_TUC_KEYS]) {
    assert.ok(isDeepStrictEqual(snap[key], source[key]), `2.000635: ${key} differs from app/data/national/services/2.000635.jsonld`)
  }
  for (const key of Object.keys(snap)) {
    if (!['source', 'locked', 'reviewed'].includes(key)) assert.ok(ALLOWED.has(key), `2.000635: unexpected key ${key}`)
  }
})

test('every legal basis in a snapshot is in the law store and not replaced', () => {
  const articles = new Map(readData().laws.flatMap((l) => l.articles.map((a) => [articleId(l.slug, a), a])))
  for (const [code, snap] of readSnapshots()) {
    assert.ok(snap.legislation.length > 0, `${code}: no legal basis`)
    for (const ref of snap.legislation) {
      assert.ok(articles.has(ref), `${code}: ${ref} is not in app/data/laws`)
      assert.ok(!articles.get(ref).replacedBy, `${code}: ${ref} is replaced`)
    }
  }
})

test('a missing directory gives an empty map and one warning', (t) => {
  const warned = []
  const dir = join(tmpDir(t), 'none')
  assert.equal(readSnapshots(dir, { warn: (...args) => warned.push(args) }).size, 0)
  assert.deepEqual(warned, [[{ dir }, 'no snapshot directory, the code lookup has no snapshot values']])
})

test('a file whose identifier differs from its name is refused, naming the file', (t) => {
  const dir = tmpDir(t)
  writeFileSync(join(dir, '1.000001.jsonld'), JSON.stringify(valid('1.000002')))
  assert.throws(() => readSnapshots(dir), /1\.000001\.jsonld/)
})

test('a legislation that is a string is refused, naming the file', (t) => {
  const dir = tmpDir(t)
  writeFileSync(join(dir, '1.000001.jsonld'), JSON.stringify({ ...valid('1.000001'), legislation: 'nd-23-2015/dieu-5' }))
  assert.throws(() => readSnapshots(dir), /1\.000001\.jsonld.*legislation/)
})

test('a file that is not JSON is refused, naming the file', (t) => {
  const dir = tmpDir(t)
  writeFileSync(join(dir, '1.000001.jsonld'), '{ not json')
  assert.throws(() => readSnapshots(dir), /1\.000001\.jsonld/)
})

test('a valid file in a temporary directory is read', (t) => {
  const dir = tmpDir(t)
  writeFileSync(join(dir, '1.000001.jsonld'), JSON.stringify(valid('1.000001')))
  writeFileSync(join(dir, 'notes.txt'), 'ignored')
  const snapshots = readSnapshots(dir)
  assert.deepEqual([...snapshots.keys()], ['1.000001'])
  assert.equal(snapshots.get('1.000001').name, 'Thủ tục thử')
})
