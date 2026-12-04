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
import { TYPES, byName } from './graphEntities.js'

/**
 * Where /do-thi draws the explorer (DESIGN.md section 5, Graph page): one entity at the centre, the entities linked to it on an
 * ellipse around it, and, one step further, the entities linked to each of those as small dots fanned outward, at most `MAX_DOTS`
 * with "+N" for the rest. In `cluster` mode every kind with more than one entity on the ring becomes one bubble that holds them;
 * otherwise kinds are grouped only past `MAX_RING` bubbles, the largest first, and a name the visitor searched never is.
 * Positions are in pixels of a `width` by `height` stage; nothing here measures the page.
 */
export const MAX_RING = 8
export const MAX_DOTS = 6

const order = (nodes) => (a, b) => TYPES.indexOf(nodes.get(a).type) - TYPES.indexOf(nodes.get(b).type) || byName(nodes.get(a), nodes.get(b))
const shown = (nodes, types) => (id) => types.has(nodes.get(id)?.type)

/** The ring around `center`: single entities (`id`) and kinds held together (`cluster`: { type, members }). */
export function ringOf({ nodes, adj }, center, { cluster = false, types = new Set(TYPES) } = {}) {
  const ids = [...(adj.get(center) ?? [])].filter(shown(nodes, types)).sort(order(nodes))
  const byType = new Map()
  for (const id of ids) byType.set(nodes.get(id).type, [...(byType.get(nodes.get(id).type) ?? []), id])
  const grouped = new Set()
  const count = () => [...byType].reduce((n, [type, list]) => n + (grouped.has(type) ? 1 + list.filter((id) => nodes.get(id).hit).length : list.length), 0)
  if (cluster) for (const [type, list] of byType) if (list.filter((id) => !nodes.get(id).hit).length > 1) grouped.add(type)
  while (!cluster && count() > MAX_RING) {
    const next = [...byType].filter(([type, list]) => !grouped.has(type) && list.filter((id) => !nodes.get(id).hit).length > 1)
      .sort((a, b) => b[1].length - a[1].length)[0]
    if (!next) break
    grouped.add(next[0])
  }
  const ring = []
  for (const [type, list] of byType) {
    if (!grouped.has(type)) { ring.push(...list.map((id) => ({ key: id, id, type }))); continue }
    for (const id of list.filter((x) => nodes.get(x).hit)) ring.push({ key: id, id, type })
    const members = list.filter((x) => !nodes.get(x).hit)
    ring.push({ key: `cluster:${type}`, id: null, type, cluster: { type, members, others: members.length < list.length } })
  }
  return ring
}

const R_CENTER = 100
const R_NODE = 72
const R_CLUSTER = 76
const DOT = 12
const GAP = 48
// The least room between two circles, and how far a crowded ring may shrink them.
const SPACE = 12
const MIN_SCALE = 0.7

const round = (v) => Math.round(v * 10) / 10
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))

/**
 * @param {{ nodes: Map, adj: Map }} eg see entityGraph
 * @param {string} center the id at the centre
 * @param {{ width: number, height: number, depth?: number, cluster?: boolean, types?: Set<string>, inset?: number }} opts
 *   `inset` keeps the ring that far further from the left and right sides; `ring` is `ringOf` of the same arguments, when the caller has it.
 */
export function radialLayout(eg, center, { width, height, depth = 2, cluster = false, types = new Set(TYPES), inset = 0, ring = ringOf(eg, center, { cluster, types }) }) {
  const { nodes, adj } = eg
  const cx = width / 2
  const cy = height / 2
  const pad = R_CLUSTER + (depth > 1 ? GAP + DOT + 8 : 12)
  const rx = Math.max(150, cx - pad - inset)
  const ry = Math.max(140, cy - pad)
  const onRing = new Set([center, ...ring.filter((b) => b.id).map((b) => b.id)])
  const angleOf = (i) => -Math.PI / 2 + (i * 2 * Math.PI) / Math.max(ring.length, 1)
  const at = (i) => [cx + rx * Math.cos(angleOf(i)), cy + ry * Math.sin(angleOf(i))]
  // A crowded ring shrinks every circle alike, so that no two bubbles touch and none touches the centre.
  const apart = ring.length > 1 ? Math.min(...ring.map((_, i) => Math.hypot(at(i)[0] - at(i + 1)[0], at(i)[1] - at(i + 1)[1]))) : Infinity
  const k = clamp(Math.min(1, (apart - SPACE) / (2 * R_CLUSTER), (Math.min(rx, ry) - SPACE) / (R_CENTER + R_CLUSTER)), MIN_SCALE, 1)
  const bubbles = ring.map((b, i) => {
    const angle = angleOf(i)
    const r = round((b.cluster ? R_CLUSTER : R_NODE) * k)
    const [x, y] = at(i).map(round)
    const near = b.cluster ? b.cluster.members : [...(adj.get(b.id) ?? [])].filter((id) => !onRing.has(id)).filter(shown(nodes, types)).sort(order(nodes))
    const take = depth > 1 ? near.slice(0, MAX_DOTS) : []
    const step = Math.min(0.42, 2.4 / Math.max(take.length, 1))
    const dots = take.map((id, k) => {
      const a = angle + (k - (take.length - 1) / 2) * step
      return { id, type: nodes.get(id).type, x: round(clamp(x + (r + GAP) * Math.cos(a), DOT, width - DOT)), y: round(clamp(y + (r + GAP) * Math.sin(a), DOT, height - DOT)) }
    })
    const more = near.length - take.length
    const tip = angle + ((take.length + 1) / 2) * step
    const badge = more > 0 && depth > 1 ? { n: more, x: round(clamp(x + (r + GAP) * Math.cos(tip), 24, width - 24)), y: round(clamp(y + (r + GAP) * Math.sin(tip), 12, height - 12)) } : null
    return { ...b, x, y, r, dots, more: near.length - (depth > 1 ? take.length : 0), badge, links: near.length }
  })
  const edges = bubbles.map((b) => {
    // A slight bend, the same way for every edge, so the spokes read as drawn rather than ruled.
    const mx = (cx + b.x) / 2 - (b.y - cy) * 0.08
    const my = (cy + b.y) / 2 + (b.x - cx) * 0.08
    return { key: b.key, type: b.type, d: `M${cx},${cy} Q${round(mx)},${round(my)} ${b.x},${b.y}` }
  })
  const spokes = bubbles.flatMap((b) => b.dots.map((d) => ({ key: `${b.key}>${d.id}`, from: b.key, type: d.type, d: `M${b.x},${b.y} L${d.x},${d.y}` })))
  return { width, height, center: { x: cx, y: cy, r: round(R_CENTER * k) }, bubbles, edges, spokes, rings: [rx, ry] }
}
