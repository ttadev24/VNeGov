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
import { checkItems, checksPassed } from './draftChecks.js'

test('a draft that has not been checked has no chips and cannot pass', () => {
  assert.deepEqual(checkItems(null), [])
  assert.equal(checksPassed(null), false)
})

test('all three passing is the only way to pass', () => {
  assert.equal(checksPassed({ citations: true, numbers: true, inForce: true }), true)
  assert.equal(checksPassed({ citations: true, numbers: false, inForce: true }), false)
  assert.equal(checksPassed({ citations: true, numbers: true }), false)
})

test('a failing check names the problem, not just the colour', () => {
  const items = checkItems({ citations: true, numbers: false, inForce: true })
  assert.deepEqual(items.map((i) => i.ok), [true, false, true])
  assert.equal(items[1].text, 'Có con số không nằm trong nguồn đã trích')
})
