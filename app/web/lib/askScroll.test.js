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
import { isFarBelow, pinTopDelta, readingIndex, tailSpace } from './askScroll.js'

test('a sent question goes to the top of the box, also when it is taller than the box', () => {
  const view = { top: 120, bottom: 720 }
  assert.equal(pinTopDelta({ top: 600, bottom: 660 }, view), 464)
  assert.equal(pinTopDelta({ top: 500, bottom: 1600 }, view), 364)
  assert.equal(pinTopDelta({ top: 136, bottom: 200 }, view), 0)
  assert.equal(pinTopDelta({ top: 40, bottom: 90 }, view), -96)
})
test('the jump button shows only when the newest turn is more than a box away', () => {
  const view = { top: 0, bottom: 600 }
  assert.equal(isFarBelow({ top: 1100 }, view), false)
  assert.equal(isFarBelow({ top: 1201 }, view), true)
})
test('the tail keeps room for the newest question to reach the top', () => {
  assert.equal(tailSpace(600, 200), 376)
  assert.equal(tailSpace(600, 900), 0)
})
test('the question being read is the last one past the middle', () => {
  const view = { top: 100, bottom: 700 }
  assert.equal(readingIndex([50, 300, 401, 800], view), 1)
  assert.equal(readingIndex([500], view), -1)
})
