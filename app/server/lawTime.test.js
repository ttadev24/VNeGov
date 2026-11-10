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
import { todayVN, inForce } from './lawTime.js'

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
