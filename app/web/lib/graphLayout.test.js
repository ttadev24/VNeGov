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
import { graphLayout, related, METRICS, LARGE_METRICS } from './graphLayout.js'

const old = (id, name, extra = {}) => ({ id, name, href: `/id/legacy-area/${id}`, hit: false, district: 'Quận 1', splitInto: 1, ...extra })
const area = (id, name, extra = {}) => ({ id, name, href: `/id/area/${id}`, hit: false, code: id, ...extra })
const art = (id) => ({ id, name: `Điều ${id}`, href: `/id/law/x/dieu-${id}` })
const SERVICES = [
  { id: 's1', name: 'Khai sinh', code: '1.001193', href: '/id/service/s1', articleCount: 2, documents: [{ id: 'luat', code: '60/2014/QH13', title: 'Luật Hộ tịch', articles: [art('1'), art('2')] }] },
  { id: 's2', name: 'Kết hôn', code: '1.000894', href: '/id/service/s2', articleCount: 2, documents: [{ id: 'luat', code: '60/2014/QH13', title: 'Luật Hộ tịch', articles: [art('2'), art('3')] }, { id: 'nd', code: '123/2015/NĐ-CP', title: 'Nghị định', articles: [art('9')] }] },
]
const ONE = { merges: [{ area: area('a1', 'Phường Thủ Dầu Một'), olds: [old('o1', 'Phường Phú Cường', { hit: true }), old('o2', 'Phường Hiệp Thành'), old('o3', 'Phường Phú Thọ')] }], services: SERVICES }
const MANY = { services: SERVICES, merges: [
  { area: area('a1', 'Phường Vũng Tàu'), olds: [old('o1', 'Phường 1', { hit: true }), old('o2', 'Phường 2'), old('o3', 'Phường 3')] },
  { area: area('a2', 'Phường Hạnh Thông'), olds: [old('o4', 'Phường 1', { hit: true }), old('o5', 'Phường 5')] },
] }
const SPLIT = { services: SERVICES, merges: [
  { area: area('a1', 'Xã Dầu Tiếng'), olds: [old('o1', 'Xã An Lập', { hit: true, splitInto: 2 }), old('o2', 'Xã Thanh Tuyền')] },
  { area: area('a2', 'Xã Long Hòa'), olds: [old('o1', 'Xã An Lập', { hit: true, splitInto: 2 }), old('o3', 'Xã Định Hiệp')] },
] }
const keys = (g, kind) => g.nodes.filter((n) => n.kind === kind).map((n) => n.key)
const node = (g, key) => g.nodes.find((n) => n.key === key)

test('one new ward shows every old ward it took in, the new ward centred on them', () => {
  const g = graphLayout(ONE)
  assert.deepEqual(keys(g, 'old'), ['o1', 'o2', 'o3'])
  assert.deepEqual(keys(g, 'group'), [])
  const [o1, o3, a1] = ['o1', 'o3', 'a1'].map((k) => node(g, k))
  assert.equal(a1.y + a1.h / 2, (o1.y + o3.y + o3.h) / 2)
  assert.ok(g.links.some(([f, t]) => f === 'o1' && t === 'a1'))
  assert.deepEqual(g.heads.map((h) => h.label), ['Phường/xã cũ (3)', 'Phường/xã mới (1)', 'Thủ tục (2)', 'Văn bản (2), điều luật (4)'])
  assert.equal(node(g, 'o1').aria, 'Phường Phú Cường, Quận 1, tên bạn tìm, nay thuộc Phường Thủ Dầu Một')
})

test('several new wards show only the old wards asked for, the rest folded into a group that opens', () => {
  const g = graphLayout(MANY)
  assert.deepEqual(keys(g, 'old'), ['o1', 'o4'])
  assert.deepEqual(g.nodes.filter((n) => n.kind === 'group').map((n) => [n.key, n.label, n.open]), [['group:a1', '+2 phường/xã cũ khác', false], ['group:a2', '+1 phường/xã cũ khác', false]])
  const opened = graphLayout(MANY, { open: new Set(['a1']) })
  assert.deepEqual(keys(opened, 'old'), ['o1', 'o2', 'o3', 'o4'])
  assert.equal(node(opened, 'group:a1').label, 'Thu gọn 2 phường/xã cũ')
  assert.ok(opened.height > g.height)
})

test('an old ward split in two is one node with a line to each new ward', () => {
  const g = graphLayout(SPLIT, { open: new Set(['a1', 'a2']) })
  assert.equal(keys(g, 'old').filter((k) => k === 'o1').length, 1)
  assert.deepEqual(g.links.filter(([f]) => f === 'o1').map(([, t]) => t), ['a1', 'a2'])
  assert.equal(g.edges.filter((e) => e.from === 'o1').length, 2)
  assert.match(node(g, 'o1').aria, /nay thuộc Xã Dầu Tiếng và Xã Long Hòa$/)
  assert.equal(node(g, 'o1').split, 2)
})

test('documents are drawn once with every service that cites them; articles show only when a document opens', () => {
  const g = graphLayout(ONE)
  assert.deepEqual(g.nodes.filter((n) => n.kind === 'doc').map((n) => [n.key, n.count, n.open]), [['luat', 3, false], ['nd', 1, false]])
  assert.deepEqual(g.links.filter(([, t]) => t === 'luat').map(([f]) => f), ['s1', 's2'])
  assert.deepEqual(keys(g, 'article'), [])
  const opened = graphLayout(ONE, { docsOpen: new Set(['luat']) })
  assert.deepEqual(opened.nodes.filter((n) => n.kind === 'article').map((n) => n.name), ['Điều 1', 'Điều 2', 'Điều 3'])
  const [doc, first, nd] = ['luat', 'luat|1', 'nd'].map((k) => node(opened, k))
  assert.ok(first.y > doc.y && first.x > doc.x && nd.y > node(opened, 'luat|3').y)
})

test('every new ward reaches every service through one trunk, since every service serves all of TP.HCM', () => {
  const g = graphLayout(MANY)
  assert.deepEqual(g.trunk.areas, ['a1', 'a2'])
  assert.deepEqual(g.trunk.services, ['s1', 's2'])
  assert.equal(g.links.filter(([f, t]) => f.startsWith('a') && t.startsWith('s')).length, 4)
  assert.ok(g.edges.every((e) => !(e.from.startsWith('a') && e.to.startsWith('s'))))
})

test('the path of an old ward runs through its new ward to every service and document, not to the other old wards', () => {
  const g = graphLayout(MANY)
  const r = related(g.links, 'o1')
  assert.deepEqual(['o1', 'a1', 's1', 's2', 'luat', 'nd'].filter((k) => r.has(k)).length, 6)
  assert.ok(!r.has('o4') && !r.has('a2'))
  const doc = related(g.links, 'nd')
  assert.ok(doc.has('s2') && !doc.has('s1') && doc.has('a1') && doc.has('o4') && !doc.has('luat'))
  assert.equal(related(g.links, null).size, 0)
})

test('Chữ lớn takes taller rows, and an empty view draws nothing', () => {
  assert.ok(graphLayout(ONE, { metrics: LARGE_METRICS }).height > graphLayout(ONE, { metrics: METRICS }).height)
  assert.ok(LARGE_METRICS.node >= 64 && METRICS.node >= 44 && LARGE_METRICS.article >= 64 && METRICS.article >= 44)
  const none = graphLayout({ merges: [], services: [] })
  assert.deepEqual([none.nodes, none.edges], [[], []])
})
