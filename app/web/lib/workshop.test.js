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
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FLOWABLE_TYPE, blank, deadlineText, feeText, fieldsAsForm } from './workshop.js'

test('blank is a fresh draft each call', () => {
  const a = blank()
  assert.equal(a['@type'], 'GovernmentService')
  assert.deepEqual(a['x:fields'], [])
  a['x:fields'].push({})
  assert.deepEqual(blank()['x:fields'], [])
})

test('each field type maps to its form type', () => {
  const { form } = fieldsAsForm([
    { id: 'ten', label: 'Họ tên', type: 'text', required: true },
    { id: 'tuoi', label: 'Tuổi', type: 'number', required: false },
    { id: 'ngay', label: 'Ngày', type: 'date', required: true },
    { id: 'loai', label: 'Loại', type: 'choice', required: true, options: ['a', 'b'] },
    { id: 'giay', label: 'Giấy', type: 'file', required: false },
  ])
  assert.deepEqual(form.map((f) => f.type), ['string', 'long', 'date', 'enum', 'string'])
  assert.deepEqual(form.map((f) => f.required), [true, false, true, true, false])
  assert.ok(form.every((f) => f.writable === true))
  assert.deepEqual(form[0], { id: 'ten', name: 'Họ tên', type: 'string', required: true, writable: true })
  assert.deepEqual(form[3].enumValues, [{ id: 'a', name: 'a' }, { id: 'b', name: 'b' }])
  assert.equal('enumValues' in form[0], false)
})

test('the type table matches the server', () => {
  assert.deepEqual(FLOWABLE_TYPE, { text: 'string', number: 'long', date: 'date', choice: 'enum', file: 'string' })
})

test('only file fields are listed as file fields', () => {
  const { fileFields } = fieldsAsForm([
    { id: 'a', label: 'A', type: 'text' },
    { id: 'b', label: 'B', type: 'file' },
    { id: 'c', label: 'C', type: 'file' },
  ])
  assert.deepEqual(fileFields, ['b', 'c'])
})

test('empty ids become truong-N by position', () => {
  const { form } = fieldsAsForm([{ id: '', label: 'A', type: 'text' }, { label: 'B', type: 'text' }, { id: 'x', label: 'X', type: 'text' }])
  assert.deepEqual(form.map((f) => f.id), ['truong-1', 'truong-2', 'x'])
})

test('a missing label shows a placeholder, an unknown type is a string', () => {
  const { form } = fieldsAsForm([{ id: 'a', label: '', type: 'mystery' }, { id: 'b', type: 'text' }])
  assert.equal(form[0].name, '(chưa có nhãn)')
  assert.equal(form[0].type, 'string')
  assert.equal(form[1].name, '(chưa có nhãn)')
})

test('a choice without options has an empty value list', () => {
  const { form } = fieldsAsForm([{ id: 'a', label: 'A', type: 'choice' }])
  assert.deepEqual(form[0].enumValues, [])
})

test('input that is not an array gives an empty form', () => {
  for (const bad of [null, undefined, 'x', {}, 3]) assert.deepEqual(fieldsAsForm(bad), { form: [], fileFields: [] })
})

test('feeText', () => {
  assert.equal(feeText(0), 'Miễn phí')
  assert.equal(feeText(8000), `8.000 đồng`)
  assert.equal(feeText(1500000), '1.500.000 đồng')
  for (const bad of [-1, NaN, null, undefined, '8000']) assert.equal(feeText(bad), 'Chưa rõ lệ phí')
})

test('deadlineText', () => {
  assert.equal(deadlineText('P3D'), 'Giải quyết trong 3 ngày làm việc')
  assert.equal(deadlineText('PT4H'), 'Giải quyết trong 4 giờ làm việc')
  assert.equal(deadlineText('P1W'), 'Thời hạn: P1W')
  assert.equal(deadlineText('P0D'), 'Thời hạn: P0D')
  assert.equal(deadlineText(''), 'Chưa có thời hạn')
  assert.equal(deadlineText(null), 'Chưa có thời hạn')
  assert.equal(deadlineText(undefined), 'Chưa có thời hạn')
})
