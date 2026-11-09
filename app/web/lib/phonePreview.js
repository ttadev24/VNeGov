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
import { documentsLine, serviceLine, serviceTail } from './serviceRow.js'
import { start } from './flowSim.js'
import { stepKeys } from './flowOps.js'
import { vnNumber } from './reader.js'

const text = (v) => (typeof v === 'string' ? v.trim() : '')

/** The documents a draft names, each name trimmed: the list card and the «Nộp hồ sơ» screen show the same words. */
export const draftDocuments = (s) => (Array.isArray(s.documentsRequired) ? s.documentsRequired : [])
  .filter((d) => text(d?.name) !== '').map((d) => ({ ...d, name: text(d.name) }))

// Same as app/server/catalog.js serviceSummary: change both together. SUMMARY_CASES in both test files hold them to the
// same answers. A draft may hold anything until it is checked, so a nameless document is dropped here and the other
// names are trimmed, as the «Nộp hồ sơ» screen shows them.
export const draftSummary = (s) => ({
  code: text(s.identifier),
  name: text(s.name),
  documentsRequired: draftDocuments(s),
  // A cleared fee field leaves '' or NaN in the draft; the citizen would never get that from a published service.
  price: Number.isFinite(s.offers?.price) ? s.offers.price : null,
  processingTime: s.processingTime ?? null,
})

/** The list card the citizen will see: the line above the name, the name (null while empty) and the documents line. */
export function listCard(s) {
  const summary = draftSummary(s)
  return {
    meta: summary.code ? serviceLine(summary) : `Chưa có mã · ${serviceTail(summary)}`,
    name: summary.name || null,
    documents: documentsLine(summary),
  }
}

const ZERO_FEE = 'Lệ phí đang là 0 và chưa có mô tả, nên người dân sẽ thấy “Miễn phí”.'

/** The citizen reads a price of 0 as free, so a 0 nobody described is called out under the frame. */
export const zeroFeeWarning = (s) => (s.offers?.price === 0 && text(s.offers.description) === '' ? ZERO_FEE : null)

const withHours = (step) => (step.so_gio > 0 ? `${step.ten} (dự kiến ${vnNumber(step.so_gio)} giờ)` : step.ten)

/**
 * The timeline of "Nộp hồ sơ": every step of the draft's flow, none reached yet, for StepPath. StepPath has no room for
 * hours per step, so they ride in the name. A flow the trial run refuses gives its reason instead of a wrong timeline.
 */
export function previewProgress(s, { readOnly = false } = {}) {
  const run = start(s, { readOnly })
  if (run.status === 'refused') return { progress: null, problem: run.problem }
  const keys = stepKeys(run.shape.steps)
  const total = s['x:flow'].reduce((sum, step) => sum + step.so_gio, 0)
  const sentences = [
    total > 0 ? `Dự kiến giải quyết trong ${vnNumber(total)} giờ làm việc kể từ khi tiếp nhận.` : null,
    run.branch ? `Nếu cần xác minh, hồ sơ có thêm bước Xác minh (dự kiến ${vnNumber(run.branch.so_gio)} giờ).` : null,
  ].filter(Boolean)
  return {
    progress: {
      steps: run.shape.steps.map((step, i) => ({ ma: keys[i], ten: withHours(step), state: 'todo' })),
      note: null,
      clock: null,
      text: sentences.length ? sentences.join(' ') : null,
    },
    problem: null,
  }
}
