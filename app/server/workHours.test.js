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
import { loadWorkCalendar, addWorkingHours, workingHoursBetween, remainingWorkingHours } from './workHours.js'

const cal = loadWorkCalendar({})
// 2026-11-06 is a Friday, 2026-11-07 a Saturday, 2026-11-09 a Monday.
const at = (s) => new Date(`2026-11-${s}:00+07:00`)
const iso = (d) => d.toISOString()

test('default calendar: Mon-Fri, two spans, 7.5 hours a day', () => {
  assert.deepEqual([...cal.days], [1, 2, 3, 4, 5])
  assert.deepEqual(cal.spans, [{ from: 450, to: 690 }, { from: 810, to: 1020 }])
  assert.equal(cal.tz, 'Asia/Ho_Chi_Minh')
  assert.equal(cal.dayHours, 7.5)
})

test('loadWorkCalendar reads custom settings and treats empty values as unset', () => {
  const c = loadWorkCalendar({ WORK_HOURS: '08:00-12:00', WORK_DAYS: '1-3,6', WORK_TZ: 'UTC' })
  assert.deepEqual([...c.days], [1, 2, 3, 6])
  assert.deepEqual(c.spans, [{ from: 480, to: 720 }])
  assert.equal(c.tz, 'UTC')
  assert.equal(c.dayHours, 4)
  assert.equal(loadWorkCalendar({ WORK_HOURS: '', WORK_DAYS: '', WORK_TZ: '' }).dayHours, 7.5)
})

test('loadWorkCalendar rejects bad settings with a Vietnamese message naming the variable', () => {
  for (const env of [
    { WORK_HOURS: '13:30-11:30' }, { WORK_HOURS: '07:30-11:30,11:00-17:00' }, { WORK_HOURS: '7h-11h' },
    { WORK_HOURS: '07:30-25:00' }, { WORK_DAYS: '8' }, { WORK_DAYS: '5-1' }, { WORK_DAYS: 'mon' },
    { WORK_TZ: 'Mars/Olympus' },
  ]) assert.throws(() => loadWorkCalendar(env), /WORK_(HOURS|DAYS|TZ).*(không hợp lệ|phải|chồng)/, JSON.stringify(env))
})

test('addWorkingHours rolls the rest of Friday into Monday', () => {
  assert.equal(iso(addWorkingHours(at('06T16:30'), 1, cal)), iso(at('09T08:00')))
})

test('addWorkingHours skips lunch, evenings, and weekends', () => {
  assert.equal(iso(addWorkingHours(at('06T11:30'), 1, cal)), iso(at('06T14:30')))
  assert.equal(iso(addWorkingHours(at('07T06:00'), 1, cal)), iso(at('09T08:30')))
  assert.equal(iso(addWorkingHours(at('06T11:00'), 1, cal)), iso(at('06T14:00')))
})

test('addWorkingHours: 7.5 hours is one working day', () => {
  assert.equal(iso(addWorkingHours(at('09T08:00'), 7.5, cal)), iso(at('10T08:00')))
  assert.equal(iso(addWorkingHours(at('06T08:00'), 7.5, cal)), iso(at('09T08:00')))
})

test('addWorkingHours: zero hours returns the start, even off hours', () => {
  const x = at('07T06:00')
  assert.equal(addWorkingHours(x, 0, cal).getTime(), x.getTime())
})

test('addWorkingHours around the end of Friday', () => {
  assert.equal(iso(addWorkingHours(at('06T16:59'), 0.5, cal)), iso(at('09T07:59')))
  assert.equal(iso(addWorkingHours(at('06T17:00'), 0.5, cal)), iso(at('09T08:00')))
  assert.equal(iso(addWorkingHours(at('06T16:30'), 0.5, cal)), iso(at('06T17:00')))
})

test('addWorkingHours rejects a negative or non-numeric duration', () => {
  assert.throws(() => addWorkingHours(at('09T08:00'), -1, cal), /giờ/)
  assert.throws(() => addWorkingHours(at('09T08:00'), NaN, cal), /giờ/)
})

test('workingHoursBetween counts only working time', () => {
  assert.equal(workingHoursBetween(at('06T16:00'), at('09T08:30'), cal), 2)
  assert.equal(workingHoursBetween(at('09T08:00'), at('10T08:00'), cal), 7.5)
  assert.equal(workingHoursBetween(at('07T09:00'), at('08T17:00'), cal), 0)
  assert.equal(workingHoursBetween(at('09T08:00'), at('09T08:00'), cal), 0)
  assert.equal(workingHoursBetween(at('10T08:00'), at('09T08:00'), cal), 0)
})

test('remainingWorkingHours is positive before the due time and negative after', () => {
  assert.equal(remainingWorkingHours(at('06T16:00'), at('09T08:30'), cal), 2)
  assert.equal(remainingWorkingHours(at('09T08:30'), at('06T16:00'), cal), -2)
  assert.equal(remainingWorkingHours(at('09T08:30'), at('09T08:30'), cal), 0)
})
