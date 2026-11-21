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

/**
 * Staircase layout of a luong. The main path (from `start`, always taking the first branch not yet on the path,
 * as `pathSummary` does) runs left to right in rows of `perRow`; odd rows are stepped in by half a cell. A step
 * off the main path goes in a sub-row right under its first source, in the source's column (shifted right when
 * taken). Steps nobody reaches follow the main path's slots.
 * Returns `{ width, height, nodes: [{ id, x, y, w, h, row, col }], edges: [{ from, to, d, back, label?, lx?, ly? }] }`;
 * `row` is the visual row (main rows and sub-rows together), `col` the column slot before the half-cell stepping.
 * Never throws or loops on broken input (unknown lanes, dangling edges, cycles, no start, unreachable steps).
 */
export function layoutLuong(luong, { cellW = 150, cellH = 130, gapX = 56, gapY = 72, perRow = 4 } = {}) {
  const steps = []
  const byId = new Map()
  for (const s of Array.isArray(luong?.steps) ? luong.steps : []) {
    if (!s || typeof s !== 'object' || byId.has(s.id)) continue
    const step = { ...s, out: (Array.isArray(s.next) ? s.next : []).filter((e) => e && typeof e.to === 'string') }
    byId.set(s.id, step)
    steps.push(step)
  }
  for (const s of steps) s.out = s.out.filter((e) => byId.has(e.to))

  // Main path: first branch not yet on the path.
  const root = steps.find((s) => s.kind === 'start') ?? steps[0]
  const main = []
  const seen = new Set()
  for (let s = root; s; s = byId.get(s.out.find((e) => !seen.has(e.to))?.to)) {
    seen.add(s.id)
    main.push(s)
  }

  // slot: group = main row, sub = sub-row inside the group, col.
  const slot = new Map()
  const used = new Set()
  const put = (s, group, sub, col) => {
    while (used.has(`${group}|${sub}|${col}`)) col++
    used.add(`${group}|${sub}|${col}`)
    slot.set(s.id, { group, sub, col })
  }
  main.forEach((s, i) => put(s, Math.floor(i / perRow), 0, i % perRow))

  // Branches in `steps` order, each under its first placed source; passes repeat while something gets placed.
  for (let moved = true; moved;) {
    moved = false
    for (const s of steps) {
      if (slot.has(s.id)) continue
      const src = steps.find((p) => slot.has(p.id) && p.out.some((e) => e.to === s.id))
      if (!src) continue
      const a = slot.get(src.id)
      put(s, a.group, a.sub + 1, a.col)
      moved = true
    }
  }
  // Unreached steps continue the main path's slots.
  let i = main.length
  for (const s of steps) if (!slot.has(s.id)) { put(s, Math.floor(i / perRow), 0, i % perRow); i++ }

  const depth = new Map()
  for (const { group, sub } of slot.values()) depth.set(group, Math.max(depth.get(group) ?? 0, sub))
  const firstRow = new Map()
  let rows = 0
  for (const g of [...depth.keys()].sort((p, q) => p - q)) { firstRow.set(g, rows); rows += depth.get(g) + 1 }

  const stepX = cellW + gapX
  const stepY = cellH + gapY
  const nodes = steps.map((s) => {
    const { group, sub, col } = slot.get(s.id)
    const row = firstRow.get(group) + sub
    return { id: s.id, x: col * stepX + (group % 2 ? stepX / 2 : 0), y: row * stepY, w: cellW, h: cellH, row, col }
  })
  const at = new Map(nodes.map((n) => [n.id, n]))

  // DFS from the root: edges onto the current path are back edges (a loop).
  const state = new Map()
  const loops = new Set()
  const visit = (s) => {
    state.set(s.id, 1)
    for (const e of s.out) {
      if (state.get(e.to) === 1) loops.add(`${s.id}>${e.to}`)
      else if (!state.has(e.to)) visit(byId.get(e.to))
    }
    state.set(s.id, 2)
  }
  if (root) visit(root)

  const mid = (p0, p1, p2, p3) => [(p0[0] + 3 * p1[0] + 3 * p2[0] + p3[0]) / 8, (p0[1] + 3 * p1[1] + 3 * p2[1] + p3[1]) / 8]
  const edges = []
  for (const s of steps) {
    for (const e of s.out) {
      const a = at.get(s.id)
      const b = at.get(e.to)
      const isBack = loops.has(`${s.id}>${e.to}`) || b.row < a.row || (b.row === a.row && b.x <= a.x)
      let p
      if (isBack) {
        // Leave the bottom of the source, swing below both boxes, come up into the bottom of the target.
        const low = Math.max(a.y, b.y) + cellH + gapY * 0.7
        p = [[a.x + cellW / 2, a.y + cellH], [a.x + cellW / 2, low], [b.x + cellW / 2, low], [b.x + cellW / 2, b.y + cellH]]
      } else if (a.row === b.row && !nodes.some((n) => n.row === a.row && n.x > a.x && n.x < b.x)) {
        p = [[a.x + cellW, a.y + cellH / 2], [b.x, b.y + cellH / 2]]
      } else if (a.row === b.row) {
        // Skips a box on its row: arch over the top.
        const high = a.y - gapY * 0.5
        p = [[a.x + cellW / 2, a.y], [a.x + cellW / 2, high], [b.x + cellW / 2, high], [b.x + cellW / 2, b.y]]
      } else {
        const k = (b.y - (a.y + cellH)) / 2
        p = [[a.x + cellW / 2, a.y + cellH], [a.x + cellW / 2, a.y + cellH + k], [b.x + cellW / 2, b.y - k], [b.x + cellW / 2, b.y]]
      }
      const [lx, ly] = p.length === 2 ? [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2] : mid(...p)
      const d = p.length === 2 ? `M ${p[0][0]} ${p[0][1]} L ${p[1][0]} ${p[1][1]}`
        : `M ${p[0][0]} ${p[0][1]} C ${p[1][0]} ${p[1][1]} ${p[2][0]} ${p[2][1]} ${p[3][0]} ${p[3][1]}`
      edges.push({ from: s.id, to: e.to, d, back: isBack, ...(e.label ? { label: e.label, lx, ly } : {}) })
    }
  }

  const width = Math.max(0, ...nodes.map((n) => n.x + n.w))
  const bottom = Math.max(0, ...nodes.map((n) => n.y + n.h))
  return { width, height: bottom + (edges.some((e) => e.back) ? gapY * 0.7 : 0), nodes, edges }
}
