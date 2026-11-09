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
import { currentStepOf, stepAfter, progressOf, progressSentence } from './progress.js'
import { addWorkingHours, loadWorkCalendar } from './workHours.js'

const cal = loadWorkCalendar({})
const NOW = new Date('2026-11-06T09:00:00Z') // Friday 16:00 in Asia/Ho_Chi_Minh
const FLOW = { buoc: [{ ma: 'tiep-nhan', ten: 'Tiếp nhận', vai: 'mot-cua', so_gio: 2 }, { ma: 'tham-dinh', ten: 'Thẩm định', vai: 'cong-chuc', so_gio: 3.5 },
  { ma: 'ky', ten: 'Ký duyệt', vai: 'lanh-dao', so_gio: 2 }], xacMinh: null }
const WITH_BRANCH = { ...FLOW, xacMinh: { so_gio: 4 } }
const due = (hours) => addWorkingHours(NOW, hours, cal).toISOString()
const build = (over = {}) => progressOf({ flow: FLOW, status: 'dang-xu-ly', current: 'tham-dinh', passedBranch: false, deadlineAt: due(5), now: NOW, cal, ...over })
const states = (p) => p.steps.map((s) => [s.ma, s.state])

test('currentStepOf: the open task is the step; ai-notes counts as the first clerk step', () => {
  assert.equal(currentStepOf({ flow: FLOW, openKey: 'tham-dinh', finishedKeys: [] }), 'tham-dinh')
  assert.equal(currentStepOf({ flow: FLOW, openKey: 'ai-notes', finishedKeys: [] }), 'tham-dinh')
  assert.equal(currentStepOf({ flow: WITH_BRANCH, openKey: 'xac-minh', finishedKeys: [] }), 'xac-minh')
})

test('currentStepOf: a supplement or a closed case falls back to the latest finished step of the flow', () => {
  assert.equal(currentStepOf({ flow: FLOW, openKey: 'supplement', finishedKeys: ['ai-notes', 'tham-dinh'] }), 'tham-dinh')
  assert.equal(currentStepOf({ flow: FLOW, openKey: null, finishedKeys: ['ky', 'ai-notes'] }), 'ky')
  assert.equal(currentStepOf({ flow: FLOW, openKey: 'supplement', finishedKeys: ['lạ', 'tiep-nhan'] }), 'tiep-nhan')
})

test('currentStepOf: nothing in the flow anywhere means unknown', () => {
  assert.equal(currentStepOf({ flow: FLOW, openKey: 'lạ', finishedKeys: ['cũng-lạ'] }), null)
  assert.equal(currentStepOf({ flow: FLOW, openKey: null, finishedKeys: [] }), null)
})

test('a case in progress: steps before are done, the open one is now, the rest are todo, and the hand-over step is added', () => {
  const p = build()
  assert.deepEqual(states(p), [['tiep-nhan', 'done'], ['tham-dinh', 'now'], ['ky', 'todo'], ['tra-ket-qua', 'todo']])
  assert.deepEqual(p.steps.map((s) => s.ten), ['Tiếp nhận', 'Thẩm định', 'Ký duyệt', 'Trả kết quả'])
  assert.equal(p.note, null)
  assert.equal(p.steps.some((s) => s.ma === 'ai-notes'), false)
})

test('a step without a name shows its code', () => {
  const p = build({ flow: { buoc: [{ ma: 'tiep-nhan', vai: 'mot-cua', so_gio: 1 }, { ma: 'ky', vai: 'lanh-dao', so_gio: 1 }], xacMinh: null }, current: 'ky' })
  assert.equal(p.steps[0].ten, 'tiep-nhan')
})

test('the verification step shows only when the case is there or has been there', () => {
  assert.equal(build({ flow: WITH_BRANCH }).steps.some((s) => s.ma === 'xac-minh'), false)
  assert.deepEqual(states(build({ flow: WITH_BRANCH, current: 'xac-minh' })), [['tiep-nhan', 'done'], ['tham-dinh', 'done'], ['xac-minh', 'now'], ['ky', 'todo'], ['tra-ket-qua', 'todo']])
  assert.deepEqual(states(build({ flow: WITH_BRANCH, current: 'ky', passedBranch: true })), [['tiep-nhan', 'done'], ['tham-dinh', 'done'], ['xac-minh', 'done'], ['ky', 'now'], ['tra-ket-qua', 'todo']])
})

test('a case waiting for the citizen has no clock and says the waiting time does not count', () => {
  const p = build({ status: 'can-bo-sung' })
  assert.equal(p.note, 'cho-bo-sung')
  assert.equal(p.clock, null)
  assert.match(p.text, /thời gian chờ không tính vào hạn/)
  assert.equal(p.steps.find((s) => s.state === 'now').ma, 'tham-dinh')
})

test('a rejected case stops at the step that refused it and shows no deadline', () => {
  const p = build({ status: 'tu-choi' })
  assert.deepEqual(states(p), [['tiep-nhan', 'done'], ['tham-dinh', 'stop'], ['ky', 'todo'], ['tra-ket-qua', 'todo']])
  assert.equal(p.note, 'tu-choi')
  assert.equal(p.clock, null)
  assert.equal(p.text, null)
})

test('an approved case has every step done, no deadline, and needs no current step', () => {
  const p = build({ status: 'da-duyet', current: null })
  assert.ok(p.steps.every((s) => s.state === 'done'))
  assert.equal(p.text, null)
  assert.equal(p.clock, null)
})

test('the deadline in words: hours, days, the last hour, under an hour, overdue', () => {
  const five = build()
  assert.equal(five.text, 'Dự kiến xong trước 11:30 ngày 09/11. Còn 5 giờ làm việc.')
  assert.equal(five.clock.state, 'ok')
  assert.match(build({ deadlineAt: due(10) }).text, /Còn 1 ngày làm việc\.$/)
  const last = build({ deadlineAt: due(0.5) })
  assert.equal(last.clock.state, 'sap-het')
  assert.match(last.text, /Còn dưới 1 giờ làm việc\. Sắp tới hạn\.$/)
  assert.doesNotMatch(build({ deadlineAt: due(0.2) }).text, /Còn 0 giờ/)
  const late = build({ deadlineAt: new Date(NOW.getTime() - 3600_000).toISOString() })
  assert.equal(late.clock.state, 'qua-han')
  assert.equal(late.text, 'Đã quá hạn, cán bộ đang xử lý.')
  assert.doesNotMatch(late.text, /-/)
})

test('a flow or a deadline no clock can use gives no progress', () => {
  assert.equal(build({ flow: { xacMinh: null } }), null)
  assert.equal(build({ flow: { buoc: [], xacMinh: null } }), null)
  assert.equal(build({ flow: null }), null)
  assert.equal(build({ deadlineAt: 'không phải ngày' }), null)
  assert.equal(build({ current: null }), null)
  assert.notEqual(build({ status: 'da-duyet', current: null, deadlineAt: 'không phải ngày' }), null)
})

test('progressSentence says where the case is, or what it waits for', () => {
  assert.equal(progressSentence(build()), 'Hồ sơ của bạn đang ở bước Thẩm định. Dự kiến xong trước 11:30 ngày 09/11. Còn 5 giờ làm việc.')
  assert.match(progressSentence(build({ status: 'can-bo-sung' })), /^Hồ sơ cần bạn bổ sung thêm\./)
  assert.equal(progressSentence(build({ status: 'tu-choi' })), 'Hồ sơ của bạn chưa được duyệt.')
  assert.equal(progressSentence(build({ status: 'da-duyet', current: null })), 'Hồ sơ của bạn đã được duyệt.')
})

test('stepAfter: between two steps the case is already at the next one; the last step has none', () => {
  assert.equal(stepAfter({ flow: FLOW, step: 'tiep-nhan' }), 'tham-dinh')
  assert.equal(stepAfter({ flow: FLOW, step: 'ky' }), 'tra-ket-qua')
  assert.equal(stepAfter({ flow: FLOW, step: 'tra-ket-qua' }), 'tra-ket-qua')
  assert.equal(stepAfter({ flow: WITH_BRANCH, step: 'xac-minh' }), 'xac-minh')
  assert.equal(stepAfter({ flow: FLOW, step: null }), null)
})
