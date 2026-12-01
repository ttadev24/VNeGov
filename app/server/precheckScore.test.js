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
import { readFileSync } from 'node:fs'
import { caseRows, scoreCase, summarize } from '../eval/precheckScore.js'
import { parseDate } from './paperChecks.js'
import { OTHER, precheckFields, questionsOf } from './precheck.js'

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'))

test('a right value is "dung", another value "sai", nothing "bo-trong"', () => {
  assert.equal(scoreCase('guess', 'ly-hon', 'ly-hon'), 'dung')
  assert.equal(scoreCase('guess', 'ly-hon', 'chua'), 'sai')
  assert.equal(scoreCase('guess', 'ly-hon', null), 'bo-trong')
  assert.equal(scoreCase('fill', '05/03/1990', undefined), 'bo-trong')
  // A text is the same text whatever its case, spacing or Unicode form.
  assert.equal(scoreCase('fill', 'Nguyễn Văn An', ' nguyễn  văn AN '.normalize('NFD')), 'dung')
  assert.equal(scoreCase('fill', 'mua nhà', 'để mua nhà'), 'sai')
})

test('a list of names is judged as a set', () => {
  assert.equal(scoreCase('names', ['Park Min Ho', 'Lan'], ['lan', 'park  min ho', 'Lan']), 'dung')
  assert.equal(scoreCase('names', [], []), 'dung')
  assert.equal(scoreCase('names', [], undefined), 'dung')
  assert.equal(scoreCase('names', ['Lan'], ['Lan', 'Hòa Bình']), 'sai')
  assert.equal(scoreCase('names', [], ['Hòa Bình']), 'sai')
  assert.equal(scoreCase('names', ['Lan'], []), 'bo-trong')
  assert.equal(scoreCase('names', ['Lan'], undefined), 'bo-trong')
  assert.deepEqual(caseRows('names', { id: 'n1', expect: { names: [] } }, { got: {}, down: true }), [])
})

test('a guess where none was expected is "sai"', () => {
  assert.equal(scoreCase('guess', null, 'chua'), 'sai')
  assert.equal(scoreCase('guess', null, null), 'dung')
})

test('the rows of a case judge every expected key', () => {
  const c = { id: 'x1', expect: { a: 'co', b: null, c: 'khong' } }
  assert.deepEqual(caseRows('guess', c, { got: { a: 'co', b: 'co' }, down: false }), [
    { kind: 'guess', id: 'x1', key: 'a', expected: 'co', got: 'co', score: 'dung' },
    { kind: 'guess', id: 'x1', key: 'b', expected: null, got: 'co', score: 'sai' },
    { kind: 'guess', id: 'x1', key: 'c', expected: 'khong', got: null, score: 'bo-trong' },
  ])
})

test('a model that gave nothing usable gets no credit for guessing nothing', () => {
  const c = { id: 'x2', expect: { a: 'co', b: null } }
  assert.deepEqual(caseRows('guess', c, { got: {}, down: true }), [{ kind: 'guess', id: 'x2', key: 'a', expected: 'co', got: null, score: 'bo-trong' }])
})

test('the summary counts per kind and gives a percentage', () => {
  const rows = [['guess', 'dung'], ['guess', 'sai'], ['guess', 'bo-trong'], ['fill', 'dung'], ['fill', 'dung'], ['fill', 'sai']]
    .map(([kind, score]) => ({ kind, score }))
  assert.deepEqual(summarize(rows), {
    guess: { n: 3, dung: 1, sai: 1, boTrong: 1, pct: 33.3 },
    fill: { n: 3, dung: 2, sai: 1, boTrong: 0, pct: 66.7 },
  })
  assert.deepEqual(summarize([]), {})
})

const cases = () => read('../eval/precheck-cases.json')

test('every case file entry has an id, what was said and a source', () => {
  const { guess, fill, names } = cases()
  assert.ok(guess.length >= 20, `guess: ${guess.length}`)
  assert.ok(fill.length >= 20, `fill: ${fill.length}`)
  assert.ok(Array.isArray(names))
  const all = [...guess, ...fill, ...names]
  assert.equal(new Set(all.map((c) => c.id)).size, all.length)
  for (const c of all) {
    assert.ok(c.id && c.source, c.id)
    // The limits the route puts on what a citizen said.
    assert.ok(Array.isArray(c.said) && c.said.length >= 1 && c.said.length <= 20, c.id)
    assert.ok(c.said.every((s) => typeof s === 'string' && s.trim() && s.length <= 500), c.id)
  }
})

test('every expected name stands word for word in what the case says', () => {
  const { names } = cases()
  assert.ok(names.length >= 20, `names: ${names.length}`)
  assert.ok(names.some((c) => c.expect.names.length === 0))
  assert.ok(names.some((c) => c.expect.names.length > 1))
  for (const c of names) {
    assert.equal(c.said.length, 1, c.id)
    assert.deepEqual(Object.keys(c.expect), ['names'], c.id)
    for (const n of c.expect.names) assert.ok(c.said[0].includes(n), `${c.id}: ${n}`)
  }
})

test('every expected guess is an answer the approved questions allow', () => {
  const questions = questionsOf(read('../data/rules/1.004873.json'))
  const { guess } = cases()
  for (const c of guess) {
    assert.deepEqual(Object.keys(c.expect).sort(), questions.map((q) => q.id).sort(), c.id)
    for (const q of questions) {
      const want = c.expect[q.id]
      assert.ok(want === null || want === OTHER || q.options.some((o) => o.value === want), `${c.id} ${q.id}: ${want}`)
    }
  }
  assert.ok(guess.some((c) => Object.values(c.expect).includes(OTHER)))
  assert.ok(guess.some((c) => Object.values(c.expect).every((v) => v === null)))
})

test('every expected cell is a value the form accepts, and a text is words the case says', () => {
  const fields = precheckFields(read('../data/services/1.004873.jsonld'))
  const folded = (s) => s.normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase()
  const { fill } = cases()
  for (const c of fill) {
    assert.deepEqual(Object.keys(c.expect).sort(), fields.map((f) => f.id).sort(), c.id)
    for (const f of fields) {
      const want = c.expect[f.id]
      if (want === null) continue
      const label = `${c.id} ${f.id}: ${want}`
      if (f.type === 'date') assert.equal(parseDate(want), want, label)
      else if (f.type === 'choice') assert.ok(f.options.includes(want), label)
      else assert.ok(c.said.some((s) => folded(s).includes(folded(want))), label)
    }
  }
  assert.ok(fill.some((c) => Object.values(c.expect).every((v) => v === null)))
})
