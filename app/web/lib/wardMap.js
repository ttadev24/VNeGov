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

// A ward whose nearest neighbour is farther than this many degrees (about 55 km) is drawn in the inset, so one island
// does not shrink the mainland. The real data has one: Côn Đảo is 1.72 degrees from the next ward, every other ward is
// under 0.16 degrees from one.
export const OUTLIER_DEG = 0.5
// The whole lighting-up takes LIGHT_MS; one dot is lit for DOT_MS, so the last dot starts at LIGHT_MS - DOT_MS.
export const LIGHT_MS = 1200
export const DOT_MS = 400

const MAX_DELAY_MS = LIGHT_MS - DOT_MS
const ASPECT = 1.25
const MIN_CONTENT_HEIGHT = 24
const INSET_W = 96
const INSET_H = 40
const INSET_PAD = 8
const UNREADABLE = 'Chưa đọc được danh sách phường.'
// The page holds undefined until /public/areas answers and null when it failed: a list on its way is no failure.
const LOADING = 'Đang đọc danh sách phường…'

const round1 = (n) => Math.round(n * 10) / 10

export const listOf = (areas) => (Array.isArray(areas) ? areas.filter((a) => a !== null && typeof a === 'object') : [])

const isUsable = (a) => typeof a.lat === 'number' && Number.isFinite(a.lat) && typeof a.lon === 'number' && Number.isFinite(a.lon)

/**
 * Equirectangular fit of some points into a box: the offsets of each point from the middle of the box, and the height
 * the points actually span. An axis with no spread does not limit the scale; with no spread at all the point stays in the middle.
 */
function fit(points, availW, availH) {
  const lats = points.map((p) => p.lat)
  const cos = Math.cos((((Math.min(...lats) + Math.max(...lats)) / 2) * Math.PI) / 180)
  const xs = points.map((p) => p.lon * cos)
  const ys = points.map((p) => -p.lat)
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const limits = []
  if (maxX > minX) limits.push(availW / (maxX - minX))
  if (maxY > minY) limits.push(availH / (maxY - minY))
  const scale = limits.length > 0 ? Math.min(...limits) : 0
  const [midX, midY] = [(minX + maxX) / 2, (minY + maxY) / 2]
  return {
    offsets: points.map((_, i) => ({ dx: (xs[i] - midX) * scale, dy: (ys[i] - midY) * scale })),
    contentH: (maxY - minY) * scale,
  }
}

// Fewer than three usable wards have no "rest" to be far from, so nothing is an outlier there. If every ward is far
// from every other, there is no mainland to protect either, so all stay in the main frame.
function outliersOf(usable) {
  if (usable.length < 3) return []
  const far = usable.filter((a, i) =>
    usable.every((b, j) => i === j || Math.hypot(a.lat - b.lat, a.lon - b.lon) > OUTLIER_DEG),
  )
  return far.length === usable.length ? [] : far
}

/** The dot map of an instance's wards: pure layout in SVG units, never NaN, never changes its input. */
export function wardDots(areas, { width = 320, pad = 8 } = {}) {
  const list = listOf(areas)
  const usable = list.filter(isUsable)
  const missing = list.filter((a) => !isUsable(a)).map((a) => ({ code: a.code, name: a.name }))
  if (usable.length === 0) return { width, height: 0, dots: [], inset: null, missing }

  const outliers = new Set(outliersOf(usable))
  const main = usable.filter((a) => !outliers.has(a))
  const side = usable.filter((a) => outliers.has(a))

  const maxH = Math.round(width * ASPECT)
  const placed = fit(main, width - 2 * pad, maxH - 2 * pad)
  const mainHeight = Math.max(placed.contentH + 2 * pad, 2 * pad + MIN_CONTENT_HEIGHT)
  const mainDots = main.map((a, i) => ({ a, x: width / 2 + placed.offsets[i].dx, y: mainHeight / 2 + placed.offsets[i].dy }))

  // Delays spread from the centre of the mainland outwards, so the map lights up like a spreading rollout.
  const cx = mainDots.reduce((sum, d) => sum + d.x, 0) / mainDots.length
  const cy = mainDots.reduce((sum, d) => sum + d.y, 0) / mainDots.length
  const reach = Math.max(...mainDots.map((d) => Math.hypot(d.x - cx, d.y - cy)))
  const delayOf = (d) => (reach > 0 ? Math.round((Math.hypot(d.x - cx, d.y - cy) / reach) * MAX_DELAY_MS) : 0)

  const byArea = new Map(mainDots.map((d) => [d.a, { x: d.x, y: d.y, delayMs: delayOf(d), inset: false }]))
  let inset = null
  if (side.length > 0) {
    inset = { x: pad, y: round1(mainHeight), w: INSET_W, h: INSET_H, label: side.map((a) => a.name).join(', ') }
    const sidePlaced = fit(side, INSET_W - 2 * INSET_PAD, INSET_H - 2 * INSET_PAD)
    side.forEach((a, i) => {
      byArea.set(a, {
        x: pad + INSET_W / 2 + sidePlaced.offsets[i].dx,
        y: mainHeight + INSET_H / 2 + sidePlaced.offsets[i].dy,
        delayMs: MAX_DELAY_MS,
        inset: true,
      })
    })
  }

  const dots = usable.map((a) => {
    const d = byArea.get(a)
    return { code: a.code, name: a.name, x: round1(d.x), y: round1(d.y), delayMs: d.delayMs, inset: d.inset }
  })
  const height = round1(mainHeight + (inset ? INSET_H + pad : 0))
  return { width, height, dots, inset, missing }
}

/** The words around the map. Every value is a string or null; an empty or unreadable list gets one sentence and nothing else. */
export function wardMapLines(areas, phase) {
  const list = listOf(areas)
  if (areas === undefined) return { count: LOADING, scope: null, missing: null, table: null }
  if (list.length === 0) return { count: UNREADABLE, scope: null, missing: null, table: null }
  const lacking = list.filter((a) => !isUsable(a)).length
  const table = `Danh sách ${list.length} phường`
  return {
    count: phase === 'sap-nhan' ? `${list.length} phường sẽ nhận gói khi xuất bản` : `${list.length} phường nhận gói`,
    scope: 'Gói áp cho mọi phường của hệ thống này, không chọn riêng từng phường.',
    missing: lacking > 0 ? `${lacking} phường chưa có toạ độ nên không có chấm trên bản đồ; tên có trong bảng «${table}» bên dưới.` : null,
    table,
  }
}
