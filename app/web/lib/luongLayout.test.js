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
import { layoutLuong } from './luongLayout.js'

const lanes = [{ id: 'a', name: 'A', color: 0 }, { id: 'b', name: 'B', color: 1 }]
const st = (id, lane, next = [], kind = 'task') => ({ id, kind, title: id, lane, next: next.map((to) => (typeof to === 'string' ? { to } : to)) })
const node = (r, id) => r.nodes.find((n) => n.id === id)
const overlap = (p, q) => p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h

const withBranch = () => ({ lanes, steps: [
  st('1', 'a', ['2'], 'start'), st('2', 'a', ['3']), st('3', 'a', [{ to: '4', label: 'Đạt' }, { to: '5', label: 'Bổ sung' }], 'gate'),
  st('4', 'a', ['6']), st('5', 'b', ['3']), st('6', 'a', ['7']), st('7', 'a', ['8']), st('8', 'a', ['9']), st('9', 'a', [], 'end'),
] })

test('six main-path steps make two rows of four and two, the second row stepped in', () => {
  const r = layoutLuong({ lanes, steps: [st('1', 'a', ['2'], 'start'), st('2', 'a', ['3']), st('3', 'a', ['4']), st('4', 'a', ['5']), st('5', 'a', ['6']), st('6', 'a', [], 'end')] })
  assert.deepEqual(r.nodes.map((n) => n.row), [0, 0, 0, 0, 1, 1])
  assert.equal(node(r, '5').x, node(r, '1').x + (150 + 56) / 2)
  assert.ok(r.edges.every((e) => !e.back))
  assert.equal(r.lanes, undefined)
})

test('a branch off the main path sits under its source', () => {
  const r = layoutLuong(withBranch())
  assert.equal(node(r, '5').row, 1)
  assert.equal(node(r, '5').col, node(r, '3').col)
  assert.ok(node(r, '5').y > node(r, '3').y)
})

test('the loop back to an earlier step is a back edge with a curve', () => {
  const r = layoutLuong(withBranch())
  const e = r.edges.find((x) => x.from === '5' && x.to === '3')
  assert.equal(e.back, true)
  assert.ok(e.d.includes('C'))
})

test('a branch label gets a place', () => {
  const r = layoutLuong(withBranch())
  const e = r.edges.find((x) => x.label === 'Bổ sung')
  assert.equal(typeof e.lx, 'number')
  assert.equal(typeof e.ly, 'number')
  assert.equal(r.edges.find((x) => !x.label).lx, undefined)
})

test('no two boxes overlap on a 9-step workflow with a branch and a loop', () => {
  const r = layoutLuong(withBranch())
  assert.equal(r.nodes.length, 9)
  for (let i = 0; i < 9; i++) for (let j = i + 1; j < 9; j++) assert.ok(!overlap(r.nodes[i], r.nodes[j]), `${i} overlaps ${j}`)
})

test('two branches off one source take different columns', () => {
  const r = layoutLuong({ lanes, steps: [st('1', 'a', ['2', '3'], 'start'), st('2', 'a'), st('3', 'a')] })
  assert.notEqual(node(r, '2').col, node(r, '3').col)
})

test('same input gives the same layout', () => {
  assert.deepEqual(layoutLuong(withBranch()), layoutLuong(withBranch()))
})

test('a 1 -> 2 -> 1 cycle with no start returns with every node', { timeout: 1000 }, () => {
  const r = layoutLuong({ lanes, steps: [st('1', 'a', ['2']), st('2', 'a', ['1'])] })
  assert.equal(r.nodes.length, 2)
  assert.equal(r.edges.filter((e) => e.back).length, 1)
})

test('unreachable steps are still placed; dangling edges and unknown lanes never throw', { timeout: 1000 }, () => {
  const r = layoutLuong({ lanes, steps: [st('1', 'a', ['zz'], 'start'), st('2', 'a'), st('3', 'new')] })
  assert.equal(r.nodes.length, 3)
  assert.equal(r.edges.length, 0)
  for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) assert.ok(!overlap(r.nodes[i], r.nodes[j]))
  assert.deepEqual(layoutLuong({}).nodes, [])
})

test('40 steps never overlap', { timeout: 1000 }, () => {
  const steps = Array.from({ length: 40 }, (_, i) => st(String(i), i % 3 ? 'a' : 'b', i % 5 === 0 ? [String(i + 1), String((i + 2) % 40)] : [String((i + 1) % 40)]))
  const r = layoutLuong({ lanes, steps })
  assert.equal(r.nodes.length, 40)
  for (let i = 0; i < 40; i++) for (let j = i + 1; j < 40; j++) assert.ok(!overlap(r.nodes[i], r.nodes[j]), `${i} overlaps ${j}`)
})

// Sample every path of `d` (M, L, C only) into points.
const sample = (d) => {
  const out = []
  let cur
  for (const m of d.matchAll(/([MLC])([^MLC]*)/g)) {
    const v = m[2].trim().split(/\s+/).map(Number)
    if (m[1] === 'C') {
      for (let i = 0; i <= 20; i++) {
        const t = i / 20
        const u = 1 - t
        const f = (k) => u * u * u * cur[k] + 3 * u * u * t * v[k] + 3 * u * t * t * v[2 + k] + t * t * t * v[4 + k]
        out.push([f(0), f(1)])
      }
      cur = [v[4], v[5]]
    } else {
      if (m[1] === 'L') for (let i = 0; i <= 20; i++) out.push([cur[0] + ((v[0] - cur[0]) * i) / 20, cur[1] + ((v[1] - cur[1]) * i) / 20])
      cur = v
    }
  }
  return out
}
const inBox = (n, [x, y]) => x > n.x && x < n.x + n.w && y > n.y && y < n.y + n.h
const mockup = () => ({ lanes, steps: [
  st('s', 'a', ['a1'], 'start'), st('a1', 'a', ['g'], 'ai'),
  st('g', 'a', [{ to: 't', label: 'Đạt' }, { to: 'bs', label: 'Chưa đạt' }], 'gate'),
  st('bs', 'b', ['s']), st('t', 'a', ['a2']), st('a2', 'a', ['g2'], 'ai'), st('g2', 'a', ['e'], 'gate'), st('e', 'a', [], 'end'),
] })

test('no edge passes over a box on the mockup workflow', () => {
  const r = layoutLuong(mockup())
  for (const e of r.edges) for (const p of sample(e.d)) for (const n of r.nodes.filter((q) => q.id !== e.from && q.id !== e.to)) assert.ok(!inBox(n, p), `${e.from}>${e.to} crosses ${n.id}`)
})

test('every edge and label stays inside the canvas', () => {
  for (const luong of [mockup(), withBranch(), { lanes, steps: [st('1', 'a', ['2', '3'], 'start'), st('2', 'a', ['3']), st('3', 'a')] }]) {
    const r = layoutLuong(luong)
    const ok = ([x, y]) => x >= 0 && y >= 0 && x <= r.width && y <= r.height
    for (const e of r.edges) {
      assert.ok(sample(e.d).every(ok), `${e.from}>${e.to} leaves the canvas`)
      if (e.label) assert.ok(ok([e.lx, e.ly]))
    }
  }
})

test('a branch that rejoins a later main step is not a back edge', () => {
  const r = layoutLuong({ lanes, steps: [st('1', 'a', ['2'], 'start'), st('2', 'a', ['3', '6']), st('3', 'a', ['4']), st('4', 'a', ['5']), st('6', 'b', ['4']), st('5', 'a', [], 'end')] })
  assert.equal(r.edges.find((e) => e.from === '6').back, false)
  for (const e of r.edges) for (const p of sample(e.d)) for (const n of r.nodes.filter((q) => q.id !== e.from && q.id !== e.to)) assert.ok(!inBox(n, p), `${e.from}>${e.to} crosses ${n.id}`)
})

test('a step without an id does not loop the layout', { timeout: 1000 }, () => {
  const out = layoutLuong({ steps: [{ id: 's', kind: 'start', next: [] }, { next: [] }] })
  assert.ok(out.nodes.length >= 1)
})
