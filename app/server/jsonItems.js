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
export function createItemScanner(arrayKey) {
  let depth = 0
  let inString = false
  let escape = false
  let str = ''
  let lastKey = null
  let arrayDepth = -1
  let arrayDone = false
  let closed = false
  let buf = null

  function push(text) {
    const items = []
    for (const c of text) {
      if (buf !== null) buf += c
      if (inString) {
        if (escape) {
          escape = false
          str += c
        } else if (c === '\\') {
          escape = true
          str += c
        } else if (c === '"') {
          inString = false
          if (depth === 1) lastKey = str
        } else {
          str += c
        }
        continue
      }
      if (c === '"') {
        inString = true
        str = ''
      } else if (c === '{') {
        depth++
        // arrayDone guards against a later array under another key reusing the depth
        if (arrayDepth > 0 && !arrayDone && depth === arrayDepth + 1) buf = '{'
      } else if (c === '}') {
        if (buf !== null && depth === arrayDepth + 1) {
          const raw = buf
          buf = null
          items.push(JSON.parse(raw))
        }
        depth--
        if (depth === 0) closed = true
      } else if (c === '[') {
        depth++
        if (depth === 2 && arrayDepth === -1 && lastKey === arrayKey) arrayDepth = 2
      } else if (c === ']') {
        if (depth === arrayDepth) arrayDone = true
        depth--
      }
    }
    return items
  }

  return { push, complete: () => closed && arrayDone }
}
