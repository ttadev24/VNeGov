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
import { STEP_TITLES } from './agentRun.js'

// The most characters of an officer's sentence in the label of a rule, the ellipsis among them.
const SAID = 30

const short = (text) => (text.length > SAID ? `${text.slice(0, SAID - 1).trimEnd()}…` : text)

const titleOf = (step) => STEP_TITLES[step] ?? step

function ruleLabel({ label, text, seq }, resent) {
  if (label === 'message') return `Bạn nhắn: ${short(text)}`
  if (label === 'answer') return `Bạn chọn: ${text}`
  return resent?.seq === seq ? `Thử lại: ${titleOf(resent.step)}` : 'Thử lại'
}

/**
 * What a trace with no row shows: 'trouble' when the run on show cannot be read, 'reading' while the runs of the procedure
 * `code` or the events of `run` (`items` read so far) are not here yet, else 'empty'.
 */
export function traceWait({ code, listed, run, items, trouble }) {
  if (trouble) return 'trouble'
  if ((code !== null && !listed) || (run && !items)) return 'reading'
  return 'empty'
}

/**
 * The time axis of one run, from the view of runReducer: { start, end, rows, rules }. `start` and `end` are clock times in
 * milliseconds; `from`, `to` and `at` count from the start of the run. A row is one step of one pass, `to` null while it
 * runs and equal to `from` when it was skipped. A rule marks where a later pass begins. `retried` ({ step, after }) is the
 * retry this page sent, the only one whose step is known: the run writes no event about it.
 */
export function waterfall(view, retried = null) {
  if (!view.startedAt) return { start: 0, end: 0, rows: [], rules: [] }
  const start = Date.parse(view.startedAt)
  const since = (at) => Date.parse(at) - start
  const rows = view.items.filter((item) => item.kind === 'step').map(({ seq, step, run }) => ({
    itemSeq: seq, step, tool: run.tool ?? step, state: run.state,
    from: since(run.startAt), to: run.state === 'chay' ? null : since(run.endAt), ms: run.ms, label: titleOf(step),
  }))
  const resent = retried && view.passes.find((pass) => pass.label === 'retry' && pass.seq > retried.after)
  const rules = view.items.filter((item) => item.kind === 'pass').map((pass) => ({
    at: since(pass.at), label: ruleLabel(pass, resent && { seq: resent.seq, step: retried.step }),
  }))
  const times = [
    ...rows.map((row) => row.to ?? row.from),
    ...view.items.filter((item) => item.at).map((item) => since(item.at)),
  ]
  return { start, end: start + Math.max(0, ...times), rows, rules }
}
