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
import { entityGraph, centerOf, clusterName, graphTotals, kindOf } from './graphEntities.js'
import { ONE, MANY, SPLIT } from './graphFixtures.js'

const RAW = { '@graph': [
  { '@id': 's1', '@type': 'GovernmentService', name: 'Khai sinh', serviceType: 'Hộ tịch', provider: 'UBND cấp xã', processingTime: 'P1D', 'x:steps': [{ title: 'Nộp' }, { title: 'Nhận' }],
    documentsRequired: [{ name: 'Tờ khai đăng ký khai sinh theo mẫu', 'x:shortName': 'Tờ khai đăng ký khai sinh' }, { name: 'Văn bản ủy quyền, nếu ủy quyền' }, { name: 'Không được ủy quyền', 'x:kind': 'note' }] },
  { '@id': 's2', '@type': 'GovernmentService', name: 'Kết hôn', provider: 'UBND cấp xã',
    documentsRequired: [{ name: 'Tờ khai đăng ký kết hôn theo mẫu', 'x:shortName': 'Tờ khai đăng ký kết hôn' }, { name: 'Văn bản ủy quyền, nếu ủy quyền' }] },
  { '@id': 'o1', '@type': 'AdministrativeArea', name: 'Phường Phú Cường', isReplacedBy: 'a1' },
  { '@id': 'a1', '@type': 'AdministrativeArea', name: 'Phường Thủ Dầu Một', replaces: ['o1'] },
  { '@id': 'l1', '@type': 'Legislation', isPartOf: { legislationIdentifier: '60/2014/QH13' } },
  { '@id': 'l2', '@type': 'Legislation', isPartOf: { legislationIdentifier: '60/2014/QH13' } },
] }

const linked = (eg, a, b) => eg.adj.get(a)?.has(b) && eg.adj.get(b)?.has(a)

test('old wards link to their new ward, the new ward to each procedure, both ways', () => {
  const eg = entityGraph(RAW, ONE)
  assert.equal(eg.nodes.get('a1').sub, 'new')
  assert.equal(eg.nodes.get('o1').sub, 'old')
  assert.equal(eg.nodes.get('o1').hit, true)
  for (const o of ['o1', 'o2', 'o3']) assert.ok(linked(eg, o, 'a1'))
  for (const s of ['s1', 's2']) assert.ok(linked(eg, 'a1', s))
})

test('the agency is the provider the data names, one node for every procedure it decides', () => {
  const eg = entityGraph(RAW, ONE)
  const agencies = [...eg.nodes.values()].filter((n) => n.type === 'agency')
  assert.deepEqual(agencies.map((n) => n.name), ['UBND cấp xã'])
  assert.ok(linked(eg, 's1', agencies[0].id) && linked(eg, 's2', agencies[0].id))
})

test('a paper is shared only by its full name; notes are not papers; the short name is shown', () => {
  const eg = entityGraph(RAW, ONE)
  const papers = [...eg.nodes.values()].filter((n) => n.type === 'paper')
  assert.deepEqual(papers.map((p) => p.name).sort(), ['Tờ khai đăng ký khai sinh', 'Tờ khai đăng ký kết hôn', 'Văn bản ủy quyền'])
  const proxy = papers.find((p) => p.name === 'Văn bản ủy quyền')
  assert.ok(linked(eg, 's1', proxy.id) && linked(eg, 's2', proxy.id))
  assert.ok(!papers.some((p) => p.full === 'Không được ủy quyền'))
})

test('documents link to the procedures citing them; articles only on request, each counted once', () => {
  const eg = entityGraph(RAW, ONE)
  assert.ok(linked(eg, 's1', 'luat') && linked(eg, 's2', 'luat') && linked(eg, 's2', 'nd'))
  assert.equal(eg.nodes.get('luat').articles, 3)
  assert.ok(![...eg.nodes.values()].some((n) => n.type === 'article'))
  const withArticles = entityGraph(RAW, ONE, { articles: true })
  assert.ok(linked(withArticles, 'luat', '2'))
})

test('a search with no ward found has no procedure, no centre', () => {
  const eg = entityGraph(RAW, { merges: [], services: ONE.services })
  assert.equal(eg.nodes.size, 0)
  assert.equal(centerOf({ merges: [] }), null)
})

test('the centre of each kind of search', () => {
  assert.equal(centerOf(ONE), 'a1') // an old ward in one new ward: the new ward
  assert.equal(centerOf(SPLIT), 'o1') // one old ward split in two: the old ward
  assert.equal(centerOf(MANY), 'a1') // a name many old wards share: the first new ward holding one
})

test('kinds and held bubbles are named in plain words', () => {
  const eg = entityGraph(RAW, ONE)
  assert.equal(kindOf(eg.nodes.get('o1')), 'Phường/xã cũ')
  assert.equal(kindOf(eg.nodes.get('a1')), 'Phường/xã mới')
  assert.equal(kindOf(eg.nodes.get('s1')), 'Thủ tục hành chính')
  assert.equal(clusterName({ type: 'area', members: ['o2', 'o3'], others: true }, eg.nodes), '2 phường/xã cũ khác')
  assert.equal(clusterName({ type: 'service', members: ['s1', 's2'] }, eg.nodes), '2 thủ tục')
})

test('the totals count the published graph', () => {
  assert.deepEqual(graphTotals(RAW), { olds: 1, areas: 1, services: 2, docs: 1, articles: 2, papers: 3 })
  assert.deepEqual(graphTotals(null), { olds: 0, areas: 0, services: 0, docs: 0, articles: 0, papers: 0 })
})
