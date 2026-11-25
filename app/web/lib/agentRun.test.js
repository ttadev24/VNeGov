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
import { PART_OF_STEP, RUN_IDLE, STEP_TITLES, busyParts, fmtMs, reviewPart, runReducer, skipText } from './agentRun.js'
import { REVISE_25_11, RUN_25_11, ev } from './agentFixtures.js'

// The page hands the reducer to React, so a state once returned must never change: every fold runs on frozen states.
const freeze = (value) => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) Object.values(Object.freeze(value)).forEach(freeze)
  return value
}
const fold = (events, from = RUN_IDLE) => events.reduce((state, event) => freeze(runReducer(state, event)), from)
const stepItems = (state) => state.items.filter((i) => i.kind === 'step')
const runsOf = (state, step) => stepItems(state).filter((i) => i.step === step).map((i) => i.run)

test('the run of 25/11 ends xong with 3 todo lines', () => {
  const state = fold(RUN_25_11)
  assert.equal(state.status, 'xong')
  assert.equal(state.todo.length, 3)
  assert.deepEqual(state.todo.map((t) => t.part), ['giay-to', 'quy-tac', 'quy-trinh'])
  assert.equal(state.steps.trich_can_cu.state, 'bo-qua')
  assert.equal(state.steps.tu_sua_cau_truc.fix.rule, 'thieu-ket-thuc-mot')
  assert.equal(state.model, 'qwen3:4b-instruct')
  assert.equal(state.provider, 'local')
  assert.equal(state.lastSeq, 46)
  assert.equal(state.startedAt, RUN_25_11[0].at)
  assert.deepEqual(state.files, RUN_25_11[0].data.files)
  assert.equal(state.items[0].kind, 'start')
  assert.deepEqual(state.items.at(-1), { kind: 'end', seq: 46, at: RUN_25_11.at(-1).at, status: 'xong', todo: state.todo, error: null })
})

test('items keep the order the events came in', () => {
  const state = fold(RUN_25_11)
  const started = stepItems(state).filter((i) => i.run.state !== 'bo-qua')
  assert.deepEqual(started.map((i) => i.step), [
    'tra_ma_thu_tuc', 'doc_to_khai', 'tra_dieu_luat', 'phac_quy_trinh', 'de_xuat_quy_tac',
    'kiem_cau_truc', 'tu_sua_cau_truc', 'kiem_lai_cau_truc', 'kiem_goi',
  ])
  assert.deepEqual(state.items.map((i) => i.seq), [...state.items.map((i) => i.seq)].sort((a, b) => a - b))
})

test('a skipped step has its own card where the skip came', () => {
  const state = fold(RUN_25_11)
  const item = stepItems(state)[1]
  assert.deepEqual([item.step, item.seq, item.run.state, item.run.because], ['trich_can_cu', 6, 'bo-qua', 'khong-co-tep'])
  assert.equal(item.run.startAt, item.run.endAt)
  assert.equal(state.steps.trich_can_cu, item.run)
})

test('a step keeps what started it and what it ended with', () => {
  const state = fold(RUN_25_11)
  const run = state.steps.doc_to_khai
  assert.equal(run, runsOf(state, 'doc_to_khai')[0])
  assert.deepEqual(
    [run.state, run.tool, run.startAt, run.endAt, run.ms, run.progress],
    ['xong', 'doc_to_khai', RUN_25_11[6].at, RUN_25_11[16].at, 5751, 'Đang đọc mẫu tờ khai'],
  )
  assert.equal(run.skills[0].name, 'doc-mau-to-khai')
  assert.equal(run.summary, RUN_25_11[16].data.summary)
  assert.equal(run.data.count, 5)
  assert.deepEqual(run.sources, RUN_25_11[16].data.sources)
})

test('a failed step keeps the code, the sentence and the way out', () => {
  const error = { code: 'file-expired', message: 'Tệp đã hết hạn.', hint: 'Thả lại tệp.' }
  const state = fold([...RUN_25_11.slice(0, 8), ev(9, 'step.error', { step: 'doc_to_khai', ...error })])
  assert.equal(state.steps.doc_to_khai.state, 'loi')
  assert.deepEqual(state.steps.doc_to_khai.error, error)
  assert.equal(runsOf(state, 'doc_to_khai')[0], state.steps.doc_to_khai)
})

test('busy parts while doc_to_khai runs', () => {
  assert.deepEqual(busyParts(fold(RUN_25_11.slice(0, 8))), new Set(['giay-to', 'thong-tin']))
  assert.deepEqual(busyParts(fold(RUN_25_11.slice(0, 10))), new Set(['giay-to']))
})

test('a message starts a pass', () => {
  const state = fold(REVISE_25_11, fold(RUN_25_11))
  const { prompt } = REVISE_25_11[0].data
  assert.deepEqual(state.passes, [{ seq: 47, label: 'message', text: prompt }])
  assert.deepEqual(state.items.filter((i) => i.seq === 47), [
    { kind: 'pass', seq: 47, at: REVISE_25_11[0].at, label: 'message', text: prompt },
    { kind: 'answer', seq: 47, at: REVISE_25_11[0].at, prompt },
  ])
  assert.equal(state.status, 'xong')
  assert.equal(state.todo.length, 4)
  const checks = runsOf(state, 'kiem_cau_truc')
  assert.equal(checks.length, 2)
  // The second pass must leave the first card as it was.
  assert.deepEqual(checks[0].data.errors, ['Cần ít nhất một bước kết thúc.'])
  assert.equal(state.steps.kiem_cau_truc, checks[1])
  assert.equal(state.steps.kiem_lai_cau_truc.data.errors.length, 1)
})

test('an answered question waits, then starts a pass named by the choice', () => {
  const ask = ev(3, 'ask', { id: 'mode', question: 'Phác lại?', choices: [{ id: 'full', label: 'Phác lại từ đầu' }, { id: 'missing', label: 'Làm phần còn thiếu' }] })
  const waiting = fold([...RUN_25_11.slice(0, 2), ask])
  assert.equal(waiting.status, 'cho')
  assert.deepEqual(waiting.items.at(-1), { kind: 'ask', seq: 3, at: ask.at, ...ask.data })
  const state = fold([ev(4, 'answer', { id: 'mode', choice: 'missing' })], waiting)
  assert.equal(state.status, 'chay')
  assert.deepEqual(state.passes, [{ seq: 4, label: 'answer', text: 'Làm phần còn thiếu' }])
  assert.equal(state.items.at(-1).kind, 'answer')
  assert.equal(state.items.at(-1).choice, 'missing')
})

test('a retry pass has no marker', () => {
  const state = fold([ev(47, 'step.start', { step: 'doc_to_khai', tool: 'doc_to_khai', skills: [] })], fold(RUN_25_11))
  assert.deepEqual(state.passes.at(-1), { seq: 47, label: 'retry', text: '' })
  assert.equal(state.status, 'chay')
  assert.deepEqual(state.items.slice(-2).map((i) => i.kind), ['pass', 'step'])
  assert.deepEqual(runsOf(state, 'doc_to_khai').map((r) => r.state), ['xong', 'chay'])
})

test('a retry that begins with a skip is marked once', () => {
  const state = fold([
    ev(47, 'step.skip', { step: 'doc_to_khai', because: 'da-co' }),
    ev(48, 'step.start', { step: 'kiem_goi', tool: 'kiem_goi', skills: [] }),
  ], fold(RUN_25_11))
  assert.equal(state.status, 'chay')
  assert.deepEqual(state.passes, [{ seq: 47, label: 'retry', text: '' }])
  assert.deepEqual(state.items.slice(-3).map((i) => [i.kind, i.seq]), [['pass', 47], ['step', 47], ['step', 48]])
})

test('a retry that first closes an interrupted step is still marked', () => {
  const lost = fold([...RUN_25_11.slice(0, 8), ev(9, 'run.error', { code: 'bff-restart' })])
  const state = fold([
    ev(10, 'step.error', { step: 'doc_to_khai', code: 'interrupted', message: 'Bị dừng.', hint: 'Thử lại.' }),
    ev(11, 'step.start', { step: 'doc_to_khai', tool: 'doc_to_khai', skills: [] }),
  ], lost)
  assert.deepEqual(state.passes, [{ seq: 11, label: 'retry', text: '' }])
  assert.deepEqual(runsOf(state, 'doc_to_khai').map((r) => r.state), ['loi', 'chay'])
})

test('cancel stops running steps', () => {
  const state = fold([...RUN_25_11.slice(0, 8), ev(9, 'run.cancel', {})])
  assert.equal(state.status, 'huy')
  assert.equal(state.steps.doc_to_khai.state, 'dung')
  assert.equal(runsOf(state, 'doc_to_khai')[0].state, 'dung')
  assert.equal(state.steps.tra_ma_thu_tuc.state, 'xong')
  assert.equal(state.items.at(-1).status, 'huy')
})

// A restart of the server writes run.error alone. The server still takes a retry of the steps left open, and only a
// failed card offers one.
test('a run lost with the server leaves its running steps failed as interrupted', () => {
  const state = fold([...RUN_25_11.slice(0, 8), ev(9, 'run.error', { code: 'bff-restart' })])
  assert.equal(state.status, 'loi')
  assert.equal(state.steps.doc_to_khai.state, 'loi')
  assert.equal(state.steps.doc_to_khai.error.code, 'interrupted')
  assert.equal(runsOf(state, 'doc_to_khai')[0], state.steps.doc_to_khai)
  assert.deepEqual(busyParts(state), new Set())
  assert.deepEqual(state.items.at(-1).error, { code: 'bff-restart' })
})

test('every step of the two passes has a title and a place in the parts', () => {
  const steps = [...RUN_25_11, ...REVISE_25_11].map((e) => e.data.step).filter(Boolean)
  for (const step of steps) assert.ok(STEP_TITLES[step] && PART_OF_STEP[step], step)
  assert.equal(Object.keys(STEP_TITLES).length, 11)
  assert.deepEqual(Object.keys(PART_OF_STEP).sort(), Object.keys(STEP_TITLES).sort())
})

test('only the steps that leave something to review name a part', () => {
  assert.deepEqual(
    Object.keys(STEP_TITLES).flatMap((step) => (reviewPart(step) ? [[step, reviewPart(step)]] : [])).sort(),
    [['de_xuat_quy_tac', 'quy-tac'], ['doc_to_khai', 'giay-to'], ['phac_quy_trinh', 'quy-trinh'], ['sua_quy_trinh', 'quy-trinh'], ['tu_sua_cau_truc', 'quy-trinh']],
  )
  assert.equal(reviewPart('x'), null)
})

test('skip reasons', () => {
  assert.equal(skipText('trich_can_cu', 'khong-co-tep'), 'Không có tệp quyết định công bố')
  assert.equal(skipText('doc_to_khai', 'khong-co-tep'), 'Không có tệp mẫu tờ khai')
  assert.equal(skipText('phac_quy_trinh', 'khong-co-tep'), 'Không có tệp quy trình nội bộ')
  assert.equal(skipText('phac_quy_trinh', 'da-co'), 'Phần này đã có, bạn chọn làm phần còn thiếu')
  assert.equal(skipText('de_xuat_quy_tac', 'khong-co-can-cu'), 'Chưa tìm thấy căn cứ pháp lý')
  assert.equal(skipText('kiem_cau_truc', 'khong-co-quy-trinh'), 'Chưa có quy trình để kiểm')
  assert.equal(skipText('de_xuat_quy_tac', 'doc_to_khai', (s) => STEP_TITLES[s]), 'Vì việc «Đọc mẫu tờ khai» không xong')
  assert.equal(skipText('tu_sua_cau_truc', 'kiem_cau_truc'), 'Vì việc «Kiểm cấu trúc quy trình» không xong')
  assert.equal(skipText('x', 'xyz'), '')
  assert.equal(skipText('x', 'khong-co-tep'), '')
  assert.equal(skipText('x', 'toString'), '')
})

test('fmtMs', () => {
  assert.equal(fmtMs(7), '7 ms')
  assert.equal(fmtMs(5751), '5,8 s')
  assert.equal(fmtMs(16521), '16,5 s')
})
