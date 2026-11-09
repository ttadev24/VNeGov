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

// A step code becomes a BPMN id, so it starts with a letter; the reserved ones are ids the generated process already uses.
export const STEP_CODE = /^[a-z][a-z0-9-]{0,39}$/
export const RESERVED_STEPS = ['supplement', 'ai-notes', 'issue', 'xac-minh', 'start', 'end-approved', 'end-rejected']
// The process id is svc-<service code>, so a step code with this prefix could equal it.
export const RESERVED_PREFIX = 'svc-'

/** Drops characters outside XML 1.0's Char production, as the generated BPMN must. */
export const xmlChars = (v) => String(v).replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')

const RESULT_STEP = { ma: 'tra-ket-qua', ten: 'Trả kết quả', vai: 'mot-cua', so_gio: 0, added: true }

/** The main line of a flow plus the steps the rules single out. Expects a flow that passed flowErrors. */
export function flowShape(buoc, xacMinh) {
  const signIdx = buoc.findLastIndex((s) => s.vai === 'lanh-dao')
  const signStep = buoc[signIdx]?.ma ?? null
  const firstClerkStep = buoc.find((s) => s.vai === 'cong-chuc')?.ma ?? null
  const needsResult = signIdx === buoc.length - 1 && !buoc.some((s) => s.ma === RESULT_STEP.ma)
  return {
    steps: needsResult ? [...buoc, { ...RESULT_STEP }] : buoc,
    signStep,
    firstClerkStep,
    branchStep: xacMinh ? xacMinh.buoc ?? firstClerkStep : null,
  }
}

const indexOf = (shape, ma) => shape.steps.findIndex((s) => s.ma === ma)

export function isAfterSign(shape, ma) {
  const i = indexOf(shape, ma)
  return i >= 0 && i > indexOf(shape, shape.signStep)
}

export function previousStep(shape, ma) {
  const i = indexOf(shape, ma)
  return i > 0 ? shape.steps[i - 1].ma : null
}

export function stepRole(shape, ma) {
  if (ma === 'xac-minh') return 'cong-chuc'
  return shape.steps[indexOf(shape, ma)]?.vai ?? null
}

/** Decision codes a step accepts. */
export function decisionsOf(shape, ma) {
  if (ma === 'xac-minh') return ['xong']
  const i = indexOf(shape, ma)
  if (i < 0) return []
  if (isAfterSign(shape, ma)) return ['da-tra']
  if (ma === shape.signStep) return ['duyet', 'tra-ve']
  // Một cửa only receives and passes on; a request for supplement comes from a Công chức step (idea/v1/06).
  if (i === 0) return ['chuyen-tiep']
  switch (shape.steps[i].vai) {
    case 'mot-cua': return ['chuyen-tiep', 'tra-ve']
    case 'cong-chuc': return ['chuyen-tiep', 'tra-ve', 'tra-lai', 'tu-choi', ...(ma === shape.branchStep ? ['xac-minh'] : [])]
    default: return ['chuyen-tiep', 'tra-ve']
  }
}

/** The main line step just after `ma`. */
export const stepAfter = (shape, ma) => shape.steps[indexOf(shape, ma) + 1]?.ma

// Going forward into the first clerk step always passes the AI notes; a return does not.
export const forwardTo = (shape, ma) => (ma === shape.firstClerkStep ? 'ai-notes' : ma)

/** Where each decision leads from step `ma`: a step code, or one of the reserved ids the generated process adds. */
export function decisionTargets(shape, issues) {
  const after = (ma) => stepAfter(shape, ma)
  return {
    'chuyen-tiep': (ma) => forwardTo(shape, after(ma)),
    'tra-ve': (ma) => previousStep(shape, ma),
    'tra-lai': () => 'supplement',
    'tu-choi': () => 'end-rejected',
    'xac-minh': () => 'xac-minh',
    duyet: () => (issues ? 'issue' : after(shape.signStep)),
    'da-tra': (ma) => after(ma) ?? 'end-approved',
    xong: () => after(shape.branchStep),
  }
}
