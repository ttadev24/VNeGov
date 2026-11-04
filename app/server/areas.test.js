// SPDX-License-Identifier: Apache-2.0
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildAreaIndex, findAreas } from './areas.js'

const areas = [
  { code: '26740', name: 'Phường Sài Gòn' },
  { code: '25747', name: 'Phường Thủ Dầu Một' },
  { code: '25750', name: 'Phường Phú Lợi' },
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

test('longest name wins and district 1 does not match district 10', () => {
  assert.equal(findAreas('phường 10', index)[0].old.code, '301')
  assert.equal(findAreas('phường 1 quận 10', index)[0].old.code, '300')
})

test('new ward name resolves directly', () => {
  assert.deepEqual(findAreas('phường Sài Gòn', index), [{ kind: 'new', area: { code: '26740', name: 'Phường Sài Gòn' } }])
})

test('matching ignores case and accepts missing diacritics', () => {
  assert.deepEqual(findAreas('PHUONG BEN NGHE', index), findAreas('phường Bến Nghé quận 1', index))
})

test('several places are all returned', () => {
  assert.equal(findAreas('từ phường Bến Nghé sang phường Sài Gòn', index).map((m) => m.kind).join(), 'legacy,new')
})

test('no place mentioned returns []', () => {
  assert.deepEqual(findAreas('tôi muốn xin giấy xác nhận hôn nhân', index), [])
  assert.deepEqual(findAreas('phường Không Có', index), [])
})
