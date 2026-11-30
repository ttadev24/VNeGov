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
import { deskCards, dueGroups, keepTicks, rowCard, startTicks } from './deadlineDesk.js'
import { dueLabel } from './due.js'

const NOW = new Date('2026-11-30T03:00:00Z') // 10:00 on 30/11 in Vietnam
const asked = (id, dueAt, status = 'moi', question = id) => ({ id, code: `HD-${id}`, question, status, dueAt })
const byKey = (groups) => Object.fromEntries(groups.map((g) => [g.key, g.rows.map((r) => r.id)]))
const cluster = (id, rows, extra = {}) => ({
  id, representative: { id: rows[0], code: `HD-${rows[0]}`, question: rows[0] }, serviceCode: null, people: rows.length, dueAt: null, rows, knowledge: null, ...extra,
})
const ids = (cards) => cards.map((c) => c.id)

test('the five groups come in one order with their labels, the empty ones too', () => {
  assert.deepEqual(dueGroups([], NOW), [
    { key: 'qua-han', label: 'Quá hạn', rows: [] },
    { key: 'hom-nay', label: 'Hôm nay', rows: [] },
    { key: 'mai', label: 'Mai', rows: [] },
    { key: 'sau', label: 'Sau', rows: [] },
    { key: 'cho-dan', label: 'Chờ dân', rows: [] },
  ])
})

test('a deadline at 23:59 Vietnam time is today and 00:01 is tomorrow', () => {
  const groups = byKey(dueGroups([asked('tonight', '2026-11-30T16:59:00Z'), asked('past-midnight', '2026-11-30T17:01:00Z')], NOW))
  assert.deepEqual(groups['hom-nay'], ['tonight'])
  assert.deepEqual(groups.mai, ['past-midnight'])
})

test('the current day is the day in Vietnam, also while UTC is still on the day before', () => {
  const oneInTheMorning = new Date('2026-11-30T18:00:00Z') // 01:00 on 01/12 in Vietnam
  const groups = byKey(dueGroups([asked('that-evening', '2026-12-01T16:00:00Z'), asked('next-day', '2026-12-02T02:00:00Z')], oneInTheMorning))
  assert.deepEqual(groups['hom-nay'], ['that-evening'])
  assert.deepEqual(groups.mai, ['next-day'])
})

test('a deadline that has passed is overdue even on the same day, as the clock chip says', () => {
  const passed = '2026-11-30T01:00:00Z' // 08:00 in Vietnam, two hours ago
  const groups = byKey(dueGroups([asked('this-morning', passed), asked('last-week', '2026-11-23T03:00:00Z'), asked('this-instant', NOW.toISOString())], NOW))
  assert.deepEqual(groups['qua-han'], ['this-morning', 'last-week'])
  assert.deepEqual(groups['hom-nay'], ['this-instant'])
  assert.equal(dueLabel(passed, NOW).tone, 'late')
  assert.notEqual(dueLabel(NOW.toISOString(), NOW).tone, 'late')
})

test('a deadline after tomorrow, or none that can be read, is later', () => {
  const rows = [asked('day-after', '2026-12-01T17:01:00Z'), asked('absent', undefined), asked('null', null), asked('broken', 'không phải ngày')]
  assert.deepEqual(byKey(dueGroups(rows, NOW)).sau, ['day-after', 'absent', 'null', 'broken'])
})

test('a question waiting for the citizen is never overdue', () => {
  const rows = [asked('passed', '2026-11-01T00:00:00Z', 'cho-dan'), asked('today', '2026-11-30T09:00:00Z', 'cho-dan'), asked('none', null, 'cho-dan')]
  const groups = byKey(dueGroups(rows, NOW))
  assert.deepEqual(groups['cho-dan'], ['passed', 'today', 'none'])
  assert.deepEqual([groups['qua-han'], groups['hom-nay'], groups.mai, groups.sau], [[], [], [], []])
})

test('a cluster of four is wide and one of three is not', () => {
  const four = cluster('four', ['a'], { people: 4 })
  const three = cluster('three', ['b'], { people: 3 })
  assert.deepEqual(deskCards([four, three], [asked('a'), asked('b')]), [{ ...four, wide: true }, { ...three, wide: false }])
})

test('cards go by the nearest deadline, those without one last, and the clusters are left as they were', () => {
  const clusters = [
    cluster('none', ['a']), cluster('later', ['b'], { dueAt: '2026-12-05T00:00:00Z' }),
    cluster('also-none', ['c']), cluster('sooner', ['d'], { dueAt: '2026-11-29T00:00:00Z' }),
  ]
  const before = structuredClone(clusters)
  assert.deepEqual(ids(deskCards(clusters, [])), ['sooner', 'later', 'none', 'also-none'])
  assert.deepEqual(clusters, before)
})

test('one question that matches the search keeps the whole card', () => {
  const rows = [asked('a', null, 'moi', 'Xin giấy độc thân'), asked('b', null, 'moi', 'Đã Ly Hôn ở nước ngoài'), asked('c', null, 'moi', 'Khai sinh cho cháu')]
  const clusters = [cluster('x', ['a', 'b'], { people: 5 }), cluster('y', ['c'])]
  assert.deepEqual(deskCards(clusters, rows, { query: '  ly hôn ' }), [{ ...clusters[0], wide: true }])
  assert.deepEqual(ids(deskCards(clusters, rows, { query: 'hd-c' })), ['y'])
  assert.deepEqual(ids(deskCards(clusters, rows, { query: '   ' })), ['x', 'y'])
})

test('a picked group keeps the cards with a question in it, and the search must match that same question', () => {
  const rows = [
    asked('late', '2026-11-29T00:00:00Z', 'moi', 'Khai sinh'), asked('later', '2026-12-09T00:00:00Z', 'moi', 'Ly hôn'),
    asked('other', '2026-12-09T00:00:00Z', 'moi', 'Ly hôn'),
  ]
  const clusters = [cluster('x', ['late', 'later']), cluster('y', ['other'])]
  const overdue = dueGroups(rows, NOW).find((g) => g.key === 'qua-han')
  const picked = deskCards(clusters, rows, { group: overdue })
  assert.deepEqual(ids(picked), ['x'])
  assert.deepEqual(picked[0].rows, ['late', 'later'])
  assert.deepEqual(deskCards(clusters, rows, { group: overdue, query: 'ly hôn' }), [])
  assert.deepEqual(ids(deskCards(clusters, rows, { group: overdue, query: 'khai sinh' })), ['x'])
})

test('a card whose questions are not in the list yet stays on the whole desk and leaves a filtered one', () => {
  const clusters = [cluster('unread', ['zz'])]
  assert.deepEqual(ids(deskCards(clusters, [])), ['unread'])
  assert.deepEqual(deskCards(clusters, [], { query: 'zz' }), [])
  assert.deepEqual(deskCards(clusters, [], { group: { key: 'sau', label: 'Sau', rows: [] } }), [])
})

const sheetRow = (id, same, attachable = true) => ({ id, same, attachable })

test('a new sheet ticks only the same case that can be attached', () => {
  assert.deepEqual(startTicks([sheetRow('same', true), sheetRow('locked', true, false), sheetRow('different', false)]), new Set(['same']))
})

test('a refreshed sheet keeps the ticks made by hand', () => {
  const ticks = new Set(['different', 'locked', 'gone'])
  const refreshed = [sheetRow('different', false), sheetRow('locked', true, false), sheetRow('unticked', true), sheetRow('arrived', true)]
  assert.deepEqual(keepTicks(ticks, refreshed), new Set(['different']))
  assert.deepEqual(ticks, new Set(['different', 'locked', 'gone']))
})

test('a row of the table makes a card of its own question', () => {
  const row = { id: 'q7', code: 'HD-AAAA-BBBB', question: 'Câu hỏi', status: 'moi', dueAt: '2026-11-30T02:00:00.000Z' }
  assert.deepEqual(rowCard(row), {
    id: 'q7', representative: { id: 'q7', code: 'HD-AAAA-BBBB', question: 'Câu hỏi' }, serviceCode: null, people: 1,
    dueAt: '2026-11-30T02:00:00.000Z', rows: ['q7'], knowledge: null,
  })
  assert.equal(rowCard({ ...row, status: 'cho-dan' }).dueAt, null, 'a question waiting for the citizen has its clock stopped')
})
