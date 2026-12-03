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
import { axisDays, niceMax, shares } from './chartScale.js'

test('the axis top is a round number at least the highest value', () => {
  assert.equal(niceMax(0), 4)
  assert.equal(niceMax(3), 4)
  assert.equal(niceMax(9), 12)
  assert.equal(niceMax(37), 40)
  assert.equal(niceMax(312), 400)
  assert.equal(niceMax(449), 500)
  assert.equal(niceMax(812), 1000)
  assert.equal(niceMax(1001), 2000)
  for (const v of [5, 17, 99, 250, 449, 7777, 123456]) {
    const top = niceMax(v)
    assert.ok(top >= v, String(v))
    assert.ok(Number.isInteger(top / 4), `${v}: every tick a whole number`)
  }
})

test('the axis names every day of a week and eight days of a month, the ends always', () => {
  assert.deepEqual(axisDays(7), [0, 1, 2, 3, 4, 5, 6])
  const month = axisDays(30)
  assert.ok(month.length <= 8, `${month}`)
  assert.equal(month[0], 0)
  assert.equal(month.at(-1), 29)
  assert.deepEqual(axisDays(1), [0])
  // The labelled days are evenly spaced, so the reader counts days along the axis; the last day, today, always has its label.
  assert.deepEqual(axisDays(7, 6), [0, 2, 4, 6])
  assert.deepEqual(axisDays(7, 3), [0, 3, 6])
  assert.deepEqual(axisDays(30, 8), [0, 5, 10, 15, 20, 25, 29])
  assert.deepEqual(axisDays(8, 4), [0, 3, 7], 'a label too near the last one gives way to it')
})

test('shares are whole percents that add up to 100', () => {
  assert.deepEqual(shares([0, 0]), [0, 0])
  assert.deepEqual(shares([1, 1, 1]), [34, 33, 33])
  assert.deepEqual(shares([30, 0, 2, 0]), [94, 0, 6, 0])
  assert.equal(shares([7, 13, 5, 2]).reduce((a, b) => a + b, 0), 100)
})
