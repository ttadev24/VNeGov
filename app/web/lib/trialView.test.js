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
import { replay, resultRows, scrollToBox, trialWarning, uploadIds } from './trialView.js'

const log = [
  { stepId: 's', kind: 'start', hours: 0, text: 'Tiếp nhận hồ sơ thử', ok: true },
  { stepId: 'a', kind: 'task', hours: 4, text: 'A', ok: true },
  { stepId: 'ai', kind: 'ai', hours: 4, text: 'doc', ok: true, minutes: 0.5 },
  { stepId: 'g', kind: 'gate', hours: 6, text: 'Chọn nhánh', ok: true, to: 'a' },
  { stepId: 'a', kind: 'task', hours: 10, text: 'A', ok: true },
  { stepId: 'e', kind: 'end', hours: 10, text: 'Xong', ok: true },
]

test('replay at 0 ms shows only the hours:0 entry', () => {
  const r = replay(log, { elapsedMs: 0, speed: 1 })
  assert.equal(r.shown, 1)
  assert.equal(r.hours, 0)
  assert.deepEqual(r.runState, { s: 'now', a: 'todo', ai: 'todo', g: 'todo', e: 'todo' })
})

test('replay at x5 after 1 s shows entries up to 5 hours', () => {
  const r = replay(log, { elapsedMs: 1000, speed: 5 })
  assert.equal(r.shown, 3)
  assert.equal(r.hours, 4)
  assert.deepEqual(r.runState, { s: 'done', a: 'done', ai: 'now', g: 'todo', e: 'todo' })
})

test('replay at x1 needs one second per hour', () => {
  assert.equal(replay(log, { elapsedMs: 3999, speed: 1 }).shown, 1)
  assert.equal(replay(log, { elapsedMs: 4000, speed: 1 }).shown, 3)
})

test('a repeated step is now when its later entry is the last shown', () => {
  const r = replay(log, { elapsedMs: 10000, speed: 1 })
  assert.equal(r.shown, 6)
  assert.equal(r.runState.a, 'done')
  assert.equal(r.runState.e, 'now')
  const mid = replay(log.slice(0, 5), { elapsedMs: 10000, speed: 1 })
  assert.equal(mid.runState.a, 'now')
  assert.equal(mid.runState.g, 'done')
})

test('a waiting step is now once every logged entry is shown', () => {
  const part = log.slice(0, 3)
  const early = replay(part, { elapsedMs: 0, speed: 1, waiting: { stepId: 'g' } })
  assert.equal(early.runState.g, 'todo')
  const all = replay(part, { elapsedMs: 4000, speed: 1, waiting: { stepId: 'g' } })
  assert.equal(all.runState.g, 'now')
  assert.equal(all.runState.ai, 'done')
})

test('replay of an empty log shows nothing', () => {
  assert.deepEqual(replay([], { elapsedMs: 5000, speed: 5 }), { hours: 0, shown: 0, runState: {} })
})

const titleOf = (id) => `Bước ${id}`
const result = { hours: 12, aiSteps: 2, aiMinutes: 1.5, slowest: { stepId: 'a', hours: 8 }, overdueFrom: null, deadlineHours: 40, gates: 1 }

test('resultRows gives five rows in order', () => {
  const rows = resultRows(result, { titleOf })
  assert.deepEqual(rows.map((r) => r.key), ['hours', 'ai', 'slowest', 'overdue', 'gates'])
  assert.deepEqual(rows.map((r) => r.label), ['Tổng giờ làm việc', 'Giờ AI làm thay', 'Bước lâu nhất', 'Bước vượt thời hạn', 'Số cổng đã qua'])
  assert.equal(rows[0].value, '12 giờ làm việc')
  assert.equal(rows[2].value, 'Bước a (8 giờ làm việc)')
  assert.equal(rows[3].value, 'Không có')
  assert.ok(!rows[3].danger)
  assert.equal(rows[4].value, '1')
})

test('resultRows marks an overdue step as danger and copes with no slowest', () => {
  const rows = resultRows({ ...result, slowest: null, overdueFrom: 'g' }, { titleOf })
  assert.equal(rows[2].value, 'Không có')
  assert.equal(rows[3].value, 'Bước g')
  assert.equal(rows[3].danger, true)
})

test('trialWarning', () => {
  assert.equal(trialWarning({ run: {}, matches: true }), null)
  assert.equal(trialWarning({ run: {}, matches: false }), 'Chưa chạy thử bản quy trình này')
  assert.equal(trialWarning(null), 'Chưa chạy thử bản quy trình này')
})

test('scrollToBox leaves a box already in view where it is', () => {
  const view = { left: 0, top: 0, width: 600, height: 400 }
  assert.equal(scrollToBox({ left: 100, top: 50, width: 150, height: 130 }, view), null)
})

test('scrollToBox centres a box that is out of view on that axis only', () => {
  const view = { left: 0, top: 0, width: 600, height: 400 }
  // Box 4 of a long chart, right of the viewport: centred across, the vertical scroll kept.
  assert.deepEqual(scrollToBox({ left: 1000, top: 50, width: 150, height: 130 }, view), { left: 775, top: 0 })
  // Cut by the right edge counts as out of view too.
  assert.deepEqual(scrollToBox({ left: 520, top: 50, width: 150, height: 130 }, view), { left: 295, top: 0 })
  // Below the viewport: only the vertical scroll moves.
  assert.deepEqual(scrollToBox({ left: 100, top: 600, width: 150, height: 130 }, { ...view, left: 40 }), { left: 40, top: 465 })
})

test('scrollToBox never asks for a negative scroll', () => {
  assert.deepEqual(scrollToBox({ left: 20, top: 10, width: 150, height: 130 }, { left: 500, top: 0, width: 300, height: 400 }), { left: 0, top: 0 })
})

test('a retry after a failed upload sends only the files without an id', async () => {
  const [a, b, c] = ['a', 'b', 'c'].map((name) => ({ name }))
  const sent = []
  let fail = 'c'
  const put = async (file) => {
    sent.push(file.name)
    if (file.name === fail) throw new Error('mạng lỗi')
    return `id-${file.name}`
  }
  const known = new Map()
  await assert.rejects(uploadIds([a, b, c], known, put), /mạng lỗi/)
  assert.deepEqual(sent, ['a', 'b', 'c'])
  fail = null
  assert.deepEqual(await uploadIds([a, b, c], known, put), ['id-a', 'id-b', 'id-c'])
  assert.deepEqual(sent, ['a', 'b', 'c', 'c'])
})
