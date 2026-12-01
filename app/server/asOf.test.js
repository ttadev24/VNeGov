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
import { parseAsOf } from './asOf.js'
import { HttpError } from './forms.js'

const MESSAGE = 'Ngày xem không hợp lệ: cần dạng năm-tháng-ngày từ 2020 đến 2040'
// 03:00 on 11/11 in Vietnam, still 10/11 in UTC: the day is Vietnam's.
const NOW = new Date('2026-11-10T20:00:00Z')

test('parseAsOf gives the Vietnam day of now when the value is absent, null or empty', () => {
  for (const empty of [undefined, null, '']) assert.equal(parseAsOf(empty, NOW), '2026-11-11')
})

test('parseAsOf keeps a real day inside 2020-01-01..2040-12-31', () => {
  for (const day of ['2027-03-01', '2020-01-01', '2040-12-31', '2028-02-29']) assert.equal(parseAsOf(day, NOW), day)
})

test('parseAsOf refuses everything else with a 400, and never falls back to today', () => {
  const bad = ['2027-02-30', '2027-02-29', '2019-12-31', '2041-01-01', '2027-3-1', 20270301, ['2027-03-01'], '2027-03-01T00:00', ' 2027-03-01', '2027-03-01\n', 'abc', {}, true, 0]
  for (const value of bad) {
    assert.throws(() => parseAsOf(value, NOW), (err) => err instanceof HttpError && err.status === 400 && err.message === MESSAGE, JSON.stringify(value))
  }
})
