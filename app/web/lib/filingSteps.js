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
/** The steps of an older-user filing, in order: service (only while none is chosen), story, ward (unless known), one per writable field, review, done. */
export function filingSteps({ serviceChosen, wardKnown, fields }) {
  return [
    ...(serviceChosen ? [] : [{ kind: 'service' }]),
    { kind: 'story' },
    ...(wardKnown ? [] : [{ kind: 'ward' }]),
    ...fields.filter((f) => f.writable).map((field) => ({ kind: 'field', field })),
    { kind: 'review' },
    { kind: 'done' },
  ]
}

export const stepKey = (step) => (step.kind === 'field' ? `f:${step.field.id}` : step.kind)

const filled = (v) => (typeof v === 'number' ? !Number.isNaN(v) : typeof v === 'string' && v.trim() !== '')

/** Whether "Tiếp" may be pressed: a required field needs an answer (an upload needs its key; 0 is an answer), the ward step a ward. */
export function stepReady(step, { values, wardCode }) {
  if (step.kind === 'ward') return Boolean(wardCode)
  if (step.kind === 'field' && step.field.required) return filled(values[step.field.id])
  return true
}
