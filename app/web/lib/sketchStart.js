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
import { CARDS, cardState } from './board.js'

export { LABELS, guessLabel, relabel } from './docLabels.js'

export const JOBS = [
  { id: 'thong-tin', label: 'Thông tin chung và giấy tờ' },
  { id: 'to-khai', label: 'Tờ khai' },
  { id: 'quy-trinh', label: 'Quy trình' },
  { id: 'quy-tac', label: 'Quy tắc' },
]

export const JOB_STEPS = { 'thong-tin': ['thong-tin', 'giay-to'], 'to-khai': ['giay-to'], 'quy-trinh': ['quy-trinh'], 'quy-tac': ['quy-tac'] }

/** The parts of the procedure worked on by the jobs whose status is one of `statuses`. */
export const jobParts = (jobs, ...statuses) => new Set(
  Object.entries(JOB_STEPS).filter(([id]) => statuses.includes(jobs[id]?.status)).flatMap(([, parts]) => parts),
)

/**
 * The parts still with the sketch, running or failed, as lines of work left. Only this flow counts them: its board has no
 * other thing that holds «Trình duyệt» shut for a failed job.
 */
export const jobTodo = (ctx) => CARDS.filter(({ id }) => ctx.busy.has(id) || ctx.failed.has(id))
  .map(({ id, label }) => ({ part: id, text: `${label}: ${cardState(id, ctx).text}` }))

export function sketchArticles(citations, legislation, max = 3) {
  const ok = new Set(citations.filter((c) => c.status === 'ok').map((c) => c.id))
  return legislation.filter((id) => ok.has(id)).slice(0, max)
}

export function jobLines(jobs) {
  return JOBS.map(({ id, label }) => ({ id, label, status: jobs[id]?.status ?? 'idle', text: jobs[id]?.text }))
}

export function canStart(jobs, id) {
  const s = jobs[id]?.status
  return s !== 'busy' && s !== 'wait'
}
