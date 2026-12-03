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
import { graphDetail, graphSummary } from './graphDetail.js'
import { ONE, MANY, SPLIT } from './graphFixtures.js'

test('the summary counts each old ward, new ward, service, document and article once', () => {
  assert.deepEqual(graphSummary(SPLIT), { olds: 3, areas: 2, services: 2, docs: 2, articles: 4 })
  assert.deepEqual(graphSummary({ merges: [], services: [] }), { olds: 0, areas: 0, services: 0, docs: 0, articles: 0 })
})

test('an old ward split in two names both new wards', () => {
  const d = graphDetail(SPLIT, 'o1')
  assert.equal(d.kind, 'old')
  assert.equal(d.split, 2)
  assert.deepEqual(d.areas, [{ key: 'a1', name: 'Xã Dầu Tiếng' }, { key: 'a2', name: 'Xã Long Hòa' }])
  assert.equal(d.href, '/id/legacy-area/o1')
})

test('a new ward lists its old wards and every service', () => {
  const d = graphDetail(MANY, 'a2')
  assert.equal(d.kind, 'area')
  assert.equal(d.code, 'a2')
  assert.deepEqual(d.olds.map((r) => r.key), ['o4', 'o5'])
  assert.deepEqual(d.services.map((r) => r.key), ['s1', 's2'])
})

test('a service lists where it applies and its documents with their articles', () => {
  const d = graphDetail(ONE, 's2')
  assert.equal(d.kind, 'service')
  assert.equal(d.code, '1.000894')
  assert.deepEqual(d.areas, [{ key: 'a1', name: 'Phường Thủ Dầu Một' }])
  assert.equal(d.oldCount, 3)
  assert.deepEqual(d.docs.map((x) => [x.key, x.articles.map((a) => a.name)]), [['luat', ['Điều 2', 'Điều 3']], ['nd', ['Điều 9']]])
  assert.equal(d.articleCount, 3)
})

test('a document lists the services that cite it and each article once', () => {
  const d = graphDetail(ONE, 'luat')
  assert.equal(d.kind, 'doc')
  assert.deepEqual(d.services.map((r) => r.key), ['s1', 's2'])
  assert.deepEqual(d.articles.map((a) => a.name), ['Điều 1', 'Điều 2', 'Điều 3'])
})

test('a group, an unknown key or no key has no detail', () => {
  assert.equal(graphDetail(MANY, 'group:a1'), null)
  assert.equal(graphDetail(MANY, 'zzz'), null)
  assert.equal(graphDetail(MANY, null), null)
})

test('a service without documents has an empty list', () => {
  const view = { ...ONE, services: [...ONE.services, { id: 's3', name: 'X', code: '9.9', href: '/id/service/s3', documents: [] }] }
  const d = graphDetail(view, 's3')
  assert.deepEqual(d.docs, [])
  assert.equal(d.articleCount, 0)
})
