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
import { isCalendarDate, refuse, HttpError } from './forms.js'

test('isCalendarDate accepts a real day and rejects a rolled-over or malformed one', () => {
  assert.equal(isCalendarDate('2026-02-28'), true)
  assert.equal(isCalendarDate('2026-02-30'), false)
  assert.equal(isCalendarDate('28/02/2026'), false)
})

test('refuse is a 400 that carries every reason', () => {
  const err = refuse(['a', 'b'])
  assert.ok(err instanceof HttpError)
  assert.equal(err.status, 400)
  assert.equal(err.message, 'a; b')
  assert.deepEqual(err.errors, ['a', 'b'])
})
