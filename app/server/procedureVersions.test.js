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
import { versionAt } from './procedureVersions.js'

const CODE = '2.000815'
const row = (publisher, version, effectiveFrom, service, over) => ({
  code: CODE, publisher_id: publisher, version, layer: publisher === 'quoc-gia' ? 'quoc-gia' : 'tinh', effective_from: effectiveFrom, service, ...over,
})
const V1 = { name: 'v1' }
const V2 = { name: 'v2' }
const ROWS = [
  row('hcm', '1.0.0', '2026-11-01', V1),
  row('hcm', '2.0.0', '2027-03-01', V2),
  row('hcm', '3.0.0', '2027-02-01', null),
  row('hcm', '9.0.0', '2026-01-01', { name: 'another code' }, { code: '1.001193' }),
]

test('the version in force is the one with the latest start on or before the day', () => {
  assert.deepEqual(versionAt(ROWS, CODE, '2026-12-01'), { ref: `${CODE}/hcm@1.0.0`, layer: 'tinh', effectiveFrom: '2026-11-01', service: V1 })
  assert.equal(versionAt(ROWS, CODE, '2027-02-28').ref, `${CODE}/hcm@1.0.0`, 'a row with no service is skipped, even when it is the latest')
  assert.equal(versionAt(ROWS, CODE, '2027-03-01').ref, `${CODE}/hcm@2.0.0`, 'a version starts on its first day')
  assert.equal(versionAt(ROWS, CODE, '2030-01-01').ref, `${CODE}/hcm@2.0.0`)
})

test('no row of the code on or before the day is null', () => {
  assert.equal(versionAt(ROWS, CODE, '2026-10-31'), null)
  assert.equal(versionAt([], CODE, '2027-03-01'), null)
  assert.equal(versionAt([row('hcm', '1.0.0', '2026-01-01', null)], CODE, '2027-03-01'), null)
  assert.equal(versionAt(ROWS, '9.999999', '2027-03-01'), null)
})

test('on the same start day the running package wins, then a province package before a national one', () => {
  const rows = [row('quoc-gia', '2.0.0', '2027-03-01', { name: 'nat' }), row('dong-nai', '1.1.0', '2027-03-01', { name: 'dn' }), row('hcm', '1.2.0', '2027-03-01', { name: 'hcm' })]
  assert.equal(versionAt(rows, CODE, '2027-03-01', { running: `${CODE}/quoc-gia@2.0.0` }).ref, `${CODE}/quoc-gia@2.0.0`)
  assert.equal(versionAt(rows, CODE, '2027-03-01', { running: `${CODE}/dong-nai@1.1.0` }).ref, `${CODE}/dong-nai@1.1.0`)
  assert.equal(versionAt(rows.slice(0, 1).concat(rows.slice(1).reverse()), CODE, '2027-03-01').layer, 'tinh')
  assert.equal(versionAt([rows[0], rows[1]], CODE, '2027-03-01').ref, `${CODE}/dong-nai@1.1.0`)
  assert.equal(versionAt([rows[1], rows[0]], CODE, '2027-03-01', { running: `${CODE}/hcm@0.1.0` }).ref, `${CODE}/dong-nai@1.1.0`, 'a running ref not among the rows changes nothing')
})

test('two province packages on one day and neither running: the higher version, whatever the row order', () => {
  const rows = [row('hcm', '1.10.0', '2027-03-01', { name: 'a' }), row('hcm', '1.9.0', '2027-03-01', { name: 'b' })]
  assert.equal(versionAt(rows, CODE, '2027-03-01').ref, `${CODE}/hcm@1.10.0`)
  assert.equal(versionAt(rows.toReversed(), CODE, '2027-03-01').ref, `${CODE}/hcm@1.10.0`)
})

test('a day that is not YYYY-MM-DD is refused rather than read as no version', () => {
  for (const asOf of [undefined, null, '', '2027-3-1', 20270301, new Date('2027-03-01')]) {
    assert.throws(() => versionAt(ROWS, CODE, asOf), TypeError, String(asOf))
  }
})
