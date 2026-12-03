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
import { entityGraph } from './graphEntities.js'
import { MAX_DOTS, MAX_RING, radialLayout, ringOf } from './radialLayout.js'
import { ONE } from './graphFixtures.js'

const RAW = { '@graph': [
  { '@id': 's1', '@type': 'GovernmentService', provider: 'UBND cấp xã', documentsRequired: [1, 2, 3, 4, 5, 6, 7, 8].map((i) => ({ name: `Giấy ${i}` })) },
  { '@id': 's2', '@type': 'GovernmentService', provider: 'UBND cấp xã' },
] }
const SIZE = { width: 1000, height: 680 }

// A new ward with many old wards, to see the ring grouped.
const BIG = { services: ONE.services, merges: [{ area: ONE.merges[0].area, olds: Array.from({ length: 9 }, (_, i) => ({ id: `o${i}`, name: `Phường ${i}`, href: '', hit: i === 3, district: '', splitInto: 1 })) }] }

test('the ring holds each linked entity, kinds in a fixed order', () => {
  const ring = ringOf(entityGraph(RAW, ONE), 'a1')
  assert.deepEqual(ring.map((b) => b.type), ['area', 'area', 'area', 'service', 'service'])
  assert.ok(ring.every((b) => b.id))
})

test('past the limit the largest kind is held in one bubble, and the searched name stays its own bubble', () => {
  const ring = ringOf(entityGraph(RAW, BIG), 'a1')
  assert.ok(ring.length <= MAX_RING)
  const held = ring.find((b) => b.cluster)
  assert.equal(held.type, 'area')
  assert.equal(held.cluster.members.length, 8)
  assert.equal(held.cluster.others, true)
  assert.ok(ring.some((b) => b.id === 'o3'))
})

test('by cluster every kind with more than one entity is one bubble', () => {
  const ring = ringOf(entityGraph(RAW, ONE), 'a1', { cluster: true })
  assert.deepEqual(ring.map((b) => b.key), ['o1', 'cluster:area', 'cluster:service'])
})

test('a filtered-out kind leaves the ring and the dots', () => {
  const eg = entityGraph(RAW, ONE)
  const types = new Set(['area'])
  assert.ok(ringOf(eg, 'a1', { types }).every((b) => b.type === 'area'))
  const g = radialLayout(eg, 's1', { ...SIZE, types: new Set(['area', 'service']) })
  assert.ok(g.bubbles.every((b) => b.dots.every((d) => types.has(d.type) || d.type === 'service')))
})

test('one step further shows at most a few dots and counts the rest', () => {
  const g = radialLayout(entityGraph(RAW, ONE), 'a1', SIZE)
  const s1 = g.bubbles.find((b) => b.id === 's1')
  assert.equal(s1.dots.length, MAX_DOTS)
  assert.ok(s1.badge && s1.badge.n === s1.links - MAX_DOTS)
  const flat = radialLayout(entityGraph(RAW, ONE), 'a1', { ...SIZE, depth: 1 })
  assert.ok(flat.bubbles.every((b) => b.dots.length === 0 && !b.badge))
})

test('an inset keeps the bubbles clear of the stage sides, where the zoom buttons float', () => {
  const g = radialLayout(entityGraph(RAW, BIG), 'a1', { ...SIZE, inset: 56 })
  for (const b of g.bubbles) assert.ok(b.x - b.r >= 56 && b.x + b.r <= SIZE.width - 56, b.key)
})

test('everything is drawn inside the stage, the same way each time', () => {
  for (const size of [SIZE, { width: 720, height: 600 }, { width: 790, height: 720 }]) {
    const g = radialLayout(entityGraph(RAW, BIG), 'a1', size)
    for (const b of g.bubbles) {
      assert.ok(b.x - b.r >= 0 && b.x + b.r <= size.width && b.y - b.r >= 0 && b.y + b.r <= size.height, b.key)
      for (const d of b.dots) assert.ok(d.x >= 0 && d.x <= size.width && d.y >= 0 && d.y <= size.height)
    }
    const circles = [g.center, ...g.bubbles]
    for (const [i, a] of circles.entries()) for (const b of circles.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= a.r + b.r, `${a.key ?? 'centre'} touches ${b.key}`)
    assert.deepEqual(g, radialLayout(entityGraph(RAW, BIG), 'a1', size))
  }
})
