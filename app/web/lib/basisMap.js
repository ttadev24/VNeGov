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
import { formatDay } from './asOf.js'
import { curve } from './graphLines.js'

// The basis map of Kho tri thức (DESIGN.md section 5, Basis map). As on /do-thi the boxes and the lines come from the same
// numbers. Columns: procedures, knowledge entries, articles, and what the ended articles became. Only the codes, the links, what
// is folded and today decide where the first three stand, so changing the day on view never moves them.
const FOLD_ABOVE = 60
// The height of an article node for 1, 2 to 4, and 5 or more entries resting on it.
// Its own box sizes: /do-thi draws smaller boxes beside its detail panel, the basis map keeps the sizes it was drawn with.
const METRICS = { col: 232, node: 64, row: 12, head: 40, block: 24 }
const LARGE_METRICS = { col: 300, node: 96, row: 16, head: 52, block: 32 }
const HEIGHTS = [64, 80, 96]
const LARGE_HEIGHTS = [96, 120, 144]
// Worst first, as the server ranks the state of an entry.
const WORST = ['het-hieu-luc', 'chua-hieu-luc', 'sap-het', 'dang-dung']
const UNSURE = 'can-xac-minh'

// The day on view and the last day both count, as on the dashboard: days until the law that follows starts.
const daysLeft = (day, until) => Math.round((Date.parse(`${until}T00:00:00Z`) - Date.parse(`${day}T00:00:00Z`)) / 86_400_000) + 1
const middle = (n) => n.y + n.h / 2
const spoken = (...parts) => parts.filter(Boolean).join(', ')
// The group the entries of a procedure fold into; `g:-` holds those of none.
const groupKey = (code) => `g:${code ?? '-'}`
/** The key of the node of a knowledge entry, which is also how the screen names the chosen one. */
export const itemKey = (id) => `k:${id}`

// The words of a state on the day on view; nothing is written on what is simply in use.
function chipOf({ state, until, from, replacedBy }, asOf) {
  if (state === 'het-hieu-luc') return 'Cần rà lại'
  if (state === 'sap-het') return `Còn ${daysLeft(asOf, until)} ngày`
  if (state === 'chua-hieu-luc') return `Từ ${formatDay(from)}`
  if (state === 'da-thay') return replacedBy ? `thay bằng ${replacedBy}` : 'Đã thay'
  return ''
}
const wordsOf = (chip) => chip || 'Đang dùng'

// A procedure or a group takes the worst state of its entries still in the store, and the words of the entry that ends first.
function summaryOf(entries) {
  const live = entries.filter((e) => e.state !== 'da-thay')
  if (!live.length) return { state: 'da-thay', chip: 'Đã thay' }
  const state = WORST.find((s) => live.some((e) => e.state === s))
  const [first] = live.filter((e) => e.state === state).sort((a, b) => String(a.until).localeCompare(String(b.until)))
  return { state, chip: first.chip }
}

/**
 * Boxes and lines of the basis map for a graph of GET /api/knowledge/graph. Above 60 entries they fold into one group per
 * procedure (`g:<code>`, `g:-` for entries of no procedure): `open` holds the groups to unfold; a group with an entry that needs
 * review today starts unfolded and `closed` folds it. `links` are the [from, to] pairs for `related` and `nextKey`; `edges` the
 * drawn curves (`next` on those to "Nay là"); `nowIs` tells, for each ended article, what the table says it became.
 */
export function basisMap(graph, { open = new Set(), closed = new Set(), large = false } = {}) {
  // Columns stand closer than on /do-thi, so that "Nay là" is inside the box on a 1440px window.
  const m = { ...(large ? LARGE_METRICS : METRICS), gap: 48 }
  const heights = large ? LARGE_HEIGHTS : HEIGHTS
  const xs = [0, 1, 2, 3].map((c) => c * (m.col + m.gap))
  const nodes = []
  const links = []
  const at = new Map()
  const place = (column, y, n) => {
    const node = { h: m.node, note: '', ...n, x: xs[column], y, w: m.col }
    nodes.push(node)
    at.set(node.key, node)
    return node
  }
  const articles = new Map(graph.articles.map((a) => [a.id, a]))
  const basesOf = new Map(graph.items.map((i) => [i.id, []]))
  const restingOn = new Map()
  for (const [item, article] of graph.links) {
    basesOf.get(item).push(article)
    restingOn.set(article, [...(restingOn.get(article) ?? []), item])
  }

  // Every cited article has its place; only the entries still in the store count as resting on it.
  const replaced = new Set(graph.items.filter((i) => i.replacedBy).map((i) => i.id))
  const usesOf = (id) => (restingOn.get(id) ?? []).filter((item) => !replaced.has(item)).length

  const articleChip = (a) => chipOf({ state: a.status, until: a.until, from: a.from }, graph.asOf)

  const entryOf = (item) => {
    const later = basesOf.get(item.id).map((id) => articles.get(id)).filter((a) => a.status === 'chua-hieu-luc').map((a) => a.from).sort()
    const chip = chipOf({ state: item.status, until: item.until, from: later.at(-1), replacedBy: item.replacedBy }, graph.asOf)
    return { ...item, state: item.status, chip }
  }
  const entries = graph.items.map(entryOf)
  const folding = entries.length > FOLD_ABOVE
  const procedures = [...graph.services, { code: null }]

  let y = m.head
  for (const { code, name } of procedures) {
    const members = entries.filter((e) => e.serviceCode === code)
    if (!members.length) continue
    const key = groupKey(code)
    // Today, not the day on view: moving the day must not fold or unfold anything.
    const due = members.some((e) => !e.replacedBy && e.until && e.until < graph.today)
    const unfolded = !folding || (!closed.has(key) && (due || open.has(key)))
    const shown = unfolded ? members : []
    const rows = shown.length + (folding ? 1 : 0)
    const block = rows * (m.node + m.row) - m.row
    const from = code ? `s:${code}` : null
    const { state, chip } = summaryOf(members)
    if (code) {
      place(0, y + (block - m.node) / 2, { key: from, kind: 'service', title: name, note: code, state, chip, uses: members.length, aria: spoken(`Thủ tục ${code}`, name, wordsOf(chip), `${members.length} mục tri thức`) })
    }
    if (folding) {
      const title = `${members.length} mục tri thức`
      place(1, y, { key, kind: 'group', title, note: code ? `Thủ tục ${code}` : 'Không gắn thủ tục', state, chip, uses: members.length, open: unfolded, aria: spoken(code ? `Nhóm thủ tục ${code}` : 'Nhóm không gắn thủ tục', title, wordsOf(chip)) })
      if (from) links.push([from, key])
      if (!unfolded) for (const id of new Set(members.flatMap((e) => basesOf.get(e.id)))) links.push([key, `a:${id}`])
    }
    shown.forEach((e, i) => {
      const bases = basesOf.get(e.id)
      const own = itemKey(e.id)
      place(1, y + (i + (folding ? 1 : 0)) * (m.node + m.row), { key: own, kind: 'item', title: e.title, note: e.id, state: e.state, chip: e.chip, uses: bases.length, aria: spoken(e.id, e.title, wordsOf(e.chip), `${bases.length} căn cứ`) })
      if (from) links.push([from, own])
      for (const id of bases) links.push([own, `a:${id}`])
    })
    y += block + m.block
  }

  const lines = new Map(graph.crosswalk.filter((line) => restingOn.has(line.from)).map((line) => [line.from, line]))
  const nowIs = {}
  let ay = m.head
  // Only cited articles stand here: what the table adds to the graph has its own column, so it never pushes one of these down.
  for (const a of graph.articles.filter((x) => restingOn.has(x.id))) {
    const uses = usesOf(a.id)
    const chip = articleChip(a)
    const line = lines.get(a.id)
    const missing = !line && a.status === 'het-hieu-luc' && !graph.crosswalkFailed
    const unsure = line?.confidence === UNSURE
    // No target alone is no removal: a rule left to a decree may have none yet.
    const removed = Boolean(line) && !line.to.length && line.changes.every((c) => c === 'bo')
    const note = `${uses} mục dựa vào`
    const node = place(2, ay, { key: `a:${a.id}`, kind: 'article', h: heights[uses >= 5 ? 2 : uses >= 2 ? 1 : 0], title: a.label, note, state: a.status, chip, uses, unsure, aria: spoken(a.label, wordsOf(chip), note, removed && 'Đã bỏ', unsure && 'Cần xác minh', missing && 'Chưa có đối chiếu') })
    if (line || missing) nowIs[node.key] = { to: (line?.to ?? []).map((id) => `n:${id}`), changes: line?.changes ?? [], confidence: line?.confidence ?? null, removed, missing }
    ay += node.h + m.row
  }

  // "Nay là": each article once, level with the first one that became it, or under the one placed before it.
  const sources = new Map()
  for (const node of nodes.filter((n) => n.kind === 'article')) {
    for (const key of nowIs[node.key]?.to ?? []) {
      sources.set(key, [...(sources.get(key) ?? []), node])
      links.push([node.key, key])
    }
  }
  let ny = m.head
  for (const [key, from] of sources) {
    const a = articles.get(key.slice(2))
    const chip = articleChip(a)
    const unsure = from.some((n) => n.unsure)
    const node = place(3, Math.max(ny, from[0].y), { key, kind: 'next', title: a.label, state: a.status, chip, uses: usesOf(a.id), unsure, aria: spoken(`Nay là ${a.label}`, wordsOf(chip), `thay cho ${from.map((n) => n.title).join(' và ')}`, unsure && 'Cần xác minh') })
    ny = node.y + node.h + m.row
  }

  const edges = links.map(([from, to]) => {
    const a = at.get(from)
    const b = at.get(to)
    return { from, to, next: b.kind === 'next', d: curve(a.x + a.w, middle(a), b.x, middle(b)) }
  })
  const labels = ['Thủ tục', 'Mục tri thức', 'Điều luật', ...(lines.size ? ['Nay là'] : [])]
  const heads = labels.map((label, c) => ({ x: xs[c], w: m.col, label }))
  const height = Math.max(m.head, ...nodes.map((n) => n.y + n.h)) + m.row
  return { width: xs[heads.length - 1] + m.col, height, heads, nodes, links, edges, nowIs }
}

/** The node an arrow key leads to: up and down within a column, left and right to the linked node nearest in height; else `key`. */
export function nextKey(map, key, arrow) {
  const here = map.nodes.find((n) => n.key === key)
  if (!here) return key
  if (arrow === 'ArrowUp' || arrow === 'ArrowDown') {
    const column = map.nodes.filter((n) => n.x === here.x).sort((a, b) => a.y - b.y)
    return column[column.indexOf(here) + (arrow === 'ArrowUp' ? -1 : 1)]?.key ?? key
  }
  if (arrow !== 'ArrowLeft' && arrow !== 'ArrowRight') return key
  const [near, far] = arrow === 'ArrowRight' ? [0, 1] : [1, 0]
  const linked = new Set(map.links.filter((l) => l[near] === key).map((l) => l[far]))
  const distance = (n) => Math.abs(middle(n) - middle(here))
  return map.nodes.filter((n) => linked.has(n.key)).sort((a, b) => distance(a) - distance(b))[0]?.key ?? key
}

/** The node that stands for `key`: itself while it is drawn, else the group its entry is folded into; null when it is gone. */
export function standIn(graph, map, key) {
  const drawn = (k) => map.nodes.some((n) => n.key === k)
  if (drawn(key)) return key
  const entry = graph.items.find((i) => itemKey(i.id) === key)
  const group = entry && groupKey(entry.serviceCode)
  return group && drawn(group) ? group : null
}

/** The place of the last stop that `day` has reached, the first one for a day before them all. */
export const stopIndex = (stops, day) => Math.max(0, stops.findLastIndex((stop) => stop <= day))

/**
 * Where one step back leads from a day between two stops: the stop just passed, as the slider already shows that one and would
 * step over it. Null on a stop or before them all, where the slider's own step is right.
 */
export function stepBack(stops, day) {
  const passed = stops[stopIndex(stops, day)]
  return day > passed ? passed : null
}

const dayAfter = (day) => new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)

/** The days after `today`, up to `last`, on which the law of one of the articles changes: it starts, or the day after it ends. */
export function changeDays(articles, today, last) {
  const days = articles.flatMap((a) => [a.from, a.until && dayAfter(a.until)])
  return [...new Set(days.filter((day) => day && day > today && day <= last))].sort()
}

/** The days the scrubber stops at: today, then the first of each later month up to `until`. */
export function monthStops(today, until = '2027-12-31') {
  const [year, month] = today.split('-').map(Number)
  const stops = [today]
  // Date.UTC counts months from 0, so the month number of today is the month after it.
  for (let i = 0; ; i += 1) {
    const day = new Date(Date.UTC(year, month + i, 1)).toISOString().slice(0, 10)
    if (day > until) return stops
    stops.push(day)
  }
}
