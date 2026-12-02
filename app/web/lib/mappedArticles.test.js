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
import { mappedArticles, parseArticles, readArticles, revisionPath, waitNote } from './mappedArticles.js'

test('only well-formed articles are read from "dieu", once each', () => {
  assert.deepEqual(parseArticles('luat-ho-tich-2026/dieu-3,luat-ho-tich-2026/dieu-10,luat-ho-tich-2026/dieu-3'), ['luat-ho-tich-2026/dieu-3', 'luat-ho-tich-2026/dieu-10'])
  const forged = ['', 'dieu-3', 'a/dieu-', 'a/dieu-12345', 'A/dieu-1', 'a/phu-luc', '../a/dieu-1', 'a/dieu-1?x=1', 'a/dieu-1#p1', 'article:a/dieu-1', `${'a'.repeat(81)}/dieu-1`, ' a/dieu-1']
  assert.deepEqual(parseArticles(forged.join(',')), [])
  assert.deepEqual(parseArticles(`${forged.join(',')},a/dieu-1`), ['a/dieu-1'])
  assert.deepEqual(parseArticles(null), [])
  assert.deepEqual(parseArticles(undefined), [])
})

test('at most ten articles are read, the bad parts not counted', () => {
  const many = Array.from({ length: 12 }, (_, i) => `a/dieu-${i + 1}`)
  assert.deepEqual(parseArticles(`x,${many.join(',')}`), many.slice(0, 10))
})

test('the articles of an entry are what its ended articles became', () => {
  const graph = {
    links: [['KT-0001', 'cu/dieu-18'], ['KT-0001', 'cu/dieu-17'], ['KT-0002', 'cu/dieu-5']],
    crosswalk: [
      { from: 'cu/dieu-17', to: ['moi/dieu-3'] },
      { from: 'cu/dieu-18', to: ['moi/dieu-3', 'moi/dieu-10'] },
      { from: 'cu/dieu-5', to: ['moi/dieu-1'] },
    ],
  }
  assert.deepEqual(mappedArticles(graph, 'KT-0001'), ['moi/dieu-3', 'moi/dieu-10'])
  assert.deepEqual(mappedArticles(graph, 'KT-0009'), [])
  assert.deepEqual(mappedArticles(null, 'KT-0001'), [])
})

test('the draft address names the articles only when there are some', () => {
  assert.equal(revisionPath('d1'), '/so/tri-thuc?soan=d1')
  assert.equal(revisionPath('d1', ['a/dieu-1', 'b/dieu-2']), '/so/tri-thuc?soan=d1&dieu=a/dieu-1,b/dieu-2')
})

test('an article the store does not hold is left out, any other failure is told', async () => {
  const asked = []
  const answer = (status, body) => ({ status, ok: status === 200, json: async () => body })
  const store = async (path, options) => {
    asked.push([path, options.headers.Accept])
    return path.endsWith('/dieu-1') ? answer(200, { validFrom: '2027-03-01' }) : answer(404)
  }
  assert.deepEqual(await readArticles(['a/dieu-1', 'a/dieu-999'], store), [{ id: 'a/dieu-1', from: '2027-03-01' }])
  assert.deepEqual(asked[0], ['/id/law/a/dieu-1', 'application/ld+json'])
  await assert.rejects(readArticles(['a/dieu-1'], async () => answer(429)), /429/)
})

test('an article waits until the first day of its law, which is itself a day it applies', () => {
  assert.equal(waitNote('2027-03-01', '2027-02-28'), 'Chưa trình được trước 01/03/2027')
  assert.equal(waitNote('2027-03-01', '2027-03-01'), '')
  assert.equal(waitNote(null, '2026-12-01'), '')
})
