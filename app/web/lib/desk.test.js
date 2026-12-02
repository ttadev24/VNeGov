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
import test from 'node:test'
import assert from 'node:assert/strict'
import { DESK_TABS, coverFacts, coverPart, coverTab, deskMode, jobChain, tabRing, firstTodoTab, stripSummary, canBuild, sheetInFocus, sourceRatio } from './desk.js'
import { RUN_IDLE, runReducer } from './agentRun.js'

test('the desk has four tabs in the order of the cover', () => {
  assert.deepEqual(DESK_TABS.map((t) => t.id), ['to-khai', 'giay-to', 'quy-trinh', 'quy-tac'])
})

test('desk mode: a run that goes, or waits for its own officer, is the stage', () => {
  const table = [
    [{ isNew: true, hasRun: true, status: 'chay' }, 'stage'],
    [{ isNew: true, hasRun: true, status: 'cho', mine: true }, 'stage'],
    [{ isNew: false, hasRun: true, status: 'cho', mine: true }, 'stage'],
    [{ isNew: false, hasRun: true, status: 'cho', mine: false }, 'cover'],
    [{ isNew: true, hasRun: true, status: 'cho' }, 'cover'],
    [{ isNew: false, hasRun: true, status: 'chay', mine: false }, 'stage'],
    [{ isNew: true, hasRun: false, status: 'idle' }, 'empty'],
    [{ isNew: true, hasRun: true, status: 'xong' }, 'cover'],
    [{ isNew: false, hasRun: false, status: 'idle' }, 'cover'],
    [{ isNew: false, hasRun: true, status: 'loi' }, 'cover'],
  ]
  for (const [input, mode] of table) assert.equal(deskMode(input), mode, JSON.stringify(input))
})

let seq = 0
const ev = (type, data) => ({ seq: ++seq, at: '2026-11-28T08:00:00Z', type, data })
const view = (...events) => events.reduce(runReducer, RUN_IDLE)
const start = (step) => ev('step.start', { step, tool: step })
const done = (step, data, ms = 1000) => ev('step.done', { step, summary: '', data, ms })

test('the job chain: one link per step, with its words and summary', () => {
  const v = view(
    ev('run.start', { agent: 'a', model: 'm', provider: 'p', files: [] }),
    ev('step.skip', { step: 'trich_can_cu', because: 'khong-co-tep' }),
    start('doc_to_khai'), done('doc_to_khai', { count: 5, items: [] }, 5000),
    start('tra_dieu_luat'), done('tra_dieu_luat', { articles: [] }, 2000),
    start('phac_quy_trinh'), done('phac_quy_trinh', { steps: [1, 2, 3] }, 15000),
    start('de_xuat_quy_tac'), ev('step.error', { step: 'de_xuat_quy_tac', code: 'x', message: 'm' }),
    start('kiem_cau_truc'),
  )
  const chain = jobChain(v, null)
  assert.deepEqual(chain.map((l) => [l.id, l.state, l.words]), [
    ['trich_can_cu', 'skip', 'bỏ qua'], ['doc_to_khai', 'done', 'xong'], ['tra_dieu_luat', 'done', 'xong'],
    ['phac_quy_trinh', 'done', 'xong'], ['de_xuat_quy_tac', 'error', 'lỗi'], ['kiem_cau_truc', 'now', 'đang làm'],
  ])
  assert.deepEqual(chain.map((l) => l.summary), [null, '5 ô', 'Không thấy Điều nào trong kho', '3 bước', null, null])
  assert.equal(chain[1].title, 'Đọc mẫu tờ khai')
  assert.equal(chain[1].ms, 5000)
  assert.equal(chain[4].ms, null)
})

test('the job chain: articles found are counted, a step run again shows its latest try', () => {
  const v = view(
    start('trich_can_cu'), done('trich_can_cu', { articles: [{}, {}] }),
    start('kiem_cau_truc'), ev('step.error', { step: 'kiem_cau_truc', code: 'x', message: 'm' }),
    ev('run.error', { code: 'x', message: 'm' }),
    start('kiem_cau_truc'), done('kiem_cau_truc', { errors: [] }),
  )
  const chain = jobChain(v, null)
  assert.deepEqual(chain.map((l) => [l.id, l.state, l.summary]), [['trich_can_cu', 'done', '2 Điều'], ['kiem_cau_truc', 'done', null]])
  assert.deepEqual(jobChain(RUN_IDLE, null), [])
})

const full = { name: 'A', processingTime: 'P3D', offers: { price: 0 }, documentsRequired: [{ name: 'Đơn' }, { name: '' }], 'x:fields': [{}, {}, {}] }
const ctx = (o = {}) => ({ service: full, busy: new Set(), failed: new Set(), blockers: [], rules: { has: true, count: 3, pending: 1 }, workflow: { has: true, count: 4, review: 1 }, reading: null, trial: null, ...o })

test('the ring of the form counts the cells of the open reading', () => {
  const r = tabRing('to-khai', ctx({ reading: 'form', fieldsPending: 2, fieldsTotal: 18 }))
  assert.equal(r.done, 16)
  assert.equal(r.total, 18)
})

test('the rings count what each tab has settled', () => {
  assert.deepEqual(tabRing('to-khai', ctx({ reading: 'form', fieldsPending: 2 })), { done: 1, total: 3, tone: 'review', text: 'AI đã điền, cần rà', dot: true })
  assert.deepEqual(tabRing('to-khai', ctx()), { done: 3, total: 3, tone: 'done', text: 'Đã rà', dot: false })
  assert.deepEqual(tabRing('giay-to', ctx()), { done: 1, total: 2, tone: 'done', text: 'Đã rà', dot: false })
  assert.deepEqual(tabRing('quy-trinh', ctx()), { done: 3, total: 4, tone: 'review', text: 'Còn 1 bước cần rà', dot: true })
  assert.deepEqual(tabRing('quy-tac', ctx()), { done: 3, total: 4, tone: 'review', text: 'Còn 1 đề xuất cần rà', dot: true })
  const warn = tabRing('giay-to', ctx({ blockers: [{ part: 'giay-to', message: 'Thiếu' }] }))
  assert.equal(warn.dot, true)
  assert.equal(tabRing('quy-tac', ctx({ rules: { has: false, count: 0, pending: 0 } })).dot, false)
})

test('the first tab with work', () => {
  assert.equal(firstTodoTab([{ part: 'to-khai', text: 'x' }, { part: 'quy-tac', text: 'y' }]), 'to-khai')
  assert.equal(firstTodoTab([{ part: 'quy-tac', text: 'y' }]), 'quy-tac')
  assert.equal(firstTodoTab([{ part: 'thong-tin', text: 'x' }]), null)
  assert.equal(firstTodoTab([{ part: null, text: 'x' }]), null)
  assert.equal(firstTodoTab([]), null)
})

test('the strip says how many jobs went and how long', () => {
  const chain = Array.from({ length: 10 }, (_, i) => ({ state: 'done', ms: i < 2 ? 2000 : 2250 }))
  assert.equal(stripSummary(chain), '✓ 10 việc · 22 s')
  assert.equal(stripSummary([{ state: 'done', ms: 400 }, { state: 'error', ms: null }]), '✓ 1 việc · 400 ms')
  assert.equal(stripSummary([{ state: 'done', ms: 22400 }]), '✓ 1 việc · 22,4 s')
})

test('canBuild: a valid code, at least one file, and a name and a place for a code outside the catalogue', () => {
  const file = { file: {}, name: 'a.docx', label: 'to-khai' }
  const known = { code: '1.004873', inCatalogue: true, files: [file] }
  assert.deepEqual(canBuild(known), { ok: true, why: null })
  assert.match(canBuild({ ...known, code: '12' }).why, /mã thủ tục/)
  assert.match(canBuild({ ...known, inCatalogue: null }).why, /Đang tra/)
  assert.match(canBuild({ ...known, inCatalogue: 'error' }).why, /Chưa tra được/)
  assert.match(canBuild({ ...known, files: [] }).why, /tệp/)
  const out = { code: '1.004873', inCatalogue: false, files: [file], name: '', jurisdiction: null }
  assert.match(canBuild(out).why, /Tên thủ tục/)
  assert.match(canBuild({ ...out, name: 'Cấp bản sao' }).why, /Nơi nộp/)
  assert.deepEqual(canBuild({ ...out, name: 'Cấp bản sao', jurisdiction: 'bat-ky' }), { ok: true, why: null })
})

test('the job chain: a step the run stopped on reads «đã dừng»', () => {
  const v = view(
    ev('run.start', { agent: 'a', model: 'm', provider: 'p', files: [] }),
    start('doc_to_khai'),
    ev('run.cancel', {}),
  )
  const [link] = jobChain(v, null)
  assert.deepEqual([link.state, link.words, link.ms, link.summary], ['stopped', 'đã dừng', null, null])
})

test('the sheet in focus: the one a running tool reads, else the last one read', () => {
  assert.equal(sheetInFocus(RUN_IDLE), 'to-khai')
  const reading = view(start('trich_can_cu'), done('trich_can_cu', {}), start('doc_to_khai'))
  assert.equal(sheetInFocus(reading), 'to-khai')
  const sketching = view(start('doc_to_khai'), done('doc_to_khai', {}), start('phac_quy_trinh'))
  assert.equal(sheetInFocus(sketching), 'quy-trinh')
  const after = view(start('phac_quy_trinh'), done('phac_quy_trinh', {}), start('kiem_cau_truc'))
  assert.equal(sheetInFocus(after), 'quy-trinh')
})

test('the source ratio: where a step\'s line lies on the height of its sheet', () => {
  const sources = [{ id: 's1', lines: new Array(40).fill('x') }, { id: 's2', lines: 10 }]
  assert.equal(sourceRatio({ src: { source: 's1', from: 10 } }, sources), 0.25)
  assert.equal(sourceRatio({ src: { source: 's2', from: 20 } }, sources), 1)
  assert.equal(sourceRatio({ src: { source: null, from: null } }, sources), null)
  assert.equal(sourceRatio({ src: { source: 's9', from: 3 } }, sources), null)
  assert.equal(sourceRatio({}, undefined), null)
})

test('the cover opens the part the address names, else «Tờ khai»', () => {
  assert.deepEqual(['quy-tac', 'chay-thu', 'bang-ra', null, 'x'].map(coverPart), ['quy-tac', 'chay-thu', 'to-khai', 'to-khai', 'to-khai'])
  assert.deepEqual(['chay-thu', 'giay-to', null].map(coverTab), ['quy-trinh', 'giay-to', 'to-khai'])
})

test('the facts line of the cover leaves out what is not filled in', () => {
  const places = { 'noi-cu-tru': 'Phường/xã nơi cư trú' }
  assert.equal(coverFacts({ offers: { price: 0 }, processingTime: 'P5D', 'x:jurisdiction': 'noi-cu-tru' }, places), 'Miễn phí · 5 ngày làm việc · Phường/xã nơi cư trú')
  assert.equal(coverFacts({ offers: { price: 1500000 }, processingTime: '' }, places), '1.500.000 đồng')
  assert.equal(coverFacts({ offers: { price: '' } }, places), '')
  assert.equal(coverFacts(null), '')
})

test('the rings of Giấy tờ and Quy trình add the items of the open reading', () => {
  assert.deepEqual(tabRing('giay-to', ctx({ papersPending: 3 })).total, 5)
  assert.equal(tabRing('giay-to', ctx({ papersPending: 3 })).done, 1)
  assert.equal(tabRing('quy-trinh', ctx({ stepsPending: 2 })).total, 6)
  assert.equal(tabRing('quy-trinh', ctx({ stepsPending: 2 })).done, 3)
})

test('the new tools sum up what they found', () => {
  const v = [
    { t: 'step.start', d: { step: 'trich_giay_to', tool: 'trich_giay_to' } },
    { t: 'step.done', d: { step: 'trich_giay_to', summary: 'x', data: { readingId: 1, count: 3 } } },
    { t: 'step.start', d: { step: 'phac_buoc_nguoi_dan', tool: 'phac_buoc_nguoi_dan' } },
    { t: 'step.done', d: { step: 'phac_buoc_nguoi_dan', summary: 'x', data: { readingId: 2, count: 4 } } },
  ].reduce((s, e, i) => runReducer(s, { seq: i + 1, at: i, type: e.t, data: e.d }), RUN_IDLE)
  assert.deepEqual(jobChain(v, null).map((c) => c.summary), ['3 giấy', '4 bước'])
})

test('the papers step reads the internal procedure sheet', () => {
  const v = [{ t: 'step.start', d: { step: 'trich_giay_to', tool: 'trich_giay_to' } }].reduce((s, e, i) => runReducer(s, { seq: i + 1, at: i, type: e.t, data: e.d }), RUN_IDLE)
  assert.equal(sheetInFocus(v), 'quy-trinh')
})

test('the returned tab has a dot', () => {
  assert.equal(tabRing('quy-tac', ctx({ returnPart: 'quy-tac' })).dot, true)
  assert.equal(tabRing('giay-to', ctx({ returnPart: 'quy-tac' })).dot, false)
})

test('a sample with its files waiting in the chat opens the empty desk even when the sample ran before', () => {
  assert.equal(deskMode({ isNew: true, hasRun: true, status: 'xong', prefilled: true }), 'empty')
  assert.equal(deskMode({ isNew: true, hasRun: true, status: 'xong' }), 'cover', 'nothing waiting: the cover of the last run')
  assert.equal(deskMode({ isNew: true, hasRun: true, status: 'chay', prefilled: true }), 'stage', 'a run going on is shown first')
})
