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
import { GIAY_KEY, PHIEU_KEY, addPaper, clear, confirmed, fieldIds, nextSource, rememberSheet, rememberedSheet, valuesFor } from './paperSession.js'

const memory = () => {
  const data = new Map()
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k), data }
}
const cccd = { docType: 'can-cuoc', source: 'anh-1', fields: [{ id: 'holderName', value: 'Trần Thị Bình' }, { id: 'id_number', value: '079192000123' }] }

test('confirmed never includes field values', () => {
  const s = memory()
  addPaper(cccd, s)
  assert.deepEqual(confirmed(s), [{ docType: 'can-cuoc', source: 'anh-1' }])
  assert.doesNotMatch(JSON.stringify(confirmed(s)), /Bình|079192000123|holderName/)
})

test('valuesFor maps docType fields to x:fields ids', () => {
  const s = memory()
  addPaper(cccd, s)
  const values = valuesFor(['holderName', 'purpose'], s)
  assert.equal(values.holderName, 'Trần Thị Bình')
  assert.equal(values['can-cuoc.holderName'], 'Trần Thị Bình')
  assert.equal('purpose' in values, false)
})

test('valuesFor takes the first paper that has the id', () => {
  const s = memory()
  addPaper(cccd, s)
  addPaper({ docType: 'giay-khai-sinh', source: 'anh-2', fields: [{ id: 'holderName', value: 'Người khác' }] }, s)
  assert.equal(valuesFor(['holderName'], s).holderName, 'Trần Thị Bình')
})

test('a second paper of the same type replaces the first and blank values are dropped', () => {
  const s = memory()
  addPaper(cccd, s)
  addPaper({ docType: 'can-cuoc', source: 'anh-2', fields: [{ id: 'holderName', value: '  ' }, { id: 'id_number', value: '1' }] }, s)
  assert.deepEqual(confirmed(s), [{ docType: 'can-cuoc', source: 'anh-2' }])
  assert.deepEqual(fieldIds(s), ['id_number'])
})

test('nextSource counts the photos, not the downloaded form', () => {
  const s = memory()
  assert.equal(nextSource(s), 'anh-1')
  addPaper(cccd, s)
  addPaper({ docType: 'to-khai', source: 'tai-xuong' }, s)
  assert.equal(nextSource(s), 'anh-2')
})

test('clear empties the session', () => {
  const s = memory()
  addPaper(cccd, s)
  clear(s)
  assert.equal(s.data.has(GIAY_KEY), false)
  assert.deepEqual(confirmed(s), [])
  assert.deepEqual(valuesFor(['holderName'], s), {})
})

test('a sheet is reused only for the same procedure and the same papers', () => {
  const s = memory()
  addPaper(cccd, s)
  rememberSheet({ serviceCode: '1.004873', code: 'PCB-AAAA-BB' }, s)
  assert.equal(rememberedSheet('1.004873', s), 'PCB-AAAA-BB')
  assert.equal(rememberedSheet('1.001193', s), null)
  addPaper({ docType: 'to-khai', source: 'tai-xuong' }, s)
  assert.equal(rememberedSheet('1.004873', s), null)
  assert.doesNotMatch(s.getItem(PHIEU_KEY), /Bình|holderName/)
})

test('clear also forgets the remembered sheet', () => {
  const s = memory()
  rememberSheet({ serviceCode: '1.004873', code: 'PCB-AAAA-BB' }, s)
  clear(s)
  assert.equal(rememberedSheet('1.004873', s), null)
})

test('a broken or missing storage reads as empty and never throws', () => {
  const broken = { getItem: () => '{not json', setItem: () => { throw new Error('full') }, removeItem: () => { throw new Error('blocked') } }
  assert.deepEqual(confirmed(broken), [])
  assert.doesNotThrow(() => addPaper(cccd, broken))
  assert.doesNotThrow(() => clear(broken))
  assert.deepEqual(confirmed(undefined), [])
})
