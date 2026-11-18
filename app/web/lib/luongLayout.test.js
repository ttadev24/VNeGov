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
import { layoutLuong } from './luongLayout.js'

const lanes = [{ id: 'a', name: 'A', color: 0 }, { id: 'b', name: 'B', color: 1 }]
const st = (id, lane, next = [], kind = 'task') => ({ id, kind, title: id, lane, next: next.map((to) => (typeof to === 'string' ? { to } : to)) })
const col = (r, id) => r.nodes.find((n) => n.id === id).col
const overlap = (p, q) => p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h

test('straight chain of 3 steps gets columns 0, 1, 2', () => {
  const r = layoutLuong({ lanes, steps: [st('1', 'a', ['2'], 'start'), st('2', 'a', ['3']), st('3', 'a', [], 'end')] })
  assert.deepEqual(['1', '2', '3'].map((i) => col(r, i)), [0, 1, 2])
  assert.equal(r.edges.length, 2)
  assert.ok(r.edges.every((e) => !e.back))
})

test('two branches that rejoin: the join sits right of both branches', () => {
  const r = layoutLuong({ lanes, steps: [
    st('1', 'a', [{ to: '2', label: 'Đạt' }, '3'], 'decision'), st('2', 'a', ['4']), st('3', 'b', ['5']), st('5', 'b', ['4']), st('4', 'a', [], 'end'),
  ] })
  assert.ok(col(r, '4') > col(r, '2') && col(r, '4') > col(r, '5'))
  assert.equal(r.edges.find((e) => e.to === '2').label, 'Đạt')
})

test('edge 4 -> 3 is a back edge routed along the bottom of the source lane', () => {
  const r = layoutLuong({ lanes, steps: [st('1', 'a', ['2']), st('2', 'a', ['3']), st('3', 'a', ['4']), st('4', 'b', ['3'])] })
  const e = r.edges.find((x) => x.from === '4' && x.to === '3')
  assert.equal(e.back, true)
  const lane = r.lanes.find((l) => l.id === 'b')
  const node = r.nodes.find((n) => n.id === '4')
  const mid = e.points[1]
  assert.ok(mid[1] >= node.y + node.h && mid[1] <= lane.y + lane.h)
  assert.ok(r.edges.filter((x) => x.from !== '4').every((x) => !x.back))
})

test('two same-lane steps of the same rank land in different columns', () => {
  const r = layoutLuong({ lanes, steps: [st('1', 'a', ['2', '3'], 'start'), st('2', 'a'), st('3', 'a')] })
  assert.notEqual(col(r, '2'), col(r, '3'))
})

test('a 1 -> 2 -> 1 cycle with no start returns with every node', { timeout: 1000 }, () => {
  const r = layoutLuong({ lanes, steps: [st('1', 'a', ['2']), st('2', 'a', ['1'])] })
  assert.equal(r.nodes.length, 2)
  assert.equal(r.edges.filter((e) => e.back).length, 1)
})

test('unreachable steps go after the last column; dangling edges and unknown lanes never throw', { timeout: 1000 }, () => {
  const r = layoutLuong({ lanes, steps: [st('1', 'a', ['zz'], 'start'), st('2', 'a'), st('3', 'new')] })
  assert.equal(r.nodes.length, 3)
  assert.equal(r.edges.length, 0)
  assert.ok(col(r, '2') > col(r, '1') && col(r, '3') > col(r, '2'))
  assert.deepEqual(r.lanes.map((l) => l.id), ['a', 'b', 'new'])
  assert.deepEqual(layoutLuong({}).nodes, [])
})

test('40 steps never overlap', () => {
  const steps = Array.from({ length: 40 }, (_, i) => st(String(i), i % 3 ? 'a' : 'b', i % 5 === 0 ? [String(i + 1), String((i + 2) % 40)] : [String((i + 1) % 40)]))
  const r = layoutLuong({ lanes, steps })
  assert.equal(r.nodes.length, 40)
  for (let i = 0; i < 40; i++) for (let j = i + 1; j < 40; j++) assert.ok(!overlap(r.nodes[i], r.nodes[j]), `${i} overlaps ${j}`)
})

test('a normal edge spanning several columns never crosses a cell', () => {
  const l3 = [...lanes, { id: 'c', name: 'C', color: 2 }]
  const r = layoutLuong({ lanes: l3, steps: [st('1', 'a', ['2', '5'], 'start'), st('2', 'b', ['3']), st('3', 'b', ['4']), st('4', 'b', ['5']), st('5', 'c', [], 'end')] })
  const e = r.edges.find((x) => x.from === '1' && x.to === '5')
  assert.equal(e.back, false)
  for (let i = 0; i < 3; i++) {
    const [[x1, y1], [x2, y2]] = [e.points[i], e.points[i + 1]]
    const seg = { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) }
    for (const n of r.nodes.filter((q) => q.id !== '1' && q.id !== '5')) {
      assert.ok(!(seg.x <= n.x + n.w && n.x <= seg.x + seg.w && seg.y <= n.y + n.h && n.y <= seg.y + seg.h), `segment ${i} crosses node ${n.id}`)
    }
  }
})

// A segment touches a box when their closed ranges meet; endpoints' own boxes are the only ones an edge may touch.
const touches = ([x1, y1], [x2, y2], n) => Math.min(x1, x2) <= n.x + n.w && n.x <= Math.max(x1, x2) && Math.min(y1, y2) <= n.y + n.h && n.y <= Math.max(y1, y2)
const cleanEdges = (r) => {
  for (const e of r.edges) {
    for (let i = 0; i + 1 < e.points.length; i++) {
      for (const n of r.nodes.filter((q) => q.id !== e.from && q.id !== e.to)) assert.ok(!touches(e.points[i], e.points[i + 1], n), `${e.from}>${e.to} segment ${i} crosses ${n.id}`)
    }
  }
}

test('a skip edge on the same row goes through the lane gutter and does not share its tail with the edge it skips', () => {
  const r = layoutLuong({ lanes, steps: [st('1', 'a', ['2'], 'start'), st('2', 'a', [{ to: '3', label: 'Đạt' }, { to: '4', label: 'Đủ' }], 'decision'), st('3', 'a', ['4']), st('4', 'a', [], 'end')] })
  cleanEdges(r)
  const skip = r.edges.find((e) => e.from === '2' && e.to === '4')
  const near = r.edges.find((e) => e.from === '3' && e.to === '4')
  assert.equal(skip.gutter, true)
  assert.notDeepEqual(skip.points.slice(-2), near.points.slice(-2))
})

test('skip edges across lanes (down and up) and back edges never run through another step', () => {
  const l3 = [...lanes, { id: 'c', name: 'C', color: 2 }]
  const down = layoutLuong({ lanes: l3, steps: [st('1', 'a', ['2', '4'], 'start'), st('2', 'a', ['3']), st('3', 'a', ['4']), st('4', 'c', [], 'end')] })
  cleanEdges(down)
  const up = layoutLuong({ lanes: l3, steps: [st('1', 'c', ['2', '4'], 'start'), st('2', 'c', ['3']), st('3', 'c', ['4']), st('4', 'a', [], 'end')] })
  cleanEdges(up)
  const back = layoutLuong({ lanes, steps: [st('1', 'a', ['2']), st('2', 'a', ['3']), st('3', 'a', ['4']), st('4', 'b', ['3'])] })
  cleanEdges(back)
})
