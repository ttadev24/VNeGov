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
import { evidence, normText } from './readerChecks.js'
import { parseTime } from './qtnb.js'

export const MAX_STEPS = 40
export const MAX_LANES = 8

const KINDS = ['start', 'task', 'decision', 'end', 'ai', 'gate']
const COLORS = [0, 1, 2, 3, 4, 5, 7] // colour 6 is the AI lane's alone
export const AI_LANE = { id: 'tro-ly-ai', name: 'Trợ lý AI', color: 6 }
export const AI_TASKS = {
  'doc-giay': { label: 'Đọc giấy tờ', estimate: 'khoảng 2 phút' },
  'doi-chieu': { label: 'Đối chiếu thành phần hồ sơ', estimate: 'khoảng 1 phút' },
  soan: { label: 'Soạn kết quả, thông báo', estimate: 'khoảng 2 phút' },
}
// A luong sent by the browser may be malformed: arrays are arrays, steps are objects, `next` is a list of edges.
const shape = (luong) => ({
  ...luong,
  lanes: (Array.isArray(luong?.lanes) ? luong.lanes : []).filter((l) => l && typeof l === 'object'),
  steps: (Array.isArray(luong?.steps) ? luong.steps : []).filter((s) => s && typeof s === 'object').map((s) => ({ ...s, next: edgesOf(s.next) })),
})
/** A step the AI may not rewrite: kept or typed by the officer, also while the auto-fix has a typed one open for review again. */
export const isLocked = (s) => s.status === 'kept' || s.status === 'edited' || s.wasEdited === true
const label = (s) => `«${s.title ?? s.id}»`
const laneKey = (name) => normText(name).toLowerCase()

/** Lane name -> ASCII slug, made unique among the lanes already taken. */
function slug(name, taken) {
  const base = normText(name).normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'lan'
  let id = base
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`
  return id
}

/** The id of the lane a role name or lane id points to; a name seen for the first time adds a lane (mutates `lanes`). */
function laneFor(lanes, value) {
  const name = normText(value)
  if (!name) return null
  if (value === AI_LANE.id || laneKey(name) === laneKey(AI_LANE.name)) {
    if (!lanes.some((l) => l.id === AI_LANE.id)) lanes.push({ ...AI_LANE })
    return AI_LANE.id
  }
  const found = lanes.find((l) => l.id === value) ?? lanes.find((l) => laneKey(l.name) === laneKey(name))
  if (found) return found.id
  const lane = { id: slug(name, new Set(lanes.map((l) => l.id))), name, color: COLORS[lanes.filter((l) => l.id !== AI_LANE.id).length % COLORS.length] }
  lanes.push(lane)
  return lane.id
}

/**
 * Cells of a table row are joined by " | ". The one cell that parseTime reads as a number gives hours or days;
 * none or several give nulls, and `text` is the first cell that speaks of time («giờ», «ngày», «hẹn»), else null.
 */
export function stepTime(quoteLineText) {
  const cells = String(quoteLineText ?? '').split(/\s\|\s/).map((c) => c.trim())
  const numeric = cells.filter((c) => { const t = parseTime(c); return t.hours !== null || t.days !== null })
  if (numeric.length === 1) return { text: numeric[0], ...parseTime(numeric[0]) }
  return { text: cells.find((c) => /giờ|ngày|hẹn/i.test(c)) ?? null, hours: null, days: null }
}

/** The time a step may carry when it points at `rows` of its source: read from them if the lane's role is named there, else nothing (as checkStep does). */
export function sourcedTime(laneName, rows) {
  const joined = rows.join(' | ')
  return laneName && laneKey(joined).includes(laneKey(laneName)) ? stepTime(joined) : { text: null, hours: null, days: null }
}

export const edgesOf = (next) => (Array.isArray(next) ? next : []).map((e) => (typeof e === 'string' ? { to: e } : e))
  .filter((e) => e && typeof e.to === 'string' && e.to)
  .map((e) => (typeof e.label === 'string' && e.label.trim() ? { to: e.to, label: normText(e.label) } : { to: e.to }))

/**
 * One step as the AI sent it -> a step of the spec. `lane` stays the role name until mergeLanes. Broken data gives
 * `unsourced`, never an error; an empty title gives null (the step is dropped).
 */
export function checkStep(raw, { sources = [] } = {}) {
  const r = raw && typeof raw === 'object' ? raw : {}
  const title = normText(r.title)
  if (!title) return null
  const quote = typeof r.quote === 'string' ? normText(r.quote) : ''
  const source = sources.find((s) => s.id === r.source)
  const found = source && quote ? evidence(quote, source.lines) : { status: 'missing', span: null }
  const isAi = r.kind === 'ai' && Object.hasOwn(AI_TASKS, r.does)
  const lane = isAi ? AI_LANE.name : normText(r.lane) || null
  const matched = found.status !== 'missing'
  const rows = matched ? source.lines.filter((l) => l.n >= found.span.from && l.n <= found.span.to).map((l) => l.text) : []
  const sourced = matched && lane !== null && laneKey(rows.join(' | ')).includes(laneKey(lane))
  const time = isAi ? { text: AI_TASKS[r.does].estimate, hours: null, days: null }
    : sourced ? stepTime(rows.join(' | ')) : { text: null, hours: null, days: null }
  return {
    id: String(r.id ?? ''),
    kind: r.kind === 'ai' ? (isAi ? 'ai' : 'task') : KINDS.includes(r.kind) ? r.kind : 'task',
    ...(isAi && { does: r.does }),
    title,
    lane,
    time,
    next: edgesOf(r.next),
    src: { source: source ? source.id : null, from: matched ? found.span.from : null, to: matched ? found.span.to : null, quote },
    status: sourced ? 'ai' : 'unsourced',
  }
}

/** Merges role names that differ only in case or spacing; lanes get ASCII ids and a colour by order of appearance. */
export function mergeLanes(steps) {
  const lanes = []
  return { steps: steps.map((s) => ({ ...s, lane: laneFor(lanes, s.lane) })), lanes }
}

const PLAIN = ['task', 'start', 'ai']
const forksBlind = (s, next) => PLAIN.includes(s.kind) && next.length >= 2 && !next.some((e) => e.label)

/** Ids of the task, start and ai steps that go to two or more steps while no branch has a label. */
export function unlabeledForks(luong) {
  return shape(luong).steps.filter((s) => forksBlind(s, s.next)).map((s) => s.id)
}

/** Rules of spec 6.5, one Vietnamese sentence per problem. Never throws on a broken graph. */
export function structureErrors(luong) {
  const { lanes, steps } = shape(luong)
  const errors = []
  const ids = new Set()
  for (const s of steps) {
    if (ids.has(s.id)) errors.push(`Hai bước trùng mã «${s.id}», cần sửa lại.`)
    ids.add(s.id)
  }
  const starts = steps.filter((s) => s.kind === 'start')
  if (starts.length !== 1) errors.push(`Cần đúng một bước bắt đầu, hiện có ${starts.length}.`)
  const ends = steps.filter((s) => s.kind === 'end')
  if (!ends.length) errors.push('Cần ít nhất một bước kết thúc.')
  if (steps.length > MAX_STEPS) errors.push(`Quy trình có ${steps.length} bước, tối đa ${MAX_STEPS}.`)
  if (lanes.length > MAX_LANES) errors.push(`Quy trình có ${lanes.length} làn, tối đa ${MAX_LANES}.`)

  const laneIds = new Set(lanes.map((l) => l.id))
  for (const s of steps) {
    if (!laneIds.has(s.lane)) errors.push(`Bước ${label(s)} chưa thuộc làn nào có thật.`)
    for (const e of s.next) if (!ids.has(e.to)) errors.push(`Bước ${label(s)} nối tới «${e.to}» không tồn tại.`)
    if (s.kind === 'ai') {
      if (s.lane !== AI_LANE.id) errors.push(`Bước ${label(s)} do AI làm phải nằm ở làn «${AI_LANE.name}».`)
      if (!Object.hasOwn(AI_TASKS, s.does)) errors.push(`Bước ${label(s)} giao cho AI một việc không có trong danh mục.`)
      const kinds = s.next.map((e) => steps.find((t) => t.id === e.to)?.kind)
      if (!kinds.length || kinds.some((k) => k !== undefined && k !== 'gate')) errors.push(`Bước ${label(s)} do AI làm phải dẫn thẳng tới một cổng người chốt.`)
    } else if (s.lane === AI_LANE.id) errors.push(`Bước ${label(s)} không do AI làm, không được nằm ở làn «${AI_LANE.name}».`)
    if (forksBlind(s, s.next)) errors.push(`Bước ${label(s)} rẽ sang ${s.next.length} bước nhưng không nhánh nào có nhãn: hồ sơ đi đường nào?`)
    if (s.kind === 'gate') {
      if (s.next.length < 1 || s.next.length > 4) errors.push(`Cổng ${label(s)} cần 1 đến 4 nhánh, hiện có ${s.next.length}.`)
      if (s.next.length > 1) for (const e of s.next) if (!e.label) errors.push(`Một nhánh của cổng ${label(s)} thiếu nhãn.`)
    }
    if (s.kind === 'decision') {
      if (s.next.length < 2 || s.next.length > 4) errors.push(`Bước rẽ nhánh ${label(s)} cần 2 đến 4 nhánh, hiện có ${s.next.length}.`)
      for (const e of s.next) if (!e.label) errors.push(`Một nhánh của bước ${label(s)} thiếu nhãn.`)
    }
  }

  const walk = (from, edges) => {
    const seen = new Set(from)
    for (const id of seen) for (const to of edges.get(id) ?? []) seen.add(to)
    return seen
  }
  const fwd = new Map(steps.map((s) => [s.id, s.next.map((e) => e.to)]))
  const back = new Map()
  for (const s of steps) for (const e of s.next) back.set(e.to, [...(back.get(e.to) ?? []), s.id])
  const fromStart = starts.length ? walk(starts.map((s) => s.id), fwd) : null
  const toEnd = ends.length ? walk(ends.map((s) => s.id), back) : null
  for (const s of steps) {
    if (fromStart && !fromStart.has(s.id)) errors.push(`Bước ${label(s)} không tới được từ bước bắt đầu.`)
    else if (toEnd && !toEnd.has(s.id)) errors.push(`Bước ${label(s)} không dẫn tới bước kết thúc nào.`)
  }
  return errors
}

const prune = (luong) => ({ ...luong, lanes: luong.lanes.filter((l) => luong.steps.some((s) => s.lane === l.id)) })

/** Removes a step and joins every step before it to every step after it; an empty lane goes with it. */
export function dropStep(input, id) {
  const luong = shape(input)
  const gone = luong.steps.find((s) => s.id === id)
  if (!gone) return luong
  const after = gone.next.map((e) => e.to).filter((to) => to !== id)
  const steps = luong.steps.filter((s) => s.id !== id).map((s) => {
    const edge = s.next.find((e) => e.to === id)
    if (!edge) return s
    const next = s.next.filter((e) => e.to !== id)
    const joined = [...next]
    for (const to of after) if (to !== s.id && !joined.some((e) => e.to === to)) joined.push(edge.label ? { to, label: edge.label } : { to })
    return { ...s, next: forksBlind(s, joined) ? next : joined }
  })
  return prune({ ...luong, steps })
}

/**
 * Applies the AI's edits to a workflow. A step that is locked (isLocked) is not touched: an op that tries goes to
 * `refused`, the others still apply. Added and edited steps are re-checked with checkStep against `sources`, so their
 * status is always `ai` or `unsourced` and their time comes from the document: an op cannot set `status`, `time` or
 * `src` itself. Ops (`lane` may be a lane id or a role name, a new name adds a lane):
 *   { op: 'add',  step }               a new step ({ id, title, lane, kind, next, source, quote }); its id must be free.
 *   { op: 'edit', id, patch }          patch may hold title, lane, kind, does, next, source, quote of an unlocked step.
 *   { op: 'drop', id }                 removes an unlocked step and joins its neighbours (dropStep).
 *   { op: 'link', from, to, label? }   adds an edge; from a locked step only to a step added by these ops.
 * @param {object} luong
 * @param {object[]} ops
 * @param {{ sources?: { id: string, lines: object[] }[] }} [ctx]
 * @returns {{ luong: object, refused: string[] }}
 */
export function applyOps(luong, ops, { sources = [] } = {}) {
  let cur = structuredClone(shape(luong))
  const original = new Set(cur.steps.map((s) => s.id))
  const refused = []
  const find = (id) => cur.steps.find((s) => s.id === id)
  const laneName = (v) => cur.lanes.find((l) => l.id === v)?.name ?? v
  const recheck = (id, base) => {
    const checked = checkStep({ ...base, id, lane: laneName(base.lane) }, { sources })
    return checked && { ...checked, lane: laneFor(cur.lanes, checked.lane) }
  }
  for (const o of Array.isArray(ops) ? ops : []) {
    const s = find(o?.id ?? o?.from)
    if (o?.op === 'add') {
      const step = o.step ?? {}
      const checked = step.id && !find(step.id) ? recheck(String(step.id), step) : null
      if (checked) cur.steps.push(checked)
      else refused.push(`Không thêm được bước «${step.title ?? ''}»: mã trống hoặc đã có, hoặc thiếu tên.`)
    } else if (o?.op === 'edit' || o?.op === 'drop') {
      if (!s) refused.push(`Không có bước «${o.id}».`)
      else if (isLocked(s)) refused.push(`Bước ${label(s)} đã được giữ, không sửa hoặc bỏ được.`)
      else if (o.op === 'drop') cur = dropStep(cur, s.id)
      else {
        const p = o.patch ?? {}
        const base = { title: s.title, lane: s.lane, kind: s.kind, next: s.next, source: s.src?.source, quote: s.src?.quote, does: s.does }
        for (const k of ['title', 'lane', 'kind', 'next', 'source', 'quote', 'does']) if (k in p) base[k] = p[k]
        // Leaving kind «ai» must not keep the AI lane: no human lane is known, so the step stays unplaced and structureErrors names it.
        if (base.kind !== 'ai' && (base.lane === AI_LANE.id || base.lane === AI_LANE.name)) base.lane = null
        const checked = recheck(s.id, base)
        if (checked) Object.assign(s, checked)
        else refused.push(`Bước ${label(s)} không sửa được: thiếu tên.`)
      }
    } else if (o?.op === 'link') {
      if (!s || !find(o.to)) refused.push(`Không nối được «${o.from}» tới «${o.to}».`)
      else if (isLocked(s) && original.has(o.to)) refused.push(`Bước ${label(s)} đã được giữ, chỉ được nối thêm tới bước mới.`)
      else if (!s.next.some((e) => e.to === o.to)) s.next.push(o.label ? { to: o.to, label: normText(o.label) } : { to: o.to })
    } else refused.push('Lệnh không hợp lệ.')
  }
  return { luong: prune(cur), refused }
}
