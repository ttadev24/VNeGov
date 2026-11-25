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
import { CARDS, PART_SCREENS, cardState, todoCount, todoLines, matchesQuery, LIST_STATES, filterRows, screenFromUrl, urlFor } from './board.js'

const full = { name: 'A', processingTime: 'P3D', offers: { price: 0 }, documentsRequired: ['x'], 'x:fields': [{}] }
const ctx = (o = {}) => ({
  service: full,
  jobs: {},
  blockers: [],
  rules: { has: true, count: 3, pending: 0 },
  workflow: { has: true, count: 4, review: 0 },
  reading: null,
  trial: null,
  ...o,
})
const st = (id, o) => cardState(id, ctx(o))

test('the cards and the part screens are fixed', () => {
  assert.deepEqual(CARDS.map((c) => c.id), ['thong-tin', 'giay-to', 'quy-tac', 'quy-trinh', 'chay-thu'])
  assert.deepEqual(PART_SCREENS, ['giay-to', 'quy-tac', 'quy-trinh', 'chay-thu'])
})

test('a running job wins over every other state', () => {
  const o = { jobs: { 'quy-trinh': { status: 'busy' } }, blockers: [{ kind: 'quy-trinh', message: 'x' }] }
  assert.deepEqual(st('quy-trinh', o), { tone: 'busy', text: 'Đang phác…' })
  assert.equal(st('quy-trinh', { ...o, jobs: { 'quy-trinh': { status: 'wait' } } }).tone, 'busy')
})

test('a job of another card does not touch this card', () => {
  assert.equal(st('quy-tac', { jobs: { 'quy-trinh': { status: 'busy' } } }).tone, 'done')
})

test('the info job also busies the papers card, the form job busies it too', () => {
  assert.equal(st('giay-to', { jobs: { 'thong-tin': { status: 'busy' } } }).tone, 'busy')
  assert.equal(st('giay-to', { jobs: { 'to-khai': { status: 'wait' } } }).tone, 'busy')
  assert.equal(st('thong-tin', { jobs: { 'to-khai': { status: 'busy' } } }).tone, 'done')
})

test('a failed job shows its own text', () => {
  assert.deepEqual(st('quy-tac', { jobs: { 'quy-tac': { status: 'error', text: 'Hết hạn' } } }), { tone: 'error', text: 'Hết hạn' })
})

test('thong-tin: warn, todo, done', () => {
  assert.deepEqual(st('thong-tin', { blockers: [{ kind: 'thu-tuc', message: 'Thiếu lệ phí' }, { kind: 'thu-tuc', message: 'khác' }] }), { tone: 'warn', text: 'Thiếu lệ phí' })
  assert.deepEqual(st('thong-tin', { service: { ...full, name: '' } }), { tone: 'todo', text: 'Thiếu tên, thời hạn hoặc lệ phí' })
  assert.equal(st('thong-tin', { service: { ...full, processingTime: undefined } }).tone, 'todo')
  assert.equal(st('thong-tin', { service: { ...full, offers: {} } }).tone, 'todo')
  assert.deepEqual(st('thong-tin'), { tone: 'done', text: 'Đã rà' })
})

test('thong-tin: a free procedure (price 0) is complete', () => {
  assert.equal(st('thong-tin', { service: { ...full, offers: { price: 0 } } }).tone, 'done')
})

test('giay-to: review, todo, done', () => {
  assert.deepEqual(st('giay-to', { reading: 'form' }), { tone: 'review', text: 'AI đã điền, cần rà' })
  assert.equal(st('giay-to', { blockers: [{ kind: 'thu-tuc', message: 'x', pending: true }] }).tone, 'review')
  assert.deepEqual(st('giay-to', { service: { ...full, documentsRequired: [] } }), { tone: 'todo', text: 'Thiếu giấy tờ hoặc trường tờ khai' })
  assert.equal(st('giay-to', { service: { ...full, 'x:fields': undefined } }).tone, 'todo')
  assert.deepEqual(st('giay-to'), { tone: 'done', text: 'Đã rà' })
})

test('a pending blocker reads as review, a plain one as warn', () => {
  const b = { kind: 'quy-tac', message: 'x', pending: true }
  assert.equal(st('quy-tac', { blockers: [b] }).tone, 'review')
  assert.equal(st('quy-tac', { blockers: [{ kind: 'quy-tac', message: 'x' }] }).tone, 'warn')
  assert.equal(st('thong-tin', { blockers: [{ kind: 'thu-tuc', message: 'x', pending: true }] }).tone, 'done')
})

test('quy-tac: warn shows the message, review counts proposals, todo, done', () => {
  assert.deepEqual(st('quy-tac', { blockers: [{ kind: 'quy-tac', message: 'Thiếu căn cứ' }] }), { tone: 'warn', text: 'Thiếu căn cứ' })
  assert.deepEqual(st('quy-tac', { rules: { has: true, count: 5, pending: 2 } }), { tone: 'review', text: 'Còn 2 đề xuất cần rà' })
  assert.deepEqual(st('quy-tac', { rules: { has: false, count: 0, pending: 0 } }), { tone: 'todo', text: 'Chưa có quy tắc' })
  assert.deepEqual(st('quy-tac'), { tone: 'done', text: '3 quy tắc, đã rà' })
})

test('quy-tac: missing pending fields read as none', () => {
  assert.equal(st('quy-tac', { rules: { has: true, count: 3 } }).tone, 'done')
  assert.equal(st('quy-trinh', { workflow: { has: true, count: 4 } }).tone, 'done')
})

test('quy-trinh: warn, review, todo, done', () => {
  assert.deepEqual(st('quy-trinh', { blockers: [{ kind: 'quy-trinh', message: 'Thiếu bước' }] }), { tone: 'warn', text: 'Thiếu bước' })
  assert.deepEqual(st('quy-trinh', { workflow: { has: true, count: 4, review: 2 } }), { tone: 'review', text: 'Còn 2 bước cần rà' })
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
  assert.deepEqual(todoLines(ctx()), [])
})

test('todoCount and todoLines list each card that holds work, once', () => {
  const c = ctx({ jobs: { 'quy-tac': { status: 'error', text: 'Hết hạn' } }, reading: 'form', workflow: { has: true, count: 4, review: 2 }, blockers: [{ kind: 'thu-tuc', message: 'Lệ phí chưa có căn cứ.' }] })
  assert.equal(todoCount(c), 4)
  assert.deepEqual(todoLines(c), [
    { id: 'thong-tin', text: 'Thông tin: Lệ phí chưa có căn cứ.' },
    { id: 'giay-to', text: 'Giấy tờ và tờ khai: AI đã điền, cần rà' },
    { id: 'quy-tac', text: 'Quy tắc: Hết hạn' },
    { id: 'quy-trinh', text: 'Quy trình: Còn 2 bước cần rà' },
  ])
  assert.equal(todoCount(ctx({ jobs: { 'quy-trinh': { status: 'busy' } } })), 1)
})

// The server takes a procedure without rules, a workflow or papers, as it did before the board: a card that only lacks
// something says so, but does not shut «Trình duyệt»; the server's check still blocks what it refuses.
test('a card that only lacks something is not work left', () => {
  const c = ctx({ service: { ...full, name: '', documentsRequired: [] }, rules: { has: false, count: 0, pending: 0 }, workflow: { has: false, count: 0, review: 0 } })
  assert.deepEqual(['thong-tin', 'giay-to', 'quy-tac', 'quy-trinh'].map((id) => cardState(id, c).tone), ['todo', 'todo', 'todo', 'todo'])
  assert.equal(todoCount(c), 0)
  assert.deepEqual(todoLines(c), [])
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
  assert.deepEqual(screenFromUrl('?phan=bat-dau&mau=1'), { code: null, part: 'bat-dau', sample: true })
  assert.deepEqual(screenFromUrl(''), { code: null, part: null, sample: false })
})

test('screenFromUrl drops an unknown part', () => {
  assert.deepEqual(screenFromUrl('?ma=2.000635&phan=xyz'), { code: '2.000635', part: null, sample: false })
})

test('urlFor builds the query string and round-trips', () => {
  assert.equal(urlFor({ code: '2.000635', part: 'quy-tac' }), '?ma=2.000635&phan=quy-tac')
  assert.equal(urlFor({ code: '2.000635' }), '?ma=2.000635')
  assert.equal(urlFor({}), '?')
  assert.deepEqual(screenFromUrl(urlFor({ code: '1', part: 'chay-thu' })), { code: '1', part: 'chay-thu', sample: false })
})
