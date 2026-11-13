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
import { proceduresFor, searchProcedures } from './paperProcedures.js'

const MARRIAGE = { code: '1.000894', name: 'Đăng ký kết hôn', documentsRequired: [{ key: 'to-khai', docType: 'to-khai' }, { key: 'can-cuoc', docType: 'can-cuoc' }] }
const STATUS = { code: '1.004873', name: 'Cấp Giấy xác nhận tình trạng hôn nhân', documentsRequired: [{ key: 'can-cuoc', docType: 'can-cuoc' }, { key: 'cu-tru', docType: 'xac-nhan-cu-tru' }] }
const COPY = { code: '2.000815', name: 'Chứng thực bản sao từ bản chính', documentsRequired: [{ key: 'ban-chinh', docType: null }] }
const ALL = [MARRIAGE, STATUS, COPY]

test('proceduresFor: the procedures that ask for the paper, in their order', () => {
  assert.deepEqual(proceduresFor(ALL, 'can-cuoc'), { matched: true, list: [MARRIAGE, STATUS] })
  assert.deepEqual(proceduresFor(ALL, 'xac-nhan-cu-tru'), { matched: true, list: [STATUS] })
})

test('proceduresFor: every procedure, unmatched, when none asks for the paper or the type is unknown', () => {
  assert.deepEqual(proceduresFor(ALL, 'quyet-dinh-ly-hon'), { matched: false, list: ALL })
  assert.deepEqual(proceduresFor(ALL, null), { matched: false, list: ALL })
  assert.deepEqual(proceduresFor(ALL, undefined), { matched: false, list: ALL })
})

test('proceduresFor: a missing list or a procedure without papers does not throw', () => {
  assert.deepEqual(proceduresFor(undefined, 'can-cuoc'), { matched: false, list: [] })
  assert.deepEqual(proceduresFor([{ code: '9.000001', name: 'Thử' }], 'can-cuoc'), { matched: false, list: [{ code: '9.000001', name: 'Thử' }] })
})

test('searchProcedures: every word must be in the name or the code, with or without diacritics', () => {
  assert.deepEqual(searchProcedures(ALL, 'kết hôn'), [MARRIAGE])
  assert.deepEqual(searchProcedures(ALL, 'ket hon'), [MARRIAGE])
  assert.deepEqual(searchProcedures(ALL, 'hon'), [MARRIAGE, STATUS])
  assert.deepEqual(searchProcedures(ALL, 'Đăng KÝ'), [MARRIAGE])
  assert.deepEqual(searchProcedures(ALL, 'dang ky'), [MARRIAGE])
  assert.deepEqual(searchProcedures(ALL, '2.000815'), [COPY])
  assert.deepEqual(searchProcedures(ALL, 'chứng thực ly hôn'), [])
})

test('searchProcedures: an empty or blank query keeps the whole list', () => {
  assert.deepEqual(searchProcedures(ALL, ''), ALL)
  assert.deepEqual(searchProcedures(ALL, '   '), ALL)
})
