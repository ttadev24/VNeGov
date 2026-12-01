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
import { addCitation, articleCitation, removeCitation, serviceCitation } from './draftCitations.js'

const cited = [{ id: 'article:nd-123-2015/dieu-22', label: 'Nghị định 123/2015/NĐ-CP, Điều 22' }]

test('an article picked in the finder is cited by its article id', () => {
  assert.deepEqual(articleCitation('luat-ho-tich-2014/dieu-17', 'Luật Hộ tịch 2014 – Điều 17'), { id: 'article:luat-ho-tich-2014/dieu-17', label: 'Luật Hộ tịch 2014 – Điều 17' })
})

test('a procedure is cited by its service id, named as the server names it', () => {
  assert.deepEqual(serviceCitation({ code: '1.001193', name: 'Đăng ký khai sinh' }), { id: 'service:1.001193', label: 'Thủ tục Đăng ký khai sinh' })
})

test('a new source goes after the ones cited, and a source already cited is not added twice', () => {
  const next = addCitation(cited, serviceCitation({ code: '1.001193', name: 'Đăng ký khai sinh' }))
  assert.deepEqual(next.map((c) => c.id), ['article:nd-123-2015/dieu-22', 'service:1.001193'])
  assert.equal(addCitation(next, { id: 'service:1.001193', label: 'x' }), next, 'unchanged, the same list')
  assert.deepEqual(cited.map((c) => c.id), ['article:nd-123-2015/dieu-22'], 'the list given is not changed')
})

test('removing drops only that source', () => {
  const two = addCitation(cited, { id: 'service:1.001193', label: 'Thủ tục Đăng ký khai sinh' })
  assert.deepEqual(removeCitation(two, 'article:nd-123-2015/dieu-22').map((c) => c.id), ['service:1.001193'])
  assert.deepEqual(removeCitation(two, 'service:9.999999'), two)
})
