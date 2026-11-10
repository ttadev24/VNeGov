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
  MAX_TARGETS, MAX_TEXT, MIN_REASON, canApprove, crosswalkSuggestion, draftingProgress, editStart, impactView, isDetail, itemView,
  lawLabel, lawLabels, problemText, publishState, reasonError, scoreLabel, textError, wrongAiLine,
} from './lawUpdates.js'

const FROM = 'luat-ho-tich-2014'
const TO = 'luat-ho-tich-2026'
const update = (extra = {}) => ({ id: 'u1', from_law: FROM, to_law: TO, effective_from: '2027-03-01', status: 'nhap', source: 'bang-doi-chieu', model: null, expected_items: 2, published: null, ...extra })
const proposal = (extra = {}) => ({ source: 'bang-doi-chieu', to: [{ article: 3, quote_new: 'trong ngày làm việc tiếp theo' }], quote_old: 'ngay trong ngày tiếp nhận', note: 'Giữ nguyên (ht-5-1): …', checks: { old: true, new: [true] }, ...extra })
const item = (n, extra = {}) => ({ id: `i${n}`, update_id: 'u1', old_article: `${FROM}/dieu-${n}`, proposal: proposal(), decision: 'chua', final: null, review: [], ...extra })
const note = (code, extra = {}) => ({ code, note_old: 'Trong 03 ngày làm việc', note_final: null, desc_old: null, desc_final: null, national: true, trail: [], check: { ok: true, problems: [], legislation: [], dropped: [] }, ...extra })
const detail = (extra = {}) => ({ update: update(), drafting: false, running: false, items: [item(5, { decision: 'chap-nhan' }), item(11, { decision: 'bac' })], notes: [note('2.000635')], score: { correct: null, total: null, rate: null, rows: [] }, newArticles: [], caps: { nationalSource: false }, ...extra })

// Same rules as decisionPayload/optionalText in app/server/routes/lawUpdates.js and refusedFinal in app/server/lawUpdates.js:
// the length cap is on the raw text, the reason minimum on the trimmed text.
const REASON_CASES = [
  ['', false], ['         ', false], ['123456789', false], [' 123456789 ', false], ['1234567890', true], ['   1234567890   ', true],
  ['\n\tchờ nghị định\n', true], ['x'.repeat(2000), true], ['x'.repeat(2001), false], [`${' '.repeat(1995)}abcdefghij`, false],
  [undefined, false], [null, false], [12345678901, false],
]
const TEXT_CASES = [['', true], ['a', true], ['x'.repeat(2000), true], [' '.repeat(2000), true], ['x'.repeat(2001), false], [' '.repeat(2001), false], [5, false], [null, false]]

test('the reason check matches the server rule on every case of the table', () => {
  assert.equal(MIN_REASON, 10)
  for (const [value, ok] of REASON_CASES) assert.equal(reasonError(value) === null, ok, JSON.stringify(value)?.slice(0, 40))
  assert.equal(reasonError('ngắn'), 'Lý do bác cần ít nhất 10 ký tự')
})

test('the text check caps raw length at the server limit, spaces included', () => {
  assert.equal(MAX_TEXT, 2000)
  for (const [value, ok] of TEXT_CASES) assert.equal(textError(value) === null, ok, JSON.stringify(value)?.slice(0, 40))
  assert.equal(textError('x'.repeat(2001)), 'Tối đa 2000 ký tự')
})

test('impactView is ready only for a well-formed table with procedures', () => {
  const payload = { from: FROM, to: TO, count: 1, procedures: [{ code: '2.000635', name: 'Trích lục', where: ['dang-chay', 'goi-da-giu'], cites: [{ id: `${FROM}/dieu-5`, article: 5, rows: ['ht-5-1'] }], status: 'ban-nhap', national: true }] }
  const view = impactView(payload)
  assert.equal(view.state, 'ready')
  assert.deepEqual(view.rows[0].where, ['đang chạy', 'gói đã giữ'])
  assert.equal(view.rows[0].status, 'Bản nháp')
  assert.deepEqual(view.rows[0].cites, ['Điều 5'])
  assert.equal(impactView({ ...payload, count: 0, procedures: [] }).state, 'empty')
})

test('impactView never says ready for an error or a wrong shape', () => {
  assert.deepEqual(impactView(null, 'Lỗi 500'), { state: 'error', message: 'Lỗi 500' })
  const wrong = [null, undefined, [], 'x', {}, { procedures: {} }, { count: 1, procedures: [{ code: 1 }] }, { count: 1, procedures: [{ code: 'a', name: 'b', where: 'x', cites: [], status: 'chua-soan' }] },
    { count: 1, procedures: [{ code: 'a', name: 'b', where: [], cites: [{ id: 'x' }], status: 'chua-soan' }] }, { count: 1, procedures: [null] }]
  for (const payload of wrong) assert.equal(impactView(payload).state, 'error', JSON.stringify(payload))
  // An error beats a payload that looks fine: it may be the answer of another day or pair.
  assert.equal(impactView({ count: 0, procedures: [] }, 'mạng lỗi').state, 'error')
})

test('itemView shows both quotes with their own check chip and the source chip', () => {
  const view = itemView(item(5, { proposal: proposal({ source: 'ai', to: [{ article: 3, quote_new: 'a' }, { article: 8, quote_new: 'b' }], checks: { old: true, new: [true, false] } }) }))
  assert.equal(view.number, 5)
  assert.deepEqual(view.source, { label: 'Do AI soạn', tone: 'warn', mark: '!' })
  assert.deepEqual(view.old, [{ text: 'ngay trong ngày tiếp nhận', checked: true }])
  assert.deepEqual(view.targets.map((t) => [t.article, t.checked]), [[3, true], [8, false]])
  assert.equal(view.canAccept, false)
  assert.deepEqual(itemView(item(5)).source, { label: 'Từ bảng đối chiếu', tone: 'info', mark: 'i' })
  assert.equal(itemView(item(5)).canAccept, true)
})

test('a quote_old the check refused is never shown as checked', () => {
  for (const checks of [{ old: false, new: [true] }, { new: [true] }, undefined, { old: 'true', new: [true] }]) {
    const view = itemView(item(5, { proposal: proposal({ quote_old: ['khoản 1', 'khoản 2'], checks }) }))
    assert.deepEqual(view.old.map((q) => q.checked), [false, false], JSON.stringify(checks))
    assert.equal(view.canAccept, false)
    assert.equal(view.targets[0].checked, checks?.new?.[0] === true)
  }
})

test('an error line shows its error and no quote, and cannot be accepted', () => {
  const view = itemView(item(5, { proposal: { source: 'ai', to: [], quote_old: '', note: '', checks: { old: false, new: [] }, error: 'Mô hình không trả lời kịp' } }))
  assert.equal(view.error, 'Mô hình không trả lời kịp')
  assert.deepEqual(view.old, [])
  assert.deepEqual(view.targets, [])
  assert.equal(view.canAccept, false)
})

test('itemView names the decision and lists the trail newest first in words', () => {
  const review = [{ action: 'bac', by: 'quantri.bo', at: '2026-11-10T03:00:00Z', after: { decision: 'bac', final: { to: [], reason: 'Chờ nghị định hướng dẫn' } } }, { action: 'chap-nhan', by: 'quantri.bo', at: '2026-11-10T02:00:00Z' }]
  const view = itemView(item(5, { decision: 'bac', final: { to: [], reason: 'Chờ nghị định hướng dẫn' }, review }))
  assert.deepEqual(view.decision, { key: 'bac', label: 'Đã bác: Chờ nghị định hướng dẫn', mark: '✕' })
  assert.deepEqual(view.trail.map((s) => [s.label, s.by]), [['Bác', 'quantri.bo'], ['Chấp nhận', 'quantri.bo']])
  assert.equal(itemView(item(5)).decision.label, 'Chưa quyết định')
  assert.equal(itemView(item(5, { decision: 'sua', final: { to: [{ article: 8, quote_new: 'x' }], checks: { old: true, new: [true] } } })).decision.label, 'Đã sửa')
  assert.deepEqual(itemView(item(5, { decision: 'sua', final: { to: [{ article: 8, quote_new: 'x' }], checks: { old: true, new: [true] } } })).final.map((t) => [t.article, t.checked]), [[8, true]])
})

test('canApprove needs every line decided, every national procedure checked and the draft finished', () => {
  assert.deepEqual(canApprove(detail()), { ok: true, reasons: [] })
  const undecided = canApprove(detail({ items: [item(5, { decision: 'chap-nhan' }), item(11)] }))
  assert.deepEqual(undecided, { ok: false, reasons: ['Dòng Điều 11 chưa có quyết định'] })
  const failing = canApprove(detail({ notes: [note('2.000635', { check: { ok: false, problems: [{ kind: 'time', value: '03 ngày làm việc' }] } })] }))
  assert.deepEqual(failing, { ok: false, reasons: ['Thủ tục 2.000635 chưa qua kiểm'] })
  const noCheck = canApprove(detail({ notes: [note('2.000635', { check: undefined })] }))
  assert.equal(noCheck.ok, false)
  // D18: the province's own procedure is not released, so its note does not hold the approval.
  assert.equal(canApprove(detail({ notes: [note('1.000894', { national: false, check: { ok: false, problems: [] } })] })).ok, true)
  const drafting = canApprove(detail({ drafting: true, items: [item(5, { decision: 'chap-nhan' })] }))
  assert.deepEqual(drafting, { ok: false, reasons: ['Còn 1 dòng đang soạn'] })
  assert.equal(canApprove(detail({ update: update({ status: 'da-duyet' }) })).ok, false)
  assert.equal(canApprove(null).ok, false)
})

test('scoreLabel states the AI accuracy and the model, and is null otherwise', () => {
  const score = { correct: 5, total: 6, rate: 5 / 6, rows: [] }
  assert.equal(scoreLabel(score, { source: 'ai', model: 'qwen3:4b' }), 'AI ghép đúng 5/6 điều (83,3%) so với bảng đối chiếu làm tay; mô hình qwen3:4b.')
  assert.equal(scoreLabel({ correct: 2, total: 2, rate: 1 }, { source: 'ai', model: 'm', drafting: true }), 'AI ghép đúng 2/2 điều (100%) so với bảng đối chiếu làm tay; mô hình m. (tính trên các dòng đã soạn)')
  assert.equal(scoreLabel(score, { source: 'bang-doi-chieu', model: null }), null)
  assert.equal(scoreLabel({ correct: null, total: null, rate: null, rows: [] }, { source: 'ai', model: 'm' }), null)
  assert.equal(scoreLabel({ correct: 0, total: 0, rate: null }, { source: 'ai', model: 'm' }), null)
  assert.equal(scoreLabel(null, { source: 'ai' }), null)
  assert.equal(scoreLabel({ correct: 1, total: 2, rate: 0.5 }, { source: 'ai', model: null }), 'AI ghép đúng 1/2 điều (50%) so với bảng đối chiếu làm tay; mô hình chưa rõ.')
})

test('publishState: a draft is not yet approved', () => {
  const state = publishState(update(), { nationalSource: true }, [note('2.000635')])
  assert.equal(state.state, 'chua-duyet')
  assert.equal(state.canPublish, false)
})

test('publishState: approved without a national source says so and offers nothing', () => {
  for (const caps of [{ nationalSource: false }, {}, null, { nationalSource: 'true' }]) {
    const state = publishState(update({ status: 'da-duyet' }), caps, [note('2.000635')])
    assert.equal(state.state, 'chua-noi', JSON.stringify(caps))
    assert.equal(state.canPublish, false)
    assert.equal(state.line.text, 'Instance này chưa nối Nguồn quốc gia nên chưa phát hành được.')
    assert.notEqual(state.line.tone, 'ok')
  }
})

test('publishState: approved and connected is ready, with the national codes to name', () => {
  const state = publishState(update({ status: 'da-duyet' }), { nationalSource: true }, [note('2.000635'), note('1.000894', { national: false })])
  assert.equal(state.state, 'san-sang')
  assert.equal(state.canPublish, true)
  assert.deepEqual(state.national, ['2.000635'])
  assert.deepEqual(state.local, ['1.000894'])
})

test('publishState: a pending, unknown or failed release asks for another try', () => {
  const published = [
    { code: '2.000635', version: '2.0.0', pending: true, by: 'b', at: 't' },
    { code: '2.000528', version: '2.0.0', ref: 'r1', at: 't', by: 'b' },
    { code: '2.000528', version: '2.0.0', error: 'x', at: 't2', by: 'b' },
    { code: '2.002189', version: '3.0.0', error: 'Không gọi được Nguồn quốc gia', unknown: true },
  ]
  const notes = [note('2.000635'), note('2.000528'), note('2.002189')]
  const state = publishState(update({ status: 'da-duyet', published }), { nationalSource: true }, notes)
  assert.equal(state.state, 'can-thu-lai')
  assert.equal(state.canPublish, true)
  // A code with a ref is released even if a later entry failed: the server keeps that ref (publish route `done`).
  assert.deepEqual(state.released.map((r) => r.code), ['2.000528'])
  assert.deepEqual(state.retry.map((r) => r.code), ['2.000635', '2.002189'])
  assert.equal(state.line.text, 'Còn 2 thủ tục chưa phát hành xong: bấm «Phát hành» lại.')
})

test('publishState: released is the only green state, and only with a release', () => {
  const published = [{ code: '2.000635', version: '2.0.0', ref: '2.000635/quoc-gia@2.0.0', at: 't', by: 'b' }]
  const done = publishState(update({ status: 'da-phat-hanh', published }), { nationalSource: true }, [note('2.000635'), note('1.000894', { national: false })])
  assert.equal(done.state, 'da-phat-hanh')
  assert.equal(done.line.tone, 'ok')
  assert.deepEqual(done.local, ['1.000894'])
  const none = publishState(update({ status: 'da-phat-hanh', published: [] }), { nationalSource: true }, [note('1.000894', { national: false })])
  assert.notEqual(none.line.tone, 'ok')
  assert.equal(publishState(update({ status: 'la' }), { nationalSource: true }, []).state, 'error')
  assert.equal(publishState(null, {}, []).state, 'error')
})

test('draftingProgress counts the lines in, and a draft that stopped is stuck', () => {
  assert.deepEqual(draftingProgress(detail({ drafting: true, running: true, items: [item(5)] })), { done: 1, total: 2, drafting: true, stuck: false })
  assert.deepEqual(draftingProgress(detail({ drafting: true, running: false, items: [item(5)] })), { done: 1, total: 2, drafting: true, stuck: true })
  assert.deepEqual(draftingProgress(detail()), { done: 2, total: 2, drafting: false, stuck: false })
})

const crosswalk = {
  from: FROM,
  to: TO,
  rows: [
    { id: 'ht-11-1', from: { article: 11, quote: 'q' }, change: 'bo', to: [], note: '' },
    { id: 'ht-11-2', from: { article: 11, quote: 'q' }, change: 'doi-noi-dung', to: [{ article: 12, quote: 'nộp lệ phí' }], note: '' },
    { id: 'ht-11-3', from: { article: 11, quote: 'q' }, change: 'cho-nghi-dinh', to: [{ article: 29, quote: 'nghị định' }], note: '' },
    { id: 'ht-11-4', from: { article: 11, quote: 'q' }, change: 'gop', to: [{ article: 12, quote: 'khác' }, { article: 3, quote: 'trong ngày' }], note: '' },
    { id: 'ht-9', from: { article: 9, quote: 'q' }, change: 'bo', to: [], note: '' },
    ...[2, 3, 8, 25].map((a) => ({ id: `ht-5-${a}`, from: { article: 5, quote: 'q' }, change: 'gop', to: [{ article: a, quote: `điều ${a}` }], note: '' })),
  ],
}

test('crosswalkSuggestion builds the edit as the server builds the crosswalk proposal', () => {
  const s = crosswalkSuggestion(`${FROM}/dieu-11`, crosswalk, update())
  assert.equal(s.kind, 'use')
  // bo and cho-nghi-dinh give no target; one entry per article, its first quote.
  assert.deepEqual(s.to, [{ article: 12, quote_new: 'nộp lệ phí' }, { article: 3, quote_new: 'trong ngày' }])
  assert.equal(s.note, 'Theo bảng đối chiếu: ht-11-1, ht-11-2, ht-11-3, ht-11-4')
  assert.equal(textError(s.note), null)
})

test('crosswalkSuggestion refuses what the edit route would refuse', () => {
  assert.equal(MAX_TARGETS, 3)
  assert.deepEqual(crosswalkSuggestion(`${FROM}/dieu-9`, crosswalk, update()), { kind: 'none' })
  assert.deepEqual(crosswalkSuggestion(`${FROM}/dieu-7`, crosswalk, update()), { kind: 'none' })
  assert.deepEqual(crosswalkSuggestion(`${FROM}/dieu-5`, crosswalk, update()), { kind: 'too-many', count: 4 })
  assert.deepEqual(crosswalkSuggestion(`${FROM}/dieu-11`, { ...crosswalk, to: 'luat-khac' }, update()), { kind: 'unavailable' })
  assert.deepEqual(crosswalkSuggestion(`${FROM}/dieu-11`, null, update()), { kind: 'unavailable' })
  assert.deepEqual(crosswalkSuggestion('luat-khac/dieu-11', crosswalk, update()), { kind: 'unavailable' })
})

test('wrongAiLine is an AI line with an error or one the accuracy count marks wrong', () => {
  const ai = (extra) => item(5, { proposal: proposal({ source: 'ai', ...extra }) })
  const score = { rows: [{ old_article: `${FROM}/dieu-5`, ok: false }, { old_article: `${FROM}/dieu-11`, ok: true }] }
  assert.equal(wrongAiLine(ai(), score), true)
  assert.equal(wrongAiLine(item(11, { proposal: proposal({ source: 'ai' }) }), score), false)
  assert.equal(wrongAiLine(ai({ error: 'x' }), { rows: [] }), true)
  assert.equal(wrongAiLine(item(5), score), false)
})

test('isDetail accepts only the shape the detail route sends', () => {
  assert.equal(isDetail(detail()), true)
  for (const bad of [null, {}, { ...detail(), items: {} }, { ...detail(), notes: null }, { ...detail(), update: null }, { ...detail(), caps: undefined }, { ...detail(), update: { ...update(), expected_items: '2' } }, { ...detail(), items: [null] }]) {
    assert.equal(isDetail(bad), false, JSON.stringify(bad)?.slice(0, 60))
  }
})

test('problemText says each problem of a note check in words, as the approve route does', () => {
  assert.equal(problemText({ kind: 'time', value: '03 ngày làm việc' }), 'thời hạn 03 ngày làm việc')
  assert.equal(problemText({ kind: 'price', value: '8.000' }), 'lệ phí 8.000')
  assert.equal(problemText({ kind: 'missing', value: 'Instance này không có dữ liệu của thủ tục' }), 'Instance này không có dữ liệu của thủ tục')
  assert.equal(problemText({ kind: 'law-not-in-force', value: 'luat-ho-tich-2014' }), 'luật không còn hiệu lực vào ngày áp dụng luat-ho-tich-2014')
  assert.equal(problemText({ kind: 'la', value: 'x' }), 'la x')
  assert.equal(problemText(null), 'vấn đề chưa rõ')
})

test('editStart: an edited line opens with its edit, not the proposal; any other line with the proposal', () => {
  const edited = { old_article: `${FROM}/dieu-5`, proposal: proposal(), decision: 'sua', final: { to: [{ article: 7, quote_new: 'đoạn đã sửa' }], note: 'Ghi chú đã sửa', checks: { old: true, new: [true] } }, review: [] }
  assert.deepEqual(editStart(edited, 1), { rows: [{ article: 7, quote: 'đoạn đã sửa' }], note: 'Ghi chú đã sửa' })
  const fresh = { old_article: `${FROM}/dieu-5`, proposal: proposal(), decision: 'chua', final: null, review: [] }
  assert.deepEqual(editStart(fresh, 1), { rows: [{ article: 3, quote: 'trong ngày làm việc tiếp theo' }], note: '' })
  // An accepted line keeps its proposal as the start: only an edit is the person's own text.
  assert.deepEqual(editStart({ ...fresh, decision: 'chap-nhan', final: { to: [{ article: 9, quote_new: 'x' }], note: 'n', checks: { new: [true] } } }, 1).rows, [{ article: 3, quote: 'trong ngày làm việc tiếp theo' }])
  assert.deepEqual(editStart({ old_article: `${FROM}/dieu-5`, proposal: { source: 'ai', error: 'hết giờ' }, decision: 'chua' }, 4), { rows: [{ article: 4, quote: '' }], note: '' })
})

test('publishState: the codes to release leave out those already released', () => {
  const published = [{ code: '2.000635', ref: '2.000635/quoc-gia@2.0.0', version: '2.0.0' }, { code: '2.000815', error: 'x', version: '3.0.0' }]
  const state = publishState(update({ status: 'da-duyet', published }), { nationalSource: true }, [note('2.000635'), note('2.000815'), note('2.000900'), note('1.000894', { national: false })])
  assert.deepEqual(state.toRelease, ['2.000815', '2.000900'])
  assert.deepEqual(state.national, ['2.000635', '2.000815', '2.000900'])
})

test('lawLabels: a law is named by its title and number from the evidence answer, else by its slug', () => {
  const labels = lawLabels({ evidence: { documents: [
    { id: 'luat-ho-tich-2026', title: 'Luật Hộ tịch', number: '03/2026/QH16' },
    { id: 'cong-dvc', title: 'Cổng Dịch vụ công', number: null },
    { id: 7, title: 'không phải mã' },
    null,
  ] } })
  assert.equal(lawLabel(labels, 'luat-ho-tich-2026'), 'Luật Hộ tịch 03/2026/QH16')
  assert.equal(lawLabel(labels, 'cong-dvc'), 'Cổng Dịch vụ công')
  assert.equal(lawLabel(labels, 'luat-ho-tich-2014'), 'luat-ho-tich-2014')
  for (const bad of [null, {}, { evidence: { documents: 'x' } }]) assert.equal(lawLabels(bad).size, 0)
  assert.equal(lawLabel(lawLabels({ evidence: { documents: [{ id: 'constructor', title: 'Hỏng' }] } }), 'toString'), 'toString')
})
