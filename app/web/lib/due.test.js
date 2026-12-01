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
import { dueLabel } from './due.js'

const NOW = new Date('2026-11-13T08:00:00Z')
const at = (hours) => new Date(NOW.getTime() + hours * 3_600_000).toISOString()

test('6 hours left is warn', () => {
  assert.deepEqual(dueLabel(at(6), NOW), { text: 'Còn 6 giờ', tone: 'warn' })
})

test('1 hour late is late', () => {
  assert.deepEqual(dueLabel(at(-1), NOW), { text: 'Quá hạn 1 giờ', tone: 'late' })
})

test('2 days is ok', () => {
  assert.deepEqual(dueLabel(at(48), NOW), { text: 'Còn 2 ngày', tone: 'ok' })
})

test('a part of an hour counts as one hour on either side', () => {
  assert.equal(dueLabel(at(0.2), NOW).text, 'Còn 1 giờ')
  assert.equal(dueLabel(at(-0.2), NOW).text, 'Quá hạn 1 giờ')
})

test('a question more than a day late counts days', () => {
  assert.deepEqual(dueLabel(at(-50), NOW), { text: 'Quá hạn 2 ngày', tone: 'late' })
})

test('a missing or broken deadline says so and does not warn', () => {
  assert.deepEqual(dueLabel(undefined, NOW), { text: 'Chưa có hạn', tone: 'ok' })
  assert.deepEqual(dueLabel('không phải ngày', NOW), { text: 'Chưa có hạn', tone: 'ok' })
})
