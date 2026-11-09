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
  DOCX, QUOTE, READER_IDLE, applyBody, branchDefault, branchSteps, bulkConfirmable, canApply, confirm, confirmBlock, confirmClean,
  docType, dropStaleBranch, excerptRef, fieldProblem, flowCheckBody, guessKind, holderBody, isHalfHours, itemAtLine, keptFields, keptFlow,
  answerHolder, cardKey, centreShift, cleaned, toSave, doneSentence, emptySentence, fileLooksLike, flagBlocks, liveFlags, restatedErrors, showResultNow, vnNumber, litLines, mergeApplied, nameProblem, nextKey, sayAgain, tabStop, overLimit, peopleOf, proposeHolder, provenanceOf, renumberErrors,
  restoreHolder, setHolder, shownRules,
  readerHttpMessage, readerReducer, reject, ruleText, suggestedValue, totalHours, undo,
} from './reader.js'

const step = (n, extra = {}) => ({
  key: `s${n}`, kind: 'step', value: { ten: `Bước ${n}`, vai: 'cong-chuc', so_gio: 1 },
  quote: `bước ${n}`, span: { from: n, to: n }, quoteStatus: 'verbatim', flags: [], ...extra,
})
const steps = (count) => Array.from({ length: count }, (_, i) => step(i + 1))
const accept = (items) => Object.fromEntries(items.map((i) => [i.key, { action: 'accept', value: i.value }]))
const run = (events, from = READER_IDLE) => events.reduce(readerReducer, from)

test('docType follows the extension, then the declared type', () => {
  assert.equal(docType({ name: 'a.PDF', type: '' }), 'application/pdf')
  assert.equal(docType({ name: 'a.docx', type: '' }), DOCX)
  assert.equal(docType({ name: 'a', type: DOCX }), DOCX)
  assert.equal(docType({ name: 'a.txt', type: 'text/plain' }), null)
})

test('guessKind reads an accent-free, lower-case name', () => {
  assert.equal(guessKind('To-khai-khai-sinh.pdf'), 'form')
  assert.equal(guessKind('Tờ khai đăng ký.docx'), 'form')
  assert.equal(guessKind('TK01.pdf'), 'form')
  assert.equal(guessKind('Biểu mẫu 3.pdf'), 'form')
  assert.equal(guessKind('QĐ quy trình.docx'), 'flow')
})

test('the text event sets the page text and starts reading', () => {
  const s = run([{ t: 'text', id: 'r1', name: 'a.pdf', pages: 2, chars: 9, lines: [{ n: 1, text: 'x' }] }])
  assert.equal(s.status, 'reading')
  assert.deepEqual([s.id, s.name, s.pages, s.lines.length], ['r1', 'a.pdf', 2, 1])
})

test('an item with a known key replaces it in place; a new key is appended', () => {
  const a = step(1)
  const s = run([{ t: 'item', ...a }, { t: 'item', ...step(2) }, { t: 'item', ...a, flags: [{ code: 'x', message: 'm' }] }])
  assert.deepEqual(s.items.map((i) => i.key), ['s1', 's2'])
  assert.equal(s.items[0].flags.length, 1)
})

test('reset clears the items but keeps the text', () => {
  const s = run([{ t: 'text', id: 'r', name: 'n', pages: 1, chars: 1, lines: [{ n: 1, text: 'x' }] }, { t: 'item', ...step(1) }, { t: 'reset' }])
  assert.deepEqual(s.items, [])
  assert.equal(s.lines.length, 1)
  assert.equal(s.status, 'reading')
})

test('done keeps the summary and error drops the items but keeps the lines', () => {
  const text = { t: 'text', id: 'r', name: 'n', pages: 1, chars: 1, lines: [{ n: 1, text: 'x' }] }
  const done = run([text, { t: 'item', ...step(1) }, { t: 'done', model: 'm', seconds: 3, promptTokens: 5, count: 1 }])
  assert.equal(done.status, 'done')
  assert.deepEqual(done.done, { model: 'm', seconds: 3, promptTokens: 5, count: 1 })
  const failed = run([text, { t: 'item', ...step(1) }, { t: 'item', ...step(2) }, { t: 'error', code: 'busy', message: 'Bận' }])
  assert.equal(failed.status, 'error')
  assert.deepEqual(failed.error, { code: 'busy', message: 'Bận' })
  assert.deepEqual(failed.items, [])
  assert.equal(failed.lines.length, 1)
})

test('an unknown event changes nothing', () => {
  assert.equal(readerReducer(READER_IDLE, { t: 'mystery' }), READER_IDLE)
})

test('confirm accepts an unchanged value and records an edit otherwise', () => {
  const item = step(1)
  assert.deepEqual(confirm(item, {}, { ...item.value }).s1, { action: 'accept', value: item.value })
  assert.equal(confirm(item, {}, { ...item.value, so_gio: 2 }).s1.action, 'edit')
  assert.equal(confirm(item, {}).s1.action, 'accept')
  const before = {}
  confirm(item, before)
  assert.deepEqual(before, {})
})

test('reject records a rejection without touching the others', () => {
  const d = reject('s2', { s1: { action: 'accept', value: 1 } })
  assert.equal(d.s2.action, 'reject')
  assert.equal(d.s1.action, 'accept')
})

test('suggestedValue merges the flag suggestion into the item value', () => {
  const item = step(1, { value: { ten: 'A', vai: 'cong-chuc', so_gio: 3.75 } })
  assert.deepEqual(suggestedValue(item, { code: 'hours-half', message: 'm', suggest: { so_gio: 4 } }), { ten: 'A', vai: 'cong-chuc', so_gio: 4 })
  assert.deepEqual(suggestedValue(item, { code: 'x', message: 'm' }), item.value)
})

test('only unflagged, found, undecided items are confirmed in bulk', () => {
  const items = [step(1), step(2, { quoteStatus: 'missing' }), step(3, { flags: [{ code: 'x', message: 'm' }] }), step(4), step(5, { quoteStatus: 'rebuilt' })]
  const decided = { s4: { action: 'reject' } }
  assert.equal(bulkConfirmable(items[0], undefined), true)
  assert.equal(bulkConfirmable(items[3], decided.s4), false)
  const d = confirmClean(items, decided)
  assert.deepEqual(Object.keys(d).sort(), ['s1', 's4', 's5'])
  assert.equal(d.s4.action, 'reject')
  assert.equal(d.s1.action, 'accept')
})

test('overLimit names the kept steps from the 13th on', () => {
  const items = steps(14)
  assert.deepEqual([...overLimit(items, {})], ['s13', 's14'])
  const dropped = { s1: { action: 'reject' }, s2: { action: 'reject' } }
  assert.equal(overLimit(items, dropped).size, 0)
  assert.equal(overLimit(steps(12), {}).size, 0)
})

test('keptFlow and totalHours skip rejected steps, branches and fields, and use edited values', () => {
  const items = [step(1), step(2), { key: 'b1', kind: 'branch', value: { so_gio: 5 }, span: null, quoteStatus: 'verbatim', flags: [] }, { key: 'f1', kind: 'field', value: {}, span: null, quoteStatus: 'verbatim', flags: [] }]
  const d = { s1: { action: 'edit', value: { ten: 'Mới', vai: 'lanh-dao', so_gio: 2.5 } }, s2: { action: 'reject' } }
  const flow = keptFlow(items, d)
  assert.deepEqual(flow, [{ ma: 's1', ten: 'Mới', vai: 'lanh-dao', so_gio: 2.5 }])
  assert.equal(totalHours(flow), 2.5)
  assert.equal(totalHours([{ so_gio: 1 }, { so_gio: null }, { so_gio: 'x' }, { so_gio: 0.5 }]), 1.5)
})

test('canApply explains the first thing in the way', () => {
  const items = steps(4)
  const ok = { state: { status: 'done', items }, decisions: accept(items), rules: [{ id: 'a', ok: true }], kind: 'flow' }
  assert.deepEqual(canApply(ok), { ok: true, reason: null })
  assert.match(canApply({ ...ok, state: { status: 'reading', items } }).reason, /chưa đọc xong/i)
  assert.match(canApply({ ...ok, decisions: { ...ok.decisions, s2: undefined } }).reason, /còn 1 mục chưa xác nhận/i)
  assert.match(canApply({ ...ok, rules: [{ id: 'a', ok: true }, { id: 'b', ok: false }] }).reason, /luật chưa đạt/i)
  const many = steps(13)
  assert.match(canApply({ ...ok, state: { status: 'done', items: many }, decisions: accept(many) }).reason, /còn 1 bước vượt quá 12/i)
  const few = steps(2)
  assert.match(canApply({ ...ok, state: { status: 'done', items: few }, decisions: accept(few) }).reason, /ít nhất 3 bước/i)
  assert.equal(canApply({ ...ok, state: { status: 'done', items: few }, decisions: accept(few), kind: 'form' }).ok, true)
})

test('canApply refuses while a card is being edited or holds an unsaved draft, for a flow and a form', () => {
  const items = steps(4)
  const flow = { state: { status: 'done', items }, decisions: accept(items), rules: [{ id: 'a', ok: true }], kind: 'flow' }
  assert.deepEqual(canApply({ ...flow, held: 1 }), { ok: false, reason: 'Còn 1 thẻ đang sửa hoặc có thay đổi chưa lưu' })
  assert.deepEqual(canApply({ ...flow, held: 0 }), { ok: true, reason: null })
  const fields = [{ key: 'f1', kind: 'field', value: { label: 'Họ tên', type: 'text' }, flags: [] }]
  const form = { state: { status: 'done', items: fields }, decisions: accept(fields), rules: null, kind: 'form' }
  assert.deepEqual(canApply({ ...form, held: 2 }), { ok: false, reason: 'Còn 2 thẻ đang sửa hoặc có thay đổi chưa lưu' })
  assert.deepEqual(canApply({ ...form, held: 0 }), { ok: true, reason: null })
  // An undecided card is said first: deciding it is the first thing to do.
  assert.match(canApply({ ...flow, decisions: { ...flow.decisions, s2: undefined }, held: 1 }).reason, /còn 1 mục chưa xác nhận/i)
})

test('canApply counts rejected steps out of the minimum', () => {
  const items = steps(3)
  const d = { ...accept(items), s3: { action: 'reject' } }
  assert.match(canApply({ state: { status: 'done', items }, decisions: d, rules: [], kind: 'flow' }).reason, /ít nhất 3 bước/i)
})

test('applyBody gives every item an action and sends a value only for edits', () => {
  const items = [step(1), step(2), step(3)]
  const decisions = { s1: { action: 'accept', value: items[0].value }, s2: { action: 'edit', value: { ten: 'Sửa', vai: 'cong-chuc', so_gio: 2 } }, s3: { action: 'reject' } }
  const context = { processingTime: 'PT8H', xacMinh: null, fields: [], issuesCertificate: false, stepCodes: ['a'], steps: 6 }
  const body = applyBody({ items, decisions, holder: {}, context })
  assert.deepEqual(body.items, [
    { key: 's1', action: 'accept' },
    { key: 's2', action: 'edit', value: { ten: 'Sửa', vai: 'cong-chuc', so_gio: 2 } },
    { key: 's3', action: 'reject' },
  ])
  assert.equal('holder' in body, false)
  assert.equal('steps' in body.context, false)
  assert.equal(body.context.processingTime, 'PT8H')
  assert.deepEqual(applyBody({ items: [], decisions: {}, holder: { holderName: 'f1' }, context }).holder, { holderName: 'f1' })
  assert.throws(() => applyBody({ items, decisions: {}, holder: {}, context }), /s1/)
})

// /apply answers 400 to a verificationTime that is present but not a string, so a draft without one sends no key.
test('applyBody carries the national cap of the branch only when the draft has one', () => {
  const context = { processingTime: 'P1D', xacMinh: null, fields: [], issuesCertificate: false, stepCodes: [] }
  assert.equal(applyBody({ items: [], decisions: {}, holder: {}, context: { ...context, verificationTime: 'P5D' } }).context.verificationTime, 'P5D')
  assert.equal('verificationTime' in applyBody({ items: [], decisions: {}, holder: {}, context }).context, false)
  assert.equal('verificationTime' in applyBody({ items: [], decisions: {}, holder: {}, context: { ...context, verificationTime: undefined } }).context, false)
})

test('QUOTE has a tone, label and icon per level', () => {
  assert.deepEqual(Object.keys(QUOTE), ['verbatim', 'rebuilt', 'missing'])
  assert.equal(QUOTE.missing.tone, 'bad')
  assert.equal(QUOTE.rebuilt.icon, '≈')
})

test('litLines, itemAtLine and nextKey', () => {
  const items = [step(1, { span: { from: 3, to: 5 } }), step(2, { span: null }), step(3, { span: { from: 5, to: 6 } })]
  assert.deepEqual([...litLines(items[0])], [3, 4, 5])
  assert.equal(litLines(items[1]).size, 0)
  assert.equal(itemAtLine(items, 4), 's1')
  assert.equal(itemAtLine(items, 6), 's3')
  assert.equal(itemAtLine(items, 9), null)
  const keys = ['s1', 's2', 's3']
  assert.equal(nextKey(keys, 's1', 'down'), 's2')
  assert.equal(nextKey(keys, 's3', 'down'), 's3')
  assert.equal(nextKey(keys, 's1', 'up'), 's1')
  assert.equal(nextKey(keys, 's3', 'up'), 's2')
  assert.equal(nextKey(keys, null, 'down'), 's1')
  assert.equal(nextKey([], null, 'down'), null)
})

test('readerHttpMessage gives every failure a plain Vietnamese sentence', () => {
  assert.equal(readerHttpMessage({ status: 401, message: 'Unauthorized' }), 'Phiên đăng nhập đã hết, hãy đăng nhập lại.')
  assert.equal(readerHttpMessage({ status: 413, message: 'Request body is too large' }), 'Tệp lớn hơn 10 MB. Hãy nén hoặc tách tài liệu.')
  assert.equal(readerHttpMessage({ status: 429, message: 'Rate limit exceeded' }), 'Bạn thao tác hơi nhanh, đợi một phút rồi thử lại.')
  for (const status of [500, 502, 503, 504]) assert.equal(readerHttpMessage({ status, message: 'Service Unavailable' }), 'Máy chủ đang bận hoặc tạm dừng, thử lại sau ít phút.')
  assert.equal(readerHttpMessage({ message: 'Failed to fetch' }), 'Không kết nối được máy chủ.')
  for (const status of [400, 403, 404, 409, 415]) assert.equal(readerHttpMessage({ status, message: 'Đang đọc một tài liệu' }), 'Đang đọc một tài liệu')
})

test('a 4xx without a usable Vietnamese message falls back to a generic sentence', () => {
  for (const message of ['', undefined, 'Lỗi 404', 'Not Found', 'Bad Request']) {
    const text = readerHttpMessage({ status: 404, message })
    assert.match(text, /Không thực hiện được yêu cầu này/)
  }
})

test('start clears the previous reading so an early error shows nothing old', () => {
  const old = run([{ t: 'text', id: 'r1', name: 'cu.pdf', pages: 3, chars: 9, lines: [{ n: 1, text: 'x' }] }, { t: 'item', ...step(1) }])
  const s = run([{ t: 'start', name: 'moi.pdf' }, { t: 'error', code: 'busy', message: 'Bận' }], old)
  assert.deepEqual([s.id, s.name, s.lines, s.items, s.status], [null, 'moi.pdf', [], [], 'error'])
  assert.equal(readerReducer(old, { t: 'start', name: 'moi.pdf' }).status, 'reading')
})

test('canApply refuses an empty reading of either kind', () => {
  for (const kind of ['flow', 'form']) assert.equal(canApply({ state: { status: 'done', items: [] }, decisions: {}, rules: [], kind }).ok, false)
})

test('excerptRef names the lines and pages an excerpt matched', () => {
  const lines = [{ n: 11, p: 1 }, { n: 12, p: 2 }, { n: 13, p: 2 }, { n: 14, p: 2 }, { n: 15, p: 3 }]
  assert.equal(excerptRef({ from: 12, to: 14 }, lines), 'Dòng 12–14, trang 2')
  assert.equal(excerptRef({ from: 13, to: 13 }, lines), 'Dòng 13, trang 2')
  assert.equal(excerptRef({ from: 11, to: 15 }, lines), 'Dòng 11–15, trang 1–3')
  assert.equal(excerptRef(null, lines), null)
})

const branch = (extra = {}) => ({
  key: 'b1', kind: 'branch', value: { so_gio: 2, buoc: null, suggest: { buoc: 'tham-dinh' } },
  quote: 'cần xác minh', span: null, quoteStatus: 'missing', flags: [], ...extra,
})
const withCodes = () => [
  step(1, { value: { ma: 'tiep-nhan', ten: 'Tiếp nhận', vai: 'mot-cua', so_gio: 1 } }),
  step(2, { value: { ma: 'tham-dinh', ten: 'Thẩm định', vai: 'cong-chuc', so_gio: 4 } }),
  step(3, { value: { ma: 'xem-xet', ten: 'Xem xét', vai: 'cong-chuc', so_gio: 2 } }),
  branch(),
]

test('branchSteps offers kept steps whose current role is Công chức, numbered by position', () => {
  const items = withCodes()
  assert.deepEqual(branchSteps(items, {}), [{ key: 's2', number: 2, ten: 'Thẩm định' }, { key: 's3', number: 3, ten: 'Xem xét' }])
  const d = reject('s3', confirm(items[1], {}, { ...items[1].value, ten: 'Thẩm tra' }))
  assert.deepEqual(branchSteps(items, d), [{ key: 's2', number: 2, ten: 'Thẩm tra' }])
  assert.deepEqual(branchSteps(items, confirm(items[0], {}, { ...items[0].value, vai: 'cong-chuc' })).map((s) => s.key), ['s1', 's2', 's3'])
})

// Copy of BRANCH_STEP_CASES in server/layers.test.js (web and server do not import each other): the steps offered for
// the branch are exactly the codes flowErrors accepts. The page always names a step, so undefined and null are server-only.
const MC = 'mot-cua'
const CC = 'cong-chuc'
const LD = 'lanh-dao'
const BRANCH_STEP_CASES = [
  { name: 'two clerks, two leaders', flow: [['nhan', MC], ['kiem-tra', CC], ['tham-dinh', CC], ['trinh-ky', LD], ['ky', LD], ['tra', MC]], ok: ['kiem-tra', 'tham-dinh'], bad: ['nhan', 'trinh-ky', 'ky', 'tra', 'khong-co'] },
  { name: 'a clerk after signing', flow: [['nhan', MC], ['xet', CC], ['ky', LD], ['sau', CC]], ok: ['xet'], bad: ['ky', 'sau'] },
  { name: 'no sign step', flow: [['nhan', MC], ['a', CC], ['b', CC]], ok: ['a', 'b'], bad: ['nhan'] },
  { name: 'step not named', flow: [['nhan', MC], ['xet', CC], ['ky', LD]], ok: ['xet', undefined, null], bad: [] },
]
test('branchSteps offers the steps the server accepts for the branch and none it refuses, on the shared cases', () => {
  for (const { name, flow, ok, bad } of BRANCH_STEP_CASES) {
    const items = flow.map(([ma, vai], i) => step(i + 1, { key: ma, value: { ma, ten: `Bước ${i + 1}`, vai, so_gio: 1 } }))
    const offered = branchSteps(items, {}).map((s) => s.key)
    assert.deepEqual(offered, ok.filter((c) => typeof c === 'string'), name)
    for (const code of bad) assert.ok(!offered.includes(code), `${name}: ${code}`)
  }
})
test('branchSteps reads the sign step from the steps kept and their current roles', () => {
  const items = [['nhan', MC], ['xet', CC], ['ky', LD], ['sau', CC]].map(([ma, vai], i) => step(i + 1, { key: ma, value: { ma, ten: `Bước ${i + 1}`, vai, so_gio: 1 } }))
  assert.deepEqual(branchSteps(items, reject('ky', {})).map((s) => s.key), ['xet', 'sau'])
  assert.deepEqual(branchSteps(items, confirm(items[3], {}, { ...items[3].value, vai: 'lanh-dao' })).map((s) => s.key), ['xet'])
  assert.deepEqual(branchSteps(items, {}).map((s) => s.number), [2])
})

test('branchDefault turns the suggested step code into that step item key', () => {
  const items = withCodes()
  assert.equal(branchDefault(items.at(-1), items, {}), 's2')
  assert.equal(branchDefault(branch({ value: { so_gio: 2, buoc: null } }), items, {}), null)
  assert.equal(branchDefault(items.at(-1), items, reject('s2', {})), null, 'a dropped step is not offered')
})

test('dropStaleBranch clears a branch decision whose step is gone or no longer Công chức', () => {
  const items = withCodes()
  const b = items.at(-1)
  const picked = confirm(b, {}, { ...b.value, buoc: 's2' })
  assert.deepEqual(dropStaleBranch(items, picked), picked)
  assert.equal(dropStaleBranch(items, reject('s2', picked)).b1, undefined)
  const moved = confirm(items[1], picked, { ...items[1].value, vai: 'lanh-dao' })
  assert.equal(dropStaleBranch(items, moved).b1, undefined)
  const dropped = reject('b1', {})
  assert.deepEqual(dropStaleBranch(items, reject('s2', dropped)), reject('s2', dropped), 'a rejected branch needs no step')
})

test('isHalfHours accepts zero and multiples of 0.5 only', () => {
  for (const ok of [0, 0.5, 1, 7.5]) assert.equal(isHalfHours(ok), true)
  for (const bad of [-0.5, 3.75, Number.NaN, Infinity]) assert.equal(isHalfHours(bad), false)
})

test('undoing a drop gives back the decision made before it, edits included', () => {
  const item = step(6)
  const edited = confirm(item, {}, { ...item.value, ten: 'Thẩm tra' })
  const dropped = reject('s6', edited)
  assert.equal(dropped.s6.action, 'reject')
  assert.deepEqual(undo('s6', dropped), edited)
  assert.deepEqual(undo('s2', reject('s2', edited)), edited, 'a drop of an undecided card undoes to undecided')
  assert.deepEqual(applyBody({ items: [item], decisions: dropped, context: {} }).items, [{ key: 's6', action: 'reject' }])
})

test('confirmBlock refuses hours that are not a multiple of 0.5, also when suggested', () => {
  assert.equal(confirmBlock(step(1)), null)
  const half = step(2, { value: { ten: 'Thẩm định', vai: 'cong-chuc', so_gio: 3.75 } })
  assert.match(confirmBlock(half), /bội của 0,5/)
  const flag = { code: 'hours-mismatch', message: 'Văn bản ghi 3,75 giờ', suggest: { so_gio: 3.75 } }
  assert.match(confirmBlock(step(3), suggestedValue(step(3), flag)), /bội của 0,5/)
  assert.equal(confirmBlock({ key: 'f1', kind: 'field', value: { label: 'Họ tên' } }), null, 'fields have no hours')
})

test('nameProblem asks for a name and refuses an expression, as the server does', () => {
  assert.equal(nameProblem('Tiếp nhận'), null)
  assert.equal(nameProblem('  '), 'Nhập tên bước')
  assert.match(nameProblem('Bước ${process.exit()}'), /\$\{/)
  assert.match(nameProblem('Bước #\u200b{x}'), /#\{/, 'invisible characters do not hide it')
})

const coded = (extra = {}) => ({
  key: 'b1', kind: 'branch', value: { so_gio: 2, buoc: null, suggest: { buoc: 'buoc-2' } },
  quote: 'xác minh', span: { from: 9, to: 9 }, quoteStatus: 'verbatim', flags: [], ...extra,
})
const numbered = (items) => items.map((i, at) => (i.kind === 'step' ? { ...i, value: { ...i.value, ma: `buoc-${at + 1}` } } : i))

test('bulk confirm skips held cards and hours /apply refuses, as a single Xác nhận does', () => {
  const half = step(3, { value: { ten: 'Bước 3', vai: 'cong-chuc', so_gio: 3.75 } })
  const items = [step(1), step(2), half, step(4)]
  const d = confirmClean(items, {}, new Set(['s2', 's4']))
  assert.deepEqual(Object.keys(d), ['s1'], 'an edited card, a kept draft and 3.75 hours stay for the person')
})

test('bulk confirm leaves the branch: the person picks the step it hangs off', () => {
  const items = numbered([step(1), step(2), step(3), coded()])
  const d = confirmClean(items, {})
  assert.deepEqual(Object.keys(d), ['s1', 's2', 's3'])
  assert.match(canApply({ state: { status: 'done', items }, decisions: d, rules: [], kind: 'flow' }).reason, /còn 1 mục chưa xác nhận/i)
})

test('canApply waits for rules checked against the current flow, then for its errors', () => {
  const items = steps(4)
  const ok = { state: { status: 'done', items }, decisions: accept(items), rules: [{ id: 'a', ok: true }], kind: 'flow' }
  assert.match(canApply({ ...ok, rules: null }).reason, /đang kiểm luật/i)
  assert.match(canApply({ ...ok, errors: ['Bước 2: x', 'Bước 3: y'] }).reason, /còn 2 lỗi/i)
  assert.equal(canApply({ ...ok, errors: [] }).ok, true)
})

test('flowCheckBody checks kept steps by key and the branch the page would send', () => {
  const items = numbered([step(1), step(2), step(3), coded()])
  const current = { vai: 'cong-chuc', so_gio: 4, buoc: 'tham-dinh' }
  const kept = { ...accept(items.slice(0, 3)), s3: { action: 'reject' }, b1: { action: 'edit', value: { ...items[3].value, buoc: 's2', so_gio: 1.5 } } }
  assert.deepEqual(flowCheckBody({ items, decisions: kept, processingTime: 'P1D', xacMinh: current }), {
    flow: [{ ma: 's1', ten: 'Bước 1', vai: 'cong-chuc', so_gio: 1 }, { ma: 's2', ten: 'Bước 2', vai: 'cong-chuc', so_gio: 1 }],
    processingTime: 'P1D',
    xacMinh: { vai: 'cong-chuc', so_gio: 1.5, buoc: 's2' },
  })
  // The old branch names a step code no key can match; /apply moves it, so the check must not report it missing.
  const dropped = { ...kept, b1: { action: 'reject' } }
  assert.deepEqual(flowCheckBody({ items, decisions: dropped, processingTime: 'P1D', xacMinh: current }).xacMinh, { vai: 'cong-chuc', so_gio: 4 })
  assert.equal('xacMinh' in flowCheckBody({ items, decisions: dropped, processingTime: 'P1D', xacMinh: null }), false)
})

test('ruleText words every flow-check rule both ways', () => {
  const ids = ['step-count', 'first-mot-cua', 'clerk-before-sign', 'sign-lanh-dao', 'after-sign-mot-cua', 'hours']
  for (const id of ids) {
    const [yes, no] = [ruleText({ id, ok: true }, 5), ruleText({ id, ok: false }, 5)]
    assert.ok(yes && no && yes !== no, id)
  }
  assert.equal(ruleText({ id: 'first-mot-cua', ok: true }), 'Bước đầu là Một cửa')
  assert.equal(ruleText({ id: 'clerk-before-sign', ok: false }), 'Thiếu bước Công chức trước bước ký')
  assert.match(ruleText({ id: 'step-count', ok: false }, 14), /14 bước/)
  assert.equal(ruleText({ id: 'new-rule', ok: false }), 'new-rule')
})

test('ruleText words the branch-hours rule, and flowCheckBody sends the verification deadline only when there is one', () => {
  assert.equal(ruleText({ id: 'branch-hours', ok: true }), 'Khi xác minh vẫn trong thời hạn luật')
  assert.equal(ruleText({ id: 'branch-hours', ok: false }), 'Khi xác minh vượt thời hạn luật')
  const items = numbered([step(1), step(2), step(3)])
  const args = { items, decisions: accept(items), processingTime: 'P1D', xacMinh: null }
  assert.equal(flowCheckBody({ ...args, verificationTime: 'P5D' }).verificationTime, 'P5D')
  assert.equal('verificationTime' in flowCheckBody(args), false)
  assert.equal('verificationTime' in flowCheckBody({ ...args, verificationTime: undefined }), false)
})

test('mergeApplied replaces only the flow and the branch, and drops a null branch', () => {
  const s = { name: 'Khai sinh', processingTime: 'P1D', 'x:flow': [{ ma: 'a' }], 'x:xacMinh': { vai: 'cong-chuc', so_gio: 1 }, 'x:fields': [{ id: 'x' }] }
  const flow = [{ ma: 'tiep-nhan', ten: 'Tiếp nhận', vai: 'mot-cua', so_gio: 1 }]
  const kept = mergeApplied(s, { kind: 'flow', flow, xacMinh: { vai: 'cong-chuc', so_gio: 2, buoc: 'tiep-nhan' }, notes: [] })
  assert.deepEqual(kept, { ...s, 'x:flow': flow, 'x:xacMinh': { vai: 'cong-chuc', so_gio: 2, buoc: 'tiep-nhan' } })
  const none = mergeApplied(s, { kind: 'flow', flow, xacMinh: null, notes: [] })
  assert.equal('x:xacMinh' in none, false)
  assert.deepEqual(s['x:flow'], [{ ma: 'a' }], 'the service it came from is left alone')
})

test('provenanceOf takes the flow reading applied last, not the one read last', () => {
  const rows = [
    { id: 'c', kind: 'flow', file_name: 'moi.pdf', created_at: '2026-11-09T09:00:00Z', applied_at: null, applied_by: null },
    { id: 'b', kind: 'form', file_name: 'tk.pdf', created_at: '2026-11-09T08:00:00Z', applied_at: '2026-11-09T10:00:00Z', applied_by: 'x' },
    { id: 'a', kind: 'flow', file_name: 'cu.pdf', created_at: '2026-11-08T08:00:00Z', applied_at: '2026-11-09T09:30:00Z', applied_by: 'tk' },
    { id: 'z', kind: 'flow', file_name: 'xua.pdf', created_at: '2026-11-07T08:00:00Z', applied_at: '2026-11-08T09:30:00Z', applied_by: 'tk' },
  ]
  assert.equal(provenanceOf(rows)?.id, 'a')
  assert.equal(provenanceOf(rows.slice(0, 2)), null)
  assert.equal(provenanceOf([]), null)
})

test('renumberErrors names steps by their card, not by their place among kept steps', () => {
  const items = [step(1), step(2), step(3), step(4), coded()]
  const d = { s2: { action: 'reject' } }
  assert.deepEqual(renumberErrors([
    'Bước 3: số giờ phải là số không âm, bội của 0,5',
    'Bước 1: sau bước ký duyệt chỉ có bước thuộc vai mot-cua (Một cửa)',
    'Nhánh xác minh: bước "s3" phải là bước cong-chuc trước bước ký duyệt',
    'Nhánh xác minh: bước "tham-dinh" không có trong luồng',
    'Tổng số giờ của luồng (9) vượt thời hạn giải quyết (8 giờ)',
    'Bước 9: không có',
  ], items, d), [
    'Bước 4: số giờ phải là số không âm, bội của 0,5',
    'Bước 1: sau bước ký duyệt chỉ có bước thuộc vai mot-cua (Một cửa)',
    'Nhánh xác minh: bước 3 phải là bước cong-chuc trước bước ký duyệt',
    'Nhánh xác minh: bước "tham-dinh" không có trong luồng',
    'Tổng số giờ của luồng (9) vượt thời hạn giải quyết (8 giờ)',
    'Bước 9: không có',
  ])
})

test('renumberErrors also names the items of /apply sentences', () => {
  const items = [step(1), step(2), step(3), coded()]
  assert.deepEqual(renumberErrors([
    'Mục s3: giá trị "so_gio" không hợp lệ',
    'Mục b1: có giá trị không được sửa',
    'Mục s2 có hơn một hành động',
    'Mục thứ 4 không có trong lần đọc này',
    'Mục x9: thiếu giá trị đã sửa',
  ], items, {}), [
    'Bước 3: giá trị "so_gio" không hợp lệ',
    'Nhánh xác minh: có giá trị không được sửa',
    'Bước 2 có hơn một hành động',
    'Mục thứ 4 không có trong lần đọc này',
    'Mục x9: thiếu giá trị đã sửa',
  ])
})

test('shownRules hides order rules that pass only because there is no signing step', () => {
  const rule = (id, ok) => ({ id, ok })
  const noSign = [rule('step-count', true), rule('first-mot-cua', true), rule('clerk-before-sign', true), rule('sign-lanh-dao', false), rule('after-sign-mot-cua', true), rule('hours', true)]
  assert.deepEqual(shownRules(noSign).map((r) => r.id), ['step-count', 'first-mot-cua', 'sign-lanh-dao', 'hours'])
  const signed = noSign.map((r) => (r.id === 'sign-lanh-dao' ? rule(r.id, true) : r))
  assert.equal(shownRules(signed).length, 6)
  const failing = noSign.map((r) => (r.id === 'clerk-before-sign' ? rule(r.id, false) : r))
  assert.ok(shownRules(failing).some((r) => r.id === 'clerk-before-sign'), 'a failing rule is always shown')
})

const field = (n, value = {}, extra = {}) => ({
  key: `f${n}`, kind: 'field', value: { id: `truong${n}`, label: `Trường ${n}`, type: 'text', required: true, ...value },
  quote: `trường ${n}`, span: { from: n, to: n }, quoteStatus: 'verbatim', flags: [], ...extra,
})

test('canApply for a form needs no rules, and at least one kept field', () => {
  const items = [field(1), field(2)]
  const ok = { state: { status: 'done', items }, decisions: accept(items), rules: null, errors: ['x'], kind: 'form' }
  assert.deepEqual(canApply(ok), { ok: true, reason: null })
  assert.match(canApply({ ...ok, decisions: { f1: { action: 'reject' }, f2: { action: 'reject' } } }).reason, /ít nhất 1 trường/i)
  assert.match(canApply({ ...ok, decisions: { f1: ok.decisions.f1 } }).reason, /còn 1 mục chưa xác nhận/i)
})

test('keptFields counts the fields not dropped', () => {
  const items = [field(1), field(2), field(3)]
  assert.deepEqual(keptFields(items, { f2: { action: 'reject' } }).map((i) => i.key), ['f1', 'f3'])
})

test('fieldProblem refuses what /apply refuses for a field', () => {
  assert.equal(fieldProblem({ label: 'Họ tên', type: 'text' }), null)
  assert.deepEqual(fieldProblem({ label: '  ', type: 'text' }), { on: 'label', message: 'Nhập nhãn trường' })
  assert.equal(fieldProblem({ label: 'Tên #​{x}', type: 'text' }).on, 'label', 'invisible characters do not hide an expression')
  assert.equal(fieldProblem({ label: 'Giới tính', type: 'choice', options: ['Nam', 'Nữ'] }), null)
  for (const options of [['Nam'], ['Nam', 'Nam'], [], undefined, Array.from({ length: 21 }, (_, i) => `o${i}`), ['a', 'x'.repeat(201)]]) {
    assert.equal(fieldProblem({ label: 'Giới tính', type: 'choice', options })?.on, 'options', JSON.stringify(options))
  }
  assert.match(fieldProblem({ label: 'Giới tính', type: 'choice', options: ['Nam', '${x}'] }).message, /\$\{/)
  assert.match(fieldProblem({ label: 'Ghi chú', type: 'text', options: ['#{x}'] }).message, /#\{/, 'the server checks options of any type')
  assert.equal(fieldProblem({ label: 'Ghi chú', type: 'text', options: ['a'] }), null, 'only a choice needs 2 to 20 options')
})

test('confirmBlock and bulk confirm refuse a field /apply would refuse', () => {
  const bad = field(1, { type: 'choice', options: ['Nam'] })
  assert.match(confirmBlock(bad), /2 đến 20 lựa chọn/)
  assert.equal(confirmBlock(field(2)), null)
  assert.equal(confirmBlock(bad, { ...bad.value, options: ['Nam', 'Nữ'] }), null)
  assert.deepEqual(Object.keys(confirmClean([bad, field(2)], {})), ['f2'])
})

test('setHolder gives each slot to one field and each field at most one slot', () => {
  let h = setHolder({}, 'f1', 'holderName')
  assert.deepEqual(h, { holderName: 'f1' })
  h = setHolder(h, 'f2', 'holderBirthDate')
  assert.deepEqual(h, { holderName: 'f1', holderBirthDate: 'f2' })
  assert.equal(setHolder(h, 'f1', 'holderBirthDate'), h, 'a slot held by another field is not taken')
  h = setHolder({ holderName: 'f1' }, 'f1', 'holderBirthDate')
  assert.deepEqual(h, { holderBirthDate: 'f1' }, 'a field moved to another slot leaves its old one')
  assert.deepEqual(setHolder(h, 'f1', null), {})
  assert.deepEqual(setHolder({ holderName: 'f1' }, 'f2', 'holderName'), { holderName: 'f1' }, 'a slot held by another field is not taken')
})

test('holderBody sends only kept fields, and nothing without a certificate', () => {
  const items = [field(1), field(2), step(1)]
  const holder = { holderName: 'f1', holderBirthDate: 'f2' }
  assert.deepEqual(holderBody({ items, decisions: {}, holder, issuesCertificate: true }), holder)
  assert.deepEqual(holderBody({ items, decisions: { f2: { action: 'reject' } }, holder, issuesCertificate: true }), { holderName: 'f1' })
  assert.deepEqual(holderBody({ items, decisions: {}, holder, issuesCertificate: false }), {})
  assert.deepEqual(holderBody({ items, decisions: {}, holder: { holderName: 's1', holderBirthDate: 'f9' }, issuesCertificate: true }), {})
})

test('peopleOf finds the two people a form names in its labels', () => {
  const two = [
    field(1, { label: 'Họ, chữ đệm, tên (Bên nữ)' }), field(2, { label: 'Họ, chữ đệm, tên (Bên nam)' }),
    field(3, { label: 'Ngày, tháng, năm sinh (Bên nữ)', type: 'date' }), field(4, { label: 'Ngày, tháng, năm sinh (Bên nam)', type: 'date' }),
    field(5, { label: 'Nơi đăng ký' }),
  ]
  assert.deepEqual(peopleOf(two), ['Bên nữ', 'Bên nam'])
  assert.deepEqual(peopleOf([field(1, { label: 'Họ tên' }), field(2, { label: 'Số giấy tờ (nếu có)' })]), [])
  assert.deepEqual(peopleOf(two.slice(0, 2)), [], 'a person named once is not a column')
  const witness = [field(6, { label: 'Họ, chữ đệm, tên (Người làm chứng)' }), field(7, { label: 'Ngày, tháng, năm sinh (Người làm chứng)', type: 'date' })]
  assert.deepEqual(peopleOf([...two, ...witness]), [], 'three people are not two')
  assert.deepEqual(peopleOf([...two, field(6, { label: 'Email (nếu có)' }), field(7, { label: 'Điện thoại (nếu có)' })]), ['Bên nữ', 'Bên nam'], '"(nếu có)" names no one')
})

test('proposeHolder fills the free slots from the chosen person\'s name and birth date', () => {
  const items = [
    field(1, { label: 'Họ, chữ đệm, tên (Bên nữ)' }), field(2, { label: 'Họ, chữ đệm, tên (Bên nam)' }),
    field(3, { label: 'Ngày, tháng, năm sinh (Bên nữ)', type: 'date' }), field(4, { label: 'Ngày, tháng, năm sinh (Bên nam)', type: 'date' }),
  ]
  assert.deepEqual(proposeHolder(items, {}, {}, 'Bên nam'), { holderName: 'f2', holderBirthDate: 'f4' })
  assert.deepEqual(proposeHolder(items, {}, { holderName: 'f1' }, 'Bên nam'), { holderName: 'f1', holderBirthDate: 'f4' }, 'a slot already given stays')
  assert.deepEqual(proposeHolder(items, { f4: { action: 'reject' } }, {}, 'Bên nam'), { holderName: 'f2' })
  assert.deepEqual(proposeHolder(items, {}, { holderBirthDate: 'f2' }, 'Bên nam'), { holderBirthDate: 'f2' }, 'a field already holding a slot is not given another')
})

test('mergeApplied takes the fields /apply built for a form, as they are', () => {
  const s = { name: 'Kết hôn', 'x:flow': [{ ma: 'a' }], 'x:fields': [{ id: 'holderName' }, { id: 'x' }] }
  const fields = [{ id: 'holderName', label: 'Họ tên (Bên nữ)', type: 'text', required: true }, { id: 'x' }, { id: 'noiDangKy' }]
  assert.deepEqual(mergeApplied(s, { kind: 'form', fields }), { ...s, 'x:fields': fields })
})

test('provenanceOf takes a kind', () => {
  const rows = [
    { id: 'b', kind: 'form', applied_at: '2026-11-09T10:00:00Z' },
    { id: 'a', kind: 'flow', applied_at: '2026-11-09T09:30:00Z' },
    { id: 'c', kind: 'form', applied_at: null },
  ]
  assert.equal(provenanceOf(rows, 'form')?.id, 'b')
  assert.equal(provenanceOf(rows)?.id, 'a')
})

test('renumberErrors names fields by their card in /apply sentences', () => {
  const items = [field(1), field(2), field(3)]
  assert.deepEqual(renumberErrors([
    'Mục f2: nhãn và lựa chọn không được chứa "${" hoặc "#{"',
    'Mục f3 không thể vừa là họ tên vừa là ngày sinh',
    'Trường thứ 5 (noiSinh): thiếu nhãn (tối đa 200 ký tự)',
  ], items, { f1: { action: 'reject' } }), [
    'Trường 2: nhãn và lựa chọn không được chứa "${" hoặc "#{"',
    'Trường 3 không thể vừa là họ tên vừa là ngày sinh',
    'Trường thứ 5 (noiSinh): thiếu nhãn (tối đa 200 ký tự)',
  ])
})

test('canApply for a form judges each kept field with the holder slot it has now, as /apply does', () => {
  const bad = field(2, { label: 'Giới tính', type: 'choice', options: ['Nam'] })
  const items = [field(1), bad]
  const decisions = accept(items)
  const state = { status: 'done', items }
  assert.equal(canApply({ state, decisions, kind: 'form', holder: { holderName: 'f2' } }).ok, true, 'a holder field is rebuilt as text')
  const off = canApply({ state, decisions, kind: 'form', holder: {} })
  assert.equal(off.ok, false, 'the slot taken away leaves a choice /apply refuses')
  assert.match(off.reason, /^Trường 2: Cần từ 2 đến 20 lựa chọn/)
  assert.equal(canApply({ state, decisions: { ...decisions, f2: { action: 'reject' } }, kind: 'form', holder: {} }).ok, true, 'a dropped field is not judged')
})

test('peopleOf needs the same labels in both groups, and "(nếu có)" or "(ghi bằng chữ)" are never people', () => {
  const one = [
    field(1, { label: 'Tên gọi khác (nếu có)' }), field(2, { label: 'Số giấy tờ (nếu có)' }),
    field(3, { label: 'Ngày sinh (ghi bằng chữ)' }), field(4, { label: 'Số tiền (ghi bằng chữ)' }),
  ]
  assert.deepEqual(peopleOf(one), [])
  const apart = [
    field(1, { label: 'Họ tên (Bên A)' }), field(2, { label: 'Nơi cư trú (Bên A)' }),
    field(3, { label: 'Số hiệu (Phụ lục)' }), field(4, { label: 'Ngày ký (Phụ lục)' }),
  ]
  assert.deepEqual(peopleOf(apart), [], 'groups that share no label are not two people')
})

test('proposeHolder prefers a label with both họ and tên over another name', () => {
  const items = [
    field(1, { label: 'Tên gọi khác (Bên nam)' }), field(2, { label: 'Họ, chữ đệm, tên (Bên nam)' }),
    field(3, { label: 'Tên gọi khác (Bên nữ)' }), field(4, { label: 'Họ, chữ đệm, tên (Bên nữ)' }),
  ]
  assert.deepEqual(proposeHolder(items, {}, {}, 'Bên nam'), { holderName: 'f2' })
})

test('answerHolder moves what the last answer proposed, and keeps a slot the person set by hand', () => {
  const items = [
    field(1, { label: 'Họ, chữ đệm, tên (Bên nữ)' }), field(2, { label: 'Họ, chữ đệm, tên (Bên nam)' }),
    field(3, { label: 'Ngày, tháng, năm sinh (Bên nữ)', type: 'date' }), field(4, { label: 'Ngày, tháng, năm sinh (Bên nam)', type: 'date' }),
  ]
  const first = answerHolder(items, {}, {}, {}, 'Bên nữ')
  assert.deepEqual(first, { holder: { holderName: 'f1', holderBirthDate: 'f3' }, proposed: { holderName: 'f1', holderBirthDate: 'f3' }, freed: {} })
  const second = answerHolder(items, {}, first.holder, first.proposed, 'Bên nam')
  assert.deepEqual(second.holder, { holderName: 'f2', holderBirthDate: 'f4' })
  assert.deepEqual(second.proposed, { holderName: 'f2', holderBirthDate: 'f4' })
  assert.deepEqual(second.freed, { holderName: 'f1', holderBirthDate: 'f3' })
  // The person moved the birth date by hand to f4 after the first answer: that slot is theirs, not the proposal's.
  const byHand = setHolder(setHolder(first.holder, 'f3', null), 'f4', 'holderBirthDate')
  const third = answerHolder(items, {}, byHand, { holderName: 'f1' }, 'Bên nam')
  assert.deepEqual(third.holder, { holderName: 'f2', holderBirthDate: 'f4' })
  assert.deepEqual(third.freed, { holderName: 'f1' })
})

test('restoreHolder gives a slot back on undo only while it is free', () => {
  assert.deepEqual(restoreHolder({}, 'f2', 'holderName'), { holder: { holderName: 'f2' }, heldBy: null })
  assert.deepEqual(restoreHolder({ holderName: 'f5' }, 'f2', 'holderName'), { holder: { holderName: 'f5' }, heldBy: 'f5' })
  assert.deepEqual(restoreHolder({ holderBirthDate: 'f1' }, 'f2', 'holderName'), { holder: { holderBirthDate: 'f1', holderName: 'f2' }, heldBy: null })
})

test('fieldProblem cleans text the way /apply does before judging it', () => {
  const choice = (options) => fieldProblem({ label: 'Giới tính', type: 'choice', options })?.on ?? null
  assert.equal(choice(['Nam  Nữ', 'Nam Nữ']), 'options', 'runs of spaces become one')
  assert.equal(choice(['Nữ'.normalize('NFC'), 'Nữ'.normalize('NFD')]), 'options', 'NFD and NFC are the same text')
  assert.equal(choice(['Nam\u200b', 'Nam']), 'options', 'a zero-width space is dropped')
  assert.equal(choice(['\u200b', 'Nam']), 'options', 'an option of invisible characters only is empty')
  assert.equal(choice(['Nam', 'Nữ']), null)
  assert.equal(fieldProblem({ label: '\u200b\u200d', type: 'text' })?.on, 'label', 'a label of invisible characters only is empty')
  assert.equal(fieldProblem({ label: 'Họ\u00a0tên', type: 'text' }), null)
})

test('cardKey: arrows, Enter, E, F2 and Delete act on the card itself, Esc cancels editing from anywhere in it', () => {
  const at = (key, over = {}) => cardKey({ key, onCard: true, modified: false, ready: true, state: 'rest', pending: false, blocked: false, flagged: false, ...over })
  assert.equal(at('ArrowDown'), 'down')
  assert.equal(at('ArrowUp'), 'up')
  assert.equal(at('Enter'), 'confirm')
  assert.equal(at('e'), 'edit')
  assert.equal(at('E'), 'edit')
  assert.equal(at('F2'), 'edit')
  assert.equal(at('Delete'), 'drop')
  assert.equal(at('x'), null)
  // Inside a field the keys keep their native meaning; only Esc leaves the edit.
  for (const key of ['ArrowDown', 'ArrowUp', 'Enter', 'e', 'F2', 'Delete']) assert.equal(at(key, { onCard: false }), null, key)
  assert.equal(at('Escape', { onCard: false, state: 'editing' }), 'cancel')
  assert.equal(at('Escape', { state: 'editing' }), 'cancel')
  assert.equal(at('Escape'), null, 'Esc on a card at rest keeps a kept draft')
  assert.equal(at('Escape', { pending: true }), null)
  // An IME composition owns its keys: its Esc closes the composition, not the edit.
  for (const key of ['Escape', 'Enter', 'ArrowDown']) assert.equal(at(key, { composing: true, state: 'editing' }), null, key)
  // Browser and screen-reader shortcuts pass through.
  for (const key of ['ArrowDown', 'Enter', 'e', 'Delete', 'Escape']) assert.equal(at(key, { modified: true, state: 'editing' }), null, key)
})

test('cardKey: Enter does what Xác nhận does, and says why when it cannot', () => {
  const enter = (over) => cardKey({ key: 'Enter', onCard: true, modified: false, ready: true, state: 'rest', pending: false, blocked: false, flagged: false, ...over })
  assert.equal(enter({ flagged: true }), 'say-flag', 'a flagged card is confirmed only by its own button')
  assert.equal(enter({ flagged: true, pending: true }), 'resume', 'reopening a draft is not confirming, so it comes before the flag')
  assert.equal(enter({ blocked: true }), 'say-block', 'non-half hours or a branch with no step are never confirmed')
  assert.equal(enter({ pending: true }), 'resume', 'an unsaved draft is reopened, never replaced by the AI value')
  assert.equal(enter({ blocked: true, pending: true }), 'resume', 'as Xác nhận does, a kept draft is reopened before any block is said')
  assert.equal(enter({ state: 'confirmed' }), null)
  assert.equal(enter({ state: 'dropped' }), null)
  assert.equal(enter({ state: 'editing' }), null)
})

test('cardKey: nothing but moving while the reading runs, and no edit or drop where the card has no such button', () => {
  const at = (key, over) => cardKey({ key, onCard: true, modified: false, ready: true, state: 'rest', pending: false, blocked: false, flagged: false, ...over })
  assert.equal(at('ArrowDown', { ready: false }), 'down')
  for (const key of ['Enter', 'e', 'Delete']) assert.equal(at(key, { ready: false }), null, key)
  assert.equal(at('e', { state: 'confirmed' }), 'edit')
  assert.equal(at('Delete', { state: 'confirmed' }), 'drop')
  assert.equal(at('e', { state: 'dropped' }), null)
  assert.equal(at('Delete', { state: 'dropped' }), null)
  assert.equal(at('e', { state: 'editing' }), null)
  assert.equal(at('Delete', { state: 'editing' }), null)
  assert.equal(at('e', { pending: true }), 'edit', 'Sửa resumes the kept draft')
  assert.equal(at('ArrowUp', { state: 'editing' }), 'up', 'moving away keeps the draft')
})

test('tabStop keeps the last focused card, else the first', () => {
  assert.equal(tabStop(['s1', 's2', 'b1'], 's2'), 's2')
  assert.equal(tabStop(['s1', 's2'], 'gone'), 's1')
  assert.equal(tabStop(['s1', 's2'], null), 's1')
  assert.equal(tabStop([], null), null)
})

test('doneSentence says the end of a reading, with the steps over the limit', () => {
  assert.equal(doneSentence({ count: 6, unit: 'bước', over: 0 }), 'Đã đọc xong 6 bước')
  assert.equal(doneSentence({ count: 14, unit: 'bước', over: 2 }), 'Đã đọc xong 14 bước. Còn 2 bước vượt quá 12; hãy bỏ bớt trước khi áp dụng')
  assert.equal(doneSentence({ count: 0, unit: 'trường', over: 0 }), 'AI không tìm thấy trường nào trong tài liệu này')
})

test('sayAgain changes the text of a repeated sentence so the live line speaks it again', () => {
  assert.equal(sayAgain('', 'Bước 2 có cờ'), 'Bước 2 có cờ')
  const twice = sayAgain('Bước 2 có cờ', 'Bước 2 có cờ')
  assert.notEqual(twice, 'Bước 2 có cờ')
  assert.equal(twice.trim(), 'Bước 2 có cờ')
  assert.equal(sayAgain(twice, 'Bước 2 có cờ'), 'Bước 2 có cờ')
})

test('showResultNow: the result tab opens once for the first card or an empty result, and on every error', () => {
  assert.equal(showResultNow({ status: 'reading', items: 0, shown: false }), false)
  assert.equal(showResultNow({ status: 'reading', items: 1, shown: false }), true)
  assert.equal(showResultNow({ status: 'reading', items: 3, shown: true }), false, 'never again by itself while reading')
  assert.equal(showResultNow({ status: 'done', items: 0, shown: false }), true)
  assert.equal(showResultNow({ status: 'done', items: 6, shown: true }), false)
  assert.equal(showResultNow({ status: 'error', items: 0, shown: false }), true)
  assert.equal(showResultNow({ status: 'error', items: 4, shown: true }), true, 'an error in a hidden pane would be neither seen nor heard')
})

test('emptySentence and doneSentence name a reading that found only the verification branch', () => {
  assert.equal(emptySentence({ unit: 'bước', branch: false }), 'AI không tìm thấy bước nào trong tài liệu này')
  assert.equal(emptySentence({ unit: 'bước', branch: true }), 'AI chỉ tìm thấy nhánh xác minh, không tìm thấy bước nào trong tài liệu này')
  assert.equal(doneSentence({ count: 0, unit: 'bước', over: 0, branch: true }), emptySentence({ unit: 'bước', branch: true }))
})

test('centreShift centres the lit block in the visible band, or shows its top when it is taller', () => {
  assert.equal(centreShift({ top: 900, bottom: 1000, lo: 250, hi: 800 }), 425, 'mid 950 moves to mid 525')
  assert.equal(centreShift({ top: 500, bottom: 560, lo: 250, hi: 800 }), 5)
  assert.equal(centreShift({ top: 100, bottom: 900, lo: 250, hi: 800 }), -150, 'taller than the band: its top goes to the top')
})

test('flagBlocks follows what the flag stops now, not its code alone', () => {
  const step = { kind: 'step', value: { ten: 'Thẩm định', vai: 'cong-chuc', so_gio: 3.75 } }
  const half = { code: 'hours-half', message: '', suggest: { so_gio: 4 } }
  assert.equal(flagBlocks(half, step, step.value), true)
  assert.equal(flagBlocks(half, step, { ...step.value, so_gio: 4 }), false, 'fixed by the person: only a warning now')
  assert.equal(flagBlocks({ code: 'quote-missing', message: '' }, step, step.value), false, 'a missing excerpt does not stop Xác nhận')
  assert.equal(flagBlocks({ code: 'name-expression', message: '' }, step, { ...step.value, ten: 'Bước ${x}' }), true)
  assert.equal(flagBlocks({ code: 'name-expression', message: '' }, step, step.value), false)
  const field = { kind: 'field', value: { label: 'Giới tính', type: 'choice', options: ['Nam'] } }
  assert.equal(flagBlocks({ code: 'choice-options', message: '' }, field, field.value), true)
  assert.equal(flagBlocks({ code: 'choice-options', message: '' }, field, { ...field.value, options: ['Nam', 'Nữ'] }), false)
  assert.equal(flagBlocks({ code: 'label-duplicate', message: '' }, field, field.value), false)
})

test('confirmBlock also refuses a step name with an expression, which /apply refuses', () => {
  const step = { kind: 'step', value: { ten: 'Bước ${x}', vai: 'cong-chuc', so_gio: 1 } }
  assert.match(confirmBlock(step), /bấm Sửa/)
  assert.equal(confirmBlock(step, { ...step.value, ten: 'Thẩm định' }), null)
})

test('liveFlags works out duplicate labels from the cards as they are now', () => {
  const dup = { code: 'label-duplicate', message: 'Trường này trùng nhãn với trường khác: hãy ghi rõ của ai' }
  const f = (n, label, flags = [dup]) => ({ key: `f${n}`, kind: 'field', value: { label, type: 'text' }, flags })
  const items = [f(1, 'Năm sinh'), f(2, 'Năm sinh'), f(3, 'Họ tên', [{ code: 'quote-missing', message: 'x' }])]
  const has = (list, key) => list.find((i) => i.key === key).flags.some((x) => x.code === 'label-duplicate')
  assert.equal(liveFlags(items, {}), items, 'nothing changed: the same items')
  const renamed = liveFlags(items, { f1: { action: 'edit', value: { label: 'Năm sinh (mẹ)', type: 'text' } } })
  assert.equal(has(renamed, 'f1'), false)
  assert.equal(has(renamed, 'f2'), false, 'the other card is no longer a duplicate either')
  assert.equal(renamed[2].flags[0].code, 'quote-missing', 'other flags are kept')
  const dropped = liveFlags(items, { f2: { action: 'reject' } })
  assert.equal(has(dropped, 'f1'), false, 'a dropped field is not applied, so it duplicates nothing')
  const spaced = liveFlags([f(1, 'Năm sinh', []), f(2, ' năm  sinh ', [])], {})
  assert.equal(has(spaced, 'f1') && has(spaced, 'f2'), true, 'compared as the server compares: case and spacing aside')
  const steps = [{ key: 's1', kind: 'step', value: { ten: 'A' }, flags: [] }]
  assert.equal(liveFlags(steps, {}), steps)
})

test('restatedErrors leaves out server sentences a rule row or the hours bar already says', () => {
  const errors = ['Tổng số giờ của luồng (8) vượt thời hạn giải quyết (7.5 giờ)', 'Luồng xử lý cần từ 3 đến 12 bước', 'Bước 2: vai không hợp lệ']
  assert.deepEqual(restatedErrors(errors), ['Bước 2: vai không hợp lệ'])
})

test('vnNumber writes decimals with a comma, and server sentences shown in the reader do too', () => {
  assert.equal(vnNumber(7.5), '7,5')
  assert.equal(vnNumber(8), '8')
  assert.equal(vnNumber(3.75), '3,75')
  const items = [step(1), step(2)]
  assert.deepEqual(renumberErrors(['Bước 2: số giờ (8) vượt thời hạn giải quyết (7.5 giờ)'], items, {}), ['Bước 2: số giờ (8) vượt thời hạn giải quyết (7,5 giờ)'])
})

test('fileLooksLike checks the first bytes the server checks', () => {
  const bytes = (s) => new Uint8Array([...s].map((c) => c.charCodeAt(0)))
  assert.equal(fileLooksLike(bytes('%PDF-1.7'), 'application/pdf'), true)
  assert.equal(fileLooksLike(bytes('hello'), 'application/pdf'), false)
  assert.equal(fileLooksLike(bytes('PK\x03\x04xx'), DOCX), true)
  assert.equal(fileLooksLike(bytes('%PDF-'), DOCX), false)
  assert.equal(fileLooksLike(bytes('%PD'), 'application/pdf'), false, 'too short')
})

test('toSave clears the options of a field that is no longer a choice, so /apply drops the stored ones', () => {
  assert.deepEqual(toSave({ label: 'Ghi chú', type: 'text', options: ['${x}'] }), { label: 'Ghi chú', type: 'text', options: [] })
  assert.deepEqual(toSave({ label: 'Ghi chú', type: 'text' }), { label: 'Ghi chú', type: 'text', options: [] })
  const choice = { label: 'Giới tính', type: 'choice', options: ['Nam', 'Nữ'] }
  assert.equal(toSave(choice), choice)
})

test('nameProblem judges the name as /apply stores it', () => {
  assert.equal(nameProblem('\u200b'), 'Nhập tên bước', 'a zero-width-only name is empty once cleaned')
  assert.equal(nameProblem(' \u200d\u00a0'), 'Nhập tên bước')
  assert.equal(nameProblem('Thẩm định'), null)
})

// The same cases as the server's cleanText test in app/server/readerChecks.test.js ("cleaned text matches the web"):
// web code may not import the server, so each side holds this table; change both together.
const CLEAN_CASES = [
  ['a\u0007b', 'ab'],
  ['  Họ   tên  ', 'Họ tên'],
  ['Nữ'.normalize('NFD'), 'Nữ'.normalize('NFC')],
  ['Nam\u200b', 'Nam'],
  ['\u200b\u200d', ''],
  ['Họ\u00a0tên', 'Họ tên'],
  ['a\ufffeb\uffff', 'ab'],
  ['x\ud800y', 'xy'],
  ['dòng\nhai\tba', 'dònghaiba'],
]

test('cleaned matches the server cleanText on the shared cases', () => {
  for (const [input, want] of CLEAN_CASES) assert.equal(cleaned(input), want, JSON.stringify(input))
})
