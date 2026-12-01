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
import { RUN_IDLE, runReducer } from './agentRun.js'
import { REVISE_25_11, RUN_25_11, ev } from './agentFixtures.js'
import { traceWait, waterfall } from './waterfall.js'

const fold = (events, from = RUN_IDLE) => events.reduce(runReducer, from)
const rowOf = (trace, step) => trace.rows.find((row) => row.step === step)
const at = (event) => Date.parse(event.at) - Date.parse(RUN_25_11[0].at)

test('the run of 25/11 gives a row to each step, a skipped one as a point', () => {
  const trace = waterfall(fold(RUN_25_11))
  assert.equal(trace.rows.length, 10)
  const skipped = rowOf(trace, 'trich_can_cu')
  // A skipped step never started, so no event names its tool.
  assert.deepEqual([skipped.state, skipped.from, skipped.to, skipped.tool], ['bo-qua', at(RUN_25_11[5]), skipped.from, null])
  assert.ok(rowOf(trace, 'doc_to_khai').from < rowOf(trace, 'tra_dieu_luat').to, 'the two steps ran side by side')
  assert.deepEqual(trace.rules, [])
  assert.equal(trace.start, Date.parse(RUN_25_11[0].at))
  assert.equal(trace.end, Date.parse(RUN_25_11.at(-1).at))
})

test('a row holds its step, its tool, its time and the title of the step', () => {
  const view = fold(RUN_25_11)
  const row = rowOf(waterfall(view), 'kiem_lai_cau_truc')
  const item = view.items.find((i) => i.step === 'kiem_lai_cau_truc')
  assert.deepEqual(row, {
    itemSeq: item.seq, step: 'kiem_lai_cau_truc', tool: 'kiem_cau_truc', state: 'xong',
    from: at(RUN_25_11[36]), to: at(RUN_25_11[37]), ms: 1, label: 'Kiểm lại cấu trúc quy trình',
  })
})

test('a running step has no end yet', () => {
  const trace = waterfall(fold(RUN_25_11.slice(0, 8)))
  assert.equal(rowOf(trace, 'doc_to_khai').to, null)
  assert.equal(rowOf(trace, 'doc_to_khai').ms, null)
  assert.equal(trace.end - trace.start, at(RUN_25_11[7]))
})

test('a chat sentence draws a rule before the steps it started', () => {
  const trace = waterfall(fold(REVISE_25_11, fold(RUN_25_11)))
  assert.deepEqual(trace.rules.map(({ label }) => ({ label })), [{ label: 'Bạn nhắn: Gộp bước 1 và bước 2 thành mộ…' }])
  const after = trace.rows.slice(10)
  assert.ok(after.length > 0)
  assert.ok(after.every((row) => row.from > trace.rules[0].at))
  assert.ok(trace.rows.slice(0, 10).every((row) => row.from < trace.rules[0].at))
})

test('an answered ask names the choice, and a short sentence is not cut', () => {
  const asked = fold([
    RUN_25_11[0],
    ev(2, 'ask', { id: 'mode', question: 'Bạn chọn?', choices: [{ id: 'full', label: 'Phác lại từ đầu' }] }),
    ev(3, 'answer', { id: 'mode', choice: 'full' }),
    ev(4, 'run.done', { todo: [] }),
    ev(5, 'answer', { id: 'message', prompt: 'Gộp hai bước' }),
  ])
  assert.deepEqual(waterfall(asked).rules.map((rule) => rule.label), ['Bạn chọn: Phác lại từ đầu', 'Bạn nhắn: Gộp hai bước'])
})

test('a retry is «Thử lại», and names its step only when this page sent it', () => {
  const lost = fold([...RUN_25_11.slice(0, 8), ev(9, 'run.error', { code: 'bff-restart' })])
  const view = fold([
    ev(10, 'step.start', { step: 'doc_to_khai', tool: 'doc_to_khai', skills: [] }),
    ev(11, 'step.done', { step: 'doc_to_khai', summary: '', data: {}, sources: [], ms: 1 }),
    ev(12, 'run.done', { todo: [] }),
    ev(13, 'step.start', { step: 'tra_dieu_luat', tool: 'tra_dieu_luat', skills: [] }),
  ], lost)
  assert.deepEqual(waterfall(view).rules.map((rule) => rule.label), ['Thử lại', 'Thử lại'])
  assert.deepEqual(waterfall(view, { step: 'tra_dieu_luat', after: 12 }).rules.map((rule) => rule.label), ['Thử lại', 'Thử lại: Tra điều luật'])
})

test('a page with no run has an empty trace', () => {
  assert.deepEqual(waterfall(RUN_IDLE), { start: 0, end: 0, rows: [], rules: [] })
})

test('a trace with no row says why: the run cannot be read, it is being read, or it has no step yet', () => {
  const run = { id: 'r' }
  assert.equal(traceWait({ code: 'x', listed: true, run, items: 0, trouble: true }), 'trouble')
  assert.equal(traceWait({ code: 'x', listed: false, run: null, items: 0, trouble: false }), 'reading')
  assert.equal(traceWait({ code: 'x', listed: true, run, items: 0, trouble: false }), 'reading')
  assert.equal(traceWait({ code: 'x', listed: true, run, items: 2, trouble: false }), 'empty')
  assert.equal(traceWait({ code: 'x', listed: true, run: null, items: 0, trouble: false }), 'empty')
  // A new procedure has no code yet, so no list to wait for.
  assert.equal(traceWait({ code: null, listed: false, run: null, items: 0, trouble: false }), 'empty')
})
