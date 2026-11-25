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
const FIELDS = [
  ['tên', (s) => s.title],
  ['loại bước', (s) => s.kind],
  ['vai', (s) => s.lane],
  // A time with no sentence says the same as no time at all.
  ['thời gian', (s) => s.time?.text ?? null],
  ['bước kế', (s) => JSON.stringify((s.next ?? []).map((e) => [e.to, e.label ?? null]))],
]

export const DRAWS_STEPS = new Set(['phac_quy_trinh', 'sua_quy_trinh', 'tu_sua_cau_truc'])

/** What an edit did to the steps of a workflow, matched by id. */
export function diffSteps(before, after) {
  const old = new Map(before.map((s) => [s.id, s]))
  const kept = new Set(after.map((s) => s.id))
  const shared = after.filter((s) => old.has(s.id)).map((step) => ({
    step, fields: FIELDS.filter(([, of]) => of(old.get(step.id)) !== of(step)).map(([name]) => name),
  }))
  const changed = shared.filter(({ fields }) => fields.length)
  return {
    added: after.filter((s) => !old.has(s.id)),
    removed: before.filter((s) => !kept.has(s.id)),
    changed,
    same: shared.length - changed.length,
  }
}

/** The lines a card shows for a diff, ending with what the server refused to do. */
export function diffLines({ added, removed, changed, same }, refused = []) {
  const named = (label, steps) => (steps.length ? [`${label}: ${steps.map((s) => s.title).join(', ')}`] : [])
  return [
    ...named('Thêm', added),
    ...changed.map(({ step, fields }) => `Sửa: ${step.title} (${fields.join(', ')})`),
    ...named('Bỏ', removed),
    ...(same ? [`Không đổi: ${same} bước`] : []),
    ...refused.map((sentence) => `Không làm được: ${sentence}`),
  ]
}

/**
 * The steps a card is compared with: the last ones the run drew before it, never the draft as it is now.
 * Null when the run drew none before.
 */
export function baselineFor(state, item) {
  const drawn = state.items.findLast((other) => (
    other.kind === 'step' && other.seq < item.seq && DRAWS_STEPS.has(other.step) && other.run.data?.steps
  ))
  return drawn?.run.data.steps ?? null
}
