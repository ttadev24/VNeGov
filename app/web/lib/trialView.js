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
import { viNum } from './luongView.js'

const WORK_HOURS = (n) => `${viNum(n)} giờ làm việc`

/**
 * Replays a run's log on the presentation clock (1 work hour = 1 second at x1).
 * An entry shows once the clock reaches its `hours`. `hours` is that of the last shown entry.
 * `waiting` ({ stepId }) marks the step the run waits at: it is `now` once every logged entry shows.
 */
export function replay(log, { elapsedMs, speed, waiting = null }) {
  const clock = (elapsedMs * speed) / 1000
  let shown = 0
  while (shown < log.length && log[shown].hours <= clock) shown++
  const runState = {}
  for (const e of log) runState[e.stepId] = 'todo'
  if (waiting?.stepId) runState[waiting.stepId] ??= 'todo'
  for (let i = 0; i < shown; i++) runState[log[i].stepId] = 'done'
  if (shown > 0) runState[log[shown - 1].stepId] = 'now'
  if (waiting?.stepId && shown === log.length && shown > 0) {
    runState[log[shown - 1].stepId] = 'done'
    runState[waiting.stepId] = 'now'
  }
  return { hours: shown > 0 ? log[shown - 1].hours : 0, shown, runState }
}

/** The five rows of the result table, values as Vietnamese display text. `titleOf(stepId)` names a step. */
export function resultRows(result, { titleOf }) {
  const { hours, aiSteps, aiMinutes, slowest, overdueFrom, gates } = result
  return [
    { key: 'hours', label: 'Tổng giờ làm việc', value: WORK_HOURS(hours) },
    { key: 'ai', label: 'Giờ AI làm thay', value: `${viNum(aiMinutes)} phút (${aiSteps} việc)` },
    { key: 'slowest', label: 'Bước lâu nhất', value: slowest ? `${titleOf(slowest.stepId)} (${WORK_HOURS(slowest.hours)})` : 'Không có' },
    overdueFrom
      ? { key: 'overdue', label: 'Bước vượt thời hạn', value: titleOf(overdueFrom), danger: true }
      : { key: 'overdue', label: 'Bước vượt thời hạn', value: 'Không có' },
    { key: 'gates', label: 'Số cổng đã qua', value: String(gates) },
  ]
}

/**
 * Where the chart's own viewport should scroll so a box is in view: `box` is in the chart's content coordinates, `view` is the
 * viewport's scroll position and size. An axis the box already fits in keeps its scroll; on the other the box is centred.
 * Returns null when the box is in view already.
 */
export function scrollToBox(box, view) {
  const axis = (start, size, scroll, span) => {
    if (start >= scroll && start + size <= scroll + span) return null
    return Math.max(0, Math.round(start + size / 2 - span / 2))
  }
  const left = axis(box.left, box.width, view.left, view.width)
  const top = axis(box.top, box.height, view.top, view.height)
  if (left === null && top === null) return null
  return { left: left ?? view.left, top: top ?? view.top }
}

/** The warning on «Rà và trình» when the newest finished run is not of the workflow being submitted. */
export const trialWarning = (latest) => (latest?.matches ? null : 'Chưa chạy thử bản quy trình này')

/**
 * The server ids of the dropped files, uploading only the ones `known` (file -> id) has no id for yet: after an upload fails
 * halfway, «Thử lại» does not upload the first files again, which would hit the five-file limit on the server.
 */
export async function uploadIds(files, known, put) {
  const ids = []
  for (const file of files) {
    if (!known.has(file)) known.set(file, await put(file))
    ids.push(known.get(file))
  }
  return ids
}
