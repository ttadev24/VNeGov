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
export const LABELS = [
  { id: 'to-khai', text: 'Mẫu tờ khai' },
  { id: 'quy-trinh', text: 'Quy trình nội bộ' },
  { id: 'quyet-dinh', text: 'Quyết định công bố' },
]

export const JOBS = [
  { id: 'thong-tin', label: 'Thông tin chung và giấy tờ' },
  { id: 'to-khai', label: 'Tờ khai' },
  { id: 'quy-trinh', label: 'Quy trình' },
  { id: 'quy-tac', label: 'Quy tắc' },
]

export const JOB_STEPS = { 'thong-tin': ['thong-tin', 'giay-to'], 'to-khai': ['giay-to'], 'quy-trinh': ['quy-trinh'], 'quy-tac': ['quy-tac'] }

export function guessLabel(name) {
  const n = String(name).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').toLowerCase()
  if (/to-khai|to khai|mau/.test(n)) return 'to-khai'
  if (/\bqt\b|quy-trinh|quy trinh/.test(n)) return 'quy-trinh'
  return 'quyet-dinh'
}

// Only one file may be the form: the older one falls back to its guess (or quyet-dinh).
export function relabel(files, i, label) {
  let moved = null
  const next = files.map((f, j) => {
    if (j === i) return { ...f, label }
    if (label === 'to-khai' && f.label === 'to-khai') {
      moved = f.name
      const g = guessLabel(f.name)
      return { ...f, label: g === 'to-khai' ? 'quyet-dinh' : g }
    }
    return f
  })
  return { files: next, moved }
}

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

// A step the AI filled and the officer has not opened yet shows as "review"; warn wins.
export function withReview(states, filled, seen) {
  const out = { ...states }
  for (const id of filled) if (!seen.has(id) && out[id] !== 'warn') out[id] = 'review'
  return out
}
