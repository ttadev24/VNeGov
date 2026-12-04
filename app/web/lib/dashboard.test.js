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
import { change, lastTwoDays, pointChange } from './dashboard.js'

test('a count says how it moved against the window before, in percent with one decimal', () => {
  assert.deepEqual(change(8432, 7476), { text: '+12,8%', dir: 'up' })
  assert.deepEqual(change(128, 168), { text: '−23,8%', dir: 'down' })
  assert.deepEqual(change(50, 50), { text: '0%', dir: 'flat' })
  assert.equal(change(12, 0), null, 'nothing before: no percent of nothing')
  assert.equal(change(12, undefined), null, 'a server without the window before shows no change')
  assert.equal(change(undefined, 4), null)
})

test('a rate says how many points it moved', () => {
  assert.deepEqual(pointChange(0.975, 0.954), { text: '+2,1 điểm %', dir: 'up' })
  assert.deepEqual(pointChange(0.5, 0.75), { text: '−25 điểm %', dir: 'down' })
  assert.deepEqual(pointChange(0.5, 0.5), { text: '0 điểm %', dir: 'flat' })
  assert.equal(pointChange(null, 0.5), null)
  assert.equal(pointChange(0.5, null), null)
})

test('the daily card reads today and yesterday from the last two days of the window', () => {
  const days = [{ day: '2026-12-01', asked: 4 }, { day: '2026-12-02', asked: 10 }, { day: '2026-12-03', asked: 12 }]
  assert.deepEqual(lastTwoDays(days, 'asked'), { today: 12, yesterday: 10, change: { text: '+20%', dir: 'up' } })
  assert.deepEqual(lastTwoDays([{ day: '2026-12-03', asked: 3 }], 'asked'), { today: 3, yesterday: null, change: null })
  assert.deepEqual(lastTwoDays([], 'asked'), { today: 0, yesterday: null, change: null })
})
