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
import {
  stepCode, stepNameProblem, stepKeys, addStep, addProblem, removeStep, moveStep, setStepName, setStepRole, withFlow, errorsByStep,
  undoFor, undone, editSaid, focusTarget, MAX_STEPS,
} from './flowOps.js'

const deepFreeze = (v) => {
  if (typeof v === 'object' && v !== null) for (const x of Object.values(v)) deepFreeze(x)
  return Object.freeze(v)
}
const step = (ma, vai, ten = ma) => ({ ma, ten, vai, so_gio: 1 })
const DEFAULT = deepFreeze([step('tiep-nhan', 'mot-cua'), step('tham-dinh', 'cong-chuc'), step('ky', 'lanh-dao')])
const SIX = deepFreeze([step('nhan', 'mot-cua'), step('kiem-tra', 'cong-chuc'), step('tham-dinh', 'cong-chuc'), step('trinh-ky', 'lanh-dao'), step('ky', 'lanh-dao'), step('tra', 'mot-cua')])

// The same cases as the server's stepCodes test in app/server/readerChecks.test.js ("step codes match the web"):
// web code may not import the server, so each side holds this table; change both together.
const X40 = 'x'.repeat(40)
const STEP_CODE_CASES = [
  [['Tiếp nhận hồ sơ', 'Tiếp nhận hồ sơ'], ['tiep-nhan-ho-so', 'tiep-nhan-ho-so-2']],
  [['Xác minh'], ['xac-minh-2']],
  [['123'], ['buoc']],
  [['SVC thử'], ['thu']],
  [Array(3).fill('x'.repeat(60)), [X40, `${'x'.repeat(38)}-2`, `${'x'.repeat(38)}-3`]],
  [['Bước mới', 'Bước mới', 'Bước mới'], ['buoc-moi', 'buoc-moi-2', 'buoc-moi-3']],
  [['Đăng ký'], ['dang-ky']],
]

test('stepCode matches the server stepCodes on the shared cases', () => {
  for (const [names, want] of STEP_CODE_CASES) {
    const taken = []
    for (const name of names) taken.push(stepCode(name, taken))
    assert.deepEqual(taken, want, JSON.stringify(names))
  }
})

test('stepCode does not change the codes it was given and avoids a code the flow already holds', () => {
  const taken = deepFreeze(['buoc-moi'])
  assert.equal(stepCode('Bước mới', taken), 'buoc-moi-2')
  assert.equal(stepCode('Bước mới', new Set(['buoc-moi', 'buoc-moi-2'])), 'buoc-moi-3')
})

// The same cases as the server's flowErrors test in app/server/layers.test.js ("flowErrors refuses a step name exactly as the cases say"):
// web code may not import the server, so each side holds this table; change both together.
// The reader's nameProblem is not reused: it cleans the name first, while the server judges the text as typed (xmlChars only).
const STEP_NAME_CASES = [
  ['Thẩm định', false],
  ['  ', true],
  ['a'.repeat(80), false],
  ['a'.repeat(81), true],
  ['Bước ${x}', true],
  ['Bước #{x}', true],
  // xmlChars drops the NUL, which joins "$" and "{".
  ['Bước $\u0000{x}', true],
  // A zero-width space is a legal XML character and stays, so the server accepts it (the reader's nameProblem cleans first and would not).
  ['Bước $​{x}', false],
]

test('stepNameProblem matches flowErrors on the shared cases', () => {
  for (const [ten, refused] of STEP_NAME_CASES) assert.equal(stepNameProblem(ten) !== null, refused, JSON.stringify(ten))
})

test('stepNameProblem says why', () => {
  assert.equal(stepNameProblem('  '), 'Nhập tên bước')
  assert.equal(stepNameProblem(undefined), 'Nhập tên bước')
  assert.equal(stepNameProblem('a'.repeat(81)), 'Tên bước tối đa 80 ký tự')
  assert.equal(stepNameProblem('Bước ${x}'), 'Tên bước không được chứa "${" hoặc "#{"')
  assert.equal(stepNameProblem('Thẩm định'), null)
})

test('addStep puts a new Công chức step before the last Lãnh đạo step', () => {
  const next = addStep(DEFAULT)
  assert.deepEqual(next.map((s) => s.ma), ['tiep-nhan', 'tham-dinh', 'buoc-moi', 'ky'])
  assert.deepEqual(next[2], { ma: 'buoc-moi', ten: 'Bước mới', vai: 'cong-chuc', so_gio: 0 })
  assert.equal(next[3], DEFAULT[2])
})

test('addStep appends when there is no Lãnh đạo step, and numbers a code already taken', () => {
  const flow = deepFreeze([step('a', 'mot-cua'), step('buoc-moi', 'cong-chuc')])
  const next = addStep(flow, { name: 'Bước mới', role: 'mot-cua' })
  assert.deepEqual(next[2], { ma: 'buoc-moi-2', ten: 'Bước mới', vai: 'mot-cua', so_gio: 0 })
  assert.equal(next.length, 3)
})

test('addStep goes before the last Lãnh đạo step only', () => {
  assert.deepEqual(addStep(SIX).map((s) => s.ma), ['nhan', 'kiem-tra', 'tham-dinh', 'trinh-ky', 'buoc-moi', 'ky', 'tra'])
})

test('a flow of 12 steps is returned as it is, with the reason', () => {
  const full = deepFreeze(Array.from({ length: MAX_STEPS }, (_, i) => step(`b${i}`, 'cong-chuc')))
  assert.equal(addStep(full), full)
  assert.equal(addProblem(full), 'Luồng đã đủ 12 bước, tối đa của hệ thống')
  assert.equal(addProblem(DEFAULT), null)
  assert.equal(addProblem(full.slice(1)), null)
})

test('removeStep drops the step, but never the last one', () => {
  assert.deepEqual(removeStep(DEFAULT, 1).map((s) => s.ma), ['tiep-nhan', 'ky'])
  const one = deepFreeze([step('a', 'mot-cua')])
  assert.equal(removeStep(one, 0), one)
  assert.equal(removeStep(DEFAULT, 7), DEFAULT)
})

test('moveStep moves with the shared helper and keeps the flow when nothing moves', () => {
  assert.deepEqual(moveStep(DEFAULT, 0, 1).map((s) => s.ma), ['tham-dinh', 'tiep-nhan', 'ky'])
  assert.deepEqual(moveStep(DEFAULT, 2, 0).map((s) => s.ma), ['ky', 'tiep-nhan', 'tham-dinh'])
  assert.equal(moveStep(DEFAULT, 0, 0), DEFAULT)
  assert.equal(moveStep(DEFAULT, 0, -1), DEFAULT)
})

test('setStepName keeps the code and setStepRole changes the role, each on a new flow', () => {
  const named = setStepName(DEFAULT, 1, 'Xem xét')
  assert.equal(named[1].ten, 'Xem xét')
  assert.equal(named[1].ma, 'tham-dinh')
  assert.equal(DEFAULT[1].ten, 'tham-dinh')
  assert.equal(named[0], DEFAULT[0])
  const roled = setStepRole(DEFAULT, 1, 'mot-cua')
  assert.equal(roled[1].vai, 'mot-cua')
  assert.equal(roled[1].ma, 'tham-dinh')
  assert.equal(DEFAULT[1].vai, 'cong-chuc')
})

test('stepKeys: a usable code seen first is the key, anything else falls back to the position', () => {
  const keys = stepKeys([{ ma: 'a' }, { ma: 'a' }, { ma: '' }, {}, { ma: 'B c' }])
  assert.deepEqual(keys, ['s-a', 'i-1', 'i-2', 'i-3', 'i-4'])
  assert.equal(new Set(keys).size, keys.length)
  for (const k of keys) assert.match(k, /^[a-z][a-z0-9-]*$/)
})

test('stepKeys survives rows that are not records and a flow that is not a list', () => {
  assert.deepEqual(stepKeys([null, 'x', 3, { ma: 7 }, { ma: 'ok' }]), ['i-0', 'i-1', 'i-2', 'i-3', 's-ok'])
  assert.deepEqual(stepKeys(undefined), [])
})

const BRANCH = deepFreeze({ vai: 'cong-chuc', so_gio: 2, buoc: 'tham-dinh' })
const NO_STEP = { vai: 'cong-chuc', so_gio: 2 }
const draft = (flow, xacMinh) => deepFreeze({ identifier: '1.000894', name: 'Một thủ tục', 'x:flow': flow, ...(xacMinh === undefined ? {} : { 'x:xacMinh': xacMinh }) })
const GONE = 'Nhánh xác minh quay về mặc định (bước Công chức đầu tiên) vì bước «tham-dinh» đã bị xóa.'
const NOT_CLERK = 'Nhánh xác minh quay về mặc định (bước Công chức đầu tiên) vì bước «tham-dinh» không còn là bước Công chức trước bước ký.'

test('withFlow: deleting the step the branch hangs off sends the branch back to the default, and says so', () => {
  const s = draft(SIX, BRANCH)
  const out = withFlow(s, SIX.filter((x) => x.ma !== 'tham-dinh'))
  assert.deepEqual(out.s['x:xacMinh'], NO_STEP)
  assert.equal(out.note, GONE)
  assert.deepEqual(Object.keys(out.s), Object.keys(s), 'the branch keeps its place among the keys')
})

test('withFlow: a step that stops being Công chức before the sign step loses the branch too', () => {
  const s = draft(SIX, BRANCH)
  const roled = withFlow(s, setStepRole(SIX, 2, 'mot-cua'))
  assert.deepEqual(roled.s['x:xacMinh'], NO_STEP)
  assert.equal(roled.note, NOT_CLERK)
  const after = withFlow(s, moveStep(SIX, 2, 4))
  assert.deepEqual(after.s['x:xacMinh'], NO_STEP)
  assert.equal(after.note, NOT_CLERK)
})

test('withFlow names the step by its name, and by its code when the name is empty', () => {
  const named = deepFreeze(SIX.map((x) => (x.ma === 'tham-dinh' ? { ...x, ten: 'Thẩm định hồ sơ' } : x)))
  assert.match(withFlow(draft(named, BRANCH), named.filter((x) => x.ma !== 'tham-dinh')).note, /bước «Thẩm định hồ sơ» đã bị xóa/)
  const blank = deepFreeze(SIX.map((x) => (x.ma === 'tham-dinh' ? { ...x, ten: '' } : x)))
  assert.match(withFlow(draft(blank, BRANCH), blank.filter((x) => x.ma !== 'tham-dinh')).note, /bước «tham-dinh» đã bị xóa/)
})

test('withFlow leaves a branch that still fits, and one that was stale before the edit', () => {
  const s = draft(SIX, BRANCH)
  const same = withFlow(s, addStep(SIX))
  assert.deepEqual(same.s['x:xacMinh'], BRANCH)
  assert.equal(same.note, '')
  const stale = deepFreeze({ vai: 'cong-chuc', so_gio: 2, buoc: 'da-xoa' })
  const out = withFlow(draft(SIX, stale), removeStep(SIX, 0))
  assert.deepEqual(out.s['x:xacMinh'], stale)
  assert.equal(out.note, '')
})

test('withFlow with no branch, or a branch without a step, only sets the flow', () => {
  const none = withFlow(draft(SIX), removeStep(SIX, 2))
  assert.equal(none.note, '')
  assert.equal('x:xacMinh' in none.s, false)
  assert.equal(none.s['x:flow'].length, 5)
  const open = deepFreeze({ vai: 'cong-chuc', so_gio: 2 })
  const kept = withFlow(draft(SIX, open), removeStep(SIX, 2))
  assert.equal(kept.s['x:xacMinh'], open)
  assert.equal(kept.note, '')
})

test('errorsByStep puts a step\'s own errors on its row and the others in the rest', () => {
  const out = errorsByStep(['Bước 2: mã "x" bị trùng', 'Bước 2: tên bước phải có từ 1 đến 80 ký tự', 'Bước 9: mã bước sai', 'Luồng cần có bước ký'], 3)
  assert.deepEqual(out.steps, [[], ['mã "x" bị trùng', 'tên bước phải có từ 1 đến 80 ký tự'], []])
  assert.deepEqual(out.rest, ['Bước 9: mã bước sai', 'Luồng cần có bước ký'])
  assert.deepEqual(errorsByStep(['Bước 0: x'], 2), { steps: [[], []], rest: ['Bước 0: x'] })
  assert.deepEqual(errorsByStep(undefined, 1), { steps: [[]], rest: [] })
})

const afterOf = (s) => JSON.stringify([s['x:flow'], s['x:xacMinh']])
const undoOf = (before, s) => ({ code: before.identifier, before: { flow: before['x:flow'], xacMinh: before['x:xacMinh'] }, after: afterOf(s) })

test('undoFor offers the undo only while the draft is exactly what the operation left', () => {
  const before = draft(SIX, BRANCH)
  const edited = withFlow(before, removeStep(SIX, 0)).s
  const undo = undoOf(before, edited)
  assert.equal(undoFor(undo, edited), undo)
  assert.equal(undoFor(null, edited), null)
  assert.equal(undoFor(undo, { ...edited, 'x:flow': setStepName(edited['x:flow'], 0, 'Đổi tên') }), null, 'a rename after the delete')
  assert.equal(undoFor(undo, { ...edited, identifier: '2.000815' }), null, 'another procedure')
  assert.equal(undoFor(undo, { ...edited, 'x:xacMinh': { ...BRANCH, so_gio: 5 } }), null, 'a branch edit')
})

test('undone puts the flow and the branch back, and a draft without a branch comes back byte for byte', () => {
  const before = draft(SIX, undefined)
  const edited = withFlow(before, removeStep(SIX, 2)).s
  assert.equal(JSON.stringify(undone(edited, undoOf(before, edited))), JSON.stringify(before))
  const withBranch = draft(SIX, BRANCH)
  const reset = withFlow(withBranch, SIX.filter((x) => x.ma !== 'tham-dinh')).s
  assert.equal(JSON.stringify(undone(reset, undoOf(withBranch, reset))), JSON.stringify(withBranch))
})

test('undone after a branch went back to the default gives the step back', () => {
  const before = draft(SIX, BRANCH)
  const reset = withFlow(before, moveStep(SIX, 2, 4)).s
  assert.equal(reset['x:xacMinh'].buoc, undefined)
  assert.equal(undone(reset, undoOf(before, reset))['x:xacMinh'].buoc, 'tham-dinh')
})

test('editSaid says what each structural edit did, with the row it started from', () => {
  const flow = deepFreeze([step('tiep-nhan', 'mot-cua', 'Tiếp nhận'), step('tham-dinh', 'cong-chuc', 'Thẩm định'), step('ky', 'lanh-dao', 'Ký')])
  assert.equal(editSaid('add', flow, addStep(flow)), 'Đã thêm bước 3: Bước mới.')
  assert.equal(editSaid('remove', flow, removeStep(flow, 1), 1), 'Đã xóa bước 2: Thẩm định.')
  assert.equal(editSaid('move', flow, moveStep(flow, 0, 2), 0), 'Đã chuyển bước «Tiếp nhận» tới vị trí 3.')
  assert.equal(editSaid('role', flow, setStepRole(flow, 1, 'lanh-dao'), 1), 'Đã đổi vai bước 2 thành Lãnh đạo.')
})

test('editSaid tells a step moved down from the next one moved up, which leave the same flow', () => {
  assert.deepEqual(moveStep(SIX, 1, 2), moveStep(SIX, 2, 1))
  assert.equal(editSaid('move', SIX, moveStep(SIX, 1, 2), 1), 'Đã chuyển bước «kiem-tra» tới vị trí 3.')
  assert.equal(editSaid('move', SIX, moveStep(SIX, 2, 1), 2), 'Đã chuyển bước «tham-dinh» tới vị trí 2.')
})

test('editSaid names a step by its code when the name is empty, and by its number when it has neither', () => {
  const flow = deepFreeze([step('nhan', 'mot-cua', ''), null, step('ky', 'lanh-dao', '  ')])
  assert.equal(editSaid('remove', flow, removeStep(flow, 0), 0), 'Đã xóa bước 1: nhan.')
  assert.equal(editSaid('remove', flow, removeStep(flow, 1), 1), 'Đã xóa bước 2.')
  assert.equal(editSaid('move', flow, moveStep(flow, 1, 0), 1), 'Đã chuyển bước 2 tới vị trí 1.')
  assert.equal(editSaid('move', flow, moveStep(flow, 2, 0), 2), 'Đã chuyển bước «ky» tới vị trí 1.')
})

test('editSaid says why the only step is not removed, and nothing for an edit that changed nothing or a rename', () => {
  const one = deepFreeze([step('a', 'mot-cua')])
  assert.equal(editSaid('remove', one, removeStep(one, 0), 0), 'Chưa xóa bước 1: luồng phải còn ít nhất một bước.')
  assert.equal(editSaid('move', DEFAULT, moveStep(DEFAULT, 0, 0), 0), '')
  assert.equal(editSaid('name', DEFAULT, setStepName(DEFAULT, 0, 'Nhận'), 0), '')
})

test('focusTarget: after a removal the name of the row now in its place, or «Thêm bước» when none follows', () => {
  assert.deepEqual(focusTarget({ field: 'name', at: 1 }, 2), { field: 'name', at: 1 })
  assert.deepEqual(focusTarget({ field: 'name', at: 2 }, 2), { field: 'add' })
  assert.deepEqual(focusTarget({ field: 'add' }, 3), { field: 'add' })
})

test('focusTarget: an arrow that the move disabled hands focus to the other one', () => {
  assert.deepEqual(focusTarget({ field: 'up', at: 0 }, 3), { field: 'down', at: 0 })
  assert.deepEqual(focusTarget({ field: 'up', at: 1 }, 3), { field: 'up', at: 1 })
  assert.deepEqual(focusTarget({ field: 'down', at: 2 }, 3), { field: 'up', at: 2 })
  assert.deepEqual(focusTarget({ field: 'down', at: 1 }, 3), { field: 'down', at: 1 })
})
