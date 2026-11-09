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
import { flowShape } from './flow.js'
import { clockOf } from './deadlines.js'

const BRANCH = { ma: 'xac-minh', ten: 'Xác minh' }
const validFlow = (flow) => Array.isArray(flow?.buoc) && flow.buoc.length > 0

/**
 * The step a case stands at, from the key of its open task and the keys of its finished tasks (latest first).
 * The AI notes task counts as the first clerk step; a task outside the flow (supplement) is skipped for the one before it.
 * Null when nothing fits, so the caller shows no path rather than a wrong one.
 */
export function currentStepOf({ flow, openKey, finishedKeys }) {
  if (!validFlow(flow)) return null
  const shape = flowShape(flow.buoc, flow.xacMinh)
  const known = new Set([...shape.steps.map((s) => s.ma), ...(flow.xacMinh ? [BRANCH.ma] : [])])
  for (const key of [openKey, ...finishedKeys]) {
    const step = key === 'ai-notes' ? shape.firstClerkStep : key
    if (known.has(step)) return step
  }
  return null
}

/**
 * While a worker runs between two steps (the AI notes after the desk) the case has no open task: it already stands at the step
 * after the one last finished. The last step, the verification branch and an unknown step stay where they are.
 */
export function stepAfter({ flow, step }) {
  if (!step || !validFlow(flow)) return step ?? null
  const codes = flowShape(flow.buoc, flow.xacMinh).steps.map((s) => s.ma)
  const at = codes.indexOf(step)
  return at >= 0 ? codes[Math.min(at + 1, codes.length - 1)] : step
}

function deadlineWords(clock, due, cal) {
  if (clock.state === 'qua-han') return 'Đã quá hạn, cán bộ đang xử lý.'
  const when = new Intl.DateTimeFormat('vi-VN', { timeZone: cal.tz, hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', hourCycle: 'h23' })
    .formatToParts(due).reduce((p, x) => ({ ...p, [x.type]: x.value }), {})
  // Whole minutes first, so 4.9999999 hours still reads as 5; then round down, so the words never promise more time than is left.
  const minutes = Math.round(clock.remainingHours * 60)
  const left = minutes >= cal.dayHours * 60 ? `${Math.floor(minutes / (cal.dayHours * 60))} ngày làm việc`
    : minutes >= 60 ? `${Math.floor(minutes / 60)} giờ làm việc` : 'dưới 1 giờ làm việc'
  return `Dự kiến xong trước ${when.hour}:${when.minute} ngày ${when.day}/${when.month}. Còn ${left}.${clock.state === 'sap-het' ? ' Sắp tới hạn.' : ''}`
}

/**
 * What the citizen sees of a case: its steps with a state each, a note, and the deadline in words.
 * Null when the flow, the deadline or the place of the case cannot be trusted; an approved case needs no place.
 */
export function progressOf({ flow, status, current, passedBranch, deadlineAt, now, cal }) {
  if (!validFlow(flow)) return null
  const approved = status === 'da-duyet'
  const shape = flowShape(flow.buoc, flow.xacMinh)
  const list = shape.steps.map((s) => ({ ma: s.ma, ten: s.ten ?? s.ma }))
  if (flow.xacMinh && (current === BRANCH.ma || passedBranch)) {
    list.splice(list.findIndex((s) => s.ma === shape.branchStep) + 1, 0, { ...BRANCH })
  }
  const at = list.findIndex((s) => s.ma === current)
  if (at < 0 && !approved) return null
  const due = new Date(deadlineAt)
  const open = status === 'dang-xu-ly'
  if (open && Number.isNaN(due.getTime())) return null

  const steps = list.map((s, i) => ({ ...s, state: approved || i < at ? 'done' : i > at ? 'todo' : status === 'tu-choi' ? 'stop' : 'now' }))
  const clock = open ? clockOf({ now, due }, cal) : null
  const text = open ? deadlineWords(clock, due, cal)
    : status === 'can-bo-sung' ? 'Đang chờ bạn bổ sung, thời gian chờ không tính vào hạn.' : null
  return { steps, note: status === 'can-bo-sung' ? 'cho-bo-sung' : status === 'tu-choi' ? 'tu-choi' : null, clock, text }
}

/** The whole sentence the older-user mode reads aloud for a case's progress. */
export function progressSentence(progress) {
  if (progress.note === 'tu-choi') return 'Hồ sơ của bạn chưa được duyệt.'
  if (progress.note === 'cho-bo-sung') return `Hồ sơ cần bạn bổ sung thêm. ${progress.text}`
  const here = progress.steps.find((s) => s.state === 'now')
  if (!here) return 'Hồ sơ của bạn đã được duyệt.'
  return `Hồ sơ của bạn đang ở bước ${here.ten}.${progress.text ? ` ${progress.text}` : ''}`
}
