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
import { cardKey, nextKey } from './reader.js'

export const LUONG_IDLE = { status: 'idle', provider: null, lanes: [], steps: [], errors: [], refused: [], selected: null, error: null, prev: null }

const EDITABLE = ['title', 'lane', 'kind', 'next']
const norm = (s) => String(s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim()
const snapshot = ({ prev, ...rest }) => rest
const prune = (s) => ({ ...s, lanes: s.lanes.filter((l) => s.steps.some((x) => x.lane === l.id)) })

// Same joining rule as the server's dropStep (web may not import it): every step before joins every step after.
function dropStep(state, id) {
  const gone = state.steps.find((s) => s.id === id)
  if (!gone) return state
  const after = gone.next.map((e) => e.to).filter((to) => to !== id)
  const steps = state.steps.filter((s) => s.id !== id).map((s) => {
    const edge = s.next.find((e) => e.to === id)
    if (!edge) return s
    const next = s.next.filter((e) => e.to !== id)
    for (const to of after) if (to !== s.id && !next.some((e) => e.to === to)) next.push(edge.label ? { to, label: edge.label } : { to })
    return { ...s, next }
  })
  return prune({ ...state, steps, selected: state.selected === id ? null : state.selected })
}

const change = (state, id, fn) => state.steps.some((s) => s.id === id)
  ? { ...state, steps: state.steps.map((s) => (s.id === id ? fn(s) : s)) }
  : state

/**
 * Events from the stream: start, step, reset, done, error. Events from the officer: select, keep, edit, drop, undo.
 * `edit` without `patch` only asks the UI to open the form and changes nothing. Undo goes back one user action.
 */
export function luongReducer(state, event) {
  switch (event.t) {
    case 'start': return { ...state, status: 'streaming', provider: event.provider ?? null, error: null, prev: null }
    case 'step': return { ...state, steps: [...state.steps, event.step] }
    case 'reset': return { ...state, steps: [], lanes: [] }
    case 'done': {
      const { luong, errors = [], refused = [], provider } = event
      const selected = luong.steps.some((s) => s.id === state.selected) ? state.selected : null
      return { ...state, ...luong, status: 'done', provider: provider ?? state.provider, errors, refused, selected, error: null, prev: null }
    }
    case 'error': return { ...state, status: 'error', error: { code: event.code, message: event.message } }
    case 'select': return { ...state, selected: event.id }
    case 'undo': return state.prev ? { ...state.prev, prev: null } : state
    case 'keep': {
      const next = change(state, event.id, (s) => (s.status === 'ai' || s.status === 'unsourced' ? { ...s, status: 'kept' } : s))
      return next === state ? state : { ...next, prev: snapshot(state) }
    }
    case 'edit': {
      if (!event.patch) return state
      const next = change(state, event.id, (s) => {
        const patch = Object.fromEntries(EDITABLE.filter((k) => k in event.patch).map((k) => [k, event.patch[k]]))
        const time = typeof event.patch.time?.text === 'string' ? { ...s.time, text: event.patch.time.text } : s.time
        return { ...s, ...patch, time, status: 'edited' }
      })
      return next === state ? state : { ...prune(next), prev: snapshot(state) }
    }
    case 'drop': {
      const next = dropStep(state, event.id)
      return next === state ? state : { ...next, prev: snapshot(state) }
    }
    default: return state
  }
}

export const canSubmit = (state) => state.status === 'done' && state.steps.length > 0 && state.errors.length === 0
  && state.steps.every((s) => s.status === 'kept' || s.status === 'edited')

const hoursOf = (s) => s.time?.hours ?? (s.time?.days != null ? s.time.days * 8 : null)

/** Main path = from `start`, first branch of every step; hours of the steps with a number, slowest of all steps. */
export function pathSummary({ steps = [] }) {
  const byId = new Map(steps.map((s) => [s.id, s]))
  let hours = 0
  let missing = 0
  const seen = new Set()
  for (let s = steps.find((x) => x.kind === 'start'); s && !seen.has(s.id); s = byId.get(s.next?.[0]?.to)) {
    seen.add(s.id)
    const h = hoursOf(s)
    if (h === null) missing++
    else hours += h
  }
  let slowest = null
  let max = -1
  for (const s of steps) {
    const h = hoursOf(s)
    if (h !== null && h > max) { max = h; slowest = s.id }
  }
  return { hours, missing, slowest }
}

const STATUS = { ai: 'AI đề xuất', unsourced: 'chưa có câu gốc', kept: 'đã giữ', edited: 'đã sửa' }

export function stepsText({ steps = [], lanes = [] }) {
  const no = new Map(steps.map((s, i) => [s.id, i + 1]))
  return steps.map((s, i) => {
    const h = s.time?.hours
    const d = s.time?.days
    const time = h != null ? `${h} giờ` : d != null ? `${d} ngày` : s.time?.text
    const to = s.next.filter((e) => no.has(e.to)).map((e) => `Bước ${no.get(e.to)}${e.label ? ` (${e.label})` : ''}`)
    return [`Bước ${i + 1}`, lanes.find((l) => l.id === s.lane)?.name ?? s.lane, time, STATUS[s.status], to.length && `tiếp theo ${to.join(', ')}`]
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
