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
import { loadWorkCalendar } from './workHours.js'
import { flowOf, initialDeadline, stepDue, clockOf, shiftedDeadline, addBranchHours } from './deadlines.js'

const cal = loadWorkCalendar({})
// 2026-11-06 is a Friday, 2026-11-09 a Monday.
const at = (s) => new Date(`2026-11-${s}:00+07:00`)
const iso = (d) => d.toISOString()
const steps = [{ so_gio: 2 }, { so_gio: 3.5 }, { so_gio: 2 }]

test('flowOf takes the service flow, or the default spine from its processing time, and null without a branch', () => {
  assert.deepEqual(flowOf({ processingTime: 'P1D' }).buoc.map((s) => s.so_gio), [2, 3.5, 2])
  assert.equal(flowOf({ processingTime: 'P1D' }).xacMinh, null)
  const own = [{ ma: 'tiep-nhan', so_gio: 1 }]
  const branch = { vai: 'cong-chuc', so_gio: 4, buoc: 'tham-tra' }
  assert.deepEqual(flowOf({ 'x:flow': own, 'x:xacMinh': branch, processingTime: 'P1D' }), { buoc: own, xacMinh: branch })
})

test('initialDeadline adds all step hours as working hours', () => {
  assert.equal(iso(initialDeadline(steps, at('06T16:00'), cal)), iso(at('09T16:00')))
})

test('initialDeadline of the 7.5-hour default flow near the end of the week', () => {
  const due = (submitted) => iso(initialDeadline(steps, new Date(submitted), cal))
  assert.equal(due('2026-11-06T16:59:00+07:00'), iso(at('09T16:59')))
  assert.equal(due('2026-11-06T17:00:00+07:00'), iso(at('09T17:00')))
  assert.equal(due('2026-11-07T10:00:00+07:00'), iso(at('09T17:00'))) // Saturday
})

test('stepDue is the step hours after it opens, capped by the case deadline; a 0-hour step is due with the case', () => {
  const deadlineAt = at('09T16:00')
  assert.equal(iso(stepDue({ createdAt: at('06T16:00'), hours: 2, deadlineAt }, cal)), iso(at('09T08:30')))
  assert.equal(iso(stepDue({ createdAt: at('06T16:00'), hours: 20, deadlineAt }, cal)), iso(deadlineAt))
  assert.equal(iso(stepDue({ createdAt: at('06T16:00'), hours: 0, deadlineAt }, cal)), iso(deadlineAt))
})

test('clockOf is ok, sap-het at exactly one hour and 0, and qua-han below 0', () => {
  const due = at('06T10:00')
  const state = (now) => clockOf({ now, due }, cal)
  assert.deepEqual(state(at('06T08:00')), { due: iso(due), remainingHours: 2, state: 'ok' })
  assert.deepEqual([state(at('06T09:00')).remainingHours, state(at('06T09:00')).state], [1, 'sap-het'])
  assert.equal(state(at('06T09:30')).state, 'sap-het')
  assert.deepEqual([state(due).remainingHours, state(due).state], [0, 'sap-het'])
  assert.deepEqual([state(at('06T10:30')).remainingHours, state(at('06T10:30')).state], [-0.5, 'qua-han'])
})

test('shiftedDeadline moves by the working hours waited, not the calendar hours', () => {
  // Friday 16:00 to Monday 09:00 is 1 + 1.5 working hours.
  assert.equal(iso(shiftedDeadline(at('10T10:00'), at('06T16:00'), at('09T09:00'), cal)), iso(at('10T14:30')))
})

test('addBranchHours adds working hours to the deadline', () => {
  assert.equal(iso(addBranchHours(at('06T16:00'), 2, cal)), iso(at('09T08:30')))
})
