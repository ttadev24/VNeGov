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
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { DOT_MS, LIGHT_MS, OUTLIER_DEG, wardDots, wardMapLines } from './wardMap.js'

// The real ward lists the instances ship, so the layout is checked against the data it will draw.
function areasOf(file) {
  const [, ...rows] = readFileSync(new URL(`../../data/${file}`, import.meta.url), 'utf8').trim().split('\n')
  const byCode = new Map()
  for (const row of rows) {
    const cols = row.split(',')
    byCode.set(cols[4], { code: cols[4], name: cols[5], lat: +cols[8], lon: +cols[9] })
  }
  return [...byCode.values()]
}

function deepFreeze(value) {
  for (const item of Object.values(value)) if (item && typeof item === 'object') deepFreeze(item)
  return Object.freeze(value)
}

function assertSound(map) {
  for (const dot of map.dots) {
    assert.ok(dot.x >= 0 && dot.x <= map.width, `x ${dot.x} outside [0, ${map.width}]`)
    assert.ok(dot.y >= 0 && dot.y <= map.height, `y ${dot.y} outside [0, ${map.height}]`)
    assert.ok(Number.isInteger(dot.delayMs) && dot.delayMs >= 0 && dot.delayMs <= LIGHT_MS - DOT_MS, `delay ${dot.delayMs}`)
  }
  assert.ok(!JSON.stringify(map).includes('NaN'))
  assert.ok(map.dots.every((d) => Number.isFinite(d.x) && Number.isFinite(d.y)))
}

test('the shared constants keep the contract', () => {
  assert.equal(OUTLIER_DEG, 0.5)
  assert.equal(LIGHT_MS, 1200)
  assert.equal(DOT_MS, 400)
})

test('TP.HCM: 168 wards, Côn Đảo alone goes to the inset', () => {
  const map = wardDots(areasOf('areas-hcm.csv'))
  assert.equal(map.dots.length, 168)
  assert.deepEqual(map.missing, [])
  const insetDots = map.dots.filter((d) => d.inset === true)
  assert.equal(insetDots.length, 1)
  assert.equal(insetDots[0].name, 'Đặc khu Côn Đảo')
  assert.equal(map.inset.label, 'Đặc khu Côn Đảo')
  assert.equal(insetDots[0].delayMs, LIGHT_MS - DOT_MS)
  assertSound(map)
  assert.ok(map.height <= Math.round(map.width * 1.25) + 48)
  // the inset dot sits inside its own box, the strip under the main frame
  assert.ok(insetDots[0].x >= map.inset.x && insetDots[0].x <= map.inset.x + map.inset.w)
  assert.ok(insetDots[0].y >= map.inset.y && insetDots[0].y <= map.inset.y + map.inset.h)
  assert.deepEqual([map.inset.w, map.inset.h], [96, 40])
})

test('Đồng Nai: 95 wards, no inset', () => {
  const map = wardDots(areasOf('areas-dong-nai.csv'))
  assert.equal(map.dots.length, 95)
  assert.equal(map.inset, null)
  assert.ok(map.dots.every((d) => d.inset === false))
  assertSound(map)
  assert.ok(map.height <= Math.round(map.width * 1.25) + 48)
})

test('a custom width scales the frame', () => {
  const map = wardDots(areasOf('areas-dong-nai.csv'), { width: 200 })
  assert.equal(map.width, 200)
  assertSound(map)
  assert.ok(map.height <= Math.round(200 * 1.25) + 48)
})

test('one ward: a single dot in the middle of the width', () => {
  const map = wardDots([{ code: 'a', name: 'A', lat: 10.5, lon: 106.5 }])
  assert.equal(map.dots.length, 1)
  assert.equal(map.dots[0].x, map.width / 2)
  assert.ok(map.height > 0)
  assert.equal(map.inset, null)
  assertSound(map)
})

test('three wards on the same spot: three dots in the same place, no inset', () => {
  const same = (code) => ({ code, name: code, lat: 10.7, lon: 106.7 })
  const map = wardDots([same('a'), same('b'), same('c')])
  assert.equal(map.dots.length, 3)
  assert.equal(new Set(map.dots.map((d) => `${d.x},${d.y}`)).size, 1)
  assert.equal(map.inset, null)
  assert.ok(map.dots.every((d) => d.delayMs === 0))
  assertSound(map)
})

test('wards on one line (no height) still lay out', () => {
  const map = wardDots([
    { code: 'a', name: 'A', lat: 10.7, lon: 106.5 },
    { code: 'b', name: 'B', lat: 10.7, lon: 106.6 },
  ])
  assert.ok(map.height > 0)
  assert.ok(map.dots[0].x < map.dots[1].x)
  assert.equal(map.dots[0].y, map.dots[1].y)
  assertSound(map)
})

test('an outlier needs at least three usable wards', () => {
  const two = wardDots([
    { code: 'a', name: 'A', lat: 10, lon: 106 },
    { code: 'b', name: 'B', lat: 12, lon: 108 },
  ])
  assert.equal(two.inset, null)
  const three = wardDots([
    { code: 'a', name: 'A', lat: 10, lon: 106 },
    { code: 'b', name: 'B', lat: 10.1, lon: 106.1 },
    { code: 'c', name: 'C', lat: 12, lon: 108 },
  ])
  assert.equal(three.inset.label, 'C')
  assert.deepEqual(three.dots.filter((d) => d.inset).map((d) => d.code), ['c'])
  assertSound(three)
})

test('wards that are all far from each other stay in the main frame', () => {
  const map = wardDots([
    { code: 'a', name: 'A', lat: 10, lon: 106 },
    { code: 'b', name: 'B', lat: 11, lon: 107 },
    { code: 'c', name: 'C', lat: 12, lon: 108 },
  ])
  assert.equal(map.inset, null)
  assertSound(map)
})

test('a ward without coordinates is listed as missing and has no dot', () => {
  const map = wardDots([
    { code: 'a', name: 'A', lat: 10.7, lon: 106.7 },
    { code: 'b', name: 'B', lat: null, lon: 106.8 },
    { code: 'c', name: 'C', lat: 10.8, lon: undefined },
    { code: 'd', name: 'D', lat: 10.9, lon: 106.9 },
  ])
  assert.deepEqual(map.dots.map((d) => d.code), ['a', 'd'])
  assert.deepEqual(map.missing, [{ code: 'b', name: 'B' }, { code: 'c', name: 'C' }])
  assertSound(map)
})

test('only wards without coordinates: no dots, no height', () => {
  const map = wardDots([{ code: 'a', name: 'A', lat: null, lon: null }])
  assert.deepEqual(map, { width: 320, height: 0, dots: [], inset: null, missing: [{ code: 'a', name: 'A' }] })
})

test('null and empty input give the empty map', () => {
  const empty = { width: 320, height: 0, dots: [], inset: null, missing: [] }
  assert.deepEqual(wardDots(null), empty)
  assert.deepEqual(wardDots([]), empty)
  assert.deepEqual(wardDots('nope'), empty)
})

test('the input is not changed and the same input gives the same map', () => {
  const areas = deepFreeze(areasOf('areas-hcm.csv'))
  const first = wardDots(areas)
  const second = wardDots(areas)
  assert.equal(JSON.stringify(first), JSON.stringify(second))
})

test('wardMapLines: after publishing', () => {
  const areas = [
    { code: 'a', name: 'A', lat: 10.7, lon: 106.7 },
    { code: 'b', name: 'B', lat: null, lon: null },
    { code: 'c', name: 'C', lat: 10.8, lon: 106.8 },
  ]
  assert.deepEqual(wardMapLines(areas, 'da-nhan'), {
    count: '3 phường nhận gói',
    scope: 'Gói áp cho mọi phường của instance này, không chọn riêng từng phường.',
    missing: '1 phường chưa có toạ độ nên không có chấm trên bản đồ; tên có trong bảng «Danh sách 3 phường» bên dưới.',
    table: 'Danh sách 3 phường',
  })
})

test('wardMapLines: before publishing', () => {
  const areas = [{ code: 'a', name: 'A', lat: 10.7, lon: 106.7 }]
  const lines = wardMapLines(areas, 'sap-nhan')
  assert.equal(lines.count, '1 phường sẽ nhận gói khi xuất bản')
  assert.equal(lines.missing, null)
  assert.equal(lines.table, 'Danh sách 1 phường')
})

test('wardMapLines: an unreadable list says so and draws nothing else', () => {
  const unreadable = { count: 'Chưa đọc được danh sách phường.', scope: null, missing: null, table: null }
  for (const input of [null, [], {}, 'x', 3]) assert.deepEqual(wardMapLines(input, 'da-nhan'), unreadable)
})

test('wardMapLines: a list still being read (undefined) is not reported as failed', () => {
  const loading = { count: 'Đang đọc danh sách phường…', scope: null, missing: null, table: null }
  for (const phase of ['da-nhan', 'sap-nhan']) assert.deepEqual(wardMapLines(undefined, phase), loading)
})
