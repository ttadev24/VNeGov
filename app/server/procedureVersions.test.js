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
import { boundedMap, versionAt } from './procedureVersions.js'

const CODE = '2.000815'
const ref = (publisher, version) => `${CODE}/${publisher}@${version}`
const row = (publisher, version, effectiveFrom, service = { name: `${publisher}@${version}` }, over) => ({
  code: CODE, publisher_id: publisher, version, layer: publisher === 'quoc-gia' ? 'quoc-gia' : 'tinh', effective_from: effectiveFrom, service, ...over,
})
const V1 = { name: 'v1' }
const V2 = { name: 'v2' }
const ROWS = [
  row('hcm', '1.0.0', '2026-11-01', V1),
  row('hcm', '2.0.0', '2027-03-01', V2),
  row('hcm', '1.5.0', '2027-02-01', null),
  row('hcm', '9.0.0', '2026-01-01', { name: 'another code' }, { code: '1.001193' }),
]
const RUNS_V2 = { running: ref('hcm', '2.0.0') }

test('the version in force is the one with the latest start on or before the day', () => {
  assert.deepEqual(versionAt(ROWS, CODE, '2026-12-01', RUNS_V2), { ref: ref('hcm', '1.0.0'), layer: 'tinh', effectiveFrom: '2026-11-01', service: V1 })
  assert.equal(versionAt(ROWS, CODE, '2027-02-28', RUNS_V2).ref, ref('hcm', '1.0.0'), 'a row with no service is skipped, even when it is the latest')
  assert.equal(versionAt(ROWS, CODE, '2027-03-01', RUNS_V2).ref, ref('hcm', '2.0.0'), 'a version starts on its first day')
  assert.equal(versionAt(ROWS, CODE, '2030-01-01', RUNS_V2).ref, ref('hcm', '2.0.0'))
})

test('no row of the code on or before the day is null', () => {
  assert.equal(versionAt(ROWS, CODE, '2026-10-31', RUNS_V2), null)
  assert.equal(versionAt([], CODE, '2027-03-01'), null)
  assert.equal(versionAt([row('hcm', '1.0.0', '2026-01-01', null)], CODE, '2027-03-01', { running: ref('hcm', '1.0.0') }), null)
  assert.equal(versionAt(ROWS, '9.999999', '2027-03-01', RUNS_V2), null)
})

test('after a rollback, a newer province package that no longer runs never answers', () => {
  const rows = [row('hcm', '1.0.0', '2026-01-01'), row('hcm', '1.1.0', '2026-06-01')]
  assert.equal(versionAt(rows, CODE, '2026-07-01', { running: ref('hcm', '1.0.0') }).ref, ref('hcm', '1.0.0'))
})

test('a package of another publisher that came after the running one never answers; one that ran before it does', () => {
  const rows = [row('dong-nai', '1.0.0', '2025-06-01'), row('hcm', '1.0.0', '2026-01-01'), row('dong-nai', '1.1.0', '2026-06-01')]
  const running = { running: ref('hcm', '1.0.0') }
  assert.equal(versionAt(rows, CODE, '2026-07-01', running).ref, ref('hcm', '1.0.0'))
  assert.equal(versionAt(rows, CODE, '2025-12-31', running).ref, ref('dong-nai', '1.0.0'), 'it ran before the running one')
  assert.equal(versionAt(rows, CODE, '2026-07-01'), null, 'with nothing running no province package answers')
})

test('a scheduled package answers from its day, before it runs', () => {
  const rows = [row('hcm', '1.0.0', '2026-01-01'), row('hcm', '1.1.0', '2027-03-01')]
  const opts = { running: ref('hcm', '1.0.0'), scheduled: ref('hcm', '1.1.0') }
  assert.equal(versionAt(rows, CODE, '2027-02-28', opts).ref, ref('hcm', '1.0.0'))
  assert.equal(versionAt(rows, CODE, '2027-03-01', opts).ref, ref('hcm', '1.1.0'))
})

test('after an upgrade from a day later than the national start, the days in between keep the province package that ran', () => {
  // National 2.0.0 starts on 2027-03-01; the province upgraded onto it from 2027-04-01 with its own 1.1.0.
  const rows = [row('quoc-gia', '1.0.0', '2026-01-01'), row('hcm', '1.0.0', '2026-01-01'), row('quoc-gia', '2.0.0', '2027-03-01'), row('hcm', '1.1.0', '2027-04-01')]
  const opts = { running: ref('hcm', '1.1.0'), nationalRef: ref('quoc-gia', '2.0.0') }
  assert.equal(versionAt(rows, CODE, '2026-01-01', opts).ref, ref('hcm', '1.0.0'))
  assert.equal(versionAt(rows, CODE, '2027-03-01', opts).ref, ref('hcm', '1.0.0'), 'the national layer it runs on is covered by the province package')
  assert.equal(versionAt(rows, CODE, '2027-03-31', opts).ref, ref('hcm', '1.0.0'))
  assert.equal(versionAt(rows, CODE, '2027-04-01', opts).ref, ref('hcm', '1.1.0'))
})

test('a national package newer than the national layer that runs answers from its day; one without an installation always does', () => {
  const rows = [row('quoc-gia', '1.0.0', '2026-01-01'), row('hcm', '1.0.0', '2026-01-01'), row('quoc-gia', '2.0.0', '2027-03-01')]
  const opts = { running: ref('hcm', '1.0.0'), nationalRef: ref('quoc-gia', '1.0.0') }
  assert.equal(versionAt(rows, CODE, '2027-02-28', opts).ref, ref('hcm', '1.0.0'))
  assert.equal(versionAt(rows, CODE, '2027-03-01', opts).ref, ref('quoc-gia', '2.0.0'))
  const nationalOnly = [row('quoc-gia', '1.0.0', '2026-01-01'), row('quoc-gia', '2.0.0', '2027-03-01')]
  assert.equal(versionAt(nationalOnly, CODE, '2026-06-01').ref, ref('quoc-gia', '1.0.0'))
  assert.equal(versionAt(nationalOnly, CODE, '2027-03-01').ref, ref('quoc-gia', '2.0.0'))
  assert.equal(versionAt(rows, CODE, '2026-06-01', { running: ref('hcm', '1.0.0') }).ref, ref('hcm', '1.0.0'), 'a province package with no national layer keeps national rows as candidates')
})

test('on the same start day the running package wins, then a province package before a national one', () => {
  const running = row('dong-nai', '1.1.0', '2027-03-01')
  const history = row('hcm', '1.2.0', '2027-03-01')
  assert.equal(versionAt([history, running], CODE, '2027-03-01', { running: ref('dong-nai', '1.1.0') }).ref, ref('dong-nai', '1.1.0'))
  // An upgrade scheduled onto national 2.0.0 from its first day: the province package wins that day.
  const rows = [row('quoc-gia', '2.0.0', '2027-03-01'), row('hcm', '1.0.0', '2026-01-01'), row('hcm', '1.1.0', '2027-03-01')]
  const opts = { running: ref('hcm', '1.0.0'), scheduled: ref('hcm', '1.1.0'), nationalRef: ref('quoc-gia', '1.0.0') }
  assert.equal(versionAt(rows, CODE, '2027-03-01', opts).ref, ref('hcm', '1.1.0'))
  assert.equal(versionAt(rows.toReversed(), CODE, '2027-03-01', opts).ref, ref('hcm', '1.1.0'))
})

test('two province packages on one day and neither running: the higher version, whatever the row order', () => {
  const rows = [row('hcm', '1.10.0', '2027-03-01'), row('hcm', '1.9.0', '2027-03-01'), row('hcm', '2.0.0', '2027-06-01')]
  const opts = { running: ref('hcm', '2.0.0') }
  assert.equal(versionAt(rows, CODE, '2027-03-01', opts).ref, ref('hcm', '1.10.0'))
  assert.equal(versionAt(rows.toReversed(), CODE, '2027-03-01', opts).ref, ref('hcm', '1.10.0'))
})

test('a day that is not YYYY-MM-DD is refused rather than read as no version', () => {
  for (const asOf of [undefined, null, '', '2027-3-1', 20270301, new Date('2027-03-01')]) {
    assert.throws(() => versionAt(ROWS, CODE, asOf), TypeError, String(asOf))
  }
})

test('boundedMap forgets its oldest entry past the limit, and a key set again counts as new', () => {
  const m = boundedMap(2)
  m.set('a', 1)
  m.set('b', 2)
  m.set('a', 3)
  m.set('c', 4)
  assert.deepEqual([m.get('a'), m.get('b'), m.get('c'), m.size], [3, undefined, 4, 2])
})
