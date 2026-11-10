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
import { fold, searchItems } from './search.js'

const services = [{ code: '1.001193', name: 'Đăng ký khai sinh' }, { code: '1.000894', name: 'Đăng ký kết hôn' }, { code: '2.000635', name: 'Cấp bản sao Trích lục hộ tịch, bản sao Giấy khai sinh' }]
const pages = [{ path: '/kho', label: 'Kho thủ tục' }]

test('fold drops accents and turns đ into d', () => {
  assert.equal(fold('Đăng ký Hộ tịch'), 'dang ky ho tich')
})

test('search ignores accents and đ', () => {
  assert.deepEqual(searchItems('dang ky ket hon', { services, pages }).map((r) => r.code), ['1.000894'])
  assert.deepEqual(searchItems('trich luc', { services, pages }).map((r) => r.href), ['/id/service/2.000635'])
})

test('a code prefix comes first, then names, then pages', () => {
  assert.equal(searchItems('2.000', { services, pages })[0].code, '2.000635')
  assert.deepEqual(searchItems('khai sinh', { services, pages }).map((r) => r.code), ['1.001193', '2.000635'])
  assert.deepEqual(searchItems('kho', { services, pages }).map((r) => [r.kind, r.href]), [['page', '/kho']])
})

test('an empty query finds nothing and results stop at 8', () => {
  assert.deepEqual(searchItems('  ', { services, pages }), [])
  const many = Array.from({ length: 20 }, (_, i) => ({ code: `9.${i}`, name: 'Thủ tục thử' }))
  assert.equal(searchItems('thu tuc', { services: many, pages: [] }).length, 8)
})
