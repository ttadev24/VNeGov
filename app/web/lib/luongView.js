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
import { cardKey, nextKey } from './reader.js'

export const LUONG_IDLE = { status: 'idle', provider: null, lanes: [], steps: [], errors: [], refused: [], selected: null, error: null, prev: null, before: null }

// same as server/luong.js AI_TASKS (web may not import it)
export const AI_LANE = { id: 'tro-ly-ai', name: 'Trợ lý AI', color: 6 }
export const AI_TASKS = {
  'doc-giay': { label: 'Đọc giấy tờ', estimate: 'khoảng 2 phút' },
  'doi-chieu': { label: 'Đối chiếu thành phần hồ sơ', estimate: 'khoảng 1 phút' },
  soan: { label: 'Soạn kết quả, thông báo', estimate: 'khoảng 2 phút' },
}
const NO_TIME = { text: null, hours: null, days: null }
const withAiLane = (lanes) => (lanes.some((l) => l.id === AI_LANE.id) ? lanes : [...lanes, { ...AI_LANE }])

const EDITABLE = ['title', 'lane', 'kind', 'next']
const norm = (s) => String(s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim()
const snapshot = ({ prev, before, ...rest }) => rest
const prune = (s) => ({ ...s, lanes: s.lanes.filter((l) => s.steps.some((x) => x.lane === l.id)) })

const PLAIN = ['task', 'start', 'ai']
const forksBlind = (s, next) => PLAIN.includes(s.kind) && next.length >= 2 && !next.some((e) => e.label)

// same as server/luong.js unlabeledForks (web may not import it)
/** The question the badge on a fork with no label asks, also said in the text of the step. */
export const FORK_WORDS = 'Hồ sơ đi đường nào?'
export const unlabeledForks = (luong) => luong.steps.filter((s) => forksBlind(s, s.next)).map((s) => s.id)

// Same joining rule as the server's dropStep (web may not import it): every step before joins every step after,
// unless that would leave it forking without a label.
export function dropStep(state, id) {
  const gone = state.steps.find((s) => s.id === id)
  if (!gone) return state
  const after = gone.next.map((e) => e.to).filter((to) => to !== id)
  const steps = state.steps.filter((s) => s.id !== id).map((s) => {
    const edge = s.next.find((e) => e.to === id)
    if (!edge) return s
    const next = s.next.filter((e) => e.to !== id)
    const joined = [...next]
    for (const to of after) if (to !== s.id && !joined.some((e) => e.to === to)) joined.push(edge.label ? { to, label: edge.label } : { to })
    return { ...s, next: forksBlind(s, joined) ? next : joined }
  })
  return prune({ ...state, steps, selected: state.selected === id ? null : state.selected })
}

function withLane(state, patch) {
  const name = norm(patch.newLane)
  if (!name) return { base: state, patch }
  const found = state.lanes.find((l) => norm(l.name).toLowerCase() === name.toLowerCase())
  if (found) return { base: state, patch: { ...patch, lane: found.id } }
  let n = state.lanes.length + 1
  while (state.lanes.some((l) => l.id === `lane-${n}`)) n++
  const color = [0, 1, 2, 3, 4, 5, 6, 7].find((c) => !state.lanes.some((l) => l.color === c)) ?? state.lanes.length % 8
  const lane = { id: `lane-${n}`, name, color }
  return { base: { ...state, lanes: [...state.lanes, lane] }, patch: { ...patch, lane: lane.id } }
}

const change = (state, id, fn) => state.steps.some((s) => s.id === id)
  ? { ...state, steps: state.steps.map((s) => (s.id === id ? fn(s) : s)) }
  : state

/**
 * Events from the stream: start, step, reset, done, error; from a save or submit: saved { errors }. Events from the officer: select, keep, edit, drop, undo.
 * `edit` without `patch` only asks the UI to open the form and changes nothing. Undo goes back one user action.
 */
export function luongReducer(state, event) {
  switch (event.t) {
    // `before` is the last good luong: a failed run puts it back. `fresh` (a first sketch) starts from an empty chart.
    case 'start': return { ...state, ...(event.fresh ? { steps: [], lanes: [] } : {}), before: { steps: state.steps, lanes: state.lanes }, status: 'streaming', provider: event.provider ?? null, error: null, prev: null }
    case 'step': return { ...state, steps: [...state.steps, event.step] }
    case 'reset': return { ...state, steps: [], lanes: [], provider: event.provider ?? state.provider }
    case 'done': {
      const { luong, errors = [], refused = [], provider } = event
      const selected = luong.steps.some((s) => s.id === state.selected) ? state.selected : null
      return { ...state, ...luong, status: 'done', provider: provider ?? state.provider, errors, refused, selected, error: null, prev: null, before: null }
    }
    // The chart goes back to the last good luong, which stays editable; only a run with nothing to go back to is an error state.
    case 'error': {
      const good = state.before ?? state
      return { ...state, ...state.before, before: null, status: good.steps.length ? 'done' : 'error', error: { code: event.code, message: event.message } }
    }
    case 'saved': return { ...state, errors: event.errors ?? [] }
    case 'select': return { ...state, selected: event.id }
    case 'undo': return state.prev ? { ...state.prev, prev: null } : state
    case 'keep': {
      // `wasEdited` marks a step the officer had edited before the auto-fix reopened it: keeping it restores that, so the
      // server does not compare the officer's typed time with the source line.
      const next = change(state, event.id, (s) => {
        if (s.status !== 'ai' && s.status !== 'unsourced') return s
        const { wasEdited, ...rest } = s
        return { ...rest, status: wasEdited ? 'edited' : 'kept' }
      })
      return next === state ? state : { ...next, errors: [], prev: snapshot(state) }
    }
    case 'edit': {
      if (!event.patch) return state
      // `newLane` is a lane name typed by the officer: an existing lane of that name is reused, else one is added.
      const { base, patch } = withLane(state, event.patch)
      const toAi = patch.kind === 'ai'
      const fromAi = (s) => s.kind === 'ai' && 'kind' in patch && !toAi
      const human = base.lanes.find((l) => l.id !== AI_LANE.id)?.id
      const next = change(toAi ? { ...base, lanes: withAiLane(base.lanes) } : base, event.id, (s) => {
        const fields = Object.fromEntries(EDITABLE.filter((k) => k in patch).map((k) => [k, patch[k]]))
        // A new time text has no number until the server reads it again, so the old one must not stay on screen.
        const time = typeof patch.time?.text === 'string'
          ? (patch.time.text === s.time?.text ? s.time : { text: patch.time.text, hours: null, days: null })
          : s.time
        const out = { ...s, ...fields, time, status: 'edited' }
        if (toAi) {
          const does = patch.does ?? (s.kind === 'ai' ? s.does : 'doc-giay')
          return { ...out, does, lane: AI_LANE.id, time: AI_TASKS[does] ? { text: AI_TASKS[does].estimate, hours: null, days: null } : time }
        }
        if (fromAi(s)) {
          const { does, ...rest } = out
          return { ...rest, lane: patch.lane ?? human ?? s.lane }
        }
        return out
      })
      return !state.steps.some((s) => s.id === event.id) ? state : { ...prune(next), errors: [], prev: snapshot(state) }
    }
    case 'toAi': {
      const step = state.steps.find((s) => s.id === event.id)
      if (!step || (step.kind !== 'task' && step.kind !== 'decision') || !AI_TASKS[event.does]) return state
      const ofId = new Map(state.steps.map((s) => [s.id, s]))
      const gated = step.next.length > 0 && step.next.every((e) => ofId.get(e.to)?.kind === 'gate')
      let n = 1
      while (ofId.has(`g${n}`)) n++
      const gate = { id: `g${n}`, kind: 'gate', title: 'Xác nhận kết quả AI', lane: step.lane, next: step.next, time: { ...NO_TIME }, status: 'edited', src: { source: null, from: null, to: null, quote: '' } }
      const ai = { ...step, kind: 'ai', does: event.does, lane: AI_LANE.id, time: { text: AI_TASKS[event.does].estimate, hours: null, days: null }, status: 'edited', ...(gated ? {} : { next: [{ to: gate.id }] }) }
      const steps = state.steps.map((s) => (s.id === event.id ? ai : s))
      return { ...prune({ ...state, lanes: withAiLane(state.lanes), steps: gated ? steps : [...steps, gate] }), errors: [], prev: snapshot(state) }
    }
    case 'drop': {
      const next = dropStep(state, event.id)
      return next === state ? state : { ...next, errors: [], prev: snapshot(state) }
    }
    default: return state
  }
}

export const canSubmit = (state) => state.status === 'done' && state.steps.length > 0 && state.errors.length === 0
  && state.steps.every((s) => s.status === 'kept' || s.status === 'edited')

/** A number the Vietnamese way: «0,5», «20,5». */
export const viNum = (n) => n.toLocaleString('vi-VN', { maximumFractionDigits: 2 })

export const headLines = ({ hours, missing, aiSteps, gates }) => [
  `Tổng ${viNum(hours)} giờ làm việc${missing ? ` (${missing} bước chưa ghi thời gian)` : ''}`,
  aiSteps.length ? `AI làm bước ${aiSteps.join(', ')}` : '',
  gates ? `${gates} chỗ cán bộ xác nhận` : '',
].filter(Boolean)

const hoursOf = (s) => s.time?.hours ?? (s.time?.days != null ? s.time.days * 8 : null)

/** Main path = from `start`, first branch of every step that is not yet on the path; hours of the steps with a number, slowest of all steps. */
export function pathSummary({ steps = [] }) {
  const byId = new Map(steps.map((s) => [s.id, s]))
  let hours = 0
  let missing = 0
  const aiSteps = []
  const seen = new Set()
  // The first branch that does not lead back onto the path: a «quay lại» branch listed first must not end it early.
  const onward = (s) => byId.get(s.next?.find((e) => byId.has(e.to) && !seen.has(e.to))?.to)
  for (let s = steps.find((x) => x.kind === 'start'); s && !seen.has(s.id); s = onward(s)) {
    seen.add(s.id)
    if (s.kind === 'ai') { aiSteps.push(steps.indexOf(s) + 1); continue }
    const h = hoursOf(s)
    if (h === null) missing++
    else hours += h
  }
  let slowest = null
  let max = -1
  for (const s of steps) {
    const h = s.kind === 'ai' ? null : hoursOf(s)
    if (h !== null && h > max) { max = h; slowest = s.id }
  }
  return { hours, missing, slowest, aiSteps, gates: steps.filter((s) => s.kind === 'gate').length }
}

const STATUS = { ai: 'AI đề xuất', unsourced: 'chưa có câu gốc', kept: 'đã giữ', edited: 'đã sửa' }

export function stepsText({ steps = [], lanes = [] }) {
  const blind = new Set(unlabeledForks({ steps }))
  const no = new Map(steps.map((s, i) => [s.id, i + 1]))
  return steps.map((s, i) => {
    const h = s.time?.hours
    const d = s.time?.days
    const time = h != null ? `${viNum(h)} giờ` : d != null ? `${viNum(d)} ngày` : s.time?.text
    const to = s.next.filter((e) => no.has(e.to)).map((e) => `Bước ${no.get(e.to)}${e.label ? ` (${e.label})` : ''}`)
    const lane = lanes.find((l) => l.id === s.lane)?.name ?? s.lane
    const head = s.kind === 'ai' ? [`Bước ${i + 1}, AI: ${AI_TASKS[s.does]?.label ?? s.title}`]
      : s.kind === 'gate' ? [`Bước ${i + 1}, cổng người chốt`, lane] : [`Bước ${i + 1}`, lane]
    return [...head, time, STATUS[s.status], to.length && `tiếp theo ${to.join(', ')}`, blind.has(s.id) && FORK_WORDS]
      .filter(Boolean).join(', ')
  })
}

/** Steps of the lane whose name holds «một cửa»: the ones a citizen meets. */
export function citizenSteps({ steps = [], lanes = [] }) {
  const ids = new Set(lanes.filter((l) => norm(l.name).toLowerCase().includes('một cửa')).map((l) => l.id))
  return steps.filter((s) => ids.has(s.lane)).map((s) => {
    const note = s.time?.text
    return note ? { title: s.title, note } : { title: s.title }
  })
}

/**
 * A key on the focused step -> a reducer event, or null. `event` is { key, onCard, modified, composing, editing }.
 * Enter keeps, E/F2 asks to edit, Delete drops, arrows move the selection in step order.
 */
export function luongKey({ editing, ...event }, state) {
  const id = state.selected
  const act = cardKey({ ...event, ready: id !== null && state.status === 'done', state: editing ? 'editing' : 'rest', pending: false, blocked: false, flagged: false })
  if (act === 'up' || act === 'down') {
    const to = nextKey(state.steps.map((s) => s.id), id, act)
    return to === null ? null : { t: 'select', id: to }
  }
  return { confirm: { t: 'keep', id }, edit: { t: 'edit', id }, drop: { t: 'drop', id } }[act] ?? null
}

/** Words cut into at most `lines` lines of `max` characters; what does not fit ends in an ellipsis (the panel has the whole title). */
export function wrap(text, max, lines) {
  const rows = []
  let row = ''
  for (const word of String(text).split(/\s+/).filter(Boolean)) {
    const joined = row ? `${row} ${word}` : word
    if (joined.length <= max) { row = joined; continue }
    if (row) rows.push(row)
    row = word
  }
  if (row) rows.push(row)
  const cut = (r, room) => (r.length > room ? `${r.slice(0, room - 1)}…` : r)
  if (rows.length <= lines) return rows.map((r) => cut(r, max))
  return rows.slice(0, lines).map((r, i) => (i === lines - 1 ? cut(`${r}…`, max) : r))
}

/** The ruler over the chart: the hours of the main path, a tick every 8 hours named in days, and the sentence that says it. */
export function hoursRuler(luong) {
  const { hours: total, slowest } = pathSummary(luong)
  const marks = Array.from({ length: Math.floor(total / 8) }, (_, i) => ({ at: (i + 1) * 8, label: `${i + 1} ngày` }))
  const name = luong.steps.find((s) => s.id === slowest)?.title
  const text = `Đường chính mất khoảng ${viNum(total)} giờ làm việc${name ? `; bước tốn nhất: "${name}"` : ''}`
  return { total, marks, text }
}
