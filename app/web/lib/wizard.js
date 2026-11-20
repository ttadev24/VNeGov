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
export const STEPS = [
  { id: 'bat-dau', label: 'Bắt đầu' },
  { id: 'thong-tin', label: 'Thông tin' },
  { id: 'giay-to', label: 'Giấy tờ và tờ khai' },
  { id: 'quy-tac', label: 'Quy tắc' },
  { id: 'quy-trinh', label: 'Quy trình' },
  { id: 'ra-trinh', label: 'Rà và trình' },
]

export const visibleSteps = ({ isNew }) => (isNew ? STEPS : STEPS.filter((s) => s.id !== 'bat-dau'))
export const firstStep = ({ isNew }) => (isNew ? 'bat-dau' : 'ra-trinh')

export function stepState(id, { service, isNew, hasRules, hasWorkflow, blockers = [] }) {
  const blocked = (kind) => blockers.some((b) => b.kind === kind)
  switch (id) {
    case 'bat-dau':
      return isNew ? 'todo' : 'done'
    case 'thong-tin':
      if (blocked('thu-tuc')) return 'warn'
      return service?.name && service.processingTime && service.offers?.price != null && service.offers.price !== '' ? 'done' : 'todo'
    case 'giay-to':
      return service?.documentsRequired?.length > 0 && service['x:fields']?.length > 0 ? 'done' : 'todo'
    case 'quy-tac':
      return blocked('quy-tac') ? 'warn' : hasRules ? 'done' : 'todo'
    case 'quy-trinh':
      return blocked('quy-trinh') ? 'warn' : hasWorkflow ? 'done' : 'todo'
    default:
      return 'todo'
  }
}

export function stepAfter(steps, id, dir) {
  const i = steps.findIndex((s) => s.id === id)
  return steps[i + dir]?.id ?? null
}

// Mirrors what PUT /api/designer/services/:code accepts (app/server/routes/designer.js).
const CODE = /^[a-z0-9.\-]{3,40}$/
const JURISDICTIONS = ['noi-cu-tru', 'bat-ky']
export const autosaveReady = (s) =>
  CODE.test(s?.identifier ?? '') && typeof s?.name === 'string' && s.name.trim() !== '' && JURISDICTIONS.includes(s['x:jurisdiction'])

/** 'wait' until delay ms passed since the last change; then 'save', or 'queue' when a save is already running. */
export const nextSave = ({ changedAt, now, delay, saving }) => (now - changedAt < delay ? 'wait' : saving ? 'queue' : 'save')
