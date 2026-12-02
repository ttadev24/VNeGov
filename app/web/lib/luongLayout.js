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
  for (let s = root; s && !seen.has(s.id); s = byId.get(s.out.find((e) => !seen.has(e.to))?.to)) {
    seen.add(s.id)
    main.push(s)
  }

  // slot: group = main row, sub = sub-row inside the group, col.
  const slot = new Map()
  const pos = new Map() // reading order: main path index; a branch sits just after its source
  const used = new Set()
  const put = (s, group, sub, col) => {
    while (used.has(`${group}|${sub}|${col}`)) col++
    used.add(`${group}|${sub}|${col}`)
    slot.set(s.id, { group, sub, col })
  }
  main.forEach((s, i) => { put(s, Math.floor(i / perRow), 0, i % perRow); pos.set(s.id, i) })

  // Branches in `steps` order, each under its first placed source; passes repeat while something gets placed.
  for (let moved = true; moved;) {
    moved = false
    for (const s of steps) {
      if (slot.has(s.id)) continue
      const src = steps.find((p) => slot.has(p.id) && p.out.some((e) => e.to === s.id))
      if (!src) continue
      const a = slot.get(src.id)
      put(s, a.group, a.sub + 1, a.col)
      pos.set(s.id, pos.get(src.id) + 0.1 + pos.size * 1e-4)
      moved = true
    }
  }
  // Unreached steps continue the main path's slots.
  let i = main.length
  for (const s of steps) if (!slot.has(s.id)) { put(s, Math.floor(i / perRow), 0, i % perRow); pos.set(s.id, i); i++ }

  const depth = new Map()
  for (const { group, sub } of slot.values()) depth.set(group, Math.max(depth.get(group) ?? 0, sub))
  const firstRow = new Map()
  let rows = 0
  for (const g of [...depth.keys()].sort((p, q) => p - q)) { firstRow.set(g, rows); rows += depth.get(g) + 1 }

  const stepX = cellW + gapX
  const stepY = cellH + gapY
  const padX = gapX / 2
  const padY = gapY
  const nodes = steps.map((s) => {
    const { group, sub, col } = slot.get(s.id)
    const row = firstRow.get(group) + sub
    return { id: s.id, x: padX + col * stepX + (group % 2 ? stepX / 2 : 0), y: padY + row * stepY, w: cellW, h: cellH, row, col }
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

  const inside = (n, [x, y]) => x > n.x && x < n.x + n.w && y > n.y && y < n.y + n.h
  const cubic = (p) => {
    const pts = Array.from({ length: 25 }, (_, i) => {
      const t = i / 24
      const u = 1 - t
      const f = (k) => u * u * u * p[0][k] + 3 * u * u * t * p[1][k] + 3 * u * t * t * p[2][k] + t * t * t * p[3][k]
      return [f(0), f(1)]
    })
    return { d: `M ${p[0][0]} ${p[0][1]} C ${p[1][0]} ${p[1][1]} ${p[2][0]} ${p[2][1]} ${p[3][0]} ${p[3][1]}`, pts, mid: pts[12] }
  }
  // Straight runs joined by small rounded corners; `mid` is the point halfway along the path.
  const rounded = (raw) => {
    const w = raw.filter((q, i) => i === 0 || q[0] !== raw[i - 1][0] || q[1] !== raw[i - 1][1])
    const len = (p, q) => Math.hypot(q[0] - p[0], q[1] - p[1])
    const toward = (p, q, r) => [p[0] + ((q[0] - p[0]) * r) / len(p, q), p[1] + ((q[1] - p[1]) * r) / len(p, q)]
    let d = `M ${w[0][0]} ${w[0][1]}`
    for (let i = 1; i < w.length - 1; i++) {
      const r = Math.min(14, len(w[i - 1], w[i]) / 2, len(w[i], w[i + 1]) / 2)
      const a = toward(w[i], w[i - 1], r)
      const b = toward(w[i], w[i + 1], r)
      d += ` L ${a[0]} ${a[1]} C ${w[i][0]} ${w[i][1]} ${w[i][0]} ${w[i][1]} ${b[0]} ${b[1]}`
    }
    d += ` L ${w[w.length - 1][0]} ${w[w.length - 1][1]}`
    const pts = []
    let total = 0
    for (let i = 1; i < w.length; i++) {
      const n = Math.max(1, Math.ceil(len(w[i - 1], w[i]) / 6))
      for (let k = 0; k < n; k++) pts.push(toward(w[i - 1], w[i], (len(w[i - 1], w[i]) * k) / n))
      total += len(w[i - 1], w[i])
    }
    pts.push(w[w.length - 1])
    let left = total / 2
    let m = w[0]
    for (let i = 1; i < w.length; i++) {
      if (left <= len(w[i - 1], w[i])) { m = toward(w[i - 1], w[i], left); break }
      left -= len(w[i - 1], w[i])
    }
    return { d, pts, mid: m }
  }

  const gutterX = Math.max(0, ...nodes.map((n) => n.x + n.w)) + gapX / 2
  let wraps = 0
  const edges = []
  for (const s of steps) {
    for (const e of s.out) {
      const a = at.get(s.id)
      const b = at.get(e.to)
      const isBack = loops.has(`${s.id}>${e.to}`) || pos.get(e.to) <= pos.get(s.id)
      const ax = a.x + cellW / 2
      const bx = b.x + cellW / 2
      // Last resort, clear by construction: drop into the gap under the source row, run along the right-hand
      // gutter, and enter the target from the gap above it (or below it when it lies above the source).
      const wrap = () => {
        const gx = gutterX + 16 * wraps++
        const y1 = a.y + cellH + gapY / 2
        const below = b.row > a.row
        const y2 = below ? b.y - gapY / 2 : b.y + cellH + gapY / 2
        return rounded([[ax, a.y + cellH], [ax, y1], [gx, y1], [gx, y2], [bx, y2], [bx, below ? b.y : b.y + cellH]])
      }
      const k = (b.y - (a.y + cellH)) / 2
      const high = a.y - gapY * 0.5
      const low = Math.max(a.y, b.y) + cellH + gapY * 0.7
      const adjacent = a.row === b.row && !nodes.some((n) => n.row === a.row && n.x > a.x && n.x < b.x)
      const tries = isBack
        ? [...(b.row >= a.row ? [() => cubic([[ax, a.y + cellH], [ax, low], [bx, low], [bx, b.y + cellH]])] : []), wrap]
        : adjacent ? [() => rounded([[a.x + cellW, a.y + cellH / 2], [b.x, b.y + cellH / 2]]), wrap]
        : a.row === b.row ? [() => cubic([[ax, a.y], [ax, high], [bx, high], [bx, b.y]]), wrap]
        : [() => cubic([[ax, a.y + cellH], [ax, a.y + cellH + k], [bx, b.y - k], [bx, b.y]]), wrap]
      let route
      for (const t of tries) {
        route = t()
        if (!route.pts.some((p) => nodes.some((n) => n !== a && n !== b && inside(n, p)))) break
      }
      edges.push({ from: s.id, to: e.to, d: route.d, back: isBack, pts: route.pts, ...(e.label ? { label: e.label, lx: route.mid[0], ly: route.mid[1] } : {}) })
    }
  }

  const all = [...nodes.flatMap((n) => [[n.x + n.w, n.y + n.h]]), ...edges.flatMap((e) => e.pts)]
  for (const e of edges) delete e.pts
  return { width: Math.max(0, ...all.map((p) => p[0])) + padX, height: Math.max(0, ...all.map((p) => p[1])) + gapY / 2, nodes, edges }
}
