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
import {
  PART_OF_STEP, REREAD_MS, RUN_IDLE, STEP_TITLES, busyParts, canAnswer, draftHeld, earlierRuns, failedParts, reloadsFor, canRetry, endLine, fixSentences, fmtMs,
  canShowEarlier, errorHint, newsLine, stepTitle, toolName, reviewPart, runHolds, runLine, runReducer, skipText, submitShut, watchesWaiting,
} from './agentRun.js'
import { REVISE_25_11, RUN_25_11, ev } from './agentFixtures.js'
import { fmtDateTime } from './helpers.js'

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
  assert.deepEqual(state.todo.map((t) => t.part), ['to-khai', 'quy-tac', 'quy-trinh'])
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
  assert.deepEqual(busyParts(fold(RUN_25_11.slice(0, 8))), new Set(['thong-tin', 'to-khai']))
  assert.deepEqual(busyParts(fold(RUN_25_11.slice(0, 10))), new Set(['to-khai']))
})

test('failed parts are those of the steps whose latest try failed', () => {
  const state = fold([...RUN_25_11.slice(0, 8), ev(9, 'step.error', { step: 'doc_to_khai', message: 'Lỗi' })])
  assert.deepEqual(failedParts(state), new Set(['to-khai']))
  assert.deepEqual(failedParts(fold([ev(10, 'step.start', { step: 'doc_to_khai', tool: 'doc_to_khai' })], state)), new Set())
  assert.deepEqual(failedParts(fold(RUN_25_11)), new Set())
})

test('a step that ends says what the page reads again', () => {
  const nothing = { draft: [], tabs: [], citations: false, check: false }
  assert.deepEqual(reloadsFor('tra_ma_thu_tuc'), { draft: ['thong-tin', 'to-khai', 'giay-to'], tabs: [], citations: true, check: true })
  assert.deepEqual(reloadsFor('doc_to_khai'), { draft: ['to-khai'], tabs: [], citations: false, check: true })
  assert.deepEqual(reloadsFor('sua_quy_trinh', { steps: [] }), { draft: [], tabs: ['quy-trinh'], citations: false, check: true })
  assert.deepEqual(reloadsFor('de_xuat_quy_tac'), { draft: [], tabs: ['quy-tac'], citations: false, check: true })
  // The tools of these steps only read (access 'read' on the server), so nothing they did is read again, the check neither.
  for (const step of ['trich_can_cu', 'tra_dieu_luat', 'kiem_cau_truc', 'kiem_lai_cau_truc', 'kiem_goi']) assert.deepEqual(reloadsFor(step, {}), nothing, step)
  assert.deepEqual(reloadsFor('tu_sua_cau_truc', { fixes: [] }), nothing)
  assert.deepEqual(reloadsFor('tu_sua_cau_truc', { fixes: [{ rule: 'ket-thuc' }] }), { draft: [], tabs: ['quy-trinh'], citations: false, check: true })
  // A step this page does not know may have written anything the check reads.
  assert.deepEqual(reloadsFor('khong_co'), { draft: [], tabs: [], citations: false, check: true })
})

// A check of the structure only reads the chart: reading it again would tell an officer with an edit not saved that the
// assistant wrote a new one.
test('the workflow part reads its chart again only after a step that drew it', () => {
  assert.deepEqual(reloadsFor('phac_quy_trinh', { steps: [] }).tabs, ['quy-trinh'])
  assert.deepEqual(reloadsFor('sua_quy_trinh', { steps: [] }).tabs, ['quy-trinh'])
  assert.deepEqual(reloadsFor('tu_sua_cau_truc', { fixes: [{ rule: 'ket-thuc' }] }).tabs, ['quy-trinh'])
  assert.deepEqual(reloadsFor('tu_sua_cau_truc', { fixes: [] }).tabs, [])
  assert.deepEqual(reloadsFor('tu_sua_cau_truc', null).tabs, [])
  assert.deepEqual(reloadsFor('kiem_cau_truc', { errors: ['x'] }).tabs, [])
  assert.deepEqual(reloadsFor('kiem_lai_cau_truc', { errors: [] }).tabs, [])
})

test('the page keeps its own writes of the draft back while the assistant may be writing it', () => {
  const none = new Set()
  assert.equal(draftHeld({ busy: none, stale: false, fresh: false, going: false }), false)
  assert.equal(draftHeld({ busy: new Set(['thong-tin']), stale: false, fresh: false, going: true }), true)
  assert.equal(draftHeld({ busy: new Set(['to-khai']), stale: false, fresh: false, going: true }), true)
  assert.equal(draftHeld({ busy: new Set(['quy-trinh']), stale: false, fresh: false, going: true }), false)
  // A step ended, its part is free, but what it wrote is not read back yet.
  assert.equal(draftHeld({ busy: none, stale: true, fresh: false, going: false }), true)
  // A new procedure the assistant is creating: the page must not create it too.
  assert.equal(draftHeld({ busy: none, stale: false, fresh: true, going: true }), true)
  assert.equal(draftHeld({ busy: none, stale: false, fresh: true, going: false }), false)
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

test('a retry closing a step lost with the server leaves the end it already had', () => {
  const lost = fold([...RUN_25_11.slice(0, 8), ev(9, 'run.error', { code: 'bff-restart' })])
  const state = fold([
    ev(10, 'step.error', { step: 'doc_to_khai', code: 'interrupted', message: 'Bị dừng.', hint: 'Thử lại.' }, '2026-11-25T16:00:00.000Z'),
  ], lost)
  assert.equal(state.steps.doc_to_khai.endAt, lost.steps.doc_to_khai.endAt)
  assert.equal(state.steps.doc_to_khai.error.message, 'Bị dừng.')
})

test('every step of the two passes has a title and a place in the parts', () => {
  const steps = [...RUN_25_11, ...REVISE_25_11].map((e) => e.data.step).filter(Boolean)
  for (const step of steps) assert.ok(STEP_TITLES[step] && PART_OF_STEP[step], step)
  assert.equal(Object.keys(STEP_TITLES).length, 13)
  assert.deepEqual(Object.keys(PART_OF_STEP).sort(), Object.keys(STEP_TITLES).sort())
})

test('only the steps that leave something to review name a part', () => {
  assert.deepEqual(
    Object.keys(STEP_TITLES).flatMap((step) => (reviewPart(step) ? [[step, reviewPart(step)]] : [])).sort(),
    [['de_xuat_quy_tac', 'quy-tac'], ['doc_to_khai', 'to-khai'], ['phac_buoc_nguoi_dan', 'quy-trinh'], ['phac_quy_trinh', 'quy-trinh'], ['sua_quy_trinh', 'quy-trinh'], ['trich_giay_to', 'giay-to'], ['tu_sua_cau_truc', 'quy-trinh']],
  )
  assert.equal(reviewPart('x'), null)
})

test('the second structure check has something to review only while it finds errors', () => {
  assert.equal(reviewPart('kiem_lai_cau_truc', { errors: ['Cần ít nhất một bước kết thúc.'] }), 'quy-trinh')
  assert.equal(reviewPart('kiem_lai_cau_truc', { errors: [] }), null)
  assert.equal(reviewPart('kiem_lai_cau_truc', null), null)
  assert.equal(reviewPart('kiem_cau_truc', { errors: ['Cần ít nhất một bước kết thúc.'] }), null)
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

test('a skip reason never reads «undefined» when the title list does not know the step', () => {
  assert.equal(skipText('de_xuat_quy_tac', 'doc_to_khai', () => undefined), 'Vì việc «Đọc mẫu tờ khai» không xong')
})

test('an answer to an ask without choices keeps the choice as its words', () => {
  const state = fold([ev(1, 'ask', { id: 'mode', question: 'Làm gì?' }), ev(2, 'answer', { id: 'mode', choice: 'missing' })])
  assert.equal(state.passes.at(-1).text, 'missing')
})

test('the end line counts what was left for the officer who ran it, and for someone else', () => {
  const end = fold(RUN_25_11).items.at(-1)
  assert.deepEqual(endLine(end, true), { text: 'Còn 3 việc trước khi trình', todo: end.todo })
  assert.equal(endLine(end, false).text, 'Lúc lượt chạy xong, còn 3 việc')
  assert.equal(endLine({ ...end, todo: [] }, true).text, 'Không còn việc nào trước khi trình')
  assert.equal(endLine({ ...end, todo: [] }, false).text, 'Lúc lượt chạy xong, không còn việc nào')
})

test('the end line of an earlier pass keeps its own list', () => {
  const ends = fold([...RUN_25_11, ...REVISE_25_11]).items.filter((i) => i.kind === 'end')
  assert.deepEqual(ends.map((end) => endLine(end, true).todo.length), [3, 4])
})

test('the end line says why there is no list, a stop or an error', () => {
  const end = (events) => endLine(fold(events).items.at(-1), true)
  assert.deepEqual(end([ev(1, 'run.done', { todo: null })]), { text: 'Chưa kiểm được gói, bạn mở từng phần để xem', todo: [] })
  assert.deepEqual(end([ev(1, 'run.cancel', {})]), { text: 'Đã dừng', todo: [] })
  assert.equal(end([ev(1, 'run.error', { code: 'internal', message: 'Hệ thống gặp sự cố.' })]).text, 'Lượt chạy bị lỗi. Hệ thống gặp sự cố.')
  assert.equal(end([ev(1, 'run.error', { code: 'moi' })]).text, 'Lượt chạy bị lỗi.')
})

test('a run lost with a restart of the server gets its own sentence, with the way on for its officer', () => {
  const end = fold([ev(1, 'run.error', { code: 'bff-restart' })]).items.at(-1)
  assert.equal(endLine(end, false).text, 'Lượt chạy bị ngắt vì máy chủ khởi động lại.')
  assert.equal(endLine(end, true).text, 'Lượt chạy bị ngắt vì máy chủ khởi động lại. Bạn bấm «Thử lại» ở thẻ bị lỗi, hoặc bắt đầu «Lượt mới».')
})

test('only the last ask of a waiting run of the officer takes an answer', () => {
  const ask = (seq) => ev(seq, 'ask', { id: 'mode', question: 'Làm gì?', choices: [{ id: 'full', label: 'Phác lại từ đầu' }] })
  const waiting = fold([ask(1), ev(2, 'answer', { id: 'mode', choice: 'full' }), ask(3)])
  const [first, last] = waiting.items.filter((i) => i.kind === 'ask')
  assert.equal(canAnswer(waiting, last, true), true)
  assert.equal(canAnswer(waiting, first, true), false)
  assert.equal(canAnswer(waiting, last, false), false)
  const answered = fold([ev(4, 'answer', { id: 'mode', choice: 'full' })], waiting)
  assert.equal(canAnswer(answered, last, true), false)
})

test('a retry is offered on the latest failed card of an ended run of the officer', () => {
  const failed = [ev(1, 'step.start', { step: 'de_xuat_quy_tac', tool: 'de_xuat_quy_tac' }), ev(2, 'step.error', { step: 'de_xuat_quy_tac', message: 'Lỗi' })]
  const running = fold(failed)
  assert.equal(canRetry(running, stepItems(running)[0], true), false)
  const ended = fold([ev(3, 'run.done', { todo: null })], running)
  assert.equal(canRetry(ended, stepItems(ended)[0], true), true)
  assert.equal(canRetry(ended, stepItems(ended)[0], false), false)
  const again = fold([ev(4, 'step.start', { step: 'de_xuat_quy_tac', tool: 'de_xuat_quy_tac' }), ev(5, 'step.error', { step: 'de_xuat_quy_tac', message: 'Lỗi' }), ev(6, 'run.done', { todo: null })], ended)
  assert.deepEqual(stepItems(again).map((item) => canRetry(again, item, true)), [false, true])
  const done = fold(RUN_25_11)
  assert.equal(stepItems(done).some((item) => canRetry(done, item, true)), false)
})

test('the card of an auto-fix gets the sentences said about it, and only those of its own pass', () => {
  const state = fold(RUN_25_11)
  const card = stepItems(state).find((i) => i.step === 'tu_sua_cau_truc')
  assert.deepEqual(fixSentences(state.items, card), [state.items.find((i) => i.key === 'tu-sua').text])
  const revised = fold(REVISE_25_11, state)
  const [first, second] = stepItems(revised).filter((i) => i.step === 'tu_sua_cau_truc')
  assert.equal(fixSentences(revised.items, first).length, 1)
  assert.deepEqual(fixSentences(revised.items, second), [])
})

test('the line of an earlier run says when, whose and its state in words', () => {
  const row = { id: 'r1', created_by: 'chuyenvien.an', started_at: '2026-11-24T02:05:00.000Z', mine: true }
  const words = { chay: 'Đang chạy', cho: 'Chờ bạn', xong: 'Xong', loi: 'Lỗi', huy: 'Đã dừng' }
  for (const [status, text] of Object.entries(words)) {
    assert.equal(runLine({ ...row, status }), `${fmtDateTime(row.started_at)} · chuyenvien.an · ${text}`)
  }
  assert.notEqual(fmtDateTime(row.started_at), '')
})

test('a waiting run of someone else waits for its own officer, not for the one who reads the line', () => {
  const row = { id: 'r1', created_by: 'chuyenvien.khac', started_at: '2026-11-24T02:05:00.000Z', status: 'cho', mine: false }
  assert.equal(runLine(row), `${fmtDateTime(row.started_at)} · chuyenvien.khac · Chờ trả lời`)
})

test('only a step that runs, or a wait of the officer\'s own run, holds the page back', () => {
  assert.equal(runHolds({ status: 'chay', mine: true }), true)
  assert.equal(runHolds({ status: 'chay', mine: false }), true)
  assert.equal(runHolds({ status: 'cho', mine: true }), true)
  // Another officer's question, or the Lãnh đạo's view of one: nothing writes until its own officer answers.
  assert.equal(runHolds({ status: 'cho', mine: false }), false)
  for (const status of ['idle', 'xong', 'loi', 'huy']) assert.equal(runHolds({ status, mine: true }), false)
})

test('the sentence that shuts «Trình duyệt» while a run goes says what the reader can do', () => {
  assert.equal(submitShut({ status: 'chay', mine: true, by: 'chuyenvien.an' }), 'Trợ lý chưa xong lượt chạy: chờ xong hoặc dừng lượt rồi mới trình duyệt.')
  assert.equal(submitShut({ status: 'cho', mine: true, by: 'chuyenvien.an' }), 'Trợ lý đang chờ bạn trả lời: trả lời hoặc dừng lượt rồi mới trình duyệt.')
  // The reader cannot stop someone else's run, and the page opens again once it waits or ends.
  assert.equal(submitShut({ status: 'chay', mine: false, by: 'chuyenvien.khac' }), 'Trợ lý đang làm lượt của chuyenvien.khac: chờ việc đang chạy xong rồi mới trình duyệt.')
  assert.equal(submitShut({ status: 'cho', mine: false, by: 'chuyenvien.khac' }), null)
  for (const status of ['idle', 'xong', 'loi', 'huy']) assert.equal(submitShut({ status, mine: true, by: 'x' }), null)
})

test('a run waiting on someone else is read again now and then, no more than once in 10 s', () => {
  assert.equal(watchesWaiting({ status: 'cho', mine: false }), true)
  // The officer's own wait moves on with their own answer, which opens the stream again.
  assert.equal(watchesWaiting({ status: 'cho', mine: true }), false)
  for (const status of ['idle', 'chay', 'xong', 'loi', 'huy']) assert.equal(watchesWaiting({ status, mine: false }), false)
  assert.ok(REREAD_MS >= 10000)
})

test('the earlier runs are those besides the one on show, the oldest first', () => {
  // As the server lists them: the latest first.
  const runs = Object.freeze([{ id: 'c' }, { id: 'b' }, { id: 'a' }])
  assert.deepEqual(earlierRuns(runs, 'c').map((r) => r.id), ['a', 'b'])
  // A run opened by choice need not be the latest one: it is not listed twice.
  assert.deepEqual(earlierRuns(runs, 'b').map((r) => r.id), ['a', 'c'])
  assert.deepEqual(earlierRuns([{ id: 'c' }], 'c'), [])
  assert.deepEqual(earlierRuns([], null), [])
})

test('the status region tells a step that ends or fails, a question and the end of the run', () => {
  const tell = (events, mine = true, who = 'chuyenvien.an') => {
    const view = fold(events)
    return newsLine(view, events.at(-1), mine, who)
  }
  const begun = [ev(1, 'run.start', { agent: 'dung-thu-tuc', model: 'm', provider: 'local', files: [] }), ev(2, 'step.start', { step: 'phac_quy_trinh', tool: 'phac_quy_trinh', skills: [] })]
  assert.equal(tell([...begun, ev(3, 'step.done', { step: 'phac_quy_trinh', summary: 'Đã phác 7 bước.', data: {}, sources: [], ms: 1 })]), 'Xong: Phác quy trình')
  assert.equal(tell([...begun, ev(3, 'step.error', { step: 'phac_quy_trinh', code: 'internal', message: 'Hệ thống gặp sự cố.' })]), 'Lỗi: Phác quy trình. Hệ thống gặp sự cố.')
  const ask = ev(3, 'ask', { id: 'mode', question: 'Bạn muốn làm gì?', choices: [] })
  assert.equal(tell([...begun, ask]), 'Trợ lý đang chờ bạn: Bạn muốn làm gì?')
  assert.equal(tell([...begun, ask], false, 'chuyenvien.khac'), 'Trợ lý đang chờ chuyenvien.khac trả lời: Bạn muốn làm gì?')
  const left = [{ kind: 'quy-tac', part: 'quy-tac', message: 'Còn đề xuất chưa rà.' }]
  assert.equal(tell([...begun, ev(3, 'run.done', { todo: left })]), 'Còn 1 việc trước khi trình')
  assert.equal(tell([...begun, ev(3, 'run.cancel', {})]), 'Đã dừng')
  assert.equal(tell([...begun, ev(3, 'run.error', { code: 'bff-restart' })], false), 'Lượt chạy bị ngắt vì máy chủ khởi động lại.')
  // Everything else is in the log only.
  for (const event of [begun[1], ev(3, 'say', { key: 'x', text: 'Chào bạn' }), ev(3, 'step.progress', { step: 'phac_quy_trinh', text: '…' })]) {
    assert.equal(newsLine(fold([...begun.slice(0, 1), event]), event, true, 'x'), null)
  }
})

test('only the reader\'s own earlier run that still goes or waits can be put on show', () => {
  const row = (status, mine) => ({ id: 'r', created_by: 'x', started_at: '2026-11-24T02:05:00.000Z', status, mine })
  assert.equal(canShowEarlier(row('chay', true), true), true)
  assert.equal(canShowEarlier(row('cho', true), true), true)
  assert.equal(canShowEarlier(row('cho', false), true), false)
  // The Lãnh đạo only reads: none of their view acts on a run.
  assert.equal(canShowEarlier(row('cho', true), false), false)
  for (const status of ['xong', 'loi', 'huy']) assert.equal(canShowEarlier(row(status, true), true), false)
})

test('a hint that sends the officer to «Thử lại» shows only beside that button', () => {
  const interrupted = { code: 'interrupted', message: 'Việc này bị dừng giữa chừng vì hệ thống gặp sự cố.', hint: 'Bấm «Thử lại» để làm lại việc này.' }
  assert.equal(errorHint(interrupted, true), interrupted.hint)
  assert.equal(errorHint(interrupted, false), null)
  const model = { code: 'ai-no-model', message: 'Máy AI chưa có mô hình.', hint: 'Báo quản trị viên cài mô hình cho máy AI.' }
  assert.equal(errorHint(model, false), model.hint)
  assert.equal(errorHint({ code: 'x', message: 'y' }, true), null)
  assert.equal(errorHint(null, true), null)
})

const TOOLS = [
  { name: 'kiem_cau_truc', title: 'Kiểm cấu trúc quy trình' },
  { name: 'trich_can_cu', title: 'Trích căn cứ (tên trong registry)' },
]

test('a card takes its title from the declared tool of its step, else from the titles of the page', () => {
  assert.equal(stepTitle({ id: 'trich_can_cu', tool: 'trich_can_cu' }, TOOLS), 'Trích căn cứ (tên trong registry)')
  // A skipped step never started, but its id is the name of its tool.
  assert.equal(stepTitle({ id: 'trich_can_cu', tool: null }, TOOLS), 'Trích căn cứ (tên trong registry)')
  // The second check runs the tool of the first: the tool's title would drop «lại».
  assert.equal(stepTitle({ id: 'kiem_lai_cau_truc', tool: 'kiem_cau_truc' }, TOOLS), 'Kiểm lại cấu trúc quy trình')
  assert.equal(stepTitle({ id: 'doc_to_khai', tool: 'doc_to_khai' }, null), 'Đọc mẫu tờ khai')
  assert.equal(stepTitle({ id: 'khong_co', tool: null }, TOOLS), 'khong_co')
})

test('the tool a card names is the one its step ran, or none for a skipped step whose id names no tool', () => {
  assert.equal(toolName({ id: 'kiem_lai_cau_truc', tool: 'kiem_cau_truc' }, TOOLS), 'kiem_cau_truc')
  assert.equal(toolName({ id: 'trich_can_cu', tool: null }, TOOLS), 'trich_can_cu')
  assert.equal(toolName({ id: 'kiem_lai_cau_truc', tool: null }, TOOLS), null)
  // Before the declaration is read, a skipped step names no tool rather than a wrong one.
  assert.equal(toolName({ id: 'trich_can_cu', tool: null }, null), null)
})

test('the tools of papers and citizen steps lock their part and leave it to review', () => {
  assert.deepEqual(PART_OF_STEP.trich_giay_to, ['giay-to'])
  assert.deepEqual(PART_OF_STEP.phac_buoc_nguoi_dan, ['quy-trinh'])
  assert.equal(reviewPart('trich_giay_to', {}), 'giay-to')
  assert.equal(reviewPart('phac_buoc_nguoi_dan', {}), 'quy-trinh')
  assert.equal(stepTitle({ id: 'trich_giay_to' }, null), 'Trích giấy tờ phải nộp')
  assert.equal(skipText('trich_giay_to', 'khong-co-tep'), 'Không có tệp quy trình nội bộ hay quyết định công bố')
})
