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
import { isNote, notesOf, papersOf } from './paperProcedures.js'

const MARRIAGE = { code: '1.000894', name: 'Đăng ký kết hôn', documentsRequired: [{ key: 'to-khai', docType: 'to-khai' }, { key: 'can-cuoc', docType: 'can-cuoc' }] }
const NOTE = { key: 'khong-uy-quyen', name: 'Không được ủy quyền', docType: null, required: false, 'x:kind': 'note' }
const UNTYPED = { key: 'ban-chinh', name: 'Bản chính', docType: null, required: true }

test('isNote: only the explicit marker makes a note; a paper without a type stays a paper', () => {
  assert.equal(isNote(NOTE), true)
  assert.equal(isNote(UNTYPED), false)
  assert.equal(isNote(undefined), false)
})

test('papersOf and notesOf split documentsRequired, keeping the order', () => {
  const docs = [MARRIAGE.documentsRequired[0], NOTE, UNTYPED]
  assert.deepEqual(papersOf(docs), [MARRIAGE.documentsRequired[0], UNTYPED])
  assert.deepEqual(notesOf(docs), [NOTE])
  assert.deepEqual(papersOf(undefined), [])
  assert.deepEqual(notesOf(undefined), [])
})
