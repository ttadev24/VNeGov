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
import { ROLES, moved } from './helpers.js'
import { branchSteps } from './workshop.js'
import { withOptional } from './workshopFlow.js'

// Same as app/server/flow.js STEP_CODE, RESERVED_STEPS, RESERVED_PREFIX and xmlChars (web/ may not import server/): change both together.
export const STEP_CODE = /^[a-z][a-z0-9-]{0,39}$/
export const RESERVED_STEPS = ['supplement', 'ai-notes', 'issue', 'xac-minh', 'start', 'end-approved', 'end-rejected']
export const RESERVED_PREFIX = 'svc-'
const xmlChars = (v) => String(v).replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')

// Same as app/server/layers.js MAX_STEPS and MAX_NAME: change both together.
export const MAX_STEPS = 12
export const MAX_NAME = 80

const isRecord = (v) => typeof v === 'object' && v !== null && !Array.isArray(v)
const plain = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd')

/**
 * A step code made from a name, not in taken. Same as app/server/readerChecks.js stepCodes, one name at a time: both
 * test files hold the same cases (STEP_CODE_CASES), so change both together.
 */
export function stepCode(name, taken = []) {
  const used = new Set(taken)
  let root = plain(name).toLowerCase().replace(/[^a-z0-9]+/g, '-')
  // A code starting with the process-id prefix cannot be fixed by a number suffix, so the prefix is dropped.
  while (root.replace(/^[^a-z]+/, '').startsWith(RESERVED_PREFIX)) root = root.replace(/^[^a-z]+/, '').slice(RESERVED_PREFIX.length)
  root = root.replace(/^[^a-z]+/, '').slice(0, 40).replace(/-+$/, '')
  if (!root || root === RESERVED_PREFIX.slice(0, -1)) root = 'buoc'
  const unusable = (c) => used.has(c) || RESERVED_STEPS.includes(c) || c.startsWith(RESERVED_PREFIX)
  let code = root
  // The final code is tested, not the root: a suffix can build a reserved name back ('svc' + '-2').
  for (let n = 2; unusable(code); n++) code = `${root.slice(0, 40 - String(n).length - 1).replace(/-+$/, '')}-${n}`
  return code
}

/**
 * Why a step name would be refused, as the server's flowErrors judges it: the text as typed, not cleaned first (the
 * reader's nameProblem cleans, which would refuse a name the server accepts). Both test files hold STEP_NAME_CASES.
 */
export function stepNameProblem(ten) {
  if (typeof ten !== 'string' || !ten.trim()) return 'Nhập tên bước'
  if (ten.length > MAX_NAME) return `Tên bước tối đa ${MAX_NAME} ký tự`
  // Flowable evaluates a user task's name, and dropping illegal characters could join "$" and "{".
  return /[$#]\{/.test(xmlChars(ten)) ? 'Tên bước không được chứa "${" hoặc "#{"' : null
}

/**
 * One React key per row. A saved draft may hold a duplicate, empty or non-string code, because PUT does not check the
 * flow; such a row falls back to its position, so two rows never share a key and the key is a usable HTML id.
 */
export function stepKeys(flow) {
  if (!Array.isArray(flow)) return []
  const seen = new Set()
  return flow.map((s, i) => {
    const ma = isRecord(s) ? s.ma : undefined
    if (typeof ma !== 'string' || !STEP_CODE.test(ma) || seen.has(ma)) return `i-${i}`
    seen.add(ma)
    return `s-${ma}`
  })
}

export const addProblem = (flow) => (flow.length >= MAX_STEPS ? `Luồng đã đủ ${MAX_STEPS} bước, tối đa của hệ thống` : null)

/** A new step before the last Lãnh đạo step, so the flow still ends on the signing; at the end when there is none. */
export function addStep(flow, { name = 'Bước mới', role = 'cong-chuc' } = {}) {
  if (addProblem(flow)) return flow
  const created = { ma: stepCode(name, flow.map((s) => s?.ma)), ten: name, vai: role, so_gio: 0 }
  const sign = flow.findLastIndex((s) => s?.vai === 'lanh-dao')
  const at = sign < 0 ? flow.length : sign
  return [...flow.slice(0, at), created, ...flow.slice(at)]
}

const inRange = (flow, i) => Number.isInteger(i) && i >= 0 && i < flow.length

/** The flow without step i; a flow of one step is returned as it is, since the server wants at least one. */
export const removeStep = (flow, i) => (flow.length <= 1 || !inRange(flow, i) ? flow : flow.filter((_, at) => at !== i))
export const moveStep = (flow, from, to) => moved(flow, from, to)

const setStep = (flow, i, change) => (inRange(flow, i) ? flow.map((s, at) => (at === i ? { ...s, ...change } : s)) : flow)
// The code stays when a step is renamed: it is the step's identity for the branch and for what is already running.
export const setStepName = (flow, i, ten) => setStep(flow, i, { ten })
export const setStepRole = (flow, i, vai) => setStep(flow, i, { vai })

const labelOf = (flow, ma) => {
  const found = flow.find((s) => s?.ma === ma)
  return typeof found?.ten === 'string' && found.ten !== '' ? found.ten : ma
}

/**
 * The draft with a new flow. A branch hung off a step that the edit makes an invalid anchor goes back to the default
 * (the key stays, the step is dropped) and the note says why. A branch whose step was already invalid before the edit
 * is left alone, as the middle column already flags it.
 */
export function withFlow(s, flow) {
  const before = s['x:flow']
  const branch = s['x:xacMinh']
  const ma = isRecord(branch) ? branch.buoc : undefined
  const wasAnchor = typeof ma === 'string' && branchSteps(before).some((o) => o.ma === ma)
  if (!wasAnchor || branchSteps(flow).some((o) => o.ma === ma)) return { s: { ...s, 'x:flow': flow }, note: '' }
  const { buoc: _, ...rest } = branch
  const kept = flow.some((o) => o?.ma === ma)
  const why = kept ? 'không còn là bước Công chức trước bước ký' : 'đã bị xóa'
  return {
    s: { ...s, 'x:flow': flow, 'x:xacMinh': rest },
    note: `Nhánh xác minh quay về mặc định (bước Công chức đầu tiên) vì bước «${labelOf(kept ? flow : before, ma)}» ${why}.`,
  }
}

/** Server errors written "Bước N: …" go to step N's row; the rest, and a step number past the list, stay with the flow. */
export function errorsByStep(errors, count) {
  const steps = Array.from({ length: count }, () => [])
  const rest = []
  for (const e of Array.isArray(errors) ? errors.map(String) : []) {
    const m = /^Bước (\d+): /.exec(e)
    const n = m ? Number(m[1]) : 0
    if (n >= 1 && n <= count) steps[n - 1].push(e.slice(m[0].length))
    else rest.push(e)
  }
  return { steps, rest }
}

const flowAndBranch = (s) => JSON.stringify([s['x:flow'], s['x:xacMinh']])

/**
 * The undo only while the draft is still exactly what the structural edit left, and for the same procedure: after
 * any later change the undo would erase it, so it is not offered.
 */
export function undoFor(undo, s) {
  if (!undo || !isRecord(s) || s.identifier !== undo.code) return null
  return flowAndBranch(s) === undo.after ? undo : null
}

/** The draft with the flow and the branch as they were; a branch the draft did not have is removed, not set to undefined. */
export const undone = (s, undo) => withOptional(withOptional(s, 'x:flow', undo.before.flow), 'x:xacMinh', undo.before.xacMinh)

const nameOf = (step) => {
  if (!isRecord(step)) return ''
  if (typeof step.ten === 'string' && step.ten.trim()) return step.ten
  return typeof step.ma === 'string' ? step.ma : ''
}

/**
 * The flow editor's sentence for a structural edit. `at` is the row the edit started from: a swap of two neighbours
 * leaves the same flow whichever of them was moved, so the flows alone cannot tell which step to name.
 */
export function editSaid(kind, before, after, at) {
  if (after === before) return kind === 'remove' ? `Chưa xóa bước ${at + 1}: luồng phải còn ít nhất một bước.` : ''
  if (kind === 'add') {
    const i = after.findIndex((s) => !before.includes(s))
    return `Đã thêm bước ${i + 1}: ${nameOf(after[i])}.`
  }
  const name = nameOf(before[at])
  if (kind === 'remove') return name ? `Đã xóa bước ${at + 1}: ${name}.` : `Đã xóa bước ${at + 1}.`
  if (kind === 'move') return `Đã chuyển bước ${name ? `«${name}»` : at + 1} tới vị trí ${after.indexOf(before[at]) + 1}.`
  if (kind === 'role') return `Đã đổi vai bước ${at + 1} thành ${ROLES[after[at]?.vai] ?? after[at]?.vai}.`
  return ''
}

/**
 * Where focus goes once the edited list has rendered, as { field, at } with field 'name', 'up', 'down' or 'add'. A
 * button that the move has just disabled would drop focus to the page, so the other arrow takes it.
 */
export function focusTarget({ field, at }, count) {
  if (field === 'name') return at < count ? { field, at } : { field: 'add' }
  if (field === 'up' && at <= 0) return { field: 'down', at }
  if (field === 'down' && at >= count - 1) return { field: 'up', at }
  return field === 'add' ? { field } : { field, at }
}
