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
import { clockLabel } from './clock.js'

test('a clock reads in whole hours, and in minutes under one hour', () => {
  assert.deepEqual(clockLabel({ remainingHours: 5, clock: 'ok' }), { text: 'Còn 5 giờ', tone: 'ok' })
  assert.deepEqual(clockLabel({ remainingHours: 4.9999, clock: 'ok' }), { text: 'Còn 5 giờ', tone: 'ok' })
  assert.deepEqual(clockLabel({ remainingHours: 1.5, clock: 'ok' }), { text: 'Còn 1 giờ', tone: 'ok' })
  assert.deepEqual(clockLabel({ remainingHours: 0.5, clock: 'sap-het' }), { text: 'Còn 30 phút', tone: 'warn' })
  assert.deepEqual(clockLabel({ remainingHours: 0, clock: 'sap-het' }), { text: 'Còn 0 phút', tone: 'warn' })
})

test('an overdue clock says by how much, never by zero minutes', () => {
  assert.deepEqual(clockLabel({ remainingHours: -1, clock: 'qua-han' }), { text: 'Quá hạn 1 giờ', tone: 'danger' })
  assert.deepEqual(clockLabel({ remainingHours: -0.5, clock: 'qua-han' }), { text: 'Quá hạn 30 phút', tone: 'danger' })
  assert.deepEqual(clockLabel({ remainingHours: -0.001, clock: 'qua-han' }), { text: 'Quá hạn 1 phút', tone: 'danger' })
})

test('a task without a clock has no label', () => {
  assert.equal(clockLabel({ remainingHours: null, clock: null }), null)
})
