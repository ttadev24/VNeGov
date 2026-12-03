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

import { curve } from './graphLines.js'

export { related } from './graphLines.js'

// The drawing of /do-thi (DESIGN.md section 5, Graph page) is computed here, not measured from the page: the boxes and the lines
// come from the same numbers, so the lines always land on the boxes, at any zoom. A box keeps a fixed height; its name is clamped
// on screen and given whole in its accessible name and title. `band` is the height within which a column shorter than the tallest
// one is centred, so the first two columns do not leave a large gap under them.
export const METRICS = { col: 206, gap: 48, node: 60, row: 10, head: 32, block: 20, band: 520 }
// Chữ lớn: 64px targets and room for 20px text (DESIGN.md section 7).
export const LARGE_METRICS = { col: 300, gap: 72, node: 96, row: 16, head: 52, block: 32, band: 720 }

/**
 * Boxes and lines for the four columns of the graph: old wards, new wards, services, documents (articles are not drawn: the
 * detail panel lists them). Documents are ordered by the mean position of the services that cite them, and the lines
 * leaving a service or reaching a document are spread a few px apart. With several new wards, only the old wards asked for show and the others fold into one group per new ward, which
 * `open` (new ward ids) unfolds; with one new ward every old ward shows.
 * `links` are the logical pairs for `related`; `edges` the drawn curves; the new wards reach the services through `trunk`.
 */
export function graphLayout(view, { open = new Set(), metrics = METRICS } = {}) {
  const m = metrics
  const xs = [0, 1, 2, 3].map((c) => c * (m.col + m.gap))
  const nodes = []
  const links = []
  const at = new Map()
  const place = (n) => { nodes.push(n); at.set(n.key, n); return n }
  const merges = view.merges ?? []
  const areasOf = new Map()
  for (const { area, olds } of merges) for (const o of olds) areasOf.set(o.id, [...(areasOf.get(o.id) ?? []), area.name])

  let y = m.head
  const placed = new Set()
  for (const { area, olds } of merges) {
    const unfolded = merges.length === 1 || open.has(area.id)
    const shown = olds.filter((o) => (unfolded || o.hit) && !placed.has(o.id))
    const hidden = olds.filter((o) => !o.hit).length
    const rows = shown.length + (merges.length > 1 && hidden > 0 ? 1 : 0)
    const block = Math.max(m.node, rows * (m.node + m.row) - m.row)
    shown.forEach((o, i) => {
      placed.add(o.id)
      const aria = [o.name, o.district, o.hit && 'tên bạn tìm', `nay thuộc ${areasOf.get(o.id).join(' và ')}`].filter(Boolean).join(', ')
      place({ key: o.id, kind: 'old', x: xs[0], y: y + i * (m.node + m.row), w: m.col, h: m.node, name: o.name, note: o.district, href: o.href, hit: o.hit, split: o.splitInto > 1 ? o.splitInto : 0, aria })
    })
    if (rows > shown.length) {
      const label = unfolded ? `Thu gọn ${hidden} phường/xã cũ` : `${shown.length ? '+' : ''}${hidden} phường/xã cũ${shown.length ? ' khác' : ''}`
      place({ key: `group:${area.id}`, kind: 'group', area: area.id, x: xs[0], y: y + shown.length * (m.node + m.row), w: m.col, h: m.node, label, note: `của ${area.name}`, open: unfolded })
      links.push([`group:${area.id}`, area.id])
    }
    // An old ward split between two new wards is drawn once, with a line to each.
    for (const o of olds) if (at.has(o.id)) links.push([o.id, area.id])
    place({ key: area.id, kind: 'area', x: xs[1], y: y + (block - m.node) / 2, w: m.col, h: m.node, name: area.name, note: area.code ? `Mã ${area.code}` : '', href: area.href, hit: area.hit, aria: [area.name, area.hit && 'tên bạn tìm'].filter(Boolean).join(', ') })
    y += block + m.block
  }

  const services = merges.length ? view.services ?? [] : []
  const docs = new Map()
  services.forEach((s, i) => {
    place({ key: s.id, kind: 'service', x: xs[2], y: m.head + i * (m.node + m.row), w: m.col, h: m.node, name: s.name, note: s.code, href: s.href, aria: `${s.name}, mã ${s.code}` })
    for (const a of merges) links.push([a.area.id, s.id])
    for (const d of s.documents) {
      if (!docs.has(d.id)) docs.set(d.id, { ...d, articles: new Map(), cited: [] })
      const doc = docs.get(d.id)
      doc.cited.push(i)
      for (const a of d.articles) doc.articles.set(a.id, a)
      links.push([s.id, d.id])
    }
  })
  // A document sits near the services that cite it, so its lines cross as little as possible; the sort is stable, so equal means keep the order they first appeared in.
  const centre = (d) => d.cited.reduce((sum, i) => sum + i, 0) / d.cited.length
  const ordered = [...docs.values()].sort((p, q) => centre(p) - centre(q))
  ordered.forEach((d, i) => {
    place({ key: d.id, kind: 'doc', x: xs[3], y: m.head + i * (m.node + m.row), w: m.col, h: m.node, name: d.code, note: d.title, count: d.articles.size, aria: `${d.code}${d.title ? `, ${d.title}` : ''}, ${d.articles.size} điều` })
  })

  const columns = [['old', 'group', 'area'], ['service'], ['doc']]
  const heights = columns.map((kinds) => Math.max(0, ...nodes.filter((n) => kinds.includes(n.kind)).map((n) => n.y + n.h - m.head)))
  const band = Math.min(Math.max(...heights), m.band)
  columns.forEach((kinds, c) => {
    const shift = Math.max(0, (band - heights[c]) / 2)
    for (const n of nodes) if (kinds.includes(n.kind)) n.y += shift
  })

  const mid = (n) => n.y + n.h / 2
  // Where the lines between a service and a document meet the boxes: each box splits its lines over a few px around its centre, ordered by the box at the other end.
  const cites = links.filter(([f, t]) => at.get(f)?.kind === 'service' && at.get(t)?.kind === 'doc')
  const spreadEnds = (self, far) => {
    const ends = new Map()
    const groups = new Map()
    for (const l of cites) groups.set(l[self], [...(groups.get(l[self]) ?? []), l])
    for (const [key, list] of groups) {
      const box = at.get(key)
      const step = Math.min(6, (box.h - 16) / Math.max(1, list.length - 1))
      list.sort((p, q) => at.get(p[far]).y - at.get(q[far]).y)
        .forEach((l, i) => ends.set(`${l[0]}|${l[1]}`, mid(box) + (i - (list.length - 1) / 2) * step))
    }
    return ends
  }
  const startY = spreadEnds(0, 1)
  const endY = spreadEnds(1, 0)
  const edges = links.filter(([f, t]) => !(at.get(f)?.kind === 'area' && at.get(t)?.kind === 'service'))
    .map(([from, to]) => {
      const a = at.get(from)
      const b = at.get(to)
      return { from, to, d: curve(a.x + a.w, startY.get(`${from}|${to}`) ?? mid(a), b.x, endY.get(`${from}|${to}`) ?? mid(b)) }
    })
  const areaNodes = nodes.filter((n) => n.kind === 'area')
  const serviceNodes = nodes.filter((n) => n.kind === 'service')
  const trunkX = xs[1] + m.col + m.gap / 2
  const ys = [...areaNodes, ...serviceNodes].map(mid)
  const trunk = {
    areas: areaNodes.map((n) => n.key), services: serviceNodes.map((n) => n.key), x: trunkX,
    y1: ys.length ? Math.min(...ys) : 0, y2: ys.length ? Math.max(...ys) : 0,
    stubs: [...areaNodes.map((n) => ({ key: n.key, d: curve(n.x + n.w, mid(n), trunkX, mid(n)) })), ...serviceNodes.map((n) => ({ key: n.key, d: curve(trunkX, mid(n), n.x, mid(n)) }))],
  }
  const unique = new Set([...docs.values()].flatMap((d) => [...d.articles.keys()]))
  const oldCount = new Set(merges.flatMap((g) => g.olds.map((o) => o.id))).size
  const heads = [`Phường/xã cũ (${oldCount})`, `Phường/xã mới (${merges.length})`, `Thủ tục (${services.length})`, `Văn bản (${docs.size}), điều luật (${unique.size})`]
    .map((label, c) => ({ x: xs[c], w: m.col, label }))
  const height = Math.max(m.head, ...nodes.map((n) => n.y + n.h)) + m.row
  return { width: xs[3] + m.col, height, heads, nodes, links, edges, trunk }
}
