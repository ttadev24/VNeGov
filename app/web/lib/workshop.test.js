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
import { BO_NO_FLOW } from './roles.js'
import { FLOWABLE_TYPE, blank, branchSteps, budgetLines, certificatePreviewBody, citationWarnings, discardQuestion, draftCheckBody, fieldsAsForm, focusIsFree, gateState, hasFlow, isUntouched, fillFromLookup, linkedCode, lookupCode, lookupFailure, lookupFor, lookupLine, lookupNext, lookupOnDay, lookupQuestion, lookupSummary, withCleanCode, withDefaultFlow, withoutLookupQuestion, publishRows, signatureShown, shownTab, tabAfter, wardsText } from './workshop.js'

test('blank is a fresh draft each call', () => {
  const a = blank()
  assert.equal(a['@type'], 'GovernmentService')
  assert.deepEqual(a['x:fields'], [])
  a['x:fields'].push({})
  assert.deepEqual(blank()['x:fields'], [])
})

test('each field type maps to its form type', () => {
  const { form } = fieldsAsForm([
    { id: 'ten', label: 'Họ tên', type: 'text', required: true },
    { id: 'tuoi', label: 'Tuổi', type: 'number', required: false },
    { id: 'ngay', label: 'Ngày', type: 'date', required: true },
    { id: 'loai', label: 'Loại', type: 'choice', required: true, options: ['a', 'b'] },
    { id: 'giay', label: 'Giấy', type: 'file', required: false },
  ])
  assert.deepEqual(form.map((f) => f.type), ['string', 'long', 'date', 'enum', 'string'])
  assert.deepEqual(form.map((f) => f.required), [true, false, true, true, false])
  assert.ok(form.every((f) => f.writable === true))
  assert.deepEqual(form[0], { id: 'ten', name: 'Họ tên', type: 'string', required: true, writable: true })
  assert.deepEqual(form[3].enumValues, [{ id: 'a', name: 'a' }, { id: 'b', name: 'b' }])
  assert.equal('enumValues' in form[0], false)
})

// web/ may not import server/ (eslint boundary), so the table is copied: change this and FLOWABLE_TYPE in app/server/designer.js together.
test('the type table matches the server table', () => {
  assert.deepEqual(FLOWABLE_TYPE, { text: 'string', number: 'long', date: 'date', choice: 'enum', file: 'string' })
})

test('a type named like an Object.prototype member falls back to string', () => {
  const { form } = fieldsAsForm(['toString', 'constructor', 'hasOwnProperty', '__proto__'].map((type, i) => ({ id: `f${i}`, label: 'X', type })))
  assert.deepEqual(form.map((f) => f.type), ['string', 'string', 'string', 'string'])
})

test('a truthy required that is not true does not make the field required', () => {
  const { form } = fieldsAsForm([{ id: 'a', label: 'A', type: 'text', required: 'true' }, { id: 'b', label: 'B', type: 'text', required: 1 }])
  assert.deepEqual(form.map((f) => f.required), [false, false])
})

test('whitespace-only ids and labels count as empty, others are trimmed', () => {
  const { form } = fieldsAsForm([{ id: '   ', label: '  ', type: 'text' }, { id: ' ten ', label: ' Họ tên ', type: 'text' }, { id: 7, label: 'Số', type: 'text' }])
  assert.deepEqual(form.map((f) => [f.id, f.name]), [['truong-1', '(chưa có nhãn)'], ['ten', 'Họ tên'], ['truong-3', 'Số']])
})

test('duplicate ids get a stable -N suffix and the first keeps its id', () => {
  const fields = [{ id: 'a', label: 'A', type: 'text' }, { id: 'a', label: 'B', type: 'text' }, { id: 'a', label: 'C', type: 'text' }]
  assert.deepEqual(fieldsAsForm(fields).form.map((f) => f.id), ['a', 'a-2', 'a-3'])
  assert.deepEqual(fieldsAsForm(fields).form.map((f) => f.id), ['a', 'a-2', 'a-3'])
})

test('a generated id never takes the id of a field that typed it', () => {
  const fields = [{ id: '', label: 'A', type: 'text' }, { id: 'truong-1', label: 'B', type: 'text' }, { id: 'truong-2', label: 'C', type: 'text' }]
  const ids = fieldsAsForm(fields).form.map((f) => f.id)
  assert.deepEqual(ids, ['truong-1-2', 'truong-1', 'truong-2'])
  assert.equal(new Set(ids).size, ids.length)
})

test('a suffixed id that is already typed is skipped', () => {
  const fields = [{ id: 'a', label: 'A', type: 'text' }, { id: 'a', label: 'B', type: 'text' }, { id: 'a-2', label: 'C', type: 'text' }]
  assert.deepEqual(fieldsAsForm(fields).form.map((f) => f.id), ['a', 'a-3', 'a-2'])
})

test('a duplicate file id does not turn the other field into a file input', () => {
  const { form, fileFields } = fieldsAsForm([{ id: 'a', label: 'A', type: 'text' }, { id: 'a', label: 'B', type: 'file' }])
  assert.deepEqual(fileFields, ['a-2'])
  assert.equal(form.filter((f) => fileFields.includes(f.id)).length, 1)
})

test('options are trimmed strings, distinct and not empty', () => {
  const { form } = fieldsAsForm([{ id: 'a', label: 'A', type: 'choice', options: ['x', ' x ', '', '   ', 5, null, { a: 1 }, 'y', 'x'] }])
  assert.deepEqual(form[0].enumValues, [{ id: 'x', name: 'x' }, { id: 'y', name: 'y' }])
})

test('options that are not a list give no values', () => {
  assert.deepEqual(fieldsAsForm([{ id: 'a', label: 'A', type: 'choice', options: 'x' }]).form[0].enumValues, [])
})

test('only file fields are listed as file fields', () => {
  const { fileFields } = fieldsAsForm([
    { id: 'a', label: 'A', type: 'text' },
    { id: 'b', label: 'B', type: 'file' },
    { id: 'c', label: 'C', type: 'file' },
  ])
  assert.deepEqual(fileFields, ['b', 'c'])
})

test('empty ids become truong-N by position', () => {
  const { form } = fieldsAsForm([{ id: '', label: 'A', type: 'text' }, { label: 'B', type: 'text' }, { id: 'x', label: 'X', type: 'text' }])
  assert.deepEqual(form.map((f) => f.id), ['truong-1', 'truong-2', 'x'])
})

test('a missing label shows a placeholder, an unknown type is a string', () => {
  const { form } = fieldsAsForm([{ id: 'a', label: '', type: 'mystery' }, { id: 'b', type: 'text' }])
  assert.equal(form[0].name, '(chưa có nhãn)')
  assert.equal(form[0].type, 'string')
  assert.equal(form[1].name, '(chưa có nhãn)')
})

test('a choice without options has an empty value list', () => {
  const { form } = fieldsAsForm([{ id: 'a', label: 'A', type: 'choice' }])
  assert.deepEqual(form[0].enumValues, [])
})

test('input that is not an array gives an empty form', () => {
  for (const bad of [null, undefined, 'x', {}, 3]) assert.deepEqual(fieldsAsForm(bad), { form: [], fileFields: [] })
})

const STEP = (ma, vai, so_gio = 1) => ({ ma, ten: `Bước ${ma}`, vai, so_gio })

test('hasFlow is true for any draft carrying a flow array, as the server defaults only a missing one', () => {
  assert.equal(hasFlow({ 'x:flow': [STEP('a', 'mot-cua')] }), true)
  assert.equal(hasFlow({ 'x:flow': [] }), true)
  for (const s of [{}, { 'x:flow': null }, { 'x:flow': 'abc' }, null, undefined]) assert.equal(hasFlow(s), false)
})

test('draftCheckBody sends what flow-check reads, and a verificationTime only when the draft has one', () => {
  const flow = [STEP('a', 'mot-cua')]
  const full = draftCheckBody({ processingTime: 'P1D', 'x:flow': flow, 'x:xacMinh': { vai: 'cong-chuc', so_gio: 2 }, 'x:verificationTime': 'P5D' })
  assert.deepEqual(full, { flow, processingTime: 'P1D', xacMinh: { vai: 'cong-chuc', so_gio: 2 }, verificationTime: 'P5D' })
  const bare = draftCheckBody({ processingTime: 'P1D' })
  assert.deepEqual(bare, { flow: [], processingTime: 'P1D', xacMinh: null })
  assert.equal(Object.hasOwn(bare, 'verificationTime'), false)
  assert.equal(Object.hasOwn(draftCheckBody({ 'x:verificationTime': undefined }), 'verificationTime'), false)
  assert.deepEqual(draftCheckBody({ 'x:flow': null, 'x:xacMinh': null }), { flow: [], processingTime: undefined, xacMinh: null })
  assert.equal(draftCheckBody({ 'x:verificationTime': null }).verificationTime, null)
  assert.deepEqual(draftCheckBody(null), { flow: [], processingTime: undefined, xacMinh: null })
})

test('draftCheckBody has the body shape flowCheckBody builds for the reader', async () => {
  const { flowCheckBody } = await import('./reader.js')
  const flow = [STEP('a', 'mot-cua'), STEP('b', 'cong-chuc'), STEP('c', 'lanh-dao')]
  const xacMinh = { vai: 'cong-chuc', so_gio: 2 }
  const items = flow.map((value) => ({ key: value.ma, kind: 'step', value }))
  const read = flowCheckBody({ items, decisions: {}, processingTime: 'P1D', xacMinh, verificationTime: 'P5D' })
  const mine = draftCheckBody({ processingTime: 'P1D', 'x:flow': flow, 'x:xacMinh': xacMinh, 'x:verificationTime': 'P5D' })
  assert.deepEqual(Object.keys(mine).sort(), Object.keys(read).sort())
  assert.deepEqual(mine, read)
})

// 1.000894 as shipped: P1D = 7,5 h, a 7,5 h main line, a verification cap of 5 days = 37,5 h.
const CHECK = (over = {}) => ({
  errors: [], rules: [{ id: 'hours', ok: true }, { id: 'branch-hours', ok: true }],
  totalHours: 7.5, limitHours: 7.5, branchHours: 30, branchLimitHours: 37.5, ...over,
})
const DRAFT = { 'x:flow': [STEP('a', 'mot-cua')], 'x:xacMinh': { vai: 'cong-chuc', so_gio: 30 }, 'x:verificationTime': 'P5D' }
const byId = (lines) => Object.fromEntries(lines.map((l) => [l.id, l]))

test('budgetLines on the shipped procedure: both lines fit, with comma decimals', () => {
  const lines = budgetLines(CHECK(), DRAFT)
  assert.deepEqual(lines.map((l) => l.id), ['main', 'branch'])
  assert.deepEqual(byId(lines).main, { id: 'main', text: 'Đường chính: 7,5 / 7,5 giờ', tone: 'ok', share: 100 })
  assert.deepEqual(byId(lines).branch, { id: 'branch', text: 'Khi xác minh: 37,5 / 37,5 giờ', tone: 'ok', share: 100 })
})

test('budgetLines shows a share clamped to 100 and a main line over its deadline as bad', () => {
  const half = byId(budgetLines(CHECK({ totalHours: 3.75 }), DRAFT))
  assert.equal(half.main.share, 50)
  assert.equal(half.main.tone, 'ok')
  assert.equal(half.main.text, 'Đường chính: 3,75 / 7,5 giờ')
  const over = byId(budgetLines(CHECK({ totalHours: 15, rules: [{ id: 'hours', ok: false }, { id: 'branch-hours', ok: false }] }), DRAFT))
  assert.equal(over.main.tone, 'bad')
  assert.equal(over.main.share, 100)
  assert.equal(over.main.text, 'Đường chính: 15 / 7,5 giờ')
})

test('budgetLines marks a branch over the national cap as bad (31 hours)', () => {
  const check = CHECK({ branchHours: 31, rules: [{ id: 'hours', ok: true }, { id: 'branch-hours', ok: false }] })
  const branch = byId(budgetLines(check, DRAFT)).branch
  assert.equal(branch.tone, 'bad')
  assert.equal(branch.text, 'Khi xác minh: 38,5 / 37,5 giờ')
  assert.equal(branch.share, 100)
  assert.equal(byId(budgetLines(check, DRAFT)).main.tone, 'ok', 'the main line is judged on its own')
})

test('budgetLines never turns the branch green on its own sum when the rule says otherwise, or is missing', () => {
  const failed = CHECK({ rules: [{ id: 'branch-hours', ok: false }] })
  assert.equal(byId(budgetLines(failed, DRAFT)).branch.tone, 'bad')
  const missing = byId(budgetLines(CHECK({ rules: [] }), DRAFT)).branch
  assert.equal(missing.tone, 'info', 'no rule from the server, no verdict')
  const wrongSum = byId(budgetLines(CHECK({ branchHours: 40 }), DRAFT)).branch
  assert.equal(wrongSum.tone, 'bad', 'the sum itself over the cap is bad even if the rule row says ok')
  assert.equal(byId(budgetLines(CHECK({ rules: undefined }), DRAFT)).branch.tone, 'info')
})

test('budgetLines before any check is back: two info lines, none ok', () => {
  for (const check of [null, undefined]) {
    const lines = budgetLines(check, DRAFT)
    assert.deepEqual(lines.map((l) => [l.id, l.tone, l.text, l.share]), [['main', 'info', 'Đang kiểm…', null], ['branch', 'info', 'Đang kiểm…', null]])
  }
})

test('budgetLines for a draft without a flow is one info line, even with a check in hand', () => {
  for (const s of [{}, { 'x:flow': null }, null, undefined]) {
    for (const check of [CHECK(), null]) {
      assert.deepEqual(budgetLines(check, s), [{ id: 'main', text: 'Luồng mặc định có sau khi lưu nháp', tone: 'info', share: null }])
    }
  }
})

test('budgetLines with no branch says so, and with a branch but no cap shows the extra hours without a verdict', () => {
  const none = byId(budgetLines(CHECK({ branchHours: null, branchLimitHours: null, rules: [] }), { 'x:flow': [STEP('a', 'mot-cua')] }))
  assert.deepEqual(none.branch, { id: 'branch', text: 'Không có nhánh xác minh', tone: 'info', share: null })
  const noCap = byId(budgetLines(CHECK({ branchHours: 12.5, branchLimitHours: null, rules: [{ id: 'hours', ok: true }] }), DRAFT)).branch
  assert.deepEqual(noCap, { id: 'branch', text: 'Khi xác minh: thêm 12,5 giờ, không tính vào thời hạn đường chính', tone: 'info', share: null })
})

test('budgetLines: a branch whose hours cannot be read is not a pass', () => {
  for (const branchHours of [null, Number.NaN, Infinity, 'x']) {
    const branch = byId(budgetLines(CHECK({ branchHours }), DRAFT)).branch
    assert.equal(branch.tone, 'info')
    assert.equal(branch.share, null)
    assert.doesNotMatch(branch.text, /NaN|Infinity|undefined/)
  }
})

test('budgetLines without a readable deadline shows the main hours and no verdict', () => {
  for (const limitHours of [null, undefined, 0, -1, Number.NaN, Infinity]) {
    const main = byId(budgetLines(CHECK({ limitHours }), DRAFT)).main
    assert.deepEqual(main, { id: 'main', text: 'Đường chính: 7,5 giờ; thời hạn chưa quy ra giờ được', tone: 'info', share: null })
  }
})

test('budgetLines treats a zero or negative cap like no cap', () => {
  for (const branchLimitHours of [0, -5, Number.NaN, Infinity, undefined]) {
    const branch = byId(budgetLines(CHECK({ branchLimitHours }), DRAFT)).branch
    assert.deepEqual(branch, { id: 'branch', text: 'Khi xác minh: thêm 30 giờ, không tính vào thời hạn đường chính', tone: 'info', share: null })
  }
})

test('budgetLines: zero hours, NaN and Infinity totals never read as a passing line', () => {
  const zero = byId(budgetLines(CHECK({ totalHours: 0, branchHours: 0 }), DRAFT))
  assert.equal(zero.main.tone, 'info', 'an empty main line is no pass')
  assert.equal(zero.main.share, 0)
  assert.equal(zero.main.text, 'Đường chính: 0 / 7,5 giờ')
  assert.equal(zero.branch.tone, 'info', 'a branch on an empty main line is no pass either')
  for (const totalHours of [Number.NaN, Infinity, null, undefined, '7,5']) {
    const lines = budgetLines(CHECK({ totalHours }), DRAFT)
    for (const line of lines) {
      assert.notEqual(line.tone, 'ok')
      assert.doesNotMatch(line.text, /NaN|Infinity|undefined|null/)
      assert.ok(line.share === null || Number.isFinite(line.share))
    }
  }
})

test('budgetLines copes with a check of the wrong shape', () => {
  for (const check of [{}, [], 'x', 5]) {
    for (const line of budgetLines(check, DRAFT)) assert.notEqual(line.tone, 'ok')
  }
  for (const check of [[], 'x']) assert.equal(budgetLines(check, DRAFT)[0].text, 'Đang kiểm…')
  const noRules = { rules: 'x', totalHours: 1, limitHours: 2, branchHours: 1, branchLimitHours: 5 }
  assert.equal(byId(budgetLines(noRules, DRAFT)).branch.tone, 'info')
})

// The shape flow-check answers: limitHours is always sent, a number or null.
const PASSED = { errors: [], rules: [{ id: 'step-count', ok: true }], limitHours: 24 }
test('gateState is never green without a check for this draft, or with an error', () => {
  assert.equal(gateState({ check: PASSED, error: null, differs: [], hasFlow: true, processingTime: 'P1D' }).tone, 'ok')
  assert.deepEqual(gateState({ check: null, error: null, differs: [], hasFlow: true }), { tone: 'info', text: 'Đang kiểm luồng…' })
  assert.deepEqual(gateState({ check: undefined, error: null, differs: [], hasFlow: true }), { tone: 'info', text: 'Đang kiểm luồng…' })
  const failed = gateState({ check: PASSED, error: 'Mạng lỗi', differs: [], hasFlow: true })
  assert.deepEqual(failed, { tone: 'bad', text: 'Chưa kiểm được luồng: Mạng lỗi' })
  assert.deepEqual(gateState({ check: null, error: 'Mạng lỗi', differs: [], hasFlow: true }), failed)
  assert.equal(gateState({ check: PASSED, error: new Error('Hết giờ'), differs: [], hasFlow: true }).text, 'Chưa kiểm được luồng: Hết giờ')
  assert.equal(gateState({ check: PASSED, error: '', differs: [], hasFlow: true }).tone, 'bad', 'an empty message is still an error')
})

test('without a flow the Bộ role reads that a Sở designer must save; the Sở role keeps its sentence', () => {
  const bo = { tone: 'info', text: BO_NO_FLOW }
  for (const check of [null, PASSED]) {
    assert.deepEqual(gateState({ check, error: null, differs: [], hasFlow: false, readOnly: true }), bo)
    assert.equal(gateState({ check, error: null, differs: [], hasFlow: false, readOnly: false }).text, 'Luồng mặc định có sau khi lưu nháp')
    assert.deepEqual(budgetLines(check, {}, { readOnly: true }), [{ id: 'main', text: BO_NO_FLOW, tone: 'info', share: null }])
    assert.deepEqual(budgetLines(check, {}, { readOnly: false }), budgetLines(check, {}))
  }
  assert.deepEqual(gateState({ check: PASSED, error: null, differs: [], hasFlow: true, readOnly: true, processingTime: 'P3D' }),
    gateState({ check: PASSED, error: null, differs: [], hasFlow: true, processingTime: 'P3D' }))
})

test('gateState is never bad for a draft without a flow, whatever else it holds', () => {
  const expected = { tone: 'info', text: 'Luồng mặc định có sau khi lưu nháp' }
  for (const check of [null, PASSED, { errors: ['x'], rules: [{ id: 'hours', ok: false }] }]) {
    for (const error of [null, 'lỗi']) {
      for (const differs of [[], ['a', 'b']]) assert.deepEqual(gateState({ check, error, differs, hasFlow: false }), expected)
    }
  }
})

test('gateState counts what differs from the national layer before the flow errors', () => {
  const bad = { errors: ['a'], rules: [{ id: 'hours', ok: false }] }
  assert.deepEqual(gateState({ check: bad, error: null, differs: ['x', 'y', 'z'], hasFlow: true }), { tone: 'bad', text: 'Khác lớp quốc gia: 3 mục' })
  assert.deepEqual(gateState({ check: PASSED, error: null, differs: ['x'], hasFlow: true }), { tone: 'bad', text: 'Khác lớp quốc gia: 1 mục' })
})

test('gateState names the flow errors, from the errors or from a rule that failed', () => {
  assert.deepEqual(gateState({ check: { errors: ['a', 'b'], rules: [] }, error: null, differs: [], hasFlow: true }), { tone: 'bad', text: 'Rào chắn chưa qua: 2 lỗi luồng' })
  const ruleOnly = gateState({ check: { errors: [], rules: [{ id: 'a', ok: true }, { id: 'branch-hours', ok: false }, { id: 'b', ok: false }] }, error: null, differs: [], hasFlow: true })
  assert.deepEqual(ruleOnly, { tone: 'bad', text: 'Rào chắn chưa qua: 2 lỗi luồng' })
  assert.equal(gateState({ check: { errors: ['a'], rules: [{ id: 'a', ok: false }, { id: 'b', ok: false }, { id: 'c', ok: false }] }, error: null, differs: [], hasFlow: true }).text, 'Rào chắn chưa qua: 3 lỗi luồng')
})

test('gateState passes only a complete check, and tolerates a missing differs', () => {
  // The deadline is the draft's own processingTime, which the page always passes.
  assert.deepEqual(gateState({ check: PASSED, error: null, differs: [], hasFlow: true, processingTime: 'P1D' }), { tone: 'ok', text: 'Rào chắn đã qua' })
  assert.equal(gateState({ check: PASSED, error: null, hasFlow: true, processingTime: 'P1D' }).tone, 'ok')
  assert.equal(gateState({ check: PASSED, error: null, differs: null, hasFlow: true, processingTime: 'P1D' }).tone, 'ok')
  for (const check of [{}, { errors: [] }, { rules: [] }, { errors: 'x', rules: [] }, [], 'ok', 7, true]) {
    assert.equal(gateState({ check, error: null, differs: [], hasFlow: true }).tone, 'info', JSON.stringify(check))
  }
  assert.equal(gateState({}).tone, 'info')
  assert.equal(gateState().tone, 'info')
})

// Same table as BRANCH_STEP_CASES in app/server/layers.test.js: change both together.
const MC = 'mot-cua'
const CC = 'cong-chuc'
const LD = 'lanh-dao'
const BRANCH_STEP_CASES = [
  { name: 'two clerks, two leaders', flow: [['nhan', MC], ['kiem-tra', CC], ['tham-dinh', CC], ['trinh-ky', LD], ['ky', LD], ['tra', MC]], ok: ['kiem-tra', 'tham-dinh'], bad: ['nhan', 'trinh-ky', 'ky', 'tra', 'khong-co'] },
  { name: 'a clerk after signing', flow: [['nhan', MC], ['xet', CC], ['ky', LD], ['sau', CC]], ok: ['xet'], bad: ['ky', 'sau'] },
  { name: 'no sign step', flow: [['nhan', MC], ['a', CC], ['b', CC]], ok: ['a', 'b'], bad: ['nhan'] },
  { name: 'step not named', flow: [['nhan', MC], ['xet', CC], ['ky', LD]], ok: ['xet', undefined, null], bad: [] },
]
const stepsOf = (flow) => flow.map(([ma, vai]) => STEP(ma, vai))
test('branchSteps offers exactly the steps the server accepts for the branch, on the shared cases', () => {
  for (const { name, flow, ok, bad } of BRANCH_STEP_CASES) {
    const offered = branchSteps(stepsOf(flow)).map((s) => s.ma)
    for (const code of ok.filter((c) => typeof c === 'string')) assert.ok(offered.includes(code), `${name}: ${code}`)
    for (const code of bad) assert.ok(!offered.includes(code), `${name}: ${code}`)
    assert.deepEqual(offered, ok.filter((c) => typeof c === 'string'), name)
  }
})

test('with no step named the branch takes the first clerk step, which branchSteps offers first', () => {
  for (const { name, flow, ok } of BRANCH_STEP_CASES.filter((c) => c.ok.includes(undefined))) {
    assert.equal(branchSteps(stepsOf(flow))[0]?.ma, 'xet', name)
  }
})

test('branchSteps returns code and name, in flow order', () => {
  const flow = [{ ma: 'nhan', ten: 'Tiếp nhận', vai: MC }, { ma: 'a', ten: 'Kiểm tra', vai: CC }, { ma: 'b', ten: 'Thẩm định', vai: CC }, { ma: 'ky', ten: 'Ký', vai: LD }]
  assert.deepEqual(branchSteps(flow), [{ ma: 'a', ten: 'Kiểm tra' }, { ma: 'b', ten: 'Thẩm định' }])
})

test('branchSteps reads the last leader step, and the first step of a repeated code as the server does', () => {
  assert.deepEqual(branchSteps(stepsOf([['a', CC], ['b', LD], ['c', CC], ['d', LD], ['e', CC]])).map((s) => s.ma), ['a', 'c'])
  assert.deepEqual(branchSteps(stepsOf([['a', MC], ['a', CC], ['b', CC]])).map((s) => s.ma), ['b'], 'the server finds code a at the Một cửa step')
})

test('branchSteps copes with a half-edited or missing flow', () => {
  for (const flow of [null, undefined, 'x', 5, {}, []]) assert.deepEqual(branchSteps(flow), [])
  assert.deepEqual(branchSteps([null, 7, { vai: CC }, { ma: '', vai: CC }, { ma: 3, vai: CC }, { ma: 'ok', vai: CC }]), [{ ma: 'ok', ten: '' }])
})

const TABS = ['nguyen-lieu', 'thu-tuc', 'xem-truoc']

test('tabAfter moves with the arrows and wraps at both ends', () => {
  assert.equal(tabAfter(TABS, 'nguyen-lieu', 'ArrowRight'), 'thu-tuc')
  assert.equal(tabAfter(TABS, 'xem-truoc', 'ArrowRight'), 'nguyen-lieu')
  assert.equal(tabAfter(TABS, 'thu-tuc', 'ArrowLeft'), 'nguyen-lieu')
  assert.equal(tabAfter(TABS, 'nguyen-lieu', 'ArrowLeft'), 'xem-truoc')
})

test('tabAfter goes to the first and last tab with Home and End', () => {
  assert.equal(tabAfter(TABS, 'thu-tuc', 'Home'), 'nguyen-lieu')
  assert.equal(tabAfter(TABS, 'thu-tuc', 'End'), 'xem-truoc')
  assert.equal(tabAfter(TABS, 'nguyen-lieu', 'Home'), 'nguyen-lieu')
})

test('tabAfter ignores every other key', () => {
  for (const key of ['ArrowUp', 'ArrowDown', 'Enter', ' ', 'Tab', 'a']) assert.equal(tabAfter(TABS, 'thu-tuc', key), null)
})

test('discardQuestion names what leaving would lose', () => {
  assert.deepEqual(discardQuestion({ dirty: true, reading: null }), { title: 'Bỏ các thay đổi chưa lưu?', note: '' })
  const reading = discardQuestion({ dirty: false, reading: 'flow' })
  assert.equal(reading.title, 'Bỏ lần đọc tài liệu đang mở?')
  assert.match(reading.note, /chưa áp dụng vào bản nháp/)
  const both = discardQuestion({ dirty: true, reading: 'form' })
  assert.equal(both.title, 'Bỏ các thay đổi chưa lưu và lần đọc tài liệu đang mở?')
  assert.equal(both.note, reading.note)
})

// Same table as CODE_CASES in app/server/designer.test.js (web/ and server/ may not import each other): change both together.
// [what was typed, what the page sends or null]. The server reads the second column.
const CODE_CASES = [
  [' 1.000894 ', '1.000894'],
  ['1.000894\u200b', '1.000894'],
  ['\ufeff2.000815', '2.000815'],
  ['ABC', null],
  ['ab', null],
  ['a'.repeat(41), null],
  ['1.000894/x', null],
]
test('lookupCode cleans a typed code the way the server reads it', () => {
  for (const [raw, cleaned] of CODE_CASES) assert.equal(lookupCode(raw), cleaned, JSON.stringify(raw))
})

test('lookupCode accepts the length limits, refuses an empty or non-string value, and strips every invisible character', () => {
  assert.equal(lookupCode('abc'), 'abc')
  assert.equal(lookupCode('a'.repeat(40)), 'a'.repeat(40))
  assert.equal(lookupCode(''), null)
  assert.equal(lookupCode(undefined), null)
  assert.equal(lookupCode(null), null)
  assert.equal(lookupCode(12345), null)
  assert.equal(lookupCode('\u2060\u200c'), null)
  for (const mark of ['\u200b', '\u200c', '\u200d', '\u2060', '\ufeff']) assert.equal(lookupCode(`a${mark}b.1`), 'ab.1', JSON.stringify(mark))
  // The server also reads NFC, which maps no non-ASCII character into the code set, so no case here can tell it apart.
  assert.equal(lookupCode('e\u0301abc'), null)
})

const lookupOf = (over = {}) => ({
  code: '1.000894', source: 'national', locked: true, ref: '1.000894/quoc-gia@1.0.0', reviewed: false,
  service: {
    '@type': 'GovernmentService', identifier: '1.000894', name: 'Đăng ký khai sinh',
    serviceType: 'Hộ tịch', provider: 'UBND cấp xã',
    offers: { '@type': 'Offer', price: 0, priceCurrency: 'VND', description: 'Miễn lệ phí' },
    processingTime: 'P1D', documentsRequired: [{ name: ' Tờ khai ', required: true }, { name: 'Giấy chứng sinh', required: false }],
    legislation: ['luat-ho-tich/dieu-16', 'luat-ho-tich/dieu-17'],
    'x:jurisdiction': 'noi-cu-tru', 'dcterms:source': 'https://dichvucong.gov.vn',
  },
  nationalFields: ['identifier', 'name', 'serviceType', 'provider', 'documentsRequired', 'processingTime', 'x:processingTimeNote', 'x:verificationTime', 'x:jurisdiction', 'dcterms:source'],
  citations: [
    { id: 'luat-ho-tich/dieu-16', status: 'ok', label: '60/2014/QH13 – Điều 16. Thẩm quyền', replacedBy: null },
    { id: 'luat-ho-tich/dieu-17', status: 'ok', label: '60/2014/QH13 – Điều 17. Hồ sơ', replacedBy: null },
  ],
  existing: false, status: null,
  ...over,
})

test('isUntouched is true for the blank draft whatever code was typed, and false once anything else changes', () => {
  assert.equal(isUntouched(blank()), true)
  assert.equal(isUntouched({ ...blank(), identifier: '1.000894' }), true)
  assert.equal(isUntouched({ ...blank(), name: 'Khai sinh' }), false)
  assert.equal(isUntouched({ ...blank(), 'x:fields': [{ id: 'a' }] }), false)
  assert.equal(isUntouched({ ...blank(), documentsRequired: [{ name: 'x', required: true }] }), false)
  assert.equal(isUntouched({ ...blank(), offers: { ...blank().offers, price: 10 } }), false)
  assert.equal(isUntouched({ ...blank(), 'x:flow': [] }), false)
  assert.equal(isUntouched({ ...blank(), legislation: ['a/b'] }), false)
})

test('fillFromLookup copies every national value verbatim and keeps the province part of the draft', () => {
  const draft = { ...blank(), identifier: '1.000894', 'x:fields': [{ id: 'ten', label: 'Họ tên', type: 'text', required: true }], 'x:issuesCertificate': true, 'x:processingTimeNote': 'cũ' }
  const lookup = lookupOf()
  const out = fillFromLookup(draft, lookup)
  assert.deepEqual(out.documentsRequired, lookup.service.documentsRequired)
  assert.equal(out.documentsRequired[0].name, ' Tờ khai ')
  assert.deepEqual(out.legislation, lookup.service.legislation)
  assert.deepEqual(out.offers, lookup.service.offers)
  assert.equal(out.name, 'Đăng ký khai sinh')
  assert.equal(out.identifier, '1.000894')
  assert.equal(out.processingTime, 'P1D')
  assert.equal(out['dcterms:source'], 'https://dichvucong.gov.vn')
  assert.deepEqual(out['x:fields'], draft['x:fields'])
  assert.equal(out['x:issuesCertificate'], true)
})

test('fillFromLookup removes a national key the package does not hold, and carries x:verificationTime when it does', () => {
  const draft = { ...blank(), 'x:processingTimeNote': 'cũ', 'x:verificationTime': 'PT1H' }
  const out = fillFromLookup(draft, lookupOf())
  assert.equal(Object.hasOwn(out, 'x:processingTimeNote'), false)
  assert.equal(Object.hasOwn(out, 'x:verificationTime'), false)
  const withTime = fillFromLookup(blank(), lookupOf({ service: { ...lookupOf().service, 'x:verificationTime': 'P5D' } }))
  assert.equal(withTime['x:verificationTime'], 'P5D')
})

test('fillFromLookup leaves the draft and the lookup untouched and shares no object with either', () => {
  const draft = { ...blank(), 'x:fields': [{ id: 'a', label: 'A', type: 'text' }] }
  const lookup = lookupOf()
  const draftBefore = structuredClone(draft)
  const lookupBefore = structuredClone(lookup)
  const out = fillFromLookup(draft, lookup)
  assert.deepEqual(draft, draftBefore)
  assert.deepEqual(lookup, lookupBefore)
  assert.notEqual(out['x:fields'], draft['x:fields'])
  assert.notEqual(out.documentsRequired, lookup.service.documentsRequired)
  assert.notEqual(out.offers, lookup.service.offers)
  assert.notEqual(out.legislation, lookup.service.legislation)
  out.documentsRequired.push({ name: 'z', required: true })
  out.legislation.push('z/z')
  assert.equal(lookup.service.documentsRequired.length, 2)
  assert.equal(lookup.service.legislation.length, 2)
})

test('fillFromLookup resets offers and legislation to blank when the lookup holds none, so an earlier fill does not stay', () => {
  // A second fill from a snapshot without them must not publish the first code's fee and citations on the second code.
  const { offers, legislation, ...rest } = lookupOf().service
  const draft = { ...blank(), legislation: ['a/b'], offers: { '@type': 'Offer', price: 5000, priceCurrency: 'VND', description: 'phí cũ' } }
  const out = fillFromLookup(draft, lookupOf({ source: 'snapshot', locked: false, ref: null, service: rest }))
  assert.deepEqual(out.legislation, [])
  // Kept as a key: the fee field reads s.offers.price.
  assert.deepEqual(out.offers, blank().offers)
  assert.notEqual(out.offers, blank().offers)
})

test('a fill whose answer has no fee says so instead of counting one', () => {
  const { offers, ...rest } = lookupOf().service
  assert.equal(lookupSummary(lookupOf({ service: rest })).text, 'Điền từ gói quốc gia 1.000894/quoc-gia@1.0.0, 2 giấy tờ, chưa có lệ phí, 2 căn cứ')
  assert.match(lookupSummary(lookupOf()).text, /, 2 giấy tờ, lệ phí, /)
})

test('fillFromLookup keeps the typed code when the answer carries none', () => {
  const { identifier, ...rest } = lookupOf().service
  assert.equal(fillFromLookup({ ...blank(), identifier: '1.000894' }, lookupOf({ service: rest })).identifier, '1.000894')
})

test('a snapshot fill reads as a warning that names the missing review and signature', () => {
  const s = lookupSummary(lookupOf({ source: 'snapshot', locked: false, ref: null }))
  assert.equal(s.tone, 'warn')
  assert.equal(s.text, 'Điền từ ảnh chụp đi kèm (chưa thẩm định, không chữ ký), 2 giấy tờ, lệ phí, 2 căn cứ')
})

test('a national fill with every citation in the store is the only ok summary', () => {
  const s = lookupSummary(lookupOf())
  assert.deepEqual(s, { tone: 'ok', text: 'Điền từ gói quốc gia 1.000894/quoc-gia@1.0.0, 2 giấy tờ, lệ phí, 2 căn cứ', missing: [], replaced: [], open: false })
})

test('a missing article is listed, counted and keeps the summary from turning ok', () => {
  const citations = [lookupOf().citations[0], { id: 'luat-ho-tich/dieu-17', status: 'missing', label: null, replacedBy: null }]
  const s = lookupSummary(lookupOf({ citations }))
  assert.equal(s.tone, 'warn')
  assert.equal(s.text, 'Điền từ gói quốc gia 1.000894/quoc-gia@1.0.0, 2 giấy tờ, lệ phí, 2 căn cứ; 1 căn cứ chưa có trong kho điều luật')
  assert.deepEqual(s.missing, [{ id: 'luat-ho-tich/dieu-17', label: 'luat-ho-tich/dieu-17' }])
  assert.deepEqual(s.replaced, [])
})

test('a replaced article is listed with what replaced it and keeps the summary from turning ok', () => {
  const citations = [{ id: 'a/dieu-1', status: 'replaced', label: '1/2020 – Điều 1. Cũ', replacedBy: 'b/dieu-2' }, { id: 'a/dieu-2', status: 'ok', label: 'L – Điều 2. X', replacedBy: null }]
  const s = lookupSummary(lookupOf({ citations }))
  assert.equal(s.tone, 'warn')
  assert.equal(s.text, 'Điền từ gói quốc gia 1.000894/quoc-gia@1.0.0, 2 giấy tờ, lệ phí, 2 căn cứ; 1 căn cứ đã bị thay thế')
  assert.deepEqual(s.replaced, [{ id: 'a/dieu-1', label: '1/2020 – Điều 1. Cũ', replacedBy: 'b/dieu-2' }])
})

test('missing and replaced counts appear together, missing first', () => {
  const citations = [
    { id: 'm/1', status: 'missing', label: null, replacedBy: null },
    { id: 'm/2', status: 'missing', label: null, replacedBy: null },
    { id: 'r/1', status: 'replaced', label: 'R', replacedBy: 'n/1' },
  ]
  assert.match(lookupSummary(lookupOf({ citations })).text, /3 căn cứ; 2 căn cứ chưa có trong kho điều luật; 1 căn cứ đã bị thay thế$/)
})

test('no reference at all is never ok and says so', () => {
  const s = lookupSummary(lookupOf({ citations: [] }))
  assert.equal(s.tone, 'warn')
  assert.equal(s.text, 'Điền từ gói quốc gia 1.000894/quoc-gia@1.0.0, 2 giấy tờ, lệ phí, không có căn cứ nào')
  assert.equal(lookupSummary(lookupOf({ citations: undefined })).tone, 'warn')
})

test('a service with no document list counts zero documents', () => {
  const { documentsRequired, ...rest } = lookupOf().service
  assert.match(lookupSummary(lookupOf({ service: rest })).text, /, 0 giấy tờ, lệ phí,/)
})

test('a lookup that answers with an existing row is not a fill and never reads ok', () => {
  const s = lookupSummary(lookupOf({ source: 'row', locked: false, ref: null, existing: true, status: 'nhap' }))
  assert.equal(s.tone, 'warn')
  assert.doesNotMatch(s.text, /Điền từ/)
  assert.deepEqual([s.missing, s.replaced], [[], []])
  assert.equal(lookupSummary(lookupOf({ source: 'other' })).tone, 'warn')
  assert.doesNotMatch(lookupSummary(lookupOf({ source: 'other' })).text, /Điền từ/)
})

test('a repeated citation id is counted and listed once', () => {
  const dup = { id: 'luat-ho-tich/dieu-17', status: 'missing', label: null, replacedBy: null }
  const ok = lookupOf().citations[0]
  const s = lookupSummary(lookupOf({ citations: [ok, dup, ok, dup, dup] }))
  assert.equal(s.text, 'Điền từ gói quốc gia 1.000894/quoc-gia@1.0.0, 2 giấy tờ, lệ phí, 2 căn cứ; 1 căn cứ chưa có trong kho điều luật')
  assert.deepEqual(s.missing, [{ id: dup.id, label: dup.id }])
  const gone = { id: 'a/dieu-1', status: 'replaced', label: 'L', replacedBy: 'b/dieu-2' }
  assert.equal(lookupSummary(lookupOf({ citations: [ok, gone, gone] })).replaced.length, 1)
  const all = lookupSummary(lookupOf({ citations: [ok, ok, ok] }))
  assert.equal(all.tone, 'ok')
  assert.match(all.text, /, 1 căn cứ$/)
})

test('an existing row is opened, not filled: the summary says so and fillFromLookup returns null', () => {
  // The national version a lookup reads may differ from the base the installation publishes on, so its values must not land on the row.
  for (const source of ['national', 'snapshot', 'row']) {
    const lookup = lookupOf({ source, existing: true, status: 'nhap' })
    const s = lookupSummary(lookup)
    assert.equal(s.tone, 'warn', source)
    assert.equal(s.open, true, source)
    assert.doesNotMatch(s.text, /Điền từ/, source)
    assert.deepEqual([s.missing, s.replaced], [[], []], source)
    assert.equal(fillFromLookup(blank(), lookup), null, source)
  }
  assert.equal(lookupSummary(lookupOf({ source: 'row' })).open, true)
  assert.equal(lookupSummary(lookupOf()).open, false)
  assert.notEqual(fillFromLookup(blank(), lookupOf({ existing: false })), null)
})

test('linkedCode reads ?ma= with the lookup cleaning and ignores anything the server would refuse', () => {
  assert.equal(linkedCode('?ma=1.000894'), '1.000894')
  assert.equal(linkedCode('?ma=%201.000894%E2%80%8B'), '1.000894')
  assert.equal(linkedCode('?x=1&ma=2.000815'), '2.000815')
  for (const search of ['', '?', '?ma=', '?ma=ABC', '?ma=1.000894%2Fx', '?ma=..', `?ma=${'a'.repeat(41)}`, '?code=1.000894']) assert.equal(linkedCode(search), null, search)
})

test('lookupFailure keeps the server sentence and puts plain Vietnamese where there is none', () => {
  const pki = 'Kho khoá chưa sẵn sàng nên chưa kiểm được chữ ký của gói quốc gia đã giữ; thử lại sau ít phút'
  assert.equal(lookupFailure(Object.assign(new Error(pki), { status: 503 })), pki)
  const absent = 'Mã 9.9 không có trong gói quốc gia đã giữ hay ảnh chụp đi kèm. Hãy nhập tay, hoặc lấy gói quốc gia về ở Kho.'
  assert.equal(lookupFailure(Object.assign(new Error(absent), { status: 404 })), absent)
  // A 404 that is not "not found" (a held package whose file is gone) still says what the server said.
  assert.equal(lookupFailure(Object.assign(new Error('Không tìm thấy tệp (đã thử 1 bản)'), { status: 404 })), 'Không tìm thấy tệp (đã thử 1 bản)')
  assert.equal(lookupFailure(Object.assign(new Error('Bạn hỏi hơi nhanh, vui lòng đợi một phút.'), { status: 429 })), 'Bạn hỏi hơi nhanh, vui lòng đợi một phút.')
  assert.equal(lookupFailure(new TypeError('Failed to fetch')), 'Không kết nối được máy chủ, chưa tra được mã.')
  // A lookup the person cut off by changing the viewed day is not a lost connection.
  assert.equal(lookupFailure(Object.assign(new Error('Bạn vừa đổi ngày xem nên yêu cầu này đã bị huỷ. Hãy thử lại.'), { superseded: true })), 'Bạn vừa đổi ngày xem nên yêu cầu này đã bị huỷ. Hãy thử lại.')
  assert.equal(lookupFailure(Object.assign(new Error('Lỗi 502'), { status: 502 })), 'Máy chủ đang bận hoặc tạm dừng, thử lại sau ít phút.')
  assert.equal(lookupFailure(Object.assign(new Error('Lỗi 418'), { status: 418 })), 'Chưa tra được mã (lỗi 418).')
  assert.equal(lookupFailure(Object.assign(new Error('  '), { status: 500 })), 'Máy chủ đang bận hoặc tạm dừng, thử lại sau ít phút.')
})

test('lookupOnDay gives the line and citations as before when the lookup was made for the day viewed', () => {
  const pending = { id: 'luat-ho-tich/dieu-17', status: 'pending', label: null, replacedBy: null, effectiveFrom: '2027-03-01' }
  const lookup = lookupOf({ reviewed: true, citations: [lookupOf().citations[0], pending] })
  for (const day of [null, '2027-03-01']) {
    const shown = lookupOnDay({ code: '1.000894', lookup, day, undo: null }, day)
    assert.deepEqual(shown.line, lookupLine(lookup))
    assert.deepEqual(shown.citations, lookup.citations)
    assert.equal(shown.stale, false)
  }
  const done = lookupOnDay({ lookup: lookupOf({ reviewed: true }), day: null }, null)
  assert.equal(done.line.state, 'done')
})

test('lookupOnDay never shows a lookup made for another day as done, and carries none of its citations', () => {
  const pending = { id: 'luat-ho-tich/dieu-17', status: 'pending', label: null, replacedBy: null, effectiveFrom: '2027-03-01' }
  const lookup = lookupOf({ reviewed: true, citations: [lookupOf().citations[0], pending] })
  for (const [made, viewed] of [[null, '2027-03-01'], ['2027-03-01', null], ['2027-03-01', '2027-04-01']]) {
    const looked = { code: '1.000894', lookup: lookupOf({ reviewed: true }), day: made, undo: { identifier: 'x' }, filled: '{}' }
    const before = JSON.stringify(looked)
    const shown = lookupOnDay(looked, viewed)
    assert.equal(shown.stale, true, `${made} -> ${viewed}`)
    assert.equal(shown.line.state, 'warn')
    assert.equal(shown.line.tone, 'warn')
    assert.equal(shown.line.text, 'Kết quả tra mã theo ngày khác; bấm «Tra mã» lại')
    assert.deepEqual([shown.line.missing, shown.line.replaced, shown.citations], [[], [], []])
    assert.equal(JSON.stringify(looked), before, 'the undo record and the rest of the lookup are untouched')
    assert.deepEqual(citationWarnings(lookupOnDay({ lookup, day: made }, viewed).citations), [])
  }
})

test('lookupOnDay leaves a lookup that opened an existing procedure alone: the day does not change that line', () => {
  const lookup = lookupOf({ reviewed: true, existing: true, status: 'nhap' })
  const shown = lookupOnDay({ lookup, day: null }, '2027-03-01')
  assert.equal(shown.stale, false)
  assert.deepEqual(shown.line, lookupLine(lookup))
  assert.deepEqual(shown.citations, [])
})

test('lookupLine is done only for a reviewed national package with every citation in the store', () => {
  const reviewed = lookupLine(lookupOf({ reviewed: true }))
  assert.equal(reviewed.state, 'done')
  assert.equal(reviewed.text, 'Điền từ gói quốc gia 1.000894/quoc-gia@1.0.0, 2 giấy tờ, lệ phí, 2 căn cứ')
  const unreviewed = lookupLine(lookupOf())
  assert.equal(unreviewed.state, 'warn')
  assert.equal(unreviewed.text, 'Điền từ gói quốc gia 1.000894/quoc-gia@1.0.0, 2 giấy tờ, lệ phí, 2 căn cứ; gói chưa thẩm định')
  const snapshot = lookupLine(lookupOf({ source: 'snapshot', locked: false, ref: null, reviewed: true }))
  assert.equal(snapshot.state, 'warn')
  assert.equal(snapshot.text, 'Điền từ ảnh chụp đi kèm (chưa thẩm định, không chữ ký), 2 giấy tờ, lệ phí, 2 căn cứ')
  const missing = [lookupOf().citations[0], { id: 'luat-ho-tich/dieu-17', status: 'missing', label: null, replacedBy: null }]
  assert.equal(lookupLine(lookupOf({ reviewed: true, citations: missing })).state, 'warn')
  assert.deepEqual(lookupLine(lookupOf({ reviewed: true, citations: missing })).missing, [{ id: 'luat-ho-tich/dieu-17', label: 'luat-ho-tich/dieu-17' }])
  assert.equal(lookupLine(lookupOf({ reviewed: true, citations: [] })).state, 'warn')
  assert.equal(lookupLine(lookupOf({ reviewed: 'true' })).state, 'warn')
  const existing = lookupLine(lookupOf({ reviewed: true, existing: true, status: 'nhap' }))
  assert.equal(existing.state, 'warn')
  assert.doesNotMatch(existing.text, /thẩm định/)
})

const pending = (over = {}) => ({ s: { ...blank(), identifier: '1.000894' }, isNew: true, reading: null, ...over })

test('lookupNext fills or opens a draft that is still blank, and asks once something was typed', () => {
  assert.equal(lookupNext(pending(), '1.000894', lookupOf()), 'fill')
  assert.equal(lookupNext(pending(), '1.000894', lookupOf({ existing: true, status: 'nhap' })), 'open')
  const typed = pending({ s: { ...blank(), identifier: '1.000894', name: 'Đăng ký' } })
  assert.equal(lookupNext(typed, '1.000894', lookupOf()), 'ask-fill')
  assert.equal(lookupNext(typed, '1.000894', lookupOf({ existing: true, status: 'xuat-ban' })), 'ask-open')
  // The code as typed may carry spaces or invisible marks: it is compared as the lookup sent it.
  assert.equal(lookupNext(pending({ s: { ...blank(), identifier: ' 1.000894\u200b' } }), '1.000894', lookupOf()), 'fill')
})

test('lookupNext drops an answer that no longer belongs to the draft on screen', () => {
  assert.equal(lookupNext(pending({ s: null }), '1.000894', lookupOf()), 'drop')
  assert.equal(lookupNext(pending({ isNew: false }), '1.000894', lookupOf()), 'drop')
  assert.equal(lookupNext(pending({ reading: 'flow' }), '1.000894', lookupOf()), 'drop')
  assert.equal(lookupNext(pending({ s: { ...blank(), identifier: '2.000815' } }), '1.000894', lookupOf()), 'drop')
  assert.equal(lookupNext(pending({ s: { ...blank(), identifier: '1.00089' } }), '1.000894', lookupOf({ existing: true })), 'drop')
  // A question answered later checks the draft again without asking whether it is blank.
  assert.equal(lookupFor(pending({ s: { ...blank(), identifier: '1.000894', name: 'Đăng ký' } }), '1.000894'), true)
  assert.equal(lookupFor(pending({ isNew: false }), '1.000894'), false)
  assert.equal(lookupFor(pending({ reading: 'form' }), '1.000894'), false)
})

test('lookupQuestion names the source of a fill and what opening an existing row gives up', () => {
  assert.deepEqual(lookupQuestion('open-existing', { code: '1.000894', lookup: lookupOf({ existing: true }) }),
    { title: 'Mã 1.000894 đã có. Mở thủ tục đó?', note: 'Các ô đã nhập ở thủ tục mới sẽ bỏ.', keep: 'Tiếp tục sửa', go: 'Mở thủ tục đó' })
  assert.deepEqual(lookupQuestion('fill', { code: '1.000894', lookup: lookupOf() }),
    { title: 'Thay các ô đã nhập bằng giá trị từ gói quốc gia 1.000894/quoc-gia@1.0.0?', note: '', keep: 'Hủy', go: 'Thay' })
  assert.equal(lookupQuestion('fill', { code: '1.000894', lookup: lookupOf({ source: 'snapshot', ref: null }) }).title,
    'Thay các ô đã nhập bằng giá trị từ ảnh chụp đi kèm (chưa thẩm định, không chữ ký)?')
  assert.equal(lookupQuestion('fill', { code: '1.000894', lookup: lookupOf({ source: 'constructor' }) }).title, 'Thay các ô đã nhập bằng giá trị từ kết quả tra mã?')
  assert.equal(lookupQuestion('publish', { code: '1.000894', lookup: lookupOf() }), null)
  assert.equal(lookupQuestion('fill', null), null)
})

const published = (extra = {}) => ({
  code: '1.000894', processKey: 'k', ref: '1.000894/hcm@1.0.0', file: '1.000894-hcm-1.0.0.tar.gz', sha256: `sha256:${'a'.repeat(64)}`,
  basedOn: '1.000894/quoc-gia@1.0.0', signer: { status: 'dau-van-tay', fingerprint: 'ab' }, ...extra,
})

test('wardsText names the ward count only when there is one', () => {
  assert.equal(wardsText([{ code: '1' }, { code: '2' }, { code: '3' }]), 'Xuất bản cho 3 phường')
  assert.equal(wardsText([{ code: '1' }]), 'Xuất bản cho 1 phường')
  // An empty list is never «cho 0 phường»: nothing is claimed.
  for (const none of [[], null, undefined, 'x', {}, { length: 168 }]) assert.equal(wardsText(none), 'Xuất bản')
})

test('publishRows lists the package, the file with its link, the hash, the base and the wards', () => {
  assert.deepEqual(publishRows(published(), [{}, {}]), [
    { label: 'Gói', value: '1.000894/hcm@1.0.0' },
    { label: 'Tệp', value: '1.000894-hcm-1.0.0.tar.gz', href: '/packages/1.000894-hcm-1.0.0.tar.gz' },
    { label: 'Mã băm', value: `sha256:${'a'.repeat(64)}` },
    { label: 'Dựa trên', value: '1.000894/quoc-gia@1.0.0' },
    { label: 'Số phường nhận', value: '2 phường' },
  ])
})

test('publishRows is null unless the answer carries a file and a sha256', () => {
  assert.equal(publishRows(published({ sha256: undefined }), []), null)
  assert.equal(publishRows(published({ sha256: '' }), []), null)
  assert.equal(publishRows(published({ file: undefined }), []), null)
  assert.equal(publishRows(published({ sha256: { not: 'a string' } }), []), null)
  for (const empty of [null, undefined, {}, [], 'ok']) assert.equal(publishRows(empty, []), null)
})

test('publishRows says so when there is no national base or no ward list', () => {
  const rows = publishRows(published({ basedOn: null }), null)
  assert.equal(rows.find((r) => r.label === 'Dựa trên').value, 'Không có lớp quốc gia')
  assert.equal(rows.find((r) => r.label === 'Số phường nhận').value, 'Chưa đọc được danh sách phường')
  assert.equal(publishRows(published(), []).find((r) => r.label === 'Số phường nhận').value, 'Chưa đọc được danh sách phường')
  assert.equal(publishRows(published(), undefined).find((r) => r.label === 'Số phường nhận').value, 'Đang đọc danh sách phường…')
  assert.equal(publishRows(published({ ref: undefined }), []).find((r) => r.label === 'Gói').value, '—')
})

test('publishRows links only a file name that is safe in a path', () => {
  for (const file of ['../x.tar.gz', 'a/b.tar.gz', 'a b.tar.gz', '1.0.zip', '.tar.gz', 'x.tar.gz?y=1', 'x.tar.gz#', 'javascript:alert(1).tar.gz']) {
    const row = publishRows(published({ file }), []).find((r) => r.label === 'Tệp')
    assert.equal(row.value, file)
    assert.equal(row.href, undefined, file)
  }
  assert.equal(publishRows(published({ file: '2.000815-dong-nai-1.0.0.tar.gz' }), []).find((r) => r.label === 'Tệp').href, '/packages/2.000815-dong-nai-1.0.0.tar.gz')
})

test('publishRows only ever returns strings to render', () => {
  const rows = publishRows(published({ ref: { a: 1 }, basedOn: { a: 1 } }), [])
  for (const r of rows) assert.equal(typeof r.value, 'string')
})

test('signatureShown accepts only the two shapes SignatureBlock can draw', () => {
  assert.equal(signatureShown({ status: 'dau-van-tay', fingerprint: 'ab' }), true)
  assert.equal(signatureShown({ status: 'chung-thu', cn: 'Sở', chain: ['Sở', 'Gốc'], notAfter: '2027-01-01' }), true)
  for (const bad of [null, undefined, {}, 'x', { status: 'dau-van-tay' }, { status: 'chung-thu', cn: 'Sở' }, { status: 'chung-thu', chain: ['a'] },
    { status: 'chung-thu', cn: 'Sở', chain: 'a' }, { status: 'khac', fingerprint: 'ab' }]) assert.equal(signatureShown(bad), false)
})

// Same table as DURATION_CASES in app/server/designer.test.js (web/ and server/ may not import each other): change both
// together. [processingTime, whether the server's DURATION accepts it].
const DURATION_CASES = [
  ['P5D', true], ['PT8H', true], ['P1W', true], ['P1DT4H', true], ['P1M', true], ['P1Y', true], ['PT30M', true], ['PT45S', true],
  ['', false], ['abc', false], ['P', false], ['PT', false], ['P1DT', false], ['p5d', false], [' P5D', false], ['P5D ', false], ['5D', false],
]
test('gateState is red only for a deadline the server refuses, and never green for one it cannot convert to hours', () => {
  const passed = { errors: [], rules: [{ id: 'deadline', ok: true }], totalHours: 8, limitHours: 24, branchHours: null, branchLimitHours: null }
  assert.equal(gateState({ check: passed, error: null, differs: [], hasFlow: true, processingTime: 'P3D' }).tone, 'ok')
  for (const [processingTime, valid] of DURATION_CASES) {
    for (const limitHours of [null, undefined, 0, -8, Number.NaN, '24']) {
      assert.deepEqual(gateState({ check: { ...passed, limitHours }, error: null, differs: [], hasFlow: true, processingTime }),
        valid ? { tone: 'info', text: 'Thời hạn giải quyết không quy ra giờ làm việc được, chưa kiểm được số giờ' }
          : { tone: 'bad', text: 'Thời hạn giải quyết phải theo ISO 8601, ví dụ P3D' }, `${JSON.stringify(processingTime)} ${limitHours}`)
    }
    // A deadline the server refuses is red even when the hours were read some other way.
    if (!valid) assert.equal(gateState({ check: passed, error: null, differs: [], hasFlow: true, processingTime }).tone, 'bad', JSON.stringify(processingTime))
  }
  assert.equal(gateState({ check: passed, error: null, differs: [], hasFlow: true, processingTime: undefined }).tone, 'bad')
  // The cap is only read when the draft carries one: no cap is fine, an unreadable one is not, and it outranks the info.
  const at = { error: null, differs: [], hasFlow: true, processingTime: 'P3D' }
  assert.equal(gateState({ ...at, check: passed, capped: false }).tone, 'ok')
  assert.deepEqual(gateState({ ...at, check: passed, capped: true }), { tone: 'bad', text: 'Thời hạn khi có xác minh chưa quy ra giờ được' })
  assert.equal(gateState({ ...at, check: { ...passed, limitHours: null }, capped: true, processingTime: 'P1M' }).tone, 'bad')
  assert.equal(gateState({ ...at, check: { ...passed, branchLimitHours: 40 }, capped: true }).tone, 'ok')
  assert.equal(gateState({ ...at, check: { ...passed, branchLimitHours: 0 }, capped: true }).tone, 'ok')
  // What differs from the national layer still comes first.
  assert.match(gateState({ ...at, check: { ...passed, limitHours: null }, differs: ['name'], processingTime: 'abc' }).text, /^Khác lớp quốc gia/)
})

test('lookupFailure says the server took too long when the lookup timed out', () => {
  assert.equal(lookupFailure(new DOMException('signal timed out', 'TimeoutError')), 'Máy chủ trả lời quá lâu, thử lại.')
})

test('withoutLookupQuestion closes a lookup question and leaves the other questions open', () => {
  assert.equal(withoutLookupQuestion('fill'), null)
  assert.equal(withoutLookupQuestion('open-existing'), null)
  assert.equal(withoutLookupQuestion('publish'), 'publish')
  assert.equal(withoutLookupQuestion('discard'), 'discard')
  assert.equal(withoutLookupQuestion(null), null)
})

test('withDefaultFlow adds the saved default flow to the draft as it is now, keeping what was typed during the save', () => {
  const flow = [{ ma: 'tiep-nhan', ten: 'Tiếp nhận', vai: 'mot-cua', so_gio: 8 }]
  const typed = { ...blank(), identifier: '1.000894', name: 'Gõ trong lúc lưu' }
  const out = withDefaultFlow(typed, '1.000894', flow)
  assert.deepEqual(out, { ...typed, 'x:flow': flow })
  assert.notEqual(out['x:flow'], flow, 'a copy: the list row stays as loaded')
  // A draft that has its own flow by now, another procedure, or no draft: left exactly as it is.
  const own = { ...typed, 'x:flow': [] }
  assert.equal(withDefaultFlow(own, '1.000894', flow), own)
  const other = { ...blank(), identifier: '2.000815' }
  assert.equal(withDefaultFlow(other, '1.000894', flow), other)
  assert.equal(withDefaultFlow(null, '1.000894', flow), null)
  assert.equal(withDefaultFlow(typed, '1.000894', undefined), typed)
})

test('withCleanCode files a reading under the code the server accepts, and leaves a clean or invalid code alone', () => {
  const padded = { ...blank(), identifier: ' 1.000894\u200b ' }
  assert.deepEqual(withCleanCode(padded), { ...padded, identifier: '1.000894' })
  const clean = { ...blank(), identifier: '1.000894' }
  assert.equal(withCleanCode(clean), clean)
  const invalid = { ...blank(), identifier: 'AB' }
  assert.equal(withCleanCode(invalid), invalid)
  assert.equal(withCleanCode(null), null)
})

test('focusIsFree lets an error move focus only when nobody is using it', () => {
  const el = (tagName, id = '', inHidden = false) => ({ tagName, id, closest: (sel) => (inHidden && sel.includes('[hidden]') ? {} : null) })
  assert.equal(focusIsFree(null), true)
  assert.equal(focusIsFree(undefined), true)
  assert.equal(focusIsFree(el('BODY')), true)
  assert.equal(focusIsFree(el('H3', 'h-procedure')), true)
  assert.equal(focusIsFree(el('INPUT', 'd-name', true)), true, 'in a panel that is hidden now')
  // Typing in another field, or on a button or the code itself: focus stays where the person is.
  for (const busy of [el('INPUT', 'd-name'), el('TEXTAREA', 'd-fee'), el('BUTTON', 'ws-tab-thu-tuc'), el('INPUT', 'd-code'), el('BUTTON', 'd-lookup'), el('H3', 'h-other')]) {
    assert.equal(focusIsFree(busy), false, `${busy.tagName}#${busy.id}`)
  }
})

test('certificatePreviewBody takes the three keys the server reads and keeps their values as typed', () => {
  const s = { name: ' Cấp giấy ', identifier: 'ab', 'x:certificateValidityMonths': '12', 'x:fields': [{ id: 'a' }], offers: [] }
  assert.deepEqual(certificatePreviewBody(s), { name: ' Cấp giấy ', identifier: 'ab', 'x:certificateValidityMonths': '12' })
})

test('certificatePreviewBody leaves a missing key undefined so the server names it', () => {
  const body = certificatePreviewBody({ name: 'Một tên đủ dài' })
  assert.equal(body.name, 'Một tên đủ dài')
  assert.equal(body.identifier, undefined)
  assert.equal(body['x:certificateValidityMonths'], undefined)
  assert.deepEqual(Object.keys(body), ['name', 'identifier', 'x:certificateValidityMonths'])
  assert.doesNotThrow(() => certificatePreviewBody(null))
})

test('shownTab keeps a tab that is still in the row, and falls back for one that went', () => {
  const four = ['nguyen-lieu', 'thu-tuc', 'xem-truoc', 'chay-thu']
  assert.equal(shownTab(four, 'chay-thu'), 'chay-thu')
  assert.equal(shownTab(four.slice(0, 3), 'chay-thu'), 'thu-tuc')
  assert.equal(shownTab(four.slice(0, 3), 'nguyen-lieu'), 'nguyen-lieu')
})

const pendingCite = (over) => ({ id: 'luat-moi/dieu-3', status: 'pending', label: '99/2026/QH15 – Điều 3. Thẩm quyền', replacedBy: null, effectiveFrom: '2027-03-01', ...over })

test('citationWarnings: a pending citation names its label and its day as dd/mm/yyyy', () => {
  assert.deepEqual(citationWarnings([pendingCite()]), ['Căn cứ chưa có hiệu lực: 99/2026/QH15 – Điều 3. Thẩm quyền (từ 01/03/2027)'])
  assert.deepEqual(citationWarnings([pendingCite({ effectiveFrom: '2026-12-31' })]), ['Căn cứ chưa có hiệu lực: 99/2026/QH15 – Điều 3. Thẩm quyền (từ 31/12/2026)'])
})

test('citationWarnings: a pending citation without a label or a readable day still warns', () => {
  assert.deepEqual(citationWarnings([pendingCite({ label: null, effectiveFrom: null })]), ['Căn cứ chưa có hiệu lực: luat-moi/dieu-3'])
  assert.deepEqual(citationWarnings([pendingCite({ effectiveFrom: 'sau này' })]), ['Căn cứ chưa có hiệu lực: 99/2026/QH15 – Điều 3. Thẩm quyền'])
})

const expiredCite = (over) => ({ id: 'luat-cu/dieu-3', status: 'expired', label: '60/2014/QH13 – Điều 3. Thẩm quyền', replacedBy: null, effectiveTo: '2027-02-28', ...over })

test('citationWarnings: an expired citation names its label and the first day it no longer applies, as dd/mm/yyyy', () => {
  assert.deepEqual(citationWarnings([expiredCite()]), ['Căn cứ đã hết hiệu lực từ 01/03/2027: 60/2014/QH13 – Điều 3. Thẩm quyền'])
  assert.deepEqual(citationWarnings([expiredCite({ effectiveTo: '2026-12-31' })]), ['Căn cứ đã hết hiệu lực từ 01/01/2027: 60/2014/QH13 – Điều 3. Thẩm quyền'])
  assert.deepEqual(citationWarnings([expiredCite({ effectiveTo: '2028-02-28' })]), ['Căn cứ đã hết hiệu lực từ 29/02/2028: 60/2014/QH13 – Điều 3. Thẩm quyền'], 'a leap year has a 29 February')
})

test('citationWarnings: an expired citation without a label or a readable day still warns', () => {
  assert.deepEqual(citationWarnings([expiredCite({ label: null, effectiveTo: null })]), ['Căn cứ đã hết hiệu lực: luat-cu/dieu-3'])
  assert.deepEqual(citationWarnings([expiredCite({ effectiveTo: 'sau này' })]), ['Căn cứ đã hết hiệu lực: 60/2014/QH13 – Điều 3. Thẩm quyền'])
  assert.deepEqual(citationWarnings([expiredCite({ effectiveTo: '2027-02-30' })]), ['Căn cứ đã hết hiệu lực: 60/2014/QH13 – Điều 3. Thẩm quyền'], 'a day that does not exist is not shown')
})

test('citationWarnings: an expired citation keeps a summary from turning ok', () => {
  assert.equal(lookupSummary(lookupOf({ citations: [lookupOf().citations[0], expiredCite()] })).tone, 'warn')
})

test('citationWarnings: an ok citation, no list and a malformed list give none', () => {
  assert.deepEqual(citationWarnings([{ id: 'a/dieu-1', status: 'ok', label: 'L – Điều 1. X', replacedBy: null }]), [])
  assert.deepEqual(citationWarnings([]), [])
  assert.deepEqual(citationWarnings(undefined), [])
  assert.deepEqual(citationWarnings([null, 7, {}]), [])
})

test('citationWarnings keeps the wording the lookup slot had for a missing and a replaced citation', () => {
  const missing = { id: 'luat-ho-tich/dieu-17', status: 'missing', label: null, replacedBy: null }
  const replaced = { id: 'a/dieu-1', status: 'replaced', label: '1/2020 – Điều 1. Cũ', replacedBy: 'b/dieu-2' }
  assert.deepEqual(citationWarnings([missing]), ['Căn cứ chưa có trong kho điều luật: luat-ho-tich/dieu-17'])
  assert.deepEqual(citationWarnings([replaced]), ['Căn cứ đã bị thay thế: 1/2020 – Điều 1. Cũ, thay bằng b/dieu-2'])
  // What replaced it is named by its label when the page knows one, and by a plain phrase when nothing names it.
  assert.deepEqual(citationWarnings([replaced], new Map([['b/dieu-2', '2/2026 – Điều 2. Mới']])), ['Căn cứ đã bị thay thế: 1/2020 – Điều 1. Cũ, thay bằng 2/2026 – Điều 2. Mới'])
  assert.deepEqual(citationWarnings([{ ...replaced, replacedBy: null }]), ['Căn cứ đã bị thay thế: 1/2020 – Điều 1. Cũ, thay bằng văn bản khác'])
})

test('citationWarnings keeps the order of the citations and counts a repeated article once', () => {
  const ok = { id: 'a/dieu-2', status: 'ok', label: 'L – Điều 2. X', replacedBy: null }
  const missing = { id: 'm/1', status: 'missing', label: null, replacedBy: null }
  const lines = citationWarnings([pendingCite(), ok, missing, pendingCite(), missing])
  assert.deepEqual(lines, ['Căn cứ chưa có hiệu lực: 99/2026/QH15 – Điều 3. Thẩm quyền (từ 01/03/2027)', 'Căn cứ chưa có trong kho điều luật: m/1'])
})

test('citationWarnings does not change a summary: a pending citation keeps it from turning ok', () => {
  const citations = [lookupOf().citations[0], pendingCite()]
  assert.equal(lookupSummary(lookupOf({ citations })).tone, 'warn')
})
