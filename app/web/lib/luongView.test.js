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
import { LUONG_IDLE, canSubmit, citizenSteps, dropStep, headLines, luongKey, luongReducer, pathSummary, hoursRuler, stepsText, unlabeledForks, wrap } from './luongView.js'

const run = (events, from = LUONG_IDLE) => events.reduce(luongReducer, from)
const lanes = [{ id: 'mot-cua', name: 'Bộ phận một cửa', color: 0 }, { id: 'cong-chuc', name: 'Công chức được phân công', color: 1 }]
const hours = [1, 1, 3, 1, 1, 1, null]
const qt01 = () => ({
  lanes,
  steps: hours.map((h, i) => ({
    id: `b${i + 1}`, kind: i === 0 ? 'start' : i === 6 ? 'end' : 'task', title: `Bước ${i + 1}`,
    lane: i === 0 || i === 6 ? 'mot-cua' : 'cong-chuc',
    time: h === null ? { text: 'Theo giấy hẹn', hours: null, days: null } : { text: `${h} giờ`, hours: h, days: null },
    next: i < 6 ? [{ to: `b${i + 2}` }] : [], status: 'ai',
  })),
})
const done = (luong = qt01(), errors = []) => ({ t: 'done', luong, errors, provider: 'ollama' })

test('reset drops the streamed steps, done replaces everything', () => {
  const s = qt01().steps
  const mid = run([{ t: 'start', provider: 'claude' }, { t: 'step', step: s[0] }, { t: 'step', step: s[1] }])
  assert.equal(mid.steps.length, 2)
  assert.equal(luongReducer(mid, { t: 'reset' }).steps.length, 0)
  const end = luongReducer(mid, done())
  assert.equal(end.steps.length, 7)
  assert.equal(end.status, 'done')
  assert.equal(luongReducer(mid, { t: 'error', code: 'x', message: 'm' }).status, 'error')
})

test('keep all steps makes canSubmit true; errors or an unkept step block it', () => {
  let s = run([done()])
  assert.equal(canSubmit(s), false)
  for (const st of s.steps) s = luongReducer(s, { t: 'keep', id: st.id })
  assert.equal(canSubmit(s), true)
  assert.equal(canSubmit({ ...s, errors: ['Lỗi'] }), false)
  assert.equal(canSubmit(luongReducer(s, { t: 'edit', id: 'b2', patch: { title: 'Mới' } })), true)
})

test('edit marks edited and merges only allowed fields; keep leaves edited alone', () => {
  const s = luongReducer(run([done()]), { t: 'edit', id: 'b3', patch: { title: 'Đổi', time: { text: '2 ngày' }, status: 'kept', id: 'zz' } })
  const b3 = s.steps[2]
  assert.deepEqual([b3.title, b3.status, b3.id, b3.time.text, b3.time.hours, b3.time.days], ['Đổi', 'edited', 'b3', '2 ngày', null, null])
  const same = luongReducer(run([done()]), { t: 'edit', id: 'b3', patch: { time: { text: '3 giờ' } } })
  assert.equal(same.steps[2].time.hours, 3, 'an unchanged time text keeps its number')
  assert.equal(luongReducer(s, { t: 'keep', id: 'b3' }).steps[2].status, 'edited')
})

test('keep gives a step the auto-fix reopened its «edited» back and drops the marker', () => {
  const luong = qt01()
  luong.steps[2] = { ...luong.steps[2], wasEdited: true }
  let s = run([done(luong)])
  for (const st of s.steps) s = luongReducer(s, { t: 'keep', id: st.id })
  assert.equal(s.steps[2].status, 'edited')
  assert.equal('wasEdited' in s.steps[2], false)
  assert.equal(s.steps[1].status, 'kept')
  assert.equal(canSubmit(s), true)
})

test('drop joins the steps before to the steps after; undo restores', () => {
  const s0 = run([done(), { t: 'select', id: 'b3' }])
  const s = luongReducer(s0, { t: 'drop', id: 'b3' })
  assert.equal(s.steps.length, 6)
  assert.deepEqual(s.steps.find((x) => x.id === 'b2').next, [{ to: 'b4' }])
  assert.equal(s.selected, null)
  const back = luongReducer(s, { t: 'undo' })
  assert.equal(back.steps.length, 7)
  assert.equal(back.selected, 'b3')
  assert.deepEqual(luongReducer(back, { t: 'undo' }), back)
})

test('drop removes an emptied lane and keeps decision labels', () => {
  const l = { lanes, steps: [
    { id: 'a', kind: 'start', title: 'a', lane: 'mot-cua', time: {}, next: [{ to: 'b', label: 'Đạt' }], status: 'kept' },
    { id: 'b', kind: 'task', title: 'b', lane: 'cong-chuc', time: {}, next: [{ to: 'c' }], status: 'kept' },
    { id: 'c', kind: 'end', title: 'c', lane: 'mot-cua', time: {}, next: [], status: 'kept' }] }
  const s = luongReducer(run([done(l)]), { t: 'drop', id: 'b' })
  assert.deepEqual(s.steps[0].next, [{ to: 'c', label: 'Đạt' }])
  assert.deepEqual(s.lanes.map((x) => x.id), ['mot-cua'])
})

test('pathSummary of QT01: 8 hours, one step without a number, slowest is step 3', () => {
  assert.deepEqual(pathSummary(qt01()), { hours: 8, missing: 1, slowest: 'b3', aiSteps: [], gates: 0 })
  assert.deepEqual(pathSummary({ steps: [] }), { hours: 0, missing: 0, slowest: null, aiSteps: [], gates: 0 })
})

test('pathSummary follows the first branch, counts days as 8 hours and stops on a cycle', () => {
  const l = { steps: [
    { id: 'a', kind: 'start', time: { hours: null, days: 1 }, next: [{ to: 'b', label: 'Đạt' }, { to: 'z', label: 'Không' }] },
    { id: 'b', kind: 'decision', time: { hours: 2, days: null }, next: [{ to: 'a', label: 'Lại' }, { to: 'z' }] },
    { id: 'z', kind: 'end', time: { hours: 50, days: null }, next: [] }] }
  // b's first branch goes back to a (already on the path), so the path goes on through its second branch to z.
  assert.deepEqual(pathSummary(l), { hours: 60, missing: 0, slowest: 'z', aiSteps: [], gates: 0 })
  const loop = { steps: [{ id: 'a', kind: 'start', time: { hours: 1, days: null }, next: [{ to: 'b' }] }, { id: 'b', kind: 'task', time: { hours: 2, days: null }, next: [{ to: 'a' }] }] }
  assert.equal(pathSummary(loop).hours, 3)
})

test('stepsText gives one sentence per step', () => {
  const s = run([done(), { t: 'keep', id: 'b3' }])
  const t = stepsText(s)
  assert.equal(t[2], 'Bước 3, Công chức được phân công, 3 giờ, đã giữ, tiếp theo Bước 4')
  assert.equal(t[0], 'Bước 1, Bộ phận một cửa, 1 giờ, AI đề xuất, tiếp theo Bước 2')
  assert.equal(t[6], 'Bước 7, Bộ phận một cửa, Theo giấy hẹn, AI đề xuất')
})

test('stepsText ends the sentence of a fork with no label with the question the badge asks', () => {
  const l = { lanes: [], steps: [
    { id: 'a', kind: 'task', title: 'A', next: [{ to: 'b' }, { to: 'c' }] },
    { id: 'b', kind: 'task', title: 'B', next: [] }, { id: 'c', kind: 'task', title: 'C', next: [] }] }
  assert.match(stepsText(l)[0], /tiếp theo Bước 2, Bước 3, Hồ sơ đi đường nào\?$/)
  assert.doesNotMatch(stepsText(l)[1], /đường nào/)
})

test('citizenSteps lists the steps of the một cửa lane', () => {
  assert.deepEqual(citizenSteps(qt01()), [{ title: 'Bước 1', note: '1 giờ' }, { title: 'Bước 7', note: 'Theo giấy hẹn' }])
  assert.deepEqual(citizenSteps({ lanes: [{ id: 'x', name: 'Phòng' }], steps: [{ id: 'a', lane: 'x', title: 'a' }] }), [])
})

test('luongKey maps keys to reducer events through cardKey', () => {
  const s = run([done(), { t: 'select', id: 'b3' }])
  const k = (key, extra = {}) => luongKey({ key, onCard: true, ...extra }, s)
  assert.deepEqual(k('ArrowDown'), { t: 'select', id: 'b4' })
  assert.deepEqual(k('ArrowUp'), { t: 'select', id: 'b2' })
  assert.deepEqual(k('Enter'), { t: 'keep', id: 'b3' })
  assert.deepEqual(k('Delete'), { t: 'drop', id: 'b3' })
  assert.deepEqual(k('F2'), { t: 'edit', id: 'b3' })
  assert.deepEqual(k('e'), { t: 'edit', id: 'b3' })
  assert.equal(k('Delete', { editing: true }), null)
  assert.equal(k('Enter', { onCard: false }), null)
  assert.equal(luongReducer(s, { t: 'edit', id: 'b3' }), s)
})

test('an error puts back the last good steps, so partial steps never reach a revise', () => {
  const good = run([done()])
  const s = qt01().steps
  const failed = run([{ t: 'start', provider: 'claude', fresh: true }, { t: 'step', step: s[0] }, { t: 'error', code: 'x', message: 'm' }], good)
  assert.deepEqual([failed.status, failed.error.code], ['done', 'x'])
  assert.equal(failed.steps.length, 7)
  assert.equal(canSubmit(luongReducer(failed, { t: 'saved', errors: [] })), false, 'steps still ai')
  assert.equal(failed.steps[0].status, 'ai')
  // A first sketch that fails leaves nothing behind.
  const first = run([{ t: 'start', fresh: true }, { t: 'step', step: s[0] }, { t: 'error', code: 'x', message: 'm' }])
  assert.deepEqual([first.steps, first.lanes, first.status], [[], [], 'error'])
  // A call that failed before any stream started leaves the chart alone.
  assert.deepEqual([luongReducer(good, { t: 'error', code: 'y', message: 'm' }).steps.length, luongReducer(good, { t: 'error', code: 'y', message: 'm' }).status], [7, 'done'])
  // A sketch in progress shows only its own steps.
  assert.equal(run([{ t: 'start', fresh: true }], good).steps.length, 0)
})

test('saved refreshes the errors from the server', () => {
  const s = run([done(qt01(), ['Còn 7 bước chưa giữ'])])
  assert.deepEqual(luongReducer(s, { t: 'saved', errors: [] }).errors, [])
  assert.deepEqual(luongReducer(s, { t: 'saved', errors: ['Một lỗi khác'] }).errors, ['Một lỗi khác'])
})

test('edit with newLane reuses a lane of that name or adds one, and undo takes it back', () => {
  const s0 = run([done()])
  const reused = luongReducer(s0, { t: 'edit', id: 'b3', patch: { newLane: '  bộ phận   MỘT cửa ' } })
  assert.equal(reused.steps[2].lane, 'mot-cua')
  const added = luongReducer(s0, { t: 'edit', id: 'b3', patch: { newLane: 'Văn thư' } })
  const lane = added.lanes.find((l) => l.name === 'Văn thư')
  assert.deepEqual([added.steps[2].lane, lane.color], [lane.id, 2])
  assert.equal(luongReducer(added, { t: 'undo' }).lanes.length, 2)
  assert.equal(luongReducer(s0, { t: 'edit', id: 'zz', patch: { newLane: 'X' } }), s0)
})

test('wrap fills lines greedily and ends a cut title with an ellipsis', () => {
  assert.deepEqual(wrap('Tiếp nhận hồ sơ', 18, 2), ['Tiếp nhận hồ sơ'])
  assert.deepEqual(wrap('Thẩm định, xử lý hồ sơ và dự thảo', 14, 2), ['Thẩm định, xử', 'lý hồ sơ và d…'])
  assert.deepEqual(wrap('Siêu_dài_không_có_khoảng_trắng', 10, 2), ['Siêu_dài_…'])
  assert.deepEqual(wrap('', 10, 2), [])
})

test('structure errors clear once the officer keeps, edits or drops a step', () => {
  const failed = run([done(qt01(), ['Bước b3 trỏ tới bước không có'])])
  assert.equal(luongReducer(failed, { t: 'keep', id: 'b1' }).errors.length, 0)
  assert.equal(luongReducer(failed, { t: 'edit', id: 'b1', patch: { title: 'Mới' } }).errors.length, 0)
  assert.equal(luongReducer(failed, { t: 'drop', id: 'b3' }).errors.length, 0)
  const all = qt01().steps.map((s) => ({ t: 'keep', id: s.id }))
  assert.equal(canSubmit(run(all, failed)), true)
})

test('reset names the provider the sketch fell back to', () => {
  const s = run([{ t: 'start', provider: 'claude' }, { t: 'step', step: qt01().steps[0] }, { t: 'reset', provider: 'ollama' }])
  assert.equal(s.provider, 'ollama')
  assert.equal(run([{ t: 'start', provider: 'claude' }, { t: 'reset' }]).provider, 'claude')
})

const T0 = { text: null, hours: null, days: null }
const aiChart = () => ({
  lanes,
  steps: [
    { id: 'a', kind: 'start', title: 'Nộp', lane: 'mot-cua', time: { text: '1 giờ', hours: 1, days: null }, next: [{ to: 'b' }], status: 'kept' },
    { id: 'b', kind: 'ai', does: 'soan', title: 'Soạn', lane: 'tro-ly-ai', time: { text: 'khoảng 2 phút', hours: null, days: null }, next: [{ to: 'c' }], status: 'kept' },
    { id: 'c', kind: 'gate', title: 'Duyệt', lane: 'cong-chuc', time: { text: '2 giờ', hours: 2, days: null }, next: [{ to: 'd' }], status: 'kept' },
    { id: 'd', kind: 'end', title: 'Xong', lane: 'mot-cua', time: T0, next: [], status: 'kept' },
  ],
})

test('pathSummary skips ai steps in hours and missing and lists them', () => {
  assert.deepEqual(pathSummary(aiChart()), { hours: 3, missing: 1, slowest: 'c', aiSteps: [2], gates: 1 })
})

test('toAi turns a task into an ai step and adds a gate after it', () => {
  const s = run([done(), { t: 'toAi', id: 'b3', does: 'doc-giay' }])
  const ai = s.steps.find((x) => x.id === 'b3')
  assert.equal(ai.kind, 'ai')
  assert.equal(ai.does, 'doc-giay')
  assert.equal(ai.lane, 'tro-ly-ai')
  assert.deepEqual(ai.time, { text: 'khoảng 2 phút', hours: null, days: null })
  assert.equal(ai.status, 'edited')
  assert.deepEqual(ai.next, [{ to: 'g1' }])
  assert.deepEqual(s.steps.find((x) => x.id === 'g1'), {
    id: 'g1', kind: 'gate', title: 'Xác nhận kết quả AI', lane: 'cong-chuc', next: [{ to: 'b4' }], time: T0, status: 'edited',
    src: { source: null, from: null, to: null, quote: '' },
  })
  assert.ok(s.lanes.some((l) => l.id === 'tro-ly-ai' && l.color === 6))
})

test('toAi adds no gate when the next step already is one', () => {
  const s = run([done(aiChart()), { t: 'edit', id: 'b', patch: { kind: 'task' } }, { t: 'toAi', id: 'b', does: 'soan' }])
  assert.equal(s.steps.length, 4)
  assert.equal(s.steps.find((x) => x.id === 'b').kind, 'ai')
})

test('toAi can be undone', () => {
  const s = run([done(), { t: 'toAi', id: 'b3', does: 'soan' }, { t: 'undo' }])
  assert.deepEqual(s.steps, qt01().steps)
  assert.deepEqual(s.lanes, lanes)
})

test('editing an ai step to a task moves it out of the AI lane', () => {
  const s = run([done(aiChart()), { t: 'edit', id: 'b', patch: { kind: 'task' } }])
  const b = s.steps.find((x) => x.id === 'b')
  assert.equal(b.kind, 'task')
  assert.equal('does' in b, false)
  assert.equal(b.lane, 'mot-cua')
  assert.ok(!s.lanes.some((l) => l.id === 'tro-ly-ai'))
  const back = run([{ t: 'edit', id: 'b', patch: { kind: 'ai' } }], s)
  assert.equal(back.steps.find((x) => x.id === 'b').lane, 'tro-ly-ai')
  assert.equal(back.steps.find((x) => x.id === 'b').does, 'doc-giay')
})

test('stepsText says an ai step and a gate in words', () => {
  const t = stepsText({ ...aiChart(), lanes: [...lanes, { id: 'tro-ly-ai', name: 'Trợ lý AI', color: 6 }] })
  assert.match(t[1], /^Bước 2, AI: Đọc giấy tờ|^Bước 2, AI: Soạn kết quả, thông báo, khoảng 2 phút/)
  assert.match(t[2], /^Bước 3, cổng người chốt, Công chức được phân công, 2 giờ/)
})

test('stepsText writes hours with a decimal comma', () => {
  const luong = { lanes: [{ id: 'l', name: 'Vai' }], steps: [{ id: 'a', kind: 'task', title: 'A', lane: 'l', time: { hours: 0.5, days: null, text: null }, next: [], status: 'kept' }] }
  assert.match(stepsText(luong)[0], /0,5 giờ/)
})

test('a step without an id does not loop pathSummary', { timeout: 1000 }, () => {
  assert.equal(pathSummary({ steps: [{ id: 's', kind: 'start', next: [] }, { next: [] }] }).missing, 2)
})

test('headLines speaks plainly and drops empty lines', () => {
  assert.deepEqual(headLines({ hours: 24, missing: 0, aiSteps: [], gates: 0 }), ['Tổng 24 giờ làm việc'])
  assert.deepEqual(headLines({ hours: 8.5, missing: 1, aiSteps: [3, 5], gates: 2 }),
    ['Tổng 8,5 giờ làm việc (1 bước chưa ghi thời gian)', 'AI làm bước 3, 5', '2 chỗ cán bộ xác nhận'])
})

const wst = (id, kind, next) => ({ id, kind, title: id, lane: 'mot-cua', next, status: 'kept' })
const wfork = (kind, next) => ({ lanes, steps: [wst('s', 'start', [{ to: 'a' }]), wst('a', kind, next), wst('b', 'end', []), wst('c', 'end', [])], selected: null })

test('unlabeledForks matches the server rule', () => {
  assert.deepEqual(unlabeledForks(wfork('task', [{ to: 'b' }, { to: 'c' }])), ['a'])
  assert.deepEqual(unlabeledForks(wfork('task', [{ to: 'b', label: 'Đủ' }, { to: 'c', label: 'Thiếu' }])), [])
  assert.deepEqual(unlabeledForks(wfork('decision', [{ to: 'b' }, { to: 'c' }])), [])
})

test('dropStep never joins a step into an unlabeled fork', () => {
  const l = { lanes, steps: [wst('a', 'start', [{ to: 'b' }]), wst('b', 'task', [{ to: 'c' }, { to: 'd' }]), wst('c', 'end', []), wst('d', 'end', [])], selected: null }
  const out = dropStep(l, 'b')
  assert.deepEqual(out.steps.find((s) => s.id === 'a').next, [])
  assert.deepEqual(unlabeledForks(out), [])
  const chain = { lanes, steps: [wst('a', 'start', [{ to: 'b' }]), wst('b', 'task', [{ to: 'c' }]), wst('c', 'end', [])], selected: null }
  assert.deepEqual(dropStep(chain, 'b').steps.find((s) => s.id === 'a').next, [{ to: 'c' }])
})

test('hoursRuler: a tick for every 8 hours of the main path and the slowest step named', () => {
  const step = (id, kind, hours, to) => ({ id, kind, title: `Bước ${id}`, time: { hours }, next: to ? [{ to }] : [] })
  const r = hoursRuler({ steps: [step('a', 'start', 4, 'b'), step('b', 'task', 8, 'c'), step('c', 'end', 12)] })
  assert.equal(r.total, 24)
  assert.deepEqual(r.marks, [{ at: 8, label: '1 ngày' }, { at: 16, label: '2 ngày' }, { at: 24, label: '3 ngày' }])
  assert.equal(r.text, 'Đường chính mất khoảng 24 giờ làm việc; bước tốn nhất: "Bước c"')
  assert.deepEqual(hoursRuler({ steps: [] }).marks, [])
})
