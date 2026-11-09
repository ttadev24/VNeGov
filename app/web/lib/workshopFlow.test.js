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
import { branchChoice, checkMessage, currentCheck, heldGate, spokenGate, shownFlowErrors, hoursUnchecked, tryStrip, withBranchStep, withOptional } from './workshopFlow.js'

const KEY = JSON.stringify({ flow: [], processingTime: 'P1D', xacMinh: null })
const RESULT = { errors: [], rules: [], totalHours: 7.5, limitHours: 7.5 }

test('currentCheck gives a result or an error only for the draft and procedure it was asked about', () => {
  assert.deepEqual(currentCheck({ key: KEY, code: '1.000894', check: RESULT }, KEY, '1.000894'), { check: RESULT, error: null })
  assert.deepEqual(currentCheck({ key: KEY, code: '1.000894', error: new Error('x') }, KEY, '1.000894').check, null)
  assert.equal(currentCheck({ key: KEY, code: '1.000894', error: new Error('x') }, KEY, '1.000894').error.message, 'x')
  // Another body, another procedure, or nothing stored: no verdict at all, so nothing can turn green.
  for (const [stored, key, code] of [
    [{ key: KEY, code: '1.000894', check: RESULT }, `${KEY} `, '1.000894'],
    [{ key: KEY, code: '1.000894', check: RESULT }, KEY, '2.000815'],
    [{ key: KEY, code: '1.000894', error: new Error('x') }, KEY, '2.000815'],
    [null, KEY, '1.000894'],
    [undefined, KEY, '1.000894'],
  ]) assert.deepEqual(currentCheck(stored, key, code), { check: null, error: null })
})

const OK = { tone: 'ok', text: 'Rào chắn đã qua' }
const BAD = { tone: 'bad', text: 'Rào chắn chưa qua: 2 lỗi luồng' }
const WAIT = { tone: 'info', text: 'Đang kiểm luồng…' }

test('heldGate drops green at once while a check is out and keeps any other verdict until the new one', () => {
  assert.deepEqual(heldGate({ shown: OK, gate: WAIT, pending: true }), WAIT)
  assert.deepEqual(heldGate({ shown: BAD, gate: WAIT, pending: true }), BAD)
  assert.deepEqual(heldGate({ shown: null, gate: WAIT, pending: true }), WAIT)
  // An info line is not a verdict: it never stands in for a check of a flow it did not see.
  const noFlow = { tone: 'info', text: 'Luồng mặc định có sau khi lưu nháp' }
  assert.deepEqual(heldGate({ shown: noFlow, gate: WAIT, pending: true }), WAIT)
  assert.deepEqual(heldGate({ shown: BAD, gate: OK, pending: false }), OK)
  assert.deepEqual(heldGate({ shown: OK, gate: BAD, pending: false }), BAD)
})

test('shownFlowErrors leaves out the total the budget line already shows and writes decimals with a comma', () => {
  assert.deepEqual(shownFlowErrors([
    'Tổng số giờ của luồng (7.5) vượt thời hạn giải quyết (4 giờ)',
    'Nhánh xác minh 30.5 giờ, tối đa 30 giờ (thời hạn khi xác minh 37.5 giờ, đường chính đã dùng 7.5 giờ)',
    'Luồng xử lý cần từ 3 đến 6 bước',
  ]), [
    'Nhánh xác minh 30,5 giờ, tối đa 30 giờ (thời hạn khi xác minh 37,5 giờ, đường chính đã dùng 7,5 giờ)',
    // The workshop has no rule rows, so the step count is said here or nowhere.
    'Luồng xử lý cần từ 3 đến 6 bước',
  ])
  assert.deepEqual(shownFlowErrors(undefined), [])
  assert.deepEqual(shownFlowErrors([5, null, 'Bước 2: thiếu tên']), ['5', 'null', 'Bước 2: thiếu tên'])
})

const FLOW = [
  { ma: 'nhan', ten: 'Tiếp nhận', vai: 'mot-cua', so_gio: 1 },
  { ma: 'xet', ten: 'Thẩm định', vai: 'cong-chuc', so_gio: 4 },
  { ma: 'ky', ten: 'Ký', vai: 'lanh-dao', so_gio: 2 },
  { ma: 'tra', ten: 'Trả kết quả', vai: 'mot-cua', so_gio: 0.5 },
]

test('branchChoice offers the clerk steps before signing and names a step that is no longer one of them', () => {
  assert.deepEqual(branchChoice(FLOW, { vai: 'cong-chuc', so_gio: 30, buoc: 'xet' }), { options: [{ ma: 'xet', ten: 'Thẩm định' }], stale: null })
  assert.equal(branchChoice(FLOW, { vai: 'cong-chuc', so_gio: 30 }).stale, null)
  assert.equal(branchChoice(FLOW, { vai: 'cong-chuc', so_gio: 30, buoc: null }).stale, null)
  // The step went away, or moved after signing: the draft keeps it and the row says so.
  assert.equal(branchChoice(FLOW, { vai: 'cong-chuc', so_gio: 30, buoc: 'tham-dinh' }).stale, 'tham-dinh')
  const moved = [FLOW[0], FLOW[2], { ...FLOW[1] }, FLOW[3]]
  assert.deepEqual(branchChoice(moved, { vai: 'cong-chuc', so_gio: 30, buoc: 'xet' }), { options: [], stale: 'xet' })
  assert.deepEqual(branchChoice(FLOW, undefined), { options: [{ ma: 'xet', ten: 'Thẩm định' }], stale: null })
})

test('withOptional sets a key or removes it, never storing undefined, and leaves the rest of the draft alone', () => {
  const s = { name: 'A', 'x:xacMinh': { vai: 'cong-chuc', so_gio: 30 } }
  assert.deepEqual(withOptional(s, 'x:xacMinh', undefined), { name: 'A' })
  assert.equal('x:xacMinh' in withOptional(s, 'x:xacMinh', undefined), false)
  assert.deepEqual(withOptional({ name: 'A' }, 'x:xacMinh', { vai: 'cong-chuc', so_gio: 0 }), { name: 'A', 'x:xacMinh': { vai: 'cong-chuc', so_gio: 0 } })
  assert.deepEqual(withOptional({ name: 'A' }, 'x:verificationTime', 'P5D'), { name: 'A', 'x:verificationTime': 'P5D' })
  assert.deepEqual(Object.keys(withOptional({ ...s, z: 1 }, 'x:xacMinh', { vai: 'cong-chuc', so_gio: 1 })), ['name', 'x:xacMinh', 'z'])
  assert.deepEqual(s, { name: 'A', 'x:xacMinh': { vai: 'cong-chuc', so_gio: 30 } })
})

test('checkMessage says why flow-check gave no verdict, in the server\'s words when it sent any', () => {
  const refused = Object.assign(new Error('Yêu cầu không hợp lệ'), { status: 400, errors: ['Mỗi chuỗi tối đa 200 ký tự'] })
  assert.equal(checkMessage(refused), 'Mỗi chuỗi tối đa 200 ký tự')
  assert.equal(checkMessage(Object.assign(new Error('Lỗi 502'), { status: 502, errors: [] })), 'Lỗi 502')
  // fetch's own TypeError has no status and an English message.
  assert.equal(checkMessage(new TypeError('Failed to fetch')), 'Không kết nối được máy chủ')
})

test('withBranchStep never lets the branch hours line read green while the step it hangs off is no longer valid', () => {
  const lines = [
    { id: 'main', text: 'Đường chính: 7,5 / 7,5 giờ', tone: 'ok', share: 100 },
    { id: 'branch', text: 'Khi xác minh: 16,5 / 37,5 giờ', tone: 'ok', share: 44 },
  ]
  const moved = [FLOW[0], FLOW[2], FLOW[1], FLOW[3]]
  assert.deepEqual(withBranchStep(lines, moved, { vai: 'cong-chuc', so_gio: 9, buoc: 'xet' }), [
    lines[0],
    { id: 'branch', text: 'Khi xác minh: 16,5 / 37,5 giờ; bước gắn nhánh không còn là bước Công chức trước bước ký', tone: 'bad', share: 44 },
  ])
  assert.deepEqual(withBranchStep(lines, FLOW, { vai: 'cong-chuc', so_gio: 9, buoc: 'mat' })[1],
    { id: 'branch', text: 'Khi xác minh: 16,5 / 37,5 giờ; bước gắn nhánh không còn trong luồng', tone: 'bad', share: 44 })
  // While the check runs the line is not green either, and still names the reason.
  const waiting = [{ id: 'main', text: 'Đang kiểm…', tone: 'info', share: null }, { id: 'branch', text: 'Đang kiểm…', tone: 'info', share: null }]
  assert.equal(withBranchStep(waiting, FLOW, { vai: 'cong-chuc', so_gio: 9, buoc: 'mat' })[1].tone, 'bad')
  // A valid or default step, or no branch, leaves the lines as they are.
  assert.deepEqual(withBranchStep(lines, FLOW, { vai: 'cong-chuc', so_gio: 9, buoc: 'xet' }), lines)
  assert.deepEqual(withBranchStep(lines, FLOW, { vai: 'cong-chuc', so_gio: 9 }), lines)
  assert.deepEqual(withBranchStep(lines.slice(0, 1), FLOW, undefined), lines.slice(0, 1))
})

test('spokenGate speaks a verdict at once and «Đang kiểm» only once the check has been out a while', () => {
  // An edit that crosses the limit: the check goes out and comes back red within the wait, so only the red is spoken.
  assert.equal(spokenGate({ spoken: 'Rào chắn đã qua', line: 'Đang kiểm luồng…', pending: true, waited: false }), 'Rào chắn đã qua')
  assert.equal(spokenGate({ spoken: 'Rào chắn đã qua', line: 'Rào chắn chưa qua: 1 lỗi luồng', pending: false, waited: false }), 'Rào chắn chưa qua: 1 lỗi luồng')
  // A slow check is said to be running.
  assert.equal(spokenGate({ spoken: 'Rào chắn đã qua', line: 'Đang kiểm luồng…', pending: true, waited: true }), 'Đang kiểm luồng…')
  // A red verdict held by heldGate while pending stays as it is.
  assert.equal(spokenGate({ spoken: 'Rào chắn chưa qua: 1 lỗi luồng', line: 'Rào chắn chưa qua: 1 lỗi luồng', pending: true, waited: true }), 'Rào chắn chưa qua: 1 lỗi luồng')
})

test('tryStrip is gone only when the barrier has passed, and always says why otherwise', () => {
  const ok = { tone: 'ok', text: 'Rào chắn đã qua' }
  assert.equal(tryStrip({ check: RESULT, gate: ok }), null)
  assert.deepEqual(tryStrip({ check: null, gate: { tone: 'info', text: 'Đang kiểm luồng…' } }),
    { tone: 'bad', title: 'Chưa có kết quả kiểm luồng', reason: 'Đang kiểm luồng…', items: [] })
  const red = { ...RESULT, errors: ['Bước 2: tên trống', 'Tổng số giờ của luồng 9 vượt 7.5 giờ', 'Thiếu 1.5 giờ'] }
  assert.deepEqual(tryStrip({ check: red, gate: { tone: 'bad', text: 'Rào chắn chưa qua: 3 lỗi luồng' } }),
    { tone: 'bad', title: 'Luồng này chưa qua rào chắn', reason: 'Rào chắn chưa qua: 3 lỗi luồng', items: ['Bước 2: tên trống', 'Thiếu 1,5 giờ'] })
  // A check with no errors can still fail the barrier (national layer, deadline): the gate's words say how.
  assert.deepEqual(tryStrip({ check: RESULT, gate: { tone: 'bad', text: 'Khác lớp quốc gia: 1 mục' } }),
    { tone: 'bad', title: 'Luồng này chưa qua rào chắn', reason: 'Khác lớp quốc gia: 1 mục', items: [] })
  // A valid deadline in months publishes: the strip says the hours cannot be compared, never that the barrier failed.
  assert.deepEqual(tryStrip({ check: RESULT, gate: { tone: 'info', text: 'Thời hạn giải quyết không quy ra giờ làm việc được, chưa kiểm được số giờ' } }),
    { tone: 'info', title: 'Thời hạn giải quyết không quy ra giờ làm việc được', reason: 'Vẫn xuất bản được; chạy thử chưa so được số giờ với thời hạn.', items: [] })
})

test('hoursUnchecked is only an info gate over a complete check: the deadline that publishes but has no hours', () => {
  const info = { tone: 'info', text: 'Thời hạn giải quyết không quy ra giờ làm việc được, chưa kiểm được số giờ' }
  assert.equal(hoursUnchecked({ check: RESULT, gate: info }), true)
  assert.equal(hoursUnchecked({ check: null, gate: { tone: 'info', text: 'Đang kiểm luồng…' } }), false)
  assert.equal(hoursUnchecked({ check: { errors: [] }, gate: info }), false, 'an incomplete check is still being checked')
  assert.equal(hoursUnchecked({ check: RESULT, gate: { tone: 'ok', text: 'Rào chắn đã qua' } }), false)
  assert.equal(hoursUnchecked({ check: RESULT, gate: { tone: 'bad', text: 'Khác lớp quốc gia: 1 mục' } }), false)
})
