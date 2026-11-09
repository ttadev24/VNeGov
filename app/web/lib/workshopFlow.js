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
import { branchSteps } from './workshop.js'

const isRecord = (v) => typeof v === 'object' && v !== null && !Array.isArray(v)

/**
 * The flow-check verdict for the draft on screen: a stored answer counts only for the body it was asked about and the
 * procedure it was asked for, so an older draft or another procedure never lends its verdict.
 */
export function currentCheck(stored, key, code) {
  if (!isRecord(stored) || stored.key !== key || stored.code !== code) return { check: null, error: null }
  return { check: stored.check ?? null, error: stored.error ?? null }
}

/**
 * The barrier line while a check is out. Green gives way at once, since it would vouch for a draft nobody has
 * checked; a red verdict stays until the new answer, so a burst of typing neither flashes nor speaks on every key.
 */
export function heldGate({ shown, gate, pending }) {
  return pending && shown?.tone === 'bad' ? shown : gate
}

/**
 * What the barrier's live region says. While a check is out its words stay as they were until it has been out `waited`
 * long, so an edit whose check comes back quickly is announced once, with its result, not as «Đang kiểm» and then that.
 */
export const spokenGate = ({ spoken, line, pending, waited }) => (pending && !waited ? spoken : line)

// The total-hours sentence says what the main budget line already shows in red.
const TOTAL = /^Tổng số giờ của luồng /

/** flow-check's errors as the middle column lists them: without the restated total, decimals with a comma. */
export const shownFlowErrors = (errors) => (Array.isArray(errors) ? errors : [])
  .map(String)
  .filter((e) => !TOTAL.test(e))
  .map((e) => e.replace(/(\d)\.(\d)/g, '$1,$2'))

/**
 * True for the one barrier state that publishes without a green line: a complete check whose deadline is a valid
 * duration that cannot be converted to working hours (gateState's info verdict).
 */
export const hoursUnchecked = ({ check, gate }) => gate?.tone === 'info' && isRecord(check) && Array.isArray(check.errors) && Array.isArray(check.rules)

/**
 * The strip at the top of the trial run: null only when the barrier has passed, so a run of a red, unchecked or
 * stale-checked flow is always marked. `reason` is the footer's own words, since a check with no errors can still fail.
 * A deadline that only lacks hours publishes, so its strip says that instead of a failed barrier.
 */
export function tryStrip({ check, gate }) {
  if (gate?.tone === 'ok') return null
  if (hoursUnchecked({ check, gate })) {
    return { tone: 'info', title: 'Thời hạn giải quyết không quy ra giờ làm việc được', reason: 'Vẫn xuất bản được; chạy thử chưa so được số giờ với thời hạn.', items: [] }
  }
  if (!check) return { tone: 'bad', title: 'Chưa có kết quả kiểm luồng', reason: gate?.text ?? '', items: [] }
  return { tone: 'bad', title: 'Luồng này chưa qua rào chắn', reason: gate?.text ?? '', items: shownFlowErrors(check.errors) }
}

/**
 * What the branch row offers: the steps the branch may hang off, and the step the draft names when it is no longer
 * one of them. That step is kept in the draft and shown, never dropped quietly; the designer picks another one.
 */
export function branchChoice(flow, xacMinh) {
  const options = branchSteps(flow)
  const buoc = isRecord(xacMinh) ? xacMinh.buoc : undefined
  const stale = buoc === undefined || buoc === null || options.some((o) => o.ma === buoc) ? null : String(buoc)
  return { options, stale }
}

/**
 * The draft with an optional key set, or without the key at all when the value is undefined. A key set again keeps
 * its place, since unsaved edits are told by comparing the draft's JSON.
 */
export function withOptional(s, key, value) {
  if (value !== undefined) return { ...s, [key]: value }
  const { [key]: _, ...rest } = s
  return rest
}

/** Why flow-check gave no verdict: the server's own sentences when it refused the body, else the plain failure. */
export function checkMessage(error) {
  if (!error?.status) return 'Không kết nối được máy chủ'
  return Array.isArray(error.errors) && error.errors.length ? error.errors.join('; ') : error.message
}

/**
 * The budget lines with the branch line marked bad when the step the branch hangs off is no longer valid. The server
 * refuses that flow but the branch line judges the hours alone, so it would otherwise read green beside the error.
 */
export function withBranchStep(lines, flow, xacMinh) {
  const { stale } = branchChoice(flow, xacMinh)
  if (!stale) return lines
  const reason = Array.isArray(flow) && flow.some((s) => s?.ma === stale)
    ? 'bước gắn nhánh không còn là bước Công chức trước bước ký'
    : 'bước gắn nhánh không còn trong luồng'
  return lines.map((l) => (l.id === 'branch' ? { ...l, text: `${l.text}; ${reason}`, tone: 'bad' } : l))
}
