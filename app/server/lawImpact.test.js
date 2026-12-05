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
import { readFileSync, readdirSync } from 'node:fs'
import { lawChangeImpact } from './lawImpact.js'

const DATA = new URL('../data/', import.meta.url).pathname
const law = (slug) => JSON.parse(readFileSync(`${DATA}laws/${slug}.json`, 'utf8'))
const OLD = law('luat-ho-tich-2014')
const NEW = law('luat-ho-tich-2026')
const crosswalk = JSON.parse(readFileSync(`${DATA}crosswalk/luat-ho-tich-2014-2026.json`, 'utf8'))
const laws = [OLD, NEW, law('nd-123-2015')].map((l) => ({ slug: l.slug, effectiveFrom: l.effectiveFrom, effectiveTo: l.effectiveTo }))
const cite = (n) => `luat-ho-tich-2014/dieu-${n}`
const TODAY = '2026-11-13'

const services = [
  { identifier: '1.004873', legislation: ['nd-123-2015/dieu-22', cite(5)] },
  { identifier: '1.001193', legislation: [{ id: cite(16) }, cite(5)] },
  { identifier: '2.000815', legislation: ['nd-23-2015/dieu-5'] },
]
const rules = [
  { service: '1.004873', rules: [{ id: 'ly-hon', basis: { article: cite(11) } }, { id: 'vo-chong-chet', basis: { article: 'nd-123-2015/dieu-22' } }] },
  { service: '1.001193', rules: [{ id: 'nguoi-nuoc-ngoai', basis: { article: cite(16) } }] },
]
const items = [
  { id: 'KT-0001', citations: [{ kind: 'law', id: cite(5) }, { kind: 'law', id: cite(11) }] },
  { id: 'KT-0002', citations: [{ kind: 'service', id: '1.004873' }] },
  { id: 'KT-0003', citations: [{ kind: 'law', id: 'nd-123-2015/dieu-22' }] },
]
const base = { laws, crosswalk, services, rules, items, today: TODAY }

test('Luật Hộ tịch 2026 counts 1.004873 rules and items citing luat-ho-tich-2014', () => {
  const out = lawChangeImpact(base)
  assert.equal(out.length, 1)
  const [change] = out
  assert.equal(change.fromLaw, 'luat-ho-tich-2014')
  assert.equal(change.toLaw, 'luat-ho-tich-2026')
  assert.equal(change.effectiveFrom, '2027-03-01')
  assert.equal(change.daysLeft, 108)
  assert.deepEqual(change.services, ['1.001193', '1.004873'])
  assert.deepEqual(change.rules, ['1.001193/nguoi-nuoc-ngoai', '1.004873/ly-hon'])
  assert.deepEqual(change.items, ['KT-0001'])
})

test('rows name each citing record and article, with the crosswalk target when there is one', () => {
  const [change] = lawChangeImpact(base)
  assert.equal(change.rows.length, 7)
  const khaiSinh5 = change.rows.find((r) => r.kind === 'service' && r.code === '1.001193' && r.article === 5)
  assert.ok(khaiSinh5.to.includes(3))
  assert.ok(khaiSinh5.change.includes('giu-nguyen'))
  assert.deepEqual(change.rows.find((r) => r.id === 'KT-0001' && r.article === 11).kind, 'item')
  assert.ok(change.rows.every((r) => Number.isInteger(r.article) && (r.code ?? r.id)))
})

test('without a crosswalk the rows have no target and the pair is still found', () => {
  const [change] = lawChangeImpact({ ...base, crosswalk: null })
  assert.equal(change.daysLeft, 108)
  assert.ok(change.rows.every((r) => r.to.length === 0 && r.change.length === 0))
})

test('no change when no future law', () => {
  assert.deepEqual(lawChangeImpact({ ...base, today: '2027-03-01' }), [])
  assert.deepEqual(lawChangeImpact({ ...base, laws: laws.filter((l) => l.slug !== 'luat-ho-tich-2026') }), [])
})

test('daysLeft is 1 the day before the new law starts', () => {
  assert.equal(lawChangeImpact({ ...base, today: '2027-02-28' })[0].daysLeft, 1)
})

test('a pair with nothing citing the old law still shows, with zero counts', () => {
  const [change] = lawChangeImpact({ ...base, services: [], rules: [], items: [] })
  assert.deepEqual([change.services, change.rules, change.items, change.rows], [[], [], [], []])
})

test('records of other shapes are ignored without throwing', () => {
  const odd = lawChangeImpact({
    ...base,
    services: [null, 'x', { legislation: [cite(5)] }, { identifier: '9.1', legislation: 'no' }, { identifier: '9.2', legislation: [null, 7, `${'luat-ho-tich-2014'}/phu-luc`, `x/luat-ho-tich-2014/dieu-5`] }],
    rules: [null, { service: 'x' }, { service: 'x', rules: [null, { id: 'a' }] }],
    items: [null, { id: 'KT-1' }, { id: 'KT-2', citations: [null, 'x'] }],
  })
  assert.deepEqual([odd[0].services, odd[0].rules, odd[0].items], [[], [], []])
})

test('a source that is not a list, or a bad day, is an error', () => {
  assert.throws(() => lawChangeImpact({ ...base, items: null }), TypeError)
  assert.throws(() => lawChangeImpact({ ...base, rules: {} }), TypeError)
  assert.throws(() => lawChangeImpact({ ...base, today: '13/11/2026' }), TypeError)
})

test('the same input in another order gives the same answer', () => {
  const again = lawChangeImpact({ ...base, services: services.toReversed(), rules: rules.toReversed(), items: items.toReversed() })
  assert.deepEqual(again, lawChangeImpact(base))
})

test('against the real data files on 2026-11-13: 108 days, the Hộ tịch procedures that cite the old law', () => {
  const read = (dir, ext) => readdirSync(`${DATA}${dir}`).filter((f) => f.endsWith(ext)).sort().map((f) => JSON.parse(readFileSync(`${DATA}${dir}/${f}`, 'utf8')))
  const realLaws = read('laws', '.json')
  const [change] = lawChangeImpact({ laws: realLaws, crosswalk, services: read('services', '.jsonld'), rules: read('rules', '.json'), items: [], today: TODAY })
  assert.equal(change.fromLaw, 'luat-ho-tich-2014')
  assert.equal(change.toLaw, 'luat-ho-tich-2026')
  assert.equal(change.daysLeft, 108)
  assert.deepEqual(change.services, ['1.000894', '1.001193', '1.004746', '1.004884'])
  // 1.004873 cites nd-123-2015 and tt-04-2020-btp, not the 2014 law, so neither it nor its rules are counted.
  assert.ok(!change.services.includes('1.004873'))
  assert.deepEqual(change.rules, [])
  assert.deepEqual(change.items, [])
  assert.ok(change.rows.every((r) => r.kind === 'service' && Number.isInteger(r.article)))
})
