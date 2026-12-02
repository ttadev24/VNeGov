// ============================================================================
// VNeGov — Trợ Lý Thủ Tục Số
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
// Case, spacing and Unicode form do not change an answer; dates and choices already come back in one form from the server.
const folded = (value) => String(value ?? '').normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase()

/** How one answer compares with the answer key; an expected null means the model should have said nothing. */
export function scoreCase(kind, expected, got) {
  // A list of names is judged as a set: order and repeats do not matter.
  if (Array.isArray(expected)) {
    const want = new Set(expected.map(folded))
    const have = new Set((got ?? []).map(folded))
    if (want.size === have.size && [...want].every((n) => have.has(n))) return 'dung'
    return have.size ? 'sai' : 'bo-trong'
  }
  const have = folded(got)
  if (have === folded(expected)) return 'dung'
  return have ? 'sai' : 'bo-trong'
}

/** One row for each question or cell of a case. A call that gave nothing usable earns no row for rightly saying nothing. */
export function caseRows(kind, { id, expect }, { got, down }) {
  return Object.entries(expect)
    .filter(([, expected]) => !down || (expected !== null && expected?.length !== 0))
    .map(([key, expected]) => ({ kind, id, key, expected, got: got[key] ?? null, score: scoreCase(kind, expected, got[key]) }))
}

export function summarize(rows) {
  const out = {}
  for (const { kind, score } of rows) {
    const m = (out[kind] ??= { n: 0, dung: 0, sai: 0, boTrong: 0, pct: 0 })
    m.n++
    m[score === 'bo-trong' ? 'boTrong' : score]++
    m.pct = Math.round((1000 * m.dung) / m.n) / 10
  }
  return out
}
