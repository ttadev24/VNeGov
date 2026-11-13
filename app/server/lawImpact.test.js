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
import { lawImpact } from './lawImpact.js'

const FROM = 'luat-ho-tich-2014'
const TO = 'luat-ho-tich-2026'
const cite = (n) => `${FROM}/dieu-${n}`
const crosswalk = {
  from: FROM,
  to: TO,
  rows: [
    { id: 'ht-5-1', from: { article: 5 } },
    { id: 'ht-5-2', from: { article: 5 } },
    { id: 'ht-11-1', from: { article: 11 } },
    { id: 'ht-16-1', from: { article: 16 } },
  ],
}
const services = [
  { code: '1.001193', name: 'Đăng ký khai sinh', status: 'xuat-ban', draft: null, jsonld: { legislation: [cite(16), cite(5), `${TO}/dieu-3`] } },
  { code: '2.000815', name: 'Chứng thực bản sao', status: 'xuat-ban', draft: null, jsonld: { legislation: ['nd-23-2015/dieu-5'] } },
]
const packages = [
  { code: '2.000635', name: 'Trích lục hộ tịch', layer: 'quoc-gia', version: '1.0.0', legislation: [{ id: cite(11), trich: 'x' }, cite(5)] },
  { code: '1.001193', name: 'Đăng ký khai sinh', layer: 'tinh', version: '1.0.0', legislation: [cite(5)] },
]
const catalogs = [
  { code: '1.000894', name: 'Đăng ký kết hôn', layer: 'tinh', version: '1.0.0', legislation: [cite(18)] },
  { code: '2.000635', name: 'Trích lục hộ tịch', layer: 'quoc-gia', version: '1.0.0', legislation: [cite(5)] },
]
const base = { fromLaw: FROM, toLaw: TO, crosswalk, services, packages, catalogs, updates: {} }

test('lists each affected code once, wherever it lives, with the crosswalk rows of each cited article', () => {
  const out = lawImpact(base)
  assert.equal(out.from, FROM)
  assert.equal(out.to, TO)
  assert.equal(out.count, 3)
  assert.deepEqual(out.procedures.map((p) => p.code), ['1.000894', '1.001193', '2.000635'])
  const khaiSinh = out.procedures.find((p) => p.code === '1.001193')
  assert.deepEqual(khaiSinh.where, ['dang-chay', 'goi-da-giu'])
  assert.deepEqual(khaiSinh.cites, [
    { id: cite(5), article: 5, rows: ['ht-5-1', 'ht-5-2'] },
    { id: cite(16), article: 16, rows: ['ht-16-1'] },
  ])
  const trichLuc = out.procedures.find((p) => p.code === '2.000635')
  assert.deepEqual(trichLuc.where, ['goi-da-giu', 'danh-muc'])
  assert.deepEqual(trichLuc.cites.map((c) => c.article), [5, 11])
  const kethon = out.procedures.find((p) => p.code === '1.000894')
  assert.deepEqual(kethon.where, ['danh-muc'])
  assert.deepEqual(kethon.cites, [{ id: cite(18), article: 18, rows: [] }])
})

test('a procedure that does not cite the old law is not listed', () => {
  assert.ok(!lawImpact(base).procedures.some((p) => p.code === '2.000815'))
})

test('national is true only for a code that has a national package, held or in a source catalog', () => {
  const by = Object.fromEntries(lawImpact(base).procedures.map((p) => [p.code, p.national]))
  assert.deepEqual(by, { '1.000894': false, '1.001193': false, '2.000635': true })
  const fromCatalog = lawImpact({ ...base, packages: [], catalogs: [{ code: '1.001193', name: 'Khai sinh', layer: 'quoc-gia', legislation: [cite(5)] }] })
  assert.equal(fromCatalog.procedures.find((p) => p.code === '1.001193').national, true)
})

test('a national package that does not cite the old law still makes the code national', () => {
  const out = lawImpact({ ...base, packages: [...packages, { code: '1.001193', name: 'Khai sinh', layer: 'quoc-gia', legislation: [`${TO}/dieu-3`] }] })
  assert.equal(out.procedures.find((p) => p.code === '1.001193').national, true)
})

test('a draft counts as ban-nhap and a running service is dang-chay', () => {
  const rows = [{ code: '1.001193', name: 'Khai sinh', status: 'xuat-ban', jsonld: { legislation: [`${TO}/dieu-3`] }, draft: { legislation: [cite(5)] } }]
  const out = lawImpact({ ...base, services: rows, packages: [], catalogs: [] })
  assert.deepEqual(out.procedures.map((p) => [p.code, p.where]), [['1.001193', ['ban-nhap']]])
})

test('status follows the latest update per code and defaults to chua-soan', () => {
  const updates = { '1.001193': { status: 'nhap' }, '2.000635': { status: 'da-duyet' }, '1.000894': { status: 'da-phat-hanh' } }
  const by = Object.fromEntries(lawImpact({ ...base, updates }).procedures.map((p) => [p.code, p.status]))
  assert.deepEqual(by, { '1.000894': 'da-phat-hanh', '1.001193': 'ban-nhap', '2.000635': 'da-duyet' })
  const none = lawImpact(base).procedures.map((p) => p.status)
  assert.deepEqual(none, ['chua-soan', 'chua-soan', 'chua-soan'])
  const odd = lawImpact({ ...base, updates: { '1.001193': { status: 'lạ' }, '2.000635': null } }).procedures.map((p) => p.status)
  assert.deepEqual(odd, ['chua-soan', 'chua-soan', 'chua-soan'])
  // A status named like an Object.prototype key is still an unknown status.
  const proto = lawImpact({ ...base, updates: { '1.001193': { status: 'constructor' }, '2.000635': { status: 'toString' } } }).procedures.map((p) => p.status)
  assert.deepEqual(proto, ['chua-soan', 'chua-soan', 'chua-soan'])
})

test('an unknown fromLaw gives an empty table, not an error', () => {
  assert.deepEqual(lawImpact({ ...base, fromLaw: 'khong-co' }), { from: 'khong-co', to: TO, count: 0, procedures: [] })
})

test('a crosswalk of another pair of laws gives no rows', () => {
  const out = lawImpact({ ...base, crosswalk: { from: 'x', to: 'y', rows: crosswalk.rows } })
  assert.deepEqual(out.procedures.flatMap((p) => p.cites.flatMap((c) => c.rows)), [])
})

test('entries of other shapes and cites of other laws or articles are ignored without throwing', () => {
  const odd = [
    null, 'text', 7, { code: '9.000001', legislation: 'not a list' }, { code: '9.000002' }, { legislation: [cite(5)] },
    { code: '9.000003', name: 'Lạ', legislation: [null, 7, {}, { id: 5 }, `${FROM}/dieu-x`, `${FROM}/phu-luc`, `${FROM}/dieu-5/khoan-1`, `${FROM}x/dieu-5`, `http://x/${FROM}/dieu-5`] },
    { code: '9.000004', name: 'Đúng', legislation: [{ id: cite(7), trich: 'a' }, { id: cite(7) }, cite(7)] },
  ]
  const out = lawImpact({ ...base, services: [], catalogs: [], packages: odd })
  assert.deepEqual(out.procedures.map((p) => p.code), ['9.000004'])
  assert.deepEqual(out.procedures[0].cites, [{ id: cite(7), article: 7, rows: [] }])
})

test('the same input in another order gives the same answer', () => {
  const again = lawImpact({ ...base, services: services.toReversed(), packages: packages.toReversed(), catalogs: catalogs.toReversed() })
  assert.deepEqual(again, lawImpact(base))
})

test('a source that is not a list is an error, not an empty table', () => {
  assert.throws(() => lawImpact({ ...base, packages: null }), TypeError)
  assert.throws(() => lawImpact({ ...base, services: {} }), TypeError)
})
