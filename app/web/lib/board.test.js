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
import test from 'node:test'
import assert from 'node:assert/strict'
import { RUN_25_11 } from './agentFixtures.js'
import { CARDS, PART_SCREENS, cardState, failedNext, todoCount, todoItems, emptyProcedure, matchesQuery, LIST_STATES, filterRows, screenFromUrl, urlFor } from './board.js'
import { blank as blankDraft } from './workshop.js'

const full = { name: 'A', processingTime: 'P3D', offers: { price: 0 }, documentsRequired: ['x'], 'x:fields': [{}] }
const ctx = (o = {}) => ({
  service: full,
  busy: new Set(),
  failed: new Set(),
  blockers: [],
  rules: { has: true, count: 3, pending: 0 },
  workflow: { has: true, count: 4, review: 0 },
  reading: null,
  trial: null,
  ...o,
})
const st = (id, o) => cardState(id, ctx(o))

test('the cards and the part screens are fixed', () => {
  assert.deepEqual(CARDS.map((c) => c.id), ['thong-tin', 'to-khai', 'giay-to', 'quy-tac', 'quy-trinh', 'chay-thu'])
  assert.deepEqual(PART_SCREENS, ['to-khai', 'giay-to', 'quy-tac', 'quy-trinh', 'chay-thu'])
})

const blocker = (part, message, extra = {}) => ({ kind: part === 'quy-tac' || part === 'quy-trinh' ? part : 'thu-tuc', part, message, ...extra })

test('a busy part wins over every other state', () => {
  const o = { busy: new Set(['quy-trinh']), failed: new Set(['quy-trinh']), blockers: [blocker('quy-trinh', 'x')] }
  assert.deepEqual(st('quy-trinh', o), { tone: 'busy', text: 'Đang phác…', lines: ['x'] })
})

test('a busy part says Đang phác', () => {
  assert.equal(st('quy-trinh', { busy: new Set(['quy-trinh']) }).text, 'Đang phác…')
})

test('a busy part does not touch another card', () => {
  assert.equal(st('quy-tac', { busy: new Set(['quy-trinh']) }).tone, 'done')
})

test('a failed part says the assistant did not finish it', () => {
  assert.deepEqual(st('quy-tac', { failed: new Set(['quy-tac']), blockers: [blocker('quy-tac', 'x')] }), { tone: 'error', text: 'Trợ lý chưa làm xong phần này', lines: ['x'] })
})

test('thong-tin: warn, todo, done', () => {
  assert.deepEqual(st('thong-tin', { blockers: [blocker('thong-tin', 'Thiếu lệ phí')] }), { tone: 'warn', text: 'Thiếu lệ phí', lines: ['Thiếu lệ phí'] })
  assert.deepEqual(st('thong-tin', { service: { ...full, name: '' } }), { tone: 'todo', text: 'Thiếu tên, thời hạn hoặc lệ phí' })
  assert.equal(st('thong-tin', { service: { ...full, processingTime: undefined } }).tone, 'todo')
  assert.equal(st('thong-tin', { service: { ...full, offers: {} } }).tone, 'todo')
  assert.deepEqual(st('thong-tin'), { tone: 'done', text: 'Đã rà' })
})

test('thong-tin: a free procedure (price 0) is complete', () => {
  assert.equal(st('thong-tin', { service: { ...full, offers: { price: 0 } } }).tone, 'done')
})

test('a paper blocker goes to Giấy tờ, not Thông tin', () => {
  const o = { blockers: [blocker('giay-to', '«Giấy tờ»: thiếu giấy tờ bắt buộc')] }
  assert.equal(st('giay-to', o).tone, 'warn')
  assert.equal(st('thong-tin', o).tone, 'done')
})

test('every line of a part is shown', () => {
  const o = { blockers: [blocker('thong-tin', 'Thiếu lệ phí'), blocker('quy-tac', 'khác phần'), blocker('thong-tin', 'Thiếu nơi nộp')] }
  assert.equal(st('thong-tin', o).lines.length, 2)
  assert.deepEqual(st('thong-tin', o).lines, ['Thiếu lệ phí', 'Thiếu nơi nộp'])
})

test('a warning lists the pending lines of its part too', () => {
  const o = { blockers: [blocker('quy-tac', 'Còn đề xuất', { pending: true }), blocker('quy-tac', 'Thiếu căn cứ')] }
  assert.deepEqual(st('quy-tac', o), { tone: 'warn', text: 'Thiếu căn cứ', lines: ['Còn đề xuất', 'Thiếu căn cứ'] })
})

test('to-khai: review, todo, done', () => {
  assert.deepEqual(st('to-khai', { reading: 'form' }), { tone: 'review', text: 'AI đã điền, cần rà' })
  assert.equal(st('to-khai', { blockers: [blocker('to-khai', 'x', { pending: true })] }).tone, 'review')
  assert.deepEqual(st('to-khai', { service: { ...full, 'x:fields': undefined } }), { tone: 'todo', text: 'Thiếu trường tờ khai' })
  assert.equal(st('to-khai', { service: { ...full, documentsRequired: [] } }).tone, 'done')
  assert.deepEqual(st('to-khai'), { tone: 'done', text: 'Đã rà' })
})

test('giay-to: only the required papers count', () => {
  assert.equal(st('giay-to', { reading: 'form' }).tone, 'done')
  assert.equal(st('giay-to', { blockers: [blocker('giay-to', 'x', { pending: true })] }).tone, 'review')
  assert.deepEqual(st('giay-to', { service: { ...full, documentsRequired: [] } }), { tone: 'todo', text: 'Thiếu giấy tờ' })
  assert.equal(st('giay-to', { service: { ...full, 'x:fields': undefined } }).tone, 'done')
  assert.deepEqual(st('giay-to'), { tone: 'done', text: 'Đã rà' })
})

// DESIGN.md, Card states: when several states hold at once, «Cần sửa» is shown before «AI đã điền, cần rà».
test('to-khai: a blocker is shown ahead of an open reader', () => {
  const o = { reading: 'form', blockers: [blocker('to-khai', 'Thiếu trường')] }
  assert.equal(st('to-khai', o).tone, 'warn')
  assert.equal(todoCount(ctx(o)), 1)
})

test('every pending line of a part left to review is shown', () => {
  const two = (part) => [blocker(part, 'Dòng một', { pending: true }), blocker(part, 'Dòng hai', { pending: true })]
  for (const part of ['to-khai', 'giay-to', 'quy-tac', 'quy-trinh']) {
    const state = st(part, { blockers: two(part) })
    assert.equal(state.tone, 'review', part)
    assert.deepEqual(state.lines, ['Dòng một', 'Dòng hai'], part)
  }
})

test('a part counting its own steps to review keeps the server lines', () => {
  const o = { workflow: { has: true, count: 4, review: 2 }, blockers: [blocker('quy-trinh', 'Còn 2 bước chưa giữ', { pending: true })] }
  assert.deepEqual(st('quy-trinh', o), { tone: 'review', text: 'Còn 2 bước cần rà', lines: ['Còn 2 bước chưa giữ'] })
})

test('a pending blocker reads as review, a plain one as warn', () => {
  for (const part of ['to-khai', 'giay-to', 'quy-tac', 'quy-trinh']) {
    assert.equal(st(part, { blockers: [blocker(part, 'x', { pending: true })] }).tone, 'review', part)
    assert.equal(st(part, { blockers: [blocker(part, 'x')] }).tone, 'warn', part)
  }
  assert.equal(st('thong-tin', { blockers: [blocker('giay-to', 'x', { pending: true })] }).tone, 'done')
})

test('quy-tac: warn shows the message, review counts proposals, todo, done', () => {
  assert.deepEqual(st('quy-tac', { blockers: [blocker('quy-tac', 'Thiếu căn cứ')] }), { tone: 'warn', text: 'Thiếu căn cứ', lines: ['Thiếu căn cứ'] })
  assert.deepEqual(st('quy-tac', { rules: { has: true, count: 5, pending: 2 } }), { tone: 'review', text: 'Còn 2 đề xuất cần rà' })
  assert.deepEqual(st('quy-tac', { rules: { has: false, count: 0, pending: 0 } }), { tone: 'todo', text: 'Chưa có quy tắc' })
  assert.deepEqual(st('quy-tac'), { tone: 'done', text: '3 quy tắc, đã rà' })
})

test('quy-tac: missing pending fields read as none', () => {
  assert.equal(st('quy-tac', { rules: { has: true, count: 3 } }).tone, 'done')
  assert.equal(st('quy-trinh', { workflow: { has: true, count: 4 } }).tone, 'done')
})

test('quy-trinh: warn, review, todo, done', () => {
  assert.deepEqual(st('quy-trinh', { blockers: [blocker('quy-trinh', 'Thiếu bước')] }), { tone: 'warn', text: 'Thiếu bước', lines: ['Thiếu bước'] })
  assert.deepEqual(st('quy-trinh', { workflow: { has: true, count: 4, review: 2 } }), { tone: 'review', text: 'Còn 2 bước cần rà' })
  assert.deepEqual(st('quy-trinh', { blockers: [blocker('quy-trinh', 'Còn 7 bước chưa giữ', { pending: true })] }), { tone: 'review', text: 'Còn 7 bước chưa giữ', lines: ['Còn 7 bước chưa giữ'] })
  assert.deepEqual(st('quy-trinh', { workflow: { has: false, count: 0, review: 0 } }), { tone: 'todo', text: 'Chưa có quy trình' })
  assert.deepEqual(st('quy-trinh'), { tone: 'done', text: '4 bước, đã rà' })
})

test('chay-thu is optional until a trial matches', () => {
  assert.deepEqual(st('chay-thu'), { tone: 'optional', text: 'Không bắt buộc, chưa chạy' })
  assert.deepEqual(st('chay-thu', { trial: { matches: true } }), { tone: 'done', text: 'Đã chạy thử khớp' })
  assert.equal(st('chay-thu', { trial: { matches: false } }).tone, 'optional')
})

test('the trial run never counts as work left', () => {
  assert.equal(todoCount(ctx()), 0)
  assert.deepEqual(todoItems(ctx()), [])
})

test('three todo items for the run of 25/11', () => {
  const c = ctx({ blockers: RUN_25_11.at(-1).data.todo })
  assert.equal(todoCount(c), 3)
  assert.deepEqual(todoItems(c).map((i) => i.part), ['to-khai', 'quy-tac', 'quy-trinh'])
})

test('each blocker line is one item, even two of the same part', () => {
  const c = ctx({ blockers: [blocker('thong-tin', 'Thiếu lệ phí'), blocker('thong-tin', 'Thiếu nơi nộp')] })
  assert.deepEqual(todoItems(c), [{ part: 'thong-tin', text: 'Thiếu lệ phí' }, { part: 'thong-tin', text: 'Thiếu nơi nộp' }])
})

test('a line without part comes first', () => {
  const c = ctx({ blockers: [blocker('quy-tac', 'a'), { kind: 'thu-tuc', message: 'x' }] })
  assert.deepEqual(todoItems(c), [{ part: null, text: 'x' }, { part: 'quy-tac', text: 'a' }])
})

test('each part left to review adds one item after the blockers', () => {
  const c = ctx({ reading: 'form', rules: { has: true, count: 3, pending: 2 }, workflow: { has: true, count: 4, review: 2 }, blockers: [blocker('thong-tin', 'Lệ phí chưa có căn cứ.')] })
  assert.equal(todoCount(c), 4)
  assert.deepEqual(todoItems(c), [
    { part: 'thong-tin', text: 'Lệ phí chưa có căn cứ.' },
    { part: 'to-khai', text: 'Tờ khai: AI đã điền, cần rà', review: true },
    { part: 'quy-tac', text: 'Quy tắc: Còn 2 đề xuất cần rà', review: true },
    { part: 'quy-trinh', text: 'Quy trình: Còn 2 bước cần rà', review: true },
  ])
})

test('a part with a pending line is not counted twice', () => {
  const c = ctx({ rules: { has: true, count: 3, pending: 2 }, blockers: [blocker('quy-tac', 'Còn 2 đề xuất', { pending: true })] })
  assert.equal(todoCount(c), 1)
})

test('a busy or failed part is not an item of its own', () => {
  assert.equal(todoCount(ctx({ busy: new Set(['quy-trinh']), failed: new Set(['quy-tac']) })), 0)
})

// The server takes a procedure without rules, a workflow or papers, as it did before the board: a card that only lacks
// something says so, but does not shut «Trình duyệt»; the server's check still blocks what it refuses.
test('a card that only lacks something is not work left', () => {
  const c = ctx({ service: { ...full, name: '', documentsRequired: [] }, rules: { has: false, count: 0, pending: 0 }, workflow: { has: false, count: 0, review: 0 } })
  assert.deepEqual(['thong-tin', 'to-khai', 'giay-to', 'quy-tac', 'quy-trinh'].map((id) => cardState(id, c).tone), ['todo', 'done', 'todo', 'todo', 'todo'])
  assert.equal(todoCount(c), 0)
  assert.deepEqual(todoItems(c), [])
})

test('an empty procedure', () => {
  const none = { has: false, count: 0 }
  assert.equal(emptyProcedure(ctx({ service: {}, rules: none, workflow: none })), true)
  // A new draft holds one blank document line, and its parts have not reported yet.
  assert.equal(emptyProcedure(ctx({ service: blankDraft(), rules: undefined, workflow: undefined })), true)
})

test('a procedure with a name, a paper, rules or a workflow is not empty', () => {
  const none = { has: false, count: 0 }
  const bare = { service: {}, rules: none, workflow: none }
  for (const o of [{ service: { name: 'A' } }, { service: { documentsRequired: [{ name: 'Căn cước' }] } }, { rules: { has: true } }, { workflow: { has: true } }]) {
    assert.equal(emptyProcedure(ctx({ ...bare, ...o })), false, JSON.stringify(o))
  }
})

test('search ignores marks and case', () => {
  const row = { code: '2.000635', name: 'Cấp bản sao từ sổ gốc' }
  assert.equal(matchesQuery(row, 'cap ban sao'), true)
  assert.equal(matchesQuery(row, 'CẤP BẢN'), true)
  assert.equal(matchesQuery(row, '2.000635'), true)
  assert.equal(matchesQuery(row, 'khai sinh'), false)
  assert.equal(matchesQuery(row, ''), true)
})

test('search reads the draft name before the published one', () => {
  const row = { code: '1', name: 'Cũ', draft: { name: 'Đăng ký mới' } }
  assert.equal(matchesQuery(row, 'dang ky moi'), true)
  assert.equal(matchesQuery(row, 'cu'), false)
  assert.equal(matchesQuery({ code: '1', name: 'Cũ', jsonld: { name: 'Đò' } }, 'do'), true)
  assert.equal(matchesQuery({ code: '1', name: 'Đường' }, 'duong'), true)
})

test('filterRows keeps one state', () => {
  const rows = [{ code: '1', state: 'nhap' }, { code: '2', state: 'tra-ve' }, { code: '3', state: 'xuat-ban' }]
  assert.deepEqual(filterRows(rows, { query: '', state: 'tra-ve' }).map((r) => r.code), ['2'])
  assert.equal(filterRows(rows, { query: '', state: 'all' }).length, 3)
  assert.deepEqual(filterRows(rows, { query: '3', state: 'all' }).map((r) => r.code), ['3'])
  assert.deepEqual(Object.keys(LIST_STATES), ['nhap', 'cho-duyet', 'tra-ve', 'xuat-ban'])
})

test('screenFromUrl reads code, part and sample', () => {
  assert.deepEqual(screenFromUrl('?ma=2.000635&phan=quy-tac'), { code: '2.000635', part: 'quy-tac', sample: false })
  assert.deepEqual(screenFromUrl('?phan=bang-ra&mau=1'), { code: null, part: 'bang-ra', sample: true })
  assert.deepEqual(screenFromUrl(''), { code: null, part: null, sample: false })
})

test('screenFromUrl drops an unknown part', () => {
  assert.deepEqual(screenFromUrl('?ma=2.000635&phan=xyz'), { code: '2.000635', part: null, sample: false })
  // The start screen is gone: an old address with it opens the procedure's own screen.
  assert.equal(screenFromUrl('?ma=2.000635&phan=bat-dau').part, null)
})

test('the board as its own screen has an address', () => {
  assert.equal(urlFor({ code: '2.000635', part: 'bang-ra' }), '?ma=2.000635&phan=bang-ra')
  assert.equal(screenFromUrl(urlFor({ code: '2.000635', part: 'bang-ra' })).part, 'bang-ra')
  assert.ok(!PART_SCREENS.includes('bang-ra'))
})

test('a busy or failed card keeps every line the server gave its part', () => {
  const blockers = [blocker('quy-trinh', 'a'), blocker('quy-trinh', 'b', { pending: true })]
  assert.deepEqual(st('quy-trinh', { busy: new Set(['quy-trinh']), blockers }), { tone: 'busy', text: 'Đang phác…', lines: ['a', 'b'] })
  assert.deepEqual(st('quy-trinh', { failed: new Set(['quy-trinh']), blockers }).lines, ['a', 'b'])
  assert.equal(st('quy-trinh', { busy: new Set(['quy-trinh']) }).lines, undefined)
})

test('a warning reads the first line that is not left to review', () => {
  const blockers = [blocker('quy-trinh', 'Còn 2 bước chưa giữ', { pending: true }), blocker('quy-trinh', 'Thiếu bước kết thúc')]
  assert.deepEqual(st('quy-trinh', { blockers }), { tone: 'warn', text: 'Thiếu bước kết thúc', lines: ['Còn 2 bước chưa giữ', 'Thiếu bước kết thúc'] })
})

test('urlFor builds the query string and round-trips', () => {
  assert.equal(urlFor({ code: '2.000635', part: 'quy-tac' }), '?ma=2.000635&phan=quy-tac')
  assert.equal(urlFor({ code: '2.000635' }), '?ma=2.000635')
  assert.equal(urlFor({}), '?')
  assert.deepEqual(screenFromUrl(urlFor({ code: '1', part: 'chay-thu' })), { code: '1', part: 'chay-thu', sample: false })
})

test('the next task of a part the assistant failed at names «Thử lại» only to whoever has that button now', () => {
  const retry = 'Bấm «Thử lại» trên thẻ của việc đó trong khung trợ lý, hoặc mở phần này và điền tay.'
  for (const status of ['xong', 'loi']) assert.equal(failedNext({ officer: true, mine: true, status }), retry)
  for (const status of ['chay', 'cho']) {
    assert.equal(failedNext({ officer: true, mine: true, status }), 'Khi lượt chạy xong, bấm «Thử lại» trên thẻ của việc đó trong khung trợ lý, hoặc mở phần này và điền tay.')
  }
  const own = 'Mở phần này và điền tay, hoặc bắt đầu lượt mới trong khung trợ lý.'
  assert.equal(failedNext({ officer: true, mine: true, status: 'huy' }), own)
  assert.equal(failedNext({ officer: true, mine: false, status: 'loi' }), own)
  assert.equal(failedNext({ officer: false, mine: false, status: 'loi' }), 'Trợ lý chưa làm xong phần này. Chuyên viên Sở làm lại hoặc điền tay.')
})
