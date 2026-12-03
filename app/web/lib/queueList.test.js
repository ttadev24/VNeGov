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
import { ATTENTION_SHOW, attention, byNote, DEFAULT_LIST, DUE_FILTERS, keepPage, laneNote, neighbours, PAGE_SIZES, pageList, pageOf, readListState, receivedAt, rowAction, saveListState, saveOrder, SORTS, sortRows } from './queueList.js'

const NOW = new Date('2026-12-03T05:00:00Z') // 12:00 in Vietnam
const H = 3600 * 1000
const at = (hours) => new Date(NOW.getTime() + hours * H).toISOString()
const row = (id, extra = {}) => ({ id, status: 'moi', createdAt: at(-10), dueAt: at(48), ...extra })

test('the sorts are the deadline first, then the newest and the longest waiting', () => {
  assert.deepEqual(SORTS.map((s) => s.key), ['han', 'moi-nhat', 'cho-lau'])
  const rows = [row('a', { createdAt: at(-5), dueAt: at(2) }), row('b', { createdAt: at(-1), dueAt: at(30) }), row('c', { createdAt: at(-9), dueAt: at(-3) })]
  assert.deepEqual(sortRows(rows, 'han').map((r) => r.id), ['c', 'a', 'b'])
  assert.deepEqual(sortRows(rows, 'moi-nhat').map((r) => r.id), ['b', 'a', 'c'])
  assert.deepEqual(sortRows(rows, 'cho-lau').map((r) => r.id), ['c', 'a', 'b'])
  assert.deepEqual(sortRows(rows, 'unknown').map((r) => r.id), ['c', 'a', 'b'])
  assert.deepEqual(rows.map((r) => r.id), ['a', 'b', 'c'], 'the rows given are not reordered')
  const odd = [row('none', { createdAt: null }), ...rows]
  assert.equal(sortRows(odd, 'moi-nhat').at(-1).id, 'none', 'a question with no arrival time goes last')
  assert.equal(sortRows(odd, 'cho-lau').at(-1).id, 'none')
})

test('the deadline filter keeps the rows of one group of the due strip', () => {
  assert.deepEqual(DUE_FILTERS.map((f) => f.key), ['all', 'qua-han', 'hom-nay', 'mai', 'sau', 'cho-dan'])
})

test('a page holds ten rows and says which ones it shows', () => {
  const rows = Array.from({ length: 23 }, (_, i) => row(String(i)))
  const first = pageOf(rows, 1)
  assert.equal(first.rows.length, 10)
  assert.deepEqual([first.from, first.to, first.total, first.pages, first.page], [1, 10, 23, 3, 1])
  const last = pageOf(rows, 3)
  assert.deepEqual([last.from, last.to, last.rows.length], [21, 23, 3])
  assert.equal(pageOf(rows, 9).page, 3, 'a page past the end shows the last')
  assert.equal(pageOf(rows, 0).page, 1)
  const none = pageOf([], 1)
  assert.deepEqual([none.from, none.to, none.total, none.pages, none.page], [0, 0, 0, 1, 1])
})

test('the page buttons keep the first, the last and the pages round the current one', () => {
  assert.deepEqual(pageList(1, 1), [1])
  assert.deepEqual(pageList(1, 5), [1, 2, 3, 4, 5])
  assert.deepEqual(pageList(1, 13), [1, 2, 3, 4, '…', 13])
  assert.deepEqual(pageList(7, 13), [1, '…', 6, 7, 8, '…', 13])
  assert.deepEqual(pageList(13, 13), [1, '…', 10, 11, 12, 13])
  assert.deepEqual(pageList(3, 13), [1, 2, 3, 4, '…', 13])
  assert.deepEqual(pageList(4, 6), [1, 2, 3, 4, 5, 6], 'a gap of one page shows that page')
  assert.deepEqual(pageList(4, 13), [1, 2, 3, 4, 5, '…', 13])
  assert.deepEqual(pageList(10, 13), [1, '…', 9, 10, 11, 12, 13])
})

test('the page stays on the same question while the rows around it are read again', () => {
  const rows = Array.from({ length: 23 }, (_, i) => row(String(i)))
  assert.equal(keepPage(3, rows), 3)
  assert.equal(keepPage(3, rows.slice(0, 12)), 2, 'a page that no longer exists falls back to the last')
  assert.equal(keepPage(2, []), 1)
})

test('each row says what opening it does', () => {
  assert.equal(rowAction(row('a'), { isCv: true }), 'Tiếp nhận')
  assert.equal(rowAction(row('a'), { isCv: false }), 'Xem')
  assert.equal(rowAction(row('a', { status: 'dang-soan', draftedBy: 'an' }), { isCv: true, username: 'an' }), 'Soạn tiếp')
  assert.equal(rowAction(row('a', { status: 'dang-soan', draftedBy: 'binh' }), { isCv: true, username: 'an' }), 'Chi tiết')
  assert.equal(rowAction(row('a', { status: 'lam-ro', citizenWrote: true }), { isCv: true }), 'Đọc trả lời')
  assert.equal(rowAction(row('a', { status: 'cho-duyet' }), { isCv: true }), 'Chi tiết')
})

test('the time a question came reads as hour and day in Vietnam', () => {
  assert.equal(receivedAt('2026-12-03T01:42:00Z'), '08:42 03/12/2026')
  assert.equal(receivedAt(null), '')
  assert.equal(receivedAt('not a date'), '')
})

test('a lane card says how many are late, or how near the next deadline is', () => {
  assert.deepEqual(laneNote([], NOW), { text: 'Không có câu nào', tone: 'muted' })
  assert.deepEqual(laneNote([row('a', { dueAt: at(-2) }), row('b', { dueAt: at(-30) }), row('c')], NOW), { text: '2 câu quá hạn', tone: 'late' })
  assert.deepEqual(laneNote([row('a', { dueAt: at(5) }), row('b', { dueAt: at(50) })], NOW), { text: 'Gần nhất còn 5 giờ', tone: 'warn' })
  assert.deepEqual(laneNote([row('a', { status: 'cho-dan', dueAt: at(-5) })], NOW), { text: 'Đang chờ người dân', tone: 'muted' })
})

test('the attention list names only what is there, with the filter that shows it', () => {
  const rows = [
    row('late', { dueAt: at(-2) }),
    row('late2', { status: 'dang-soan', dueAt: at(-1), draftedBy: 'an' }),
    row('today', { dueAt: at(3) }),
    row('replied', { status: 'lam-ro', citizenWrote: true }),
    row('expired', { status: 'lam-ro', waitExpired: true }),
    row('mine', { status: 'dang-soan', draftedBy: 'an' }),
  ]
  const items = attention(rows, NOW, 'an')
  assert.deepEqual(items.map((i) => [i.key, i.count]), [['qua-han', 2], ['hom-nay', 1], ['da-tra-loi', 1], ['het-han-cho', 1], ['cua-ban', 2]])
  assert.deepEqual(items[0].show, { due: 'qua-han' })
  assert.deepEqual(items[2].show, { note: 'da-tra-loi' })
  assert.deepEqual(items[4].show, { status: 'soan', mine: true })
  // Each line opens exactly the questions it counts.
  assert.deepEqual(byNote(rows, 'da-tra-loi').map((r) => r.id), ['replied'])
  assert.deepEqual(byNote(rows, 'het-han-cho').map((r) => r.id), ['expired'])
  assert.equal(byNote(rows, null).length, rows.length)
  assert.deepEqual(attention([row('calm')], NOW, 'an'), [])
  assert.deepEqual(attention(rows, NOW, undefined).map((i) => i.key), ['qua-han', 'hom-nay', 'da-tra-loi', 'het-han-cho'])
})

const memory = () => {
  const store = new Map()
  return { store, getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) }
}
const blocked = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } }

test('the list keeps its filters, order, page and search in this tab, and reads back only what it knows', () => {
  const storage = memory()
  assert.deepEqual(readListState(storage), DEFAULT_LIST)
  const state = { filter: 'soan', due: 'qua-han', mine: true, note: null, sort: 'cho-lau', query: 'HD-12', page: 3, per: 25 }
  saveListState(state, storage)
  assert.deepEqual(readListState(storage), state)
  storage.setItem('vnegov.queueList', JSON.stringify({ filter: 'nope', due: 'later', mine: 'yes', note: 'x', sort: 'random', query: 42, page: -4, per: 7 }))
  assert.deepEqual(readListState(storage), DEFAULT_LIST, 'every unknown value falls back')
  storage.setItem('vnegov.queueList', '{broken')
  assert.deepEqual(readListState(storage), DEFAULT_LIST)
  assert.deepEqual(readListState(blocked), DEFAULT_LIST)
  assert.doesNotThrow(() => saveListState(state, blocked))
  assert.deepEqual(PAGE_SIZES, [10, 25, 50])
  assert.equal(DEFAULT_LIST.per, 10)
})

test('the drafting screen finds the questions before and after it in the order the list showed', () => {
  const storage = memory()
  assert.equal(neighbours('b', storage), null, 'no list read yet')
  saveOrder(['a', 'b', 'c'], storage)
  assert.deepEqual(neighbours('b', storage), { prev: 'a', next: 'c', index: 2, total: 3 })
  assert.deepEqual(neighbours('a', storage), { prev: null, next: 'b', index: 1, total: 3 })
  assert.deepEqual(neighbours('c', storage), { prev: 'b', next: null, index: 3, total: 3 })
  assert.equal(neighbours('z', storage), null, 'a question the list did not show')
  saveOrder([7, 8], storage)
  assert.deepEqual(neighbours('8', storage), { prev: '7', next: null, index: 2, total: 2 }, 'ids read from the address are strings')
  storage.setItem('vnegov.queueOrder', '"not a list"')
  assert.equal(neighbours('b', storage), null)
  assert.equal(neighbours('b', blocked), null)
  assert.doesNotThrow(() => saveOrder(['a'], blocked))
})

test('each line of "Cần chú ý" has a name a link can carry (?xem=), naming the filter it opens', () => {
  assert.deepEqual(Object.keys(ATTENTION_SHOW), ['qua-han', 'hom-nay', 'da-tra-loi', 'het-han-cho', 'cua-ban'])
  const rows = [row('late', { dueAt: at(-2) }), row('mine', { status: 'dang-soan', draftedBy: 'an' })]
  for (const item of attention(rows, NOW, 'an')) assert.deepEqual(item.show, ATTENTION_SHOW[item.key])
})
