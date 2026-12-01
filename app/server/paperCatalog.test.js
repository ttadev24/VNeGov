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
import { readFileSync } from 'node:fs'
import { GENERIC, paperCatalog } from './paperCatalog.js'

const read = (path) => JSON.parse(readFileSync(new URL(`../data/${path}`, import.meta.url), 'utf8'))
const docTypes = read('doc-types.json')
const service = read('services/1.004873.jsonld')

test('paperCatalog adds the 1.004873 form with its required fields', () => {
  const catalog = paperCatalog(docTypes, [service, read('services/1.000894.jsonld')], ['1.004873'])
  assert.deepEqual(catalog.slice(0, docTypes.length), docTypes, 'the base catalog stays first and unchanged')
  assert.equal(catalog.length, docTypes.length + 2, 'only a procedure with a form layout gets a form entry, then the generic type')
  const form = catalog.at(-2)
  assert.deepEqual({ code: form.code, name: form.name, form: form.form }, { code: 'to-khai-1.004873', name: 'Tờ khai cấp Giấy xác nhận tình trạng hôn nhân', form: '1.004873' }, 'the procedure name reads on in lower case')
  const holderName = form.fields.find((f) => f.id === 'holderName')
  assert.deepEqual(holderName, { id: 'holderName', label: 'Họ, chữ đệm và tên', type: 'text', required: true })
  assert.equal(form.fields.find((f) => f.id === 'purpose_detail').required, false)
})

test('paperCatalog ends with the generic type for any other paper, which doc-types.json, and so the rule designer, never lists', () => {
  const catalog = paperCatalog(docTypes, [], [])
  assert.deepEqual(catalog.at(-1), GENERIC)
  assert.deepEqual({ code: GENERIC.code, name: GENERIC.name, fields: GENERIC.fields }, { code: 'giay-to-khac', name: 'Giấy tờ khác', fields: [] })
  assert.equal(docTypes.some((t) => t.code === GENERIC.code), false)
})
