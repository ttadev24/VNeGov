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
  DOCX, openReading, QUOTE, READER_IDLE, applyBody, bulkConfirmable, canApply, cardKey, centreShift, cleaned, confirm, confirmBlock, confirmClean, docType, doneSentence,
  emptySentence, excerptRef, fieldProblem, fileLooksLike, flagBlocks, itemAtLine, keptFields, litLines, liveFlags, mergeApplied, nextKey, provenanceOf,
  readerHttpMessage, readerReducer, reject, renumberErrors, sayAgain, showResultNow, suggestedValue, tabStop, toSave, undo,
} from './reader.js'

const field = (n, value = {}, extra = {}) => ({
  key: `f${n}`, kind: 'field', value: { id: `truong${n}`, label: `Trường ${n}`, type: 'text', required: true, ...value },
  quote: `trường ${n}`, span: { from: n, to: n }, quoteStatus: 'verbatim', flags: [], ...extra,
})
const fields = (count) => Array.from({ length: count }, (_, i) => field(i + 1))
const accept = (items) => Object.fromEntries(items.map((i) => [i.key, { action: 'accept', value: i.value }]))
const run = (events, from = READER_IDLE) => events.reduce(readerReducer, from)

test('docType follows the extension, then the declared type', () => {
  assert.equal(docType({ name: 'a.PDF', type: '' }), 'application/pdf')
  assert.equal(docType({ name: 'a.docx', type: '' }), DOCX)
  assert.equal(docType({ name: 'a', type: DOCX }), DOCX)
  assert.equal(docType({ name: 'a.txt', type: 'text/plain' }), null)
})

test('the text event sets the page text and starts reading', () => {
  const s = run([{ t: 'text', id: 'r1', name: 'a.pdf', pages: 2, chars: 9, lines: [{ n: 1, text: 'x' }] }])
  assert.equal(s.status, 'reading')
  assert.deepEqual([s.id, s.name, s.pages, s.lines.length], ['r1', 'a.pdf', 2, 1])
})

test('an item with a known key replaces it in place; a new key is appended', () => {
  const a = field(1)
  const s = run([{ t: 'item', ...a }, { t: 'item', ...field(2) }, { t: 'item', ...a, flags: [{ code: 'x', message: 'm' }] }])
  assert.deepEqual(s.items.map((i) => i.key), ['f1', 'f2'])
  assert.equal(s.items[0].flags.length, 1)
})

test('reset clears the items but keeps the text', () => {
  const s = run([{ t: 'text', id: 'r', name: 'n', pages: 1, chars: 1, lines: [{ n: 1, text: 'x' }] }, { t: 'item', ...field(1) }, { t: 'reset' }])
  assert.deepEqual(s.items, [])
  assert.equal(s.lines.length, 1)
  assert.equal(s.status, 'reading')
})

test('done keeps the summary and error drops the items but keeps the lines', () => {
  const text = { t: 'text', id: 'r', name: 'n', pages: 1, chars: 1, lines: [{ n: 1, text: 'x' }] }
  const done = run([text, { t: 'item', ...field(1) }, { t: 'done', model: 'm', seconds: 3, promptTokens: 5, count: 1 }])
  assert.equal(done.status, 'done')
  assert.deepEqual(done.done, { model: 'm', seconds: 3, promptTokens: 5, count: 1 })
  const failed = run([text, { t: 'item', ...field(1) }, { t: 'item', ...field(2) }, { t: 'error', code: 'busy', message: 'Bận' }])
  assert.equal(failed.status, 'error')
  assert.deepEqual(failed.error, { code: 'busy', message: 'Bận' })
  assert.deepEqual(failed.items, [])
  assert.equal(failed.lines.length, 1)
})

test('an unknown event changes nothing', () => {
  assert.equal(readerReducer(READER_IDLE, { t: 'mystery' }), READER_IDLE)
})

test('confirm accepts an unchanged value and records an edit otherwise', () => {
  const item = field(1)
  assert.deepEqual(confirm(item, {}, { ...item.value }).f1, { action: 'accept', value: item.value })
  assert.equal(confirm(item, {}, { ...item.value, label: 'Họ tên' }).f1.action, 'edit')
  assert.equal(confirm(item, {}).f1.action, 'accept')
  const before = {}
  confirm(item, before)
  assert.deepEqual(before, {})
})

test('reject records a rejection without touching the others', () => {
  const d = reject('f2', { f1: { action: 'accept', value: 1 } })
  assert.equal(d.f2.action, 'reject')
  assert.equal(d.f1.action, 'accept')
})

test('suggestedValue merges the flag suggestion into the item value', () => {
  const item = field(1, { type: 'choice', options: ['Nam'] })
  assert.deepEqual(suggestedValue(item, { code: 'x', message: 'm', suggest: { options: ['Nam', 'Nữ'] } }), { ...item.value, options: ['Nam', 'Nữ'] })
  assert.deepEqual(suggestedValue(item, { code: 'x', message: 'm' }), item.value)
})

test('only unflagged, found, undecided items are confirmed in bulk', () => {
  const items = [field(1), field(2, {}, { quoteStatus: 'missing' }), field(3, {}, { flags: [{ code: 'x', message: 'm' }] }), field(4), field(5, {}, { quoteStatus: 'rebuilt' })]
  const decided = { f4: { action: 'reject' } }
  assert.equal(bulkConfirmable(items[0], undefined), true)
  assert.equal(bulkConfirmable(items[3], decided.f4), false)
  const d = confirmClean(items, decided)
  assert.deepEqual(Object.keys(d).sort(), ['f1', 'f4', 'f5'])
  assert.equal(d.f4.action, 'reject')
  assert.equal(d.f1.action, 'accept')
})

test('canApply explains the first thing in the way', () => {
  const items = fields(4)
  const ok = { state: { status: 'done', items }, decisions: accept(items) }
  assert.deepEqual(canApply(ok), { ok: true, reason: null })
  assert.match(canApply({ ...ok, state: { status: 'reading', items } }).reason, /chưa đọc xong/i)
  assert.match(canApply({ ...ok, decisions: { ...ok.decisions, f2: undefined } }).reason, /còn 1 mục chưa xác nhận/i)
  assert.match(canApply({ ...ok, decisions: { f1: { action: 'reject' }, f2: { action: 'reject' }, f3: { action: 'reject' }, f4: { action: 'reject' } } }).reason, /ít nhất 1 trường/i)
  const few = fields(1)
  assert.equal(canApply({ state: { status: 'done', items: few }, decisions: accept(few) }).ok, true, 'one field is enough')
})

test('canApply refuses while a card is being edited or holds an unsaved draft', () => {
  const items = fields(3)
  const form = { state: { status: 'done', items }, decisions: accept(items) }
  assert.deepEqual(canApply({ ...form, held: 1 }), { ok: false, reason: 'Còn 1 thẻ đang sửa hoặc có thay đổi chưa lưu' })
  assert.deepEqual(canApply({ ...form, held: 0 }), { ok: true, reason: null })
  // An undecided card is said first: deciding it is the first thing to do.
  assert.match(canApply({ ...form, decisions: { ...form.decisions, f2: undefined }, held: 1 }).reason, /còn 1 mục chưa xác nhận/i)
})

test('canApply refuses an empty reading', () => {
  assert.equal(canApply({ state: { status: 'done', items: [] }, decisions: {} }).ok, false)
})

test('canApply judges each kept field as /apply does, and a rejected one is not judged', () => {
  const bad = field(2, { label: 'Giới tính', type: 'choice', options: ['Nam'] })
  const items = [field(1), bad]
  const decisions = accept(items)
  assert.match(canApply({ state: { status: 'done', items }, decisions }).reason, /^Trường 2: /)
  assert.equal(canApply({ state: { status: 'done', items }, decisions: { ...decisions, f2: { action: 'reject' } } }).ok, true)
  assert.equal(canApply({ state: { status: 'done', items }, decisions: { ...decisions, f2: { action: 'edit', value: { ...bad.value, options: ['Nam', 'Nữ'] } } } }).ok, true)
})

test('applyBody gives every item an action and sends a value only for edits', () => {
  const items = fields(3)
  const edit = { id: 'x', label: 'Sửa', type: 'text', required: false }
  const decisions = { f1: { action: 'accept', value: items[0].value }, f2: { action: 'edit', value: edit }, f3: { action: 'reject' } }
  const context = { fields: [{ id: 'a' }], steps: 6 }
  const body = applyBody({ items, decisions, context })
  assert.deepEqual(body.items, [
    { key: 'f1', action: 'accept' },
    { key: 'f2', action: 'edit', value: edit },
    { key: 'f3', action: 'reject' },
  ])
  assert.deepEqual(body.context, { fields: [{ id: 'a' }] }, 'only the field list goes to the server')
  assert.equal('holder' in body, false)
  assert.throws(() => applyBody({ items, decisions: {}, context }), /f1/)
})

test('QUOTE has a tone, label and icon per level', () => {
  assert.deepEqual(Object.keys(QUOTE), ['verbatim', 'rebuilt', 'missing'])
  assert.equal(QUOTE.missing.tone, 'bad')
  assert.equal(QUOTE.rebuilt.icon, '≈')
})

test('litLines, itemAtLine and nextKey', () => {
  const items = [field(1, {}, { span: { from: 3, to: 5 } }), field(2, {}, { span: null }), field(3, {}, { span: { from: 5, to: 6 } })]
  assert.deepEqual([...litLines(items[0])], [3, 4, 5])
  assert.equal(litLines(items[1]).size, 0)
  assert.equal(itemAtLine(items, 4), 'f1')
  assert.equal(itemAtLine(items, 6), 'f3')
  assert.equal(itemAtLine(items, 9), null)
  const keys = ['f1', 'f2', 'f3']
  assert.equal(nextKey(keys, 'f1', 'down'), 'f2')
  assert.equal(nextKey(keys, 'f3', 'down'), 'f3')
  assert.equal(nextKey(keys, 'f1', 'up'), 'f1')
  assert.equal(nextKey(keys, 'f3', 'up'), 'f2')
  assert.equal(nextKey(keys, null, 'down'), 'f1')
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
  const old = run([{ t: 'text', id: 'r1', name: 'cu.pdf', pages: 3, chars: 9, lines: [{ n: 1, text: 'x' }] }, { t: 'item', ...field(1) }])
  const s = run([{ t: 'start', name: 'moi.pdf' }, { t: 'error', code: 'busy', message: 'Bận' }], old)
  assert.deepEqual([s.id, s.name, s.lines, s.items, s.status], [null, 'moi.pdf', [], [], 'error'])
  assert.equal(readerReducer(old, { t: 'start', name: 'moi.pdf' }).status, 'reading')
})

test('excerptRef names the lines and pages an excerpt matched', () => {
  const lines = [{ n: 11, p: 1 }, { n: 12, p: 2 }, { n: 13, p: 2 }, { n: 14, p: 2 }, { n: 15, p: 3 }]
  assert.equal(excerptRef({ from: 12, to: 14 }, lines), 'Dòng 12–14, trang 2')
  assert.equal(excerptRef({ from: 13, to: 13 }, lines), 'Dòng 13, trang 2')
  assert.equal(excerptRef({ from: 11, to: 15 }, lines), 'Dòng 11–15, trang 1–3')
  assert.equal(excerptRef(null, lines), null)
})

test('undoing a drop gives back the decision made before it, edits included', () => {
  const item = field(6)
  const edited = confirm(item, {}, { ...item.value, label: 'Họ tên' })
  const dropped = reject('f6', edited)
  assert.equal(dropped.f6.action, 'reject')
  assert.deepEqual(undo('f6', dropped), edited)
  assert.deepEqual(undo('f2', reject('f2', edited)), edited, 'a drop of an undecided card undoes to undecided')
  assert.deepEqual(applyBody({ items: [item], decisions: dropped, context: {} }).items, [{ key: 'f6', action: 'reject' }])
})

test('confirmBlock refuses a field /apply would refuse, also when suggested', () => {
  const bad = field(1, { type: 'choice', options: ['Nam'] })
  assert.match(confirmBlock(bad), /2 đến 20 lựa chọn/)
  assert.equal(confirmBlock(field(2)), null)
  assert.equal(confirmBlock(bad, { ...bad.value, options: ['Nam', 'Nữ'] }), null)
  assert.match(confirmBlock(field(3, { label: 'Tên ${x}' })), /\$\{/)
})

test('bulk confirm skips held cards and fields /apply refuses, as a single Xác nhận does', () => {
  const bad = field(3, { type: 'choice', options: ['Nam'] })
  const items = [field(1), field(2), bad, field(4)]
  const d = confirmClean(items, {}, new Set(['f2', 'f4']))
  assert.deepEqual(Object.keys(d), ['f1'], 'an edited card, a kept draft and a choice with one option stay for the person')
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

test('mergeApplied takes the fields /apply built, as they are, and keeps every other key', () => {
  const s = { name: 'Kết hôn', 'x:steps': [{ title: 'Nộp hồ sơ' }], 'x:fields': [{ id: 'holderName' }, { id: 'x' }] }
  const built = [{ id: 'holderName', label: 'Họ tên (Bên nữ)', type: 'text', required: true }, { id: 'x' }, { id: 'noiDangKy' }]
  assert.deepEqual(mergeApplied(s, { kind: 'form', fields: built }), { ...s, 'x:fields': built })
})

test('provenanceOf takes the reading applied last, not the one read last', () => {
  const rows = [
    { id: 'a', kind: 'form', applied_at: '2026-11-09T09:30:00Z' },
    { id: 'b', kind: 'form', applied_at: '2026-11-09T10:00:00Z' },
    { id: 'c', kind: 'form', applied_at: null },
    { id: 'd', kind: 'flow', applied_at: '2026-11-09T11:00:00Z' },
  ]
  assert.equal(provenanceOf(rows)?.id, 'b')
  assert.equal(provenanceOf(rows, 'flow')?.id, 'd')
  assert.equal(provenanceOf([]), null)
})

test('renumberErrors names fields by their card in /apply sentences, with decimals written with a comma', () => {
  const items = [field(1), field(2), field(3)]
  assert.deepEqual(renumberErrors([
    'Mục f2: nhãn và lựa chọn không được chứa "${" hoặc "#{"',
    'Mục f9: không có',
    'Trường thứ 5 (noiSinh): thiếu nhãn (tối đa 200 ký tự)',
    'Lệ phí 7.5 đồng',
  ], items), [
    'Trường 2: nhãn và lựa chọn không được chứa "${" hoặc "#{"',
    'Mục f9: không có',
    'Trường thứ 5 (noiSinh): thiếu nhãn (tối đa 200 ký tự)',
    'Lệ phí 7,5 đồng',
  ])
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
  assert.equal(tabStop(['f1', 'f2', 'f3'], 'f2'), 'f2')
  assert.equal(tabStop(['f1', 'f2'], 'gone'), 'f1')
  assert.equal(tabStop(['f1', 'f2'], null), 'f1')
  assert.equal(tabStop([], null), null)
})

test('doneSentence says the end of a reading, and emptySentence an empty one', () => {
  assert.equal(doneSentence({ count: 6, unit: 'trường' }), 'Đã đọc xong 6 trường')
  assert.equal(doneSentence({ count: 0, unit: 'trường' }), 'AI không tìm thấy trường nào trong tài liệu này')
  assert.equal(emptySentence({ unit: 'trường' }), 'AI không tìm thấy trường nào trong tài liệu này')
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

test('centreShift centres the lit block in the visible band, or shows its top when it is taller', () => {
  assert.equal(centreShift({ top: 900, bottom: 1000, lo: 250, hi: 800 }), 425, 'mid 950 moves to mid 525')
  assert.equal(centreShift({ top: 500, bottom: 560, lo: 250, hi: 800 }), 5)
  assert.equal(centreShift({ top: 100, bottom: 900, lo: 250, hi: 800 }), -150, 'taller than the band: its top goes to the top')
})

test('flagBlocks follows what the flag stops now, not its code alone', () => {
  const choice = { kind: 'field', value: { label: 'Giới tính', type: 'choice', options: ['Nam'] } }
  assert.equal(flagBlocks({ code: 'choice-options', message: '' }, choice, choice.value), true)
  assert.equal(flagBlocks({ code: 'choice-options', message: '' }, choice, { ...choice.value, options: ['Nam', 'Nữ'] }), false)
  assert.equal(flagBlocks({ code: 'quote-missing', message: '' }, choice, choice.value), false, 'a missing excerpt does not stop Xác nhận')
  assert.equal(flagBlocks({ code: 'name-expression', message: '' }, choice, { ...choice.value, label: 'Tên ${x}' }), true)
  assert.equal(flagBlocks({ code: 'name-expression', message: '' }, choice, choice.value), false)
  assert.equal(flagBlocks({ code: 'label-duplicate', message: '' }, choice, choice.value), false)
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

test('restore shows a stored reading as done', () => {
  const items = fields(2)
  const state = readerReducer(READER_IDLE, { t: 'restore', id: 7, name: 'a.pdf', pages: 3, lines: ['x', 'y'], items })
  assert.equal(state.status, 'done')
  assert.deepEqual(state.items, items)
  assert.equal(state.done.count, items.length)
  assert.equal(state.error, null)
  assert.equal(state.id, 7)
  assert.equal(state.name, 'a.pdf')
})

test('openReading picks the newest open form reading', () => {
  const applied = { id: 3, kind: 'form', applied_at: '2026-11-20', dismissed_at: null }
  const dismissed = { id: 2, kind: 'form', applied_at: null, dismissed_at: '2026-11-21' }
  const open = { id: 1, kind: 'form', applied_at: null, dismissed_at: null }
  const flow = { id: 4, kind: 'flow', applied_at: null, dismissed_at: null }
  assert.equal(openReading([applied, dismissed, open]), open)
  assert.equal(openReading([flow, open, { ...open, id: 0 }]), open)
  assert.equal(openReading([]), null)
  assert.equal(openReading([flow]), null)
})
