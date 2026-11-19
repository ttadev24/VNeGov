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

/**
 * Swimlane layout of a luong: one row per lane, one column per rank. Never throws or loops on broken input
 * (unknown lanes, dangling edges, cycles, no start, unreachable steps).
 */
export function layoutLuong(luong, { laneLabel = 112, cellW = 132, cellH = 74, gap = 16 } = {}) {
  const steps = []
  const byId = new Map()
  for (const s of Array.isArray(luong?.steps) ? luong.steps : []) {
    if (!s || typeof s !== 'object' || byId.has(s.id)) continue
    const step = { ...s, out: (Array.isArray(s.next) ? s.next : []).filter((e) => e && typeof e.to === 'string') }
    byId.set(s.id, step)
    steps.push(step)
  }
  for (const s of steps) s.out = s.out.filter((e) => byId.has(e.to))

  // Lanes in the given order; a role name not (yet) in `lanes` gets a trailing provisional lane.
  const laneIds = (Array.isArray(luong?.lanes) ? luong.lanes : []).filter((l) => l && typeof l === 'object').map((l) => l.id)
  const rowOf = new Map(laneIds.map((id, i) => [id, i]))
  for (const s of steps) if (!rowOf.has(s.lane)) { rowOf.set(s.lane, laneIds.length); laneIds.push(s.lane) }

  // DFS from the root: edges to a step on the current path are back edges; reverse postorder orders the rest.
  const root = steps.find((s) => s.kind === 'start') ?? steps[0]
  const state = new Map()
  const back = new Set()
  const post = []
  const visit = (s) => {
    state.set(s.id, 1)
    for (const e of s.out) {
      const t = byId.get(e.to)
      if (state.get(t.id) === 1) back.add(`${s.id}>${t.id}`)
      else if (!state.has(t.id)) visit(t)
    }
    state.set(s.id, 2)
    post.push(s)
  }
  if (root) visit(root)

  const col = new Map()
  const base = new Map()
  const taken = new Set()
  for (const s of post.reverse()) {
    let c = base.get(s.id) ?? 0
    while (taken.has(`${s.lane}|${c}`)) c++
    taken.add(`${s.lane}|${c}`)
    col.set(s.id, c)
    for (const e of s.out) if (!back.has(`${s.id}>${e.to}`)) base.set(e.to, Math.max(base.get(e.to) ?? 0, c + 1))
  }
  let next = Math.max(-1, ...col.values()) + 1
  for (const s of steps) if (!col.has(s.id)) col.set(s.id, next++)

  const laneH = cellH + 3 * gap
  const lanes = laneIds.map((id, i) => ({ id, y: i * laneH, h: laneH }))
  const nodes = steps.map((s) => {
    const row = rowOf.get(s.lane)
    return { id: s.id, x: laneLabel + gap + col.get(s.id) * (cellW + gap), y: row * laneH + gap, w: cellW, h: cellH, col: col.get(s.id), row }
  })
  const at = new Map(nodes.map((n) => [n.id, n]))

  const edges = []
  for (const s of steps) {
    for (const e of s.out) {
      const a = at.get(s.id)
      const b = at.get(e.to)
      const isBack = back.has(`${s.id}>${e.to}`) || b.col <= a.col
      let points
      let gutter = false
      if (isBack) {
        const by = lanes[a.row].y + laneH - gap / 2
        const toBottom = by >= b.y + b.h
        points = [[a.x + a.w / 2, a.y + a.h], [a.x + a.w / 2, by], [b.x + b.w / 2, by], [b.x + b.w / 2, toBottom ? b.y + b.h : b.y]]
      } else if (nodes.some((n) => n.row === a.row && n.col > a.col && n.col < b.col)) {
        // A step sits between them on the source row: leave through the lane gutter instead of running under it.
        const up = b.row < a.row
        const gy = up ? lanes[a.row].y + gap / 2 : lanes[a.row].y + laneH - gap / 2
        const ay = up ? a.y : a.y + a.h
        if (b.row === a.row) points = [[a.x + a.w / 2, ay], [a.x + a.w / 2, gy], [b.x + b.w / 2, gy], [b.x + b.w / 2, b.y + b.h]]
        else {
          const mx = b.x - gap / 2
          const y2 = b.y + b.h / 2
          points = [[a.x + a.w / 2, ay], [a.x + a.w / 2, gy], [mx, gy], [mx, y2], [b.x, y2]]
        }
        gutter = true
      } else {
        const y1 = a.y + a.h / 2
        const y2 = b.y + b.h / 2
        const mx = b.x - gap / 2
        points = [[a.x + a.w, y1], [mx, y1], [mx, y2], [b.x, y2]]
      }
      edges.push({ from: s.id, to: e.to, points, back: isBack, ...(gutter ? { gutter } : {}), ...(e.label ? { label: e.label } : {}) })
    }
  }

  return { width: laneLabel + gap + next * (cellW + gap), height: lanes.length * laneH, lanes, nodes, edges }
}
