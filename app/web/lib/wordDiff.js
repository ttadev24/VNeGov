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
const words = (text) => String(text ?? '').split(/\s+/).filter(Boolean)

/**
 * What changed from `before` to `after`, word by word: runs of { op: 'same' | 'del' | 'add', text }, in reading order, with
 * removed words before the words added in their place. Words are split on whitespace, so a changed space or line break is
 * not a change. Longest common subsequence: answers are at most 2000 characters, a few hundred words.
 */
export function wordDiff(before, after) {
  const a = words(before)
  const b = words(after)
  // common[i][j]: length of the longest common subsequence of a[i..] and b[j..].
  const common = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      common[i][j] = a[i] === b[j] ? common[i + 1][j + 1] + 1 : Math.max(common[i + 1][j], common[i][j + 1])
    }
  }
  const runs = []
  const push = (op, word) => {
    const last = runs.at(-1)
    if (last?.op === op) last.text += ` ${word}`
    else runs.push({ op, text: word })
  }
  let i = 0
  let j = 0
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { push('same', a[i]); i++; j++ }
    else if (j === b.length || (i < a.length && common[i + 1][j] >= common[i][j + 1])) push('del', a[i++])
    else push('add', b[j++])
  }
  return runs
}
