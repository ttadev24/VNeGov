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
import { buildAreaIndex, findAreas, normalise, PLACE_WORDS } from './areas.js'

const areas = [
  { code: '26740', name: 'Phường Sài Gòn' },
  { code: '25747', name: 'Phường Thủ Dầu Một' },
  { code: '25750', name: 'Phường Phú Lợi' },
  { code: '30001', name: 'Phường Phú Mỹ' },
  { code: '30002', name: 'Phường Phú Thuận' },
  { code: '30003', name: 'Phường Tân Mỹ' },
  { code: '30004', name: 'Phường Tân Định' },
]
const old = (code, name, district, new_code, is_default = true) =>
  ({ code, name, district, province: 'Thành phố Hồ Chí Minh', new_code, is_default })
const legacy = [
  old('26740', 'Phường Bến Nghé', 'Quận 1', '26740'),
  old('25741', 'Phường Hiệp Thành', 'Thành phố Thủ Dầu Một', '25750'),
  old('25741', 'Phường Hiệp Thành', 'Thành phố Thủ Dầu Một', '25747', false),
  old('100', 'Phường 7', 'Quận 3', '26740'),
  old('200', 'Phường 7', 'Quận 5', '26740'),
  old('300', 'Phường 1', 'Quận 10', '26740'),
  old('301', 'Phường 10', 'Quận 1', '26740'),
  old('302', 'Phường 1', 'Quận 1', '26740'),
  old('400', 'Phường Phú Mỹ', 'Quận 7', '30002'),
  old('400', 'Phường Phú Mỹ', 'Quận 7', '30003', false),
  old('401', 'Phường Tân Định', 'Quận 1', '30004'),
]
const index = buildAreaIndex(legacy, areas)

test('legacy ward maps to its new ward', () => {
  const [m, ...rest] = findAreas('tôi ở phường Bến Nghé quận 1', index)
  assert.equal(rest.length, 0)
  assert.equal(m.kind, 'legacy')
  assert.equal(m.old.name, 'Phường Bến Nghé')
  assert.deepEqual(m.candidates, [{ code: '26740', name: 'Phường Sài Gòn', isDefault: true }])
})

test('divided ward returns all candidates, default marked', () => {
  const [m] = findAreas('phường Hiệp Thành', index)
  assert.equal(m.kind, 'legacy')
  assert.deepEqual(m.candidates.map((c) => c.code).sort(), ['25747', '25750'])
  assert.deepEqual(m.candidates.filter((c) => c.isDefault).map((c) => c.code), ['25750'])
})

test('ambiguous number ward asks for district', () => {
  assert.deepEqual(findAreas('phường 7', index), [{ kind: 'ambiguous', name: 'Phường 7', districts: ['Quận 3', 'Quận 5'] }])
  const [m] = findAreas('phường 7 quận 3', index)
  assert.equal(m.kind, 'legacy')
  assert.equal(m.old.code, '100')
})

test('longest name wins, and the district boundary keeps quận 1 apart from quận 10', () => {
  assert.equal(findAreas('phường 10', index)[0].old.code, '301')
  assert.equal(findAreas('phường 1 quận 10', index)[0].old.code, '300')
  assert.equal(findAreas('phường 1 quận 1', index)[0].old.code, '302')
  assert.deepEqual(findAreas('phường 1', index), [{ kind: 'ambiguous', name: 'Phường 1', districts: ['Quận 1', 'Quận 10'] }])
})

test('new ward name resolves directly', () => {
  assert.deepEqual(findAreas('phường Sài Gòn', index), [{ kind: 'new', area: { code: '26740', name: 'Phường Sài Gòn' } }])
})

test('same name as new ward and old ward elsewhere returns both', () => {
  const found = findAreas('phường Phú Mỹ', index)
  assert.deepEqual(found.map((m) => m.kind), ['new', 'legacy'])
  assert.equal(found[0].area.code, '30001')
  assert.deepEqual(found[1].candidates.map((c) => c.code), ['30002', '30003'])
})

test('old ward that maps only to its same-named new ward returns just the new ward', () => {
  assert.deepEqual(findAreas('phường Tân Định', index), [{ kind: 'new', area: { code: '30004', name: 'Phường Tân Định' } }])
})

test('a named district beats a new ward of the same name', () => {
  const found = findAreas('phường Phú Mỹ quận 7', index)
  assert.deepEqual(found.map((m) => m.kind), ['legacy'])
  assert.equal(found[0].old.district, 'Quận 7')
})

test('a district that matches none of the old wards asks instead of being ignored', () => {
  assert.deepEqual(findAreas('phường Bến Nghé quận 3', index), [{ kind: 'ambiguous', name: 'Phường Bến Nghé', districts: ['Quận 1'] }])
})

test('abbreviations P.7 Q.3 resolve like phường 7 quận 3', () => {
  const expected = findAreas('phường 7 quận 3', index)
  assert.equal(expected[0].old.code, '100')
  for (const t of ['P.7 Q.3', 'P7 Q3', 'p 7, q3', 'p.7 q. 3']) assert.deepEqual(findAreas(t, index), expected, t)
  assert.equal(findAreas('X. Bình Mỹ', buildAreaIndex([old('9', 'Xã Bình Mỹ', 'Huyện Củ Chi', '26740')], areas))[0].old.code, '9')
  assert.equal(findAreas('TT. Củ Chi', buildAreaIndex([old('8', 'Thị trấn Củ Chi', 'Huyện Củ Chi', '26740')], areas))[0].old.code, '8')
  const hc = buildAreaIndex([old('7', 'Xã A', 'Huyện Củ Chi', '26740'), old('6', 'Xã A', 'Huyện Hóc Môn', '26740')], areas)
  assert.equal(findAreas('xã A, H. Củ Chi', hc)[0].old.code, '7')
})

test('matching ignores case and accepts missing diacritics', () => {
  assert.deepEqual(findAreas('PHUONG BEN NGHE', index), findAreas('phường Bến Nghé quận 1', index))
})

test('PHUONG BEN NGHE Q1 resolves to the old ward', () => {
  const [m] = findAreas('PHUONG BEN NGHE Q1', index)
  assert.equal(m.kind, 'legacy')
  assert.equal(m.old.name, 'Phường Bến Nghé')
})

test('several places are all returned', () => {
  assert.equal(findAreas('từ phường Bến Nghé sang phường Sài Gòn', index).map((m) => m.kind).join(), 'legacy,new')
})

test('no place mentioned returns []', () => {
  assert.deepEqual(findAreas('tôi muốn xin giấy xác nhận hôn nhân', index), [])
  assert.deepEqual(findAreas('phường Không Có', index), [])
})

test('district before ward resolves', () => {
  for (const t of ['quận 3 phường 7', 'tôi ở Q.3, P.7']) assert.equal(findAreas(t, index)[0]?.old?.code, '100', t)
  // A district after the first ward belongs to it, not to the next one.
  const found = findAreas('phường 1 quận 10 và phường 7', index)
  assert.equal(found[0].old.code, '300')
  assert.equal(found[1].kind, 'ambiguous')
})

const outsideIndex = buildAreaIndex(legacy, areas, [
  { name: 'Phường Phúc Xá', province: 'Hà Nội' },
  { name: 'Phường Bến Nghé', province: 'Đà Nẵng' },
  { name: 'Xã Tân Thành', province: 'Đồng Nai' },
  { name: 'Xã Tân Thành', province: 'Cà Mau' },
])

test('a ward known only outside HCMC is outside', () => {
  assert.deepEqual(findAreas('phường Phúc Xá, Hà Nội', outsideIndex), [{ kind: 'outside', name: 'Phường Phúc Xá', province: 'Hà Nội' }])
  assert.deepEqual(findAreas('phuong phuc xa', outsideIndex), [{ kind: 'outside', name: 'Phường Phúc Xá', province: 'Hà Nội' }])
  assert.deepEqual(findAreas('xã Tân Thành', outsideIndex), [{ kind: 'outside', name: 'Xã Tân Thành', province: null }])
  assert.equal(findAreas('xã Tân Thành, Cà Mau', outsideIndex)[0].province, 'Cà Mau')
})

test('a name also in HCMC follows the HCMC path unless a province outside is named', () => {
  assert.equal(findAreas('phường Bến Nghé quận 1', outsideIndex)[0].kind, 'legacy')
  assert.deepEqual(findAreas('phường Bến Nghé, Đà Nẵng', outsideIndex), [{ kind: 'outside', name: 'Phường Bến Nghé', province: 'Đà Nẵng' }])
})

test('a province outside HCMC without a ward is outside, unless HCMC is named too', () => {
  assert.deepEqual(findAreas('tôi ở Hà Nội', outsideIndex), [{ kind: 'outside', name: null, province: 'Hà Nội' }])
  assert.deepEqual(findAreas('chuyển từ Hà Nội về TP.HCM', outsideIndex), [])
})

test('a one-word province must be written as a city, so a person named Huệ is not Huế', () => {
  const hue = buildAreaIndex(legacy, areas, [{ name: 'Phường Thuận Hóa', province: 'Huế' }])
  assert.deepEqual(findAreas('con tôi tên Huệ', hue), [])
  assert.equal(findAreas('tôi ở TP. Huế', hue)[0].province, 'Huế')
})

test('a province later in the sentence is another place, not this ward', () => {
  const idx = buildAreaIndex([old('500', 'Phường An Phú', 'Thành phố Thủ Đức', '26740')], areas,
    [{ name: 'Phường An Phú', province: 'Hà Nội' }, { name: 'Phường An Phú', province: 'An Giang' }])
  const [m, ...rest] = findAreas('Tôi ở phường An Phú, TP Thủ Đức, muốn kết hôn với người ở Hà Nội', idx)
  assert.equal(rest.length, 0)
  assert.equal(m.kind, 'legacy')
  assert.equal(m.old.code, '500')
  assert.equal(findAreas('phường An Phú, Hà Nội', idx)[0].province, 'Hà Nội')
  assert.equal(findAreas('phường An Phú thành phố Hà Nội', idx)[0].kind, 'outside')
  assert.equal(findAreas('phường An Phú Thủ Đức, Hà Nội', idx)[0].kind, 'legacy', 'an HCMC district named for the ward wins')
  assert.equal(findAreas('phường An Phú, TP Hà Nội', idx)[0].province, 'Hà Nội', 'bare TP')
  assert.equal(findAreas('phường An Phú, quận Hoàn Kiếm, Hà Nội', idx)[0].province, 'Hà Nội', 'a district outside HCMC in between')
  assert.equal(findAreas('phường An Phú, thành phố Thủ Đức, Hà Nội', idx)[0].kind, 'legacy', 'an HCMC district in between is not skipped')
  assert.equal(findAreas('phường An Phú TP HCM, công tác ở Hà Nội', idx)[0].kind, 'legacy', 'an HCMC mention is never skipped')
  assert.equal(findAreas('phường An Phú, Thành phố Hồ Chí Minh, công tác ở Hà Nội', idx)[0].kind, 'legacy')
})

test('a district written without its prefix resolves when it fits one district', () => {
  const idx = buildAreaIndex([
    old('600', 'Phường Phú Cường', 'Thành phố Thủ Dầu Một', '25747'),
    old('601', 'Phường Phú Cường', 'Quận Gò Vấp', '25750'),
  ], areas)
  const [m] = findAreas('phường Phú Cường Thủ Dầu Một', idx)
  assert.equal(m.kind, 'legacy')
  assert.deepEqual(m.candidates.map((c) => c.code), ['25747'])
  assert.equal(findAreas('phường Phú Cường, Gò Vấp', idx)[0].old.code, '601')
  assert.equal(findAreas('phường Phú Cường', idx)[0].kind, 'ambiguous')
  assert.equal(findAreas('phường Phú Cường Thủ Dầu', idx)[0].kind, 'ambiguous', 'whole words only')
})

// Diacritics are dropped before matching, so "xã cũ chỉ" read as "Xã Củ Chi" and "xã mình thành" as "Xã Minh Thạnh".
const fillerIndex = buildAreaIndex([], [
  ...areas, { code: '27553', name: 'Xã Củ Chi' }, { code: '25780', name: 'Xã Minh Thạnh' }, { code: '27238', name: 'Phường Minh Phụng' },
], [{ name: 'Xã Thanh', province: 'Quảng Trị' }])

test('a word that says whose or which ward, written with its diacritics, is never read as the start of a name', () => {
  for (const t of ['Phường cũ của tôi nay là phường nào?', 'Xã cũ chỉ đổi tên thôi à?', 'xã mình thành lập năm nào?',
    'phường mình phụng dưỡng cha mẹ già được không?', 'Phường của tôi giờ thuộc đâu?', 'xã mới nào nhận hồ sơ?']) {
    assert.deepEqual(findAreas(t, fillerIndex), [], t)
  }
})

test('text without diacritics keeps matching the names those words look like', () => {
  assert.equal(findAreas('xa cu chi', fillerIndex)[0]?.area?.code, '27553')
  assert.equal(findAreas('Xã Củ Chi', fillerIndex)[0]?.area?.code, '27553')
  assert.equal(findAreas('xã Minh Thạnh', fillerIndex)[0]?.area?.code, '25780')
})

test('no ward name in the area data starts with one of those words', () => {
  const words = new Set(PLACE_WORDS.split('|'))
  // A word without diacritics ("em", "kia") matches a name however the name is written.
  const plain = new Set([...words].filter((w) => normalise(w) === w))
  let names = 0
  for (const file of ['areas-hcm.csv', 'areas-dong-nai.csv', 'areas-vn-names.csv']) {
    const csv = readFileSync(new URL(`../data/${file}`, import.meta.url), 'utf8')
    for (const [, kind, first] of csv.normalize('NFC').matchAll(/(?:^|,)(Phường|Xã|Thị trấn|Đặc khu) ([^ ,\n]+)/gmu)) {
      names++
      assert.ok(!words.has(first.toLowerCase()) && !plain.has(normalise(first)), `${file}: ${kind} ${first}`)
    }
  }
  assert.ok(names > 1000, `${names} names read`)
})

// The real area data, as the answerer loads it (outside names included).
const hcmCsv = readFileSync(new URL('../data/areas-hcm.csv', import.meta.url), 'utf8').trim().split('\n').slice(1).map((l) => l.split(','))
const vnCsv = readFileSync(new URL('../data/areas-vn-names.csv', import.meta.url), 'utf8').trim().split('\n').slice(1).map((l) => l.split(','))
const realIndex = buildAreaIndex(
  hcmCsv.map((r) => ({ code: r[0], name: r[1], district: r[2], province: r[3], new_code: r[4], is_default: r[7] === 'true' })),
  [...new Map(hcmCsv.map((r) => [r[4], { code: r[4], name: r[5] }])).values()],
  vnCsv.map(([name, province]) => ({ name, province })))

test('"cũ" or "mới" between the kind word and a ward name is read as if it were not there', () => {
  const [old] = findAreas('Phường cũ Bến Nghé, làm khai sinh ở đâu?', realIndex)
  assert.equal(old?.old?.code, '26740')
  assert.equal(findAreas('xã cũ Tân Thông Hội', realIndex)[0]?.old?.code, '27556')
  assert.equal(findAreas('phường cũ ben nghe', realIndex)[0]?.old?.code, '26740', 'a name typed without diacritics')
  assert.equal(findAreas('P. cũ Bến Nghé', realIndex)[0]?.old?.code, '26740')
  assert.deepEqual(findAreas('phường mới Sài Gòn', realIndex).map((m) => m.kind === 'new' && m.area.code), ['26740'])
})

test('"cũ" or "mới" followed by ordinary words still names no ward', () => {
  for (const t of ['Phường cũ của tôi nay là phường nào?', 'Xã cũ chỉ đổi tên thôi à?', 'xã mới thành lập năm nào?', 'phường mới nào nhận hồ sơ?',
    'Phường cũ nay là phường nào?']) {
    assert.deepEqual(findAreas(t, realIndex), [], t)
  }
})
