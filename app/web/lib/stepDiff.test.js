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
import { REVISE_25_11, RUN_25_11, S7, S7end, S8 } from './agentFixtures.js'
import { baselineFor, diffLines, diffSteps, latestRevision, revisionBase, revisionLines } from './stepDiff.js'

const patch = (steps, id, fields) => steps.map((s) => (s.id === id ? { ...s, ...fields } : s))

test('the revise of 25/11 added one step', () => {
  assert.deepEqual(diffLines(diffSteps(S7end, S8)), ['Thêm: Lãnh đạo ký duyệt', 'Không đổi: 7 bước'])
})

test('the auto-fix changed the kind of the last step', () => {
  const diff = diffSteps(S7, S7end)
  assert.deepEqual(diff.changed, [{ step: S7end[6], fields: ['loại bước'] }])
  assert.equal(diff.same, 6)
})

test('a removed and a renamed step', () => {
  const after = patch(S7end.filter((s) => s.id !== 'b2'), 'b3', { title: 'Thẩm định hồ sơ' })
  assert.deepEqual(diffLines(diffSteps(S7end, after)), [
    'Sửa: Thẩm định hồ sơ (tên)', 'Bỏ: Phân công giải quyết hồ sơ', 'Không đổi: 5 bước',
  ])
})

test('every compared field is named, in the same order', () => {
  const before = [{ id: 'b1', kind: 'task', title: 'A', lane: 'l1', time: { text: '1 ngày' }, next: [{ to: 'b2' }] }]
  const after = [{ id: 'b1', kind: 'gate', title: 'B', lane: 'l2', time: { text: '2 ngày' }, next: [{ to: 'b3' }] }]
  assert.deepEqual(diffSteps(before, after).changed[0].fields, ['tên', 'loại bước', 'vai', 'thời gian', 'bước kế'])
})

test('a new label or a new order of the next steps is a change', () => {
  const next = [{ to: 'b5', label: 'Đạt' }, { to: 'b6', label: 'Chưa đạt' }]
  for (const other of [[next[1], next[0]], [{ to: 'b5', label: 'Duyệt' }, next[1]], [{ to: 'b5' }, next[1]]]) {
    assert.deepEqual(diffSteps(S8, patch(S8, 'b8', { next: other })).changed.map((c) => c.fields), [['bước kế']])
  }
})

test('a time without a sentence is the same as no time', () => {
  const timed = patch(S7end, 'b1', { time: { text: null, hours: null, days: null } })
  assert.equal(diffSteps(S7end, timed).same, 7)
})

test('the unchanged line is left out when no step stayed', () => {
  assert.deepEqual(diffLines(diffSteps([], S7end.slice(0, 2))), [`Thêm: ${S7end[0].title}, ${S7end[1].title}`])
})

test('refused lines come last', () => {
  const refused = 'Bước «Trả kết quả» đã được giữ, không sửa hoặc bỏ được.'
  assert.deepEqual(diffLines(diffSteps(S7end, S7end), [refused]), ['Không đổi: 7 bước', `Không làm được: ${refused}`])
})

test('baselineFor the revise of 25/11 is the auto-fixed steps', () => {
  const state = [...RUN_25_11, ...REVISE_25_11].reduce(runReducer, RUN_IDLE)
  const stepItem = (id) => state.items.find((item) => item.kind === 'step' && item.step === id)
  assert.deepEqual(baselineFor(state, stepItem('sua_quy_trinh')), S7end)
  assert.equal(baselineFor(state, stepItem('phac_quy_trinh')), null)
})

const KEPT = 'Bước «Trả kết quả» đã được giữ, không sửa hoặc bỏ được.'
// The officer renamed a step by hand after the run, and the revise kept that name.
const HAND = { title: 'Thẩm định hồ sơ' }
const handBefore = patch(S7end, 'b3', HAND)
const handAfter = patch(S8, 'b3', HAND)
const revisedWith = (data) => REVISE_25_11.map((e) => (e.type === 'step.done' && e.data.step === 'sua_quy_trinh' ? { ...e, data: { ...e.data, data: { ...e.data.data, ...data } } } : e))
const folded = (...passes) => passes.flat().reduce(runReducer, RUN_IDLE)
const cards = (view) => view.items.filter((item) => item.kind === 'step' && item.step === 'sua_quy_trinh')
const said = (view, sent) => cards(view).map((card) => revisionLines(view, card, sent))
// A pass the page did not hold a draft for: a second message, or a retry that begins on an ended run.
const again = (head, steps) => [
  ...head,
  { seq: 64, at: '', type: 'step.start', data: { step: 'sua_quy_trinh', tool: 'sua_quy_trinh' } },
  { seq: 65, at: '', type: 'step.done', data: { step: 'sua_quy_trinh', summary: '', data: { steps, refused: [], changed: true }, ms: 1 } },
]
const SECOND = { seq: 63, at: '', type: 'answer', data: { id: 'message', prompt: 'Bỏ bước phát hành' } }
const S8cut = S8.filter((s) => s.id !== 'b6')

test('a card of a message sent from this page is compared with the draft read before it', () => {
  const view = folded(RUN_25_11, revisedWith({ steps: handAfter }))
  assert.deepEqual(said(view, [{ after: 46, steps: handBefore }]), [['Thêm: Lãnh đạo ký duyệt', 'Không đổi: 7 bước']])
  assert.deepEqual(said(view, []), [['Thêm: Lãnh đạo ký duyệt', 'Sửa: Thẩm định hồ sơ (tên)', 'Không đổi: 6 bước']])
})

test('each message sent from this page keeps its own draft', () => {
  const view = folded(RUN_25_11, revisedWith({ steps: handAfter }), again([SECOND], S8cut))
  const sent = [{ after: 46, steps: handBefore }, { after: 62, steps: S8 }]
  assert.deepEqual(said(view, sent), [
    ['Thêm: Lãnh đạo ký duyệt', 'Không đổi: 7 bước'],
    ['Bỏ: Phát hành', 'Không đổi: 7 bước'],
  ])
})

test('a draft read for one message does not serve a later pass', () => {
  const sent = [{ after: 46, steps: handBefore }]
  for (const view of [folded(RUN_25_11, REVISE_25_11, again([SECOND], S8cut)), folded(RUN_25_11, REVISE_25_11, again([], S8cut))]) {
    assert.deepEqual(said(view, sent)[1], ['Bỏ: Phát hành', 'Không đổi: 7 bước'])
  }
})

test('a card with nothing to compare with lists no change', () => {
  assert.deepEqual(said(folded(REVISE_25_11), []), [null])
  assert.deepEqual(said(folded(RUN_25_11, REVISE_25_11), [{ after: 46, steps: null }]), [null])
  const running = folded(RUN_25_11, REVISE_25_11.filter((e) => e.seq < 50))
  assert.deepEqual(said(running, []), [null])
})

test('a revise that changed nothing says so, with what was refused', () => {
  // The officer's own edit is no change of the assistant, even if the draft was read before it was saved.
  const view = folded(RUN_25_11, revisedWith({ steps: handBefore, changed: false, refused: [KEPT] }))
  assert.deepEqual(said(view, [{ after: 46, steps: S7end }]), [['Quy trình không đổi', `Không làm được: ${KEPT}`]])
})

// After a reload of a run whose chart was drawn by no earlier step, a revise has nothing to compare with: what the server
// said it refused, or that nothing changed, must still show, or the card reads as a success.
test('a revise with nothing to compare with still says what it refused and that nothing changed', () => {
  assert.deepEqual(said(folded(revisedWith({ refused: [KEPT] })), []), [[`Không làm được: ${KEPT}`]])
  assert.deepEqual(said(folded(revisedWith({ changed: false, refused: [KEPT] })), []), [['Quy trình không đổi', `Không làm được: ${KEPT}`]])
  assert.deepEqual(said(folded(revisedWith({ changed: false })), []), [['Quy trình không đổi']])
  assert.deepEqual(said(folded(revisedWith({ changed: false, steps: undefined })), []), [['Quy trình không đổi']])
})

test('a card is compared with the draft read before its pass, or the steps the run drew before it, or nothing', () => {
  const view = folded(RUN_25_11, REVISE_25_11)
  const card = cards(view)[0]
  assert.equal(revisionBase(view, card, [{ after: 46, steps: handBefore }]), handBefore)
  assert.deepEqual(revisionBase(view, card, []), S7end)
  assert.equal(revisionBase(folded(REVISE_25_11), cards(folded(REVISE_25_11))[0], []), null)
})

test('what a revise refused follows its changes', () => {
  const view = folded(RUN_25_11, revisedWith({ refused: [KEPT] }))
  assert.deepEqual(said(view, []), [['Thêm: Lãnh đạo ký duyệt', 'Không đổi: 7 bước', `Không làm được: ${KEPT}`]])
})

test('the steps to light are those the latest revise sent from this page added or changed', () => {
  const view = folded(RUN_25_11, revisedWith({ steps: patch(handAfter, 'b4', { title: 'Trình ký' }) }))
  assert.deepEqual(latestRevision(view, [{ after: 46, steps: handBefore }]), { seq: 48, ids: ['b8', 'b4'] })
})

test('nothing is lit for a run read again, a revise that changed nothing or one this page did not send', () => {
  const sent = [{ after: 46, steps: S7end }]
  assert.equal(latestRevision(folded(RUN_25_11, REVISE_25_11), []), null)
  assert.equal(latestRevision(folded(RUN_25_11, revisedWith({ changed: false })), sent), null)
  assert.equal(latestRevision(folded(RUN_25_11, REVISE_25_11), [{ after: 46, steps: null }]), null)
  assert.equal(latestRevision(folded(RUN_25_11, REVISE_25_11, again([SECOND], S8cut)), sent), null)
})

test('a retried revise sent from this page is compared with the draft read before the retry', () => {
  // The message's revise fails, the officer renames a step by hand, then presses «Thử lại».
  const failed = [
    ...REVISE_25_11.filter((e) => e.seq < 49),
    { seq: 49, at: '', type: 'step.error', data: { step: 'sua_quy_trinh', code: 'llm', message: '' } },
    { seq: 50, at: '', type: 'run.done', data: { todo: [] } },
  ]
  const view = folded(RUN_25_11, failed, again([], handAfter))
  const sent = [{ after: 46, steps: S7end }, { after: 50, steps: handBefore }]
  assert.deepEqual(said(view, sent), [null, ['Thêm: Lãnh đạo ký duyệt', 'Không đổi: 7 bước']])
  assert.deepEqual(latestRevision(view, sent), { seq: 64, ids: ['b8'] })
})

test('the marks stay while the next revise has drawn nothing', () => {
  const view = folded(RUN_25_11, REVISE_25_11, again([SECOND], S8cut).slice(0, 2))
  assert.deepEqual(latestRevision(view, [{ after: 46, steps: S7end }, { after: 62, steps: S8 }]), { seq: 48, ids: ['b8'] })
})
