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
import { draftDocuments, draftSummary, listCard, zeroFeeWarning, previewProgress } from './phonePreview.js'
import { start } from './flowSim.js'
import { stepKeys } from './flowOps.js'

const FLOW = [
  { ma: 'tiep-nhan', ten: 'Tiếp nhận', vai: 'mot-cua', so_gio: 0 },
  { ma: 'tham-dinh', ten: 'Thẩm định', vai: 'cong-chuc', so_gio: 8 },
  { ma: 'ky', ten: 'Ký duyệt', vai: 'lanh-dao', so_gio: 4 },
]
const draft = (extra = {}) => ({ identifier: '1.001193', name: 'Cấp giấy', 'x:flow': FLOW, ...extra })

// Same cases as app/server/catalog.test.js: change both together.
const SUMMARY_CASES = [
  [
    { identifier: '1.001193', name: 'Cấp giấy', offers: { price: 0 }, processingTime: 'P1D', documentsRequired: [{ name: 'Tờ khai' }] },
    { price: 0, processingTime: 'P1D', documentsRequired: [{ name: 'Tờ khai' }] },
  ],
  [{ identifier: '1.001193', name: 'Cấp giấy' }, { price: null, processingTime: null, documentsRequired: [] }],
  [{ identifier: '1.001193', name: 'Cấp giấy', offers: { price: 50000 } }, { price: 50000, processingTime: null, documentsRequired: [] }],
]

test('draftSummary: the same price, deadline and documents the server reads off a published service', () => {
  for (const [s, expected] of SUMMARY_CASES) {
    const got = draftSummary(s)
    assert.equal(got.code, s.identifier)
    assert.equal(got.name, s.name)
    for (const key of Object.keys(expected)) assert.deepEqual(got[key], expected[key], key)
  }
})

test('draftSummary: trims the code and the name, and drops documents with no name', () => {
  const got = draftSummary({ identifier: ' 1.0 ', name: '  Cấp giấy ', documentsRequired: [{ name: 'Tờ khai' }, { name: '  ' }, { name: '' }, {}, null, { name: 7 }] })
  assert.equal(got.code, '1.0')
  assert.equal(got.name, 'Cấp giấy')
  assert.deepEqual(got.documentsRequired, [{ name: 'Tờ khai' }])
})

test('draftDocuments: the named documents with their names trimmed, as both screens show them', () => {
  const s = { documentsRequired: [{ name: '  Tờ khai ', required: true }, { name: '   ' }, null, { name: 'CCCD  ', required: false }] }
  assert.deepEqual(draftDocuments(s), [{ name: 'Tờ khai', required: true }, { name: 'CCCD', required: false }])
  assert.deepEqual(draftDocuments({ documentsRequired: 'x' }), [])
  assert.equal(listCard({ ...s, identifier: '1.0', name: 'A' }).documents, 'Giấy tờ: Tờ khai; CCCD')
})

test('draftSummary: a draft of the wrong shape gives empty text, not a throw', () => {
  assert.deepEqual(draftSummary({ identifier: 5, name: null, documentsRequired: 'x', offers: 'y' }), { code: '', name: '', documentsRequired: [], price: null, processingTime: null })
})

test('listCard: the citizen row, with "Chưa có mã" for a draft with no code and null for an empty name', () => {
  const card = listCard(draft({ offers: { price: 0 }, processingTime: 'P5D', documentsRequired: [{ name: 'Tờ khai' }, { name: 'CCCD' }] }))
  assert.deepEqual(card, { meta: 'Mã 1.001193 · Miễn phí · giải quyết trong 5 ngày', name: 'Cấp giấy', documents: 'Giấy tờ: Tờ khai; CCCD' })
  const bare = listCard({ identifier: ' ', name: '  ' })
  assert.ok(bare.meta.startsWith('Chưa có mã · '), bare.meta)
  assert.equal(bare.meta, 'Chưa có mã · Chưa rõ lệ phí')
  assert.equal(bare.name, null)
  assert.equal(bare.documents, null)
})

test('zeroFeeWarning: only for a price of 0 with no fee description', () => {
  const sentence = 'Lệ phí đang là 0 và chưa có mô tả, nên người dân sẽ thấy “Miễn phí”.'
  assert.equal(zeroFeeWarning({ offers: { price: 0, description: '' } }), sentence)
  assert.equal(zeroFeeWarning({ offers: { price: 0 } }), sentence)
  assert.equal(zeroFeeWarning({ offers: { price: 0, description: '   ' } }), sentence)
  assert.equal(zeroFeeWarning({ offers: { price: 0, description: 'Miễn lệ phí' } }), null)
  assert.equal(zeroFeeWarning({ offers: { price: 50000 } }), null)
  assert.equal(zeroFeeWarning({}), null)
})

test('previewProgress: the default three steps are four rows, all not yet reached, with the hours in the names', () => {
  const { progress, problem } = previewProgress(draft())
  assert.equal(problem, null)
  assert.equal(progress.steps.length, 4)
  assert.deepEqual(progress.steps.map((s) => s.state), ['todo', 'todo', 'todo', 'todo'])
  assert.deepEqual(progress.steps.map((s) => s.ten), ['Tiếp nhận', 'Thẩm định (dự kiến 8 giờ)', 'Ký duyệt (dự kiến 4 giờ)', 'Trả kết quả'])
  assert.equal(progress.note, null)
  assert.equal(progress.clock, null)
  assert.equal(progress.text, 'Dự kiến giải quyết trong 12 giờ làm việc kể từ khi tiếp nhận.')
})

test('previewProgress: a verification branch adds one sentence with its hours', () => {
  const { progress } = previewProgress(draft({ 'x:xacMinh': { so_gio: 2.5 } }))
  assert.equal(progress.text, 'Dự kiến giải quyết trong 12 giờ làm việc kể từ khi tiếp nhận. Nếu cần xác minh, hồ sơ có thêm bước Xác minh (dự kiến 2,5 giờ).')
})

test('previewProgress: hours with a decimal use the Vietnamese comma', () => {
  const flow = FLOW.map((s) => (s.ma === 'tham-dinh' ? { ...s, so_gio: 7.5 } : s))
  const { progress } = previewProgress(draft({ 'x:flow': flow }))
  assert.equal(progress.steps[1].ten, 'Thẩm định (dự kiến 7,5 giờ)')
  assert.equal(progress.text, 'Dự kiến giải quyết trong 11,5 giờ làm việc kể từ khi tiếp nhận.')
})

test('previewProgress: a flow of no hours promises no time', () => {
  const flow = FLOW.map((s) => ({ ...s, so_gio: 0 }))
  const { progress } = previewProgress(draft({ 'x:flow': flow }))
  assert.equal(progress.text, null)
  assert.deepEqual(progress.steps.map((s) => s.ten), ['Tiếp nhận', 'Thẩm định', 'Ký duyệt', 'Trả kết quả'])
})

test('previewProgress: the Bộ role gets the same no-flow sentence as its trial run', () => {
  assert.deepEqual(previewProgress({ identifier: '1.0' }, { readOnly: true }), { progress: null, problem: BO_NO_FLOW })
  assert.equal(previewProgress({ identifier: '1.0' }, { readOnly: true }).problem, start({ identifier: '1.0' }, { readOnly: true }).problem)
  assert.deepEqual(previewProgress(draft(), { readOnly: true }), previewProgress(draft()))
})

test('previewProgress: a flow the trial run refuses gives its sentence and no timeline', () => {
  assert.deepEqual(previewProgress({ identifier: '1.0' }), { progress: null, problem: 'Bản nháp chưa có luồng xử lý; lưu nháp để có luồng mặc định' })
  const twice = draft({ 'x:flow': [FLOW[0], FLOW[0], FLOW[2]] })
  assert.deepEqual(previewProgress(twice), { progress: null, problem: start(twice).problem })
  assert.match(previewProgress(twice).problem, /^Hai bước cùng mã/)
  const unsigned = draft({ 'x:flow': FLOW.slice(0, 2) })
  assert.deepEqual(previewProgress(unsigned), { progress: null, problem: start(unsigned).problem })
  assert.match(previewProgress(unsigned).problem, /Lãnh đạo/)
  assert.equal(previewProgress(draft({ 'x:flow': [] })).progress, null)
})

test('previewProgress: the row keys are the ones stepKeys gives and never repeat', () => {
  const { progress } = previewProgress(draft())
  assert.deepEqual(progress.steps.map((s) => s.ma), stepKeys(start(draft()).shape.steps))
  assert.equal(new Set(progress.steps.map((s) => s.ma)).size, progress.steps.length)
})

test('listCard: a fee field cleared in the form reads as an unknown fee, never as "đồng" alone', () => {
  for (const price of ['', NaN, undefined, null]) {
    const card = listCard({ identifier: '1.000894', name: 'X', offers: { price } })
    assert.match(card.meta, /Chưa rõ lệ phí/)
    assert.doesNotMatch(card.meta, /^ ?đồng| {2}đồng/)
  }
})
