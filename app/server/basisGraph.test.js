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
import { basisGraph, stateOn } from './basisGraph.js'

const OLD = 'luat-ho-tich-2014'
const NEW = 'luat-ho-tich-2026'
const DECREE = 'nd-123-2015'
const LAWS = [
  { slug: OLD, number: '60/2014/QH13', title: 'Luật Hộ tịch', effective_from: '2016-01-01', effective_to: '2027-02-28' },
  { slug: NEW, number: '01/2026/QH16', title: 'Luật Hộ tịch', effective_from: '2027-03-01', effective_to: null },
  { slug: DECREE, number: '123/2015/NĐ-CP', title: 'Nghị định', effective_from: '2016-01-01', effective_to: null },
]
const SERVICES = [{ code: '1.004873', name: 'Xác nhận tình trạng hôn nhân' }, { code: '1.001193', name: 'Đăng ký khai sinh' }, { code: '2.000815', name: 'Chứng thực bản sao' }]
const row = (article, to, change = 'giu-nguyen', confidence = 'cao') => ({ from: { article }, to: to.map((n) => ({ article: n })), change, confidence })
const TABLE = { from: OLD, to: NEW, rows: [
  row(5, [25, 3], 'gop', 'trung-binh'), row(5, [8], 'doi-noi-dung', 'cao'), row(5, [], 'bo', 'can-xac-minh'), row(5, [3], 'gop'),
  row(11, [], 'bo'),
  row(18, [16], 'doi-noi-dung'),
] }
const cite = (...ids) => ids.map((id) => ({ kind: 'law', id }))
const item = (id, citations, extra = {}) => ({ id, title: `Hỏi ${id}`, citations, service_code: '1.004873', replaced_by: null, ...extra })
const graph = (items, extra = {}) => basisGraph({ items, laws: LAWS, services: SERVICES, crosswalk: TABLE, asOf: '2027-03-01', today: '2026-12-01', ...extra })
const entry = (g, id) => g.items.find((i) => i.id === id)
const article = (g, id) => g.articles.find((a) => a.id === id)

const law = { from: '2016-01-01', to: '2027-02-28' }

test('the last day of a law is still in force and the next day is not', () => {
  assert.equal(stateOn(law, '2026-10-01'), 'dang-dung')
  assert.equal(stateOn(law, '2027-02-28'), 'sap-het')
  assert.equal(stateOn(law, '2027-03-01'), 'het-hieu-luc')
})

test('a law ends soon from 120 days before its last day, and is not in force before its first', () => {
  assert.equal(stateOn(law, '2026-10-30'), 'dang-dung')
  assert.equal(stateOn(law, '2026-10-31'), 'sap-het')
  assert.equal(stateOn({ from: '2027-03-01', to: null }, '2027-02-28'), 'chua-hieu-luc')
  assert.equal(stateOn({ from: '2027-03-01', to: null }, '2027-03-01'), 'dang-dung')
  assert.equal(stateOn({ from: '2027-03-01', to: '2027-04-01' }, '2027-02-01'), 'chua-hieu-luc')
  assert.equal(stateOn({ from: null, to: null }, '2027-03-01'), 'dang-dung')
})

test('an entry takes the worst state of what it cites', () => {
  const items = [
    item('KT-0001', cite(`${DECREE}/dieu-5`, `${OLD}/dieu-5`, `${NEW}/dieu-3`)),
    item('KT-0002', cite(`${OLD}/dieu-5`, `${NEW}/dieu-3`)),
    item('KT-0003', cite(`${DECREE}/dieu-5`, `${OLD}/dieu-5`)),
  ]
  const before = graph(items, { asOf: '2027-02-28' })
  assert.deepEqual(before.items.map((i) => i.status), ['chua-hieu-luc', 'chua-hieu-luc', 'sap-het'])
  assert.deepEqual(before.counts, { review: 0, soon: 1 })
  const after = graph(items)
  assert.deepEqual(after.items.map((i) => i.status), ['het-hieu-luc', 'het-hieu-luc', 'het-hieu-luc'])
  assert.deepEqual(after.counts, { review: 3, soon: 0 })
  assert.equal(entry(after, 'KT-0001').until, '2027-02-28')
  assert.equal(after.asOf, '2027-03-01')
  assert.equal(after.today, '2026-12-01')
})

test('an entry citing an unknown article stays on the map', () => {
  const g = graph([item('KT-0001', cite('luat-la/dieu-2', `${DECREE}/phu-luc-2`))])
  assert.equal(entry(g, 'KT-0001').status, 'dang-dung')
  assert.equal(entry(g, 'KT-0001').until, null)
  assert.deepEqual(article(g, 'luat-la/dieu-2'), { id: 'luat-la/dieu-2', label: 'luat-la, Điều 2', law: 'luat-la', status: 'dang-dung', until: null, from: null, uses: 1 })
  assert.equal(article(g, `${DECREE}/phu-luc-2`).label, 'Nghị định 123/2015/NĐ-CP, Phụ lục')
  assert.deepEqual(g.links, [['KT-0001', 'luat-la/dieu-2'], ['KT-0001', `${DECREE}/phu-luc-2`]])
})

test('an entry that cites no article is in use', () => {
  const g = graph([item('KT-0001', [{ kind: 'service', id: '1.004873' }], { service_code: null }), item('KT-0002', [])])
  assert.deepEqual(g.items[0], { id: 'KT-0001', title: 'Hỏi KT-0001', serviceCode: null, status: 'dang-dung', until: null, replacedBy: null })
  assert.equal(entry(g, 'KT-0002').status, 'dang-dung')
  assert.deepEqual([g.articles, g.links, g.crosswalk], [[], [], []])
})

test('a replaced entry points at the one that replaced it', () => {
  const g = graph([item('KT-0001', cite(`${OLD}/dieu-5`), { replaced_by: 'KT-0002' }), item('KT-0002', cite(`${OLD}/dieu-5`), { replaced_by: 'KT-0003' }), item('KT-0003', cite(`${NEW}/dieu-3`))])
  assert.deepEqual(g.items.map((i) => [i.status, i.replacedBy]), [['da-thay', 'KT-0002'], ['da-thay', 'KT-0003'], ['dang-dung', null]])
  assert.deepEqual(g.counts, { review: 0, soon: 0 })
  assert.equal(article(g, `${OLD}/dieu-5`).uses, 0)
  assert.deepEqual(g.links.filter(([, id]) => id === `${OLD}/dieu-5`).map(([id]) => id), ['KT-0001', 'KT-0002'])
})

test('only an entry still in the store rests on an article', () => {
  const g = graph([item('KT-0001', cite(`${OLD}/dieu-5`), { replaced_by: 'KT-0002' }), item('KT-0002', cite(`${OLD}/dieu-5`))])
  assert.equal(article(g, `${OLD}/dieu-5`).uses, 1)
  assert.equal(g.links.length, 2)
})

test('everything is listed by code, an article number as a number', () => {
  const g = graph([
    item('KT-0010', cite(`${OLD}/dieu-11`, `${OLD}/dieu-5`, `${OLD}/dieu-11`)),
    item('KT-0002', cite(`${DECREE}/dieu-22`), { service_code: '1.001193' }),
  ])
  assert.deepEqual(g.items.map((i) => i.id), ['KT-0002', 'KT-0010'])
  assert.deepEqual(g.services, [{ code: '1.001193', name: 'Đăng ký khai sinh' }, { code: '1.004873', name: 'Xác nhận tình trạng hôn nhân' }])
  assert.deepEqual(g.articles.filter((a) => a.uses).map((a) => a.id), [`${OLD}/dieu-5`, `${OLD}/dieu-11`, `${DECREE}/dieu-22`])
  assert.deepEqual(g.links, [['KT-0002', `${DECREE}/dieu-22`], ['KT-0010', `${OLD}/dieu-5`], ['KT-0010', `${OLD}/dieu-11`]])
  assert.equal(article(g, `${OLD}/dieu-11`).uses, 1)
})

test('an article is joined to every article it became', () => {
  const g = graph([item('KT-0001', cite(`${OLD}/dieu-5`)), item('KT-0002', cite(`${NEW}/dieu-3`))])
  const targets = [3, 8, 25].map((n) => `${NEW}/dieu-${n}`)
  assert.deepEqual(g.crosswalk, [{ from: `${OLD}/dieu-5`, to: targets, changes: ['gop', 'doi-noi-dung', 'bo'], confidence: 'can-xac-minh' }])
  assert.deepEqual(targets.map((id) => article(g, id).uses), [1, 0, 0])
  assert.deepEqual(article(g, `${NEW}/dieu-8`), { id: `${NEW}/dieu-8`, label: 'Luật Hộ tịch 2026, Điều 8', law: NEW, status: 'dang-dung', until: null, from: '2027-03-01', uses: 0 })
  assert.deepEqual(g.articles.map((a) => a.id), [`${OLD}/dieu-5`, ...targets])
})

test('the lowest confidence of the rows is the one reported', () => {
  const table = { ...TABLE, rows: [row(5, [3], 'gop', 'cao'), row(5, [8], 'gop', 'trung-binh')] }
  assert.equal(graph([item('KT-0001', cite(`${OLD}/dieu-5`))], { crosswalk: table }).crosswalk[0].confidence, 'trung-binh')
})

test('a dropped article has no target', () => {
  const g = graph([item('KT-0001', cite(`${OLD}/dieu-11`))])
  assert.deepEqual(g.crosswalk, [{ from: `${OLD}/dieu-11`, to: [], changes: ['bo'], confidence: 'cao' }])
  assert.equal(g.articles.length, 1)
})

test('an article outside the table has no crosswalk line', () => {
  const g = graph([item('KT-0001', cite(`${OLD}/dieu-32`, `${DECREE}/dieu-5`))])
  assert.equal(article(g, `${OLD}/dieu-32`).status, 'het-hieu-luc')
  assert.deepEqual(g.crosswalk, [])
})

test('before the change there is no crosswalk', () => {
  const g = graph([item('KT-0001', cite(`${OLD}/dieu-5`, `${OLD}/dieu-11`))], { asOf: '2027-02-28' })
  assert.deepEqual(g.crosswalk, [])
  assert.equal(g.articles.length, 2)
  assert.equal(g.crosswalkFailed, false)
})

test('a broken table leaves the map without it', () => {
  const g = graph([item('KT-0001', cite(`${OLD}/dieu-5`))], { crosswalk: null })
  assert.deepEqual(g.crosswalk, [])
  assert.equal(g.crosswalkFailed, true)
  assert.equal(g.items.length, 1)
  assert.equal(g.articles.length, 1)
})
