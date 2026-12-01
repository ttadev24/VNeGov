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
import { addDays, todayVN, inForce, lawInForce, lawStatus } from './lawTime.js'

test('todayVN gives the calendar day in Vietnam, which starts at 17:00 UTC', () => {
  assert.equal(todayVN(new Date('2027-02-28T17:00:00Z')), '2027-03-01')
  assert.equal(todayVN(new Date('2027-02-28T16:59:59Z')), '2027-02-28')
})

test('inForce holds from the effective day itself, and a law with no date is always in force', () => {
  assert.equal(inForce('2027-03-01', '2027-03-01'), true)
  assert.equal(inForce('2027-03-01', '2027-02-28'), false)
  assert.equal(inForce(null, '2020-01-01'), true)
  assert.equal(inForce(undefined, '2020-01-01'), true)
})

test('lawInForce holds from the first day to the last day, both included', () => {
  assert.equal(lawInForce({ effective_from: '2027-03-01' }, '2027-02-28'), false)
  assert.equal(lawInForce({ effective_from: '2027-03-01' }, '2027-03-01'), true)
  const old = { effective_from: '2014-01-01', effective_to: '2027-02-28' }
  assert.equal(lawInForce(old, '2027-02-28'), true)
  assert.equal(lawInForce(old, '2027-03-01'), false)
  assert.equal(lawInForce(old, '2013-12-31'), false)
})

test('lawInForce treats a missing end or start, or a missing column, as open', () => {
  assert.equal(lawInForce({}, '2020-01-01'), true)
  assert.equal(lawInForce({ effective_from: null, effective_to: null }, '2020-01-01'), true)
  assert.equal(lawInForce({ effective_from: '2015-01-01' }, '2999-01-01'), true)
  assert.equal(lawInForce({ effective_to: '2027-02-28' }, '2027-03-01'), false)
})

test('lawStatus tells a law not yet in force, one that ended and one in force', () => {
  const law = { effective_from: '2015-01-01', effective_to: '2027-02-28' }
  assert.equal(lawStatus({ effective_from: '2027-03-01' }, '2027-02-28'), 'pending')
  assert.equal(lawStatus(law, '2027-03-01'), 'expired')
  assert.equal(lawStatus(law, '2027-02-28'), 'ok')
  assert.equal(lawStatus({}, '2027-02-28'), 'ok')
  assert.equal(lawStatus({ effective_from: '2028-01-01', effective_to: '2027-02-28' }, '2027-06-01'), 'expired', 'an inverted interval reads as expired, never pending')
})

test('addDays counts calendar days across months, years and a leap day', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01')
  assert.equal(addDays('2028-02-28', 1), '2028-02-29')
  assert.equal(addDays('2027-03-01', -1), '2027-02-28')
  assert.equal(addDays('2026-12-01', 120), '2027-03-31')
})
