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
/** The curve of a line from the right edge of one box to the left edge of the next. */
export const curve = (x1, y1, x2, y2) => {
  const mx = (x1 + x2) / 2
  return `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`
}

/** Every box on the path through `key`: what leads to it and what it leads to, not its neighbours' other branches. */
export function related(links, key) {
  const out = new Set()
  if (!key) return out
  const walk = (from, to) => {
    const queue = [key]
    while (queue.length) {
      const k = queue.shift()
      for (const l of links) if (l[from] === k && !out.has(l[to])) { out.add(l[to]); queue.push(l[to]) }
    }
  }
  walk(0, 1)
  walk(1, 0)
  out.add(key)
  return out
}
