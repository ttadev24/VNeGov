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
/**
 * Emits each complete object of the top-level array `arrayKey` while JSON streams in.
 * Throws SyntaxError (unparsable item), RangeError (size caps) or TypeError (non-string
 * chunk). After the first throw the scanner is dead: every later push() rethrows the
 * same error and complete() is false, so the caller must abort on the first throw.
 *
 * Known limits, shortcut: duplicate keys, content after the root closes and mismatched
 * brackets after close are not validated; upgrade to a real streaming parser if the
 * model output needs strict validation.
 */
export function createItemScanner(arrayKey, { maxItemChars = 100000, maxTotalChars = 400000 } = {}) {
  let depth = 0
  let inString = false
  let escape = false
  let str = ''
  let lastKey = null
  let arrayDepth = -1
  let arrayDone = false
  let closed = false
  let buf = null
  let total = 0
  let failure = null

  function keyText() {
    try {
      return JSON.parse(`"${str}"`)
    } catch {
      return null
    }
  }

  function push(text) {
    if (failure) throw failure
    try {
      return scan(text)
    } catch (err) {
      failure = err
      throw err
    }
  }

  function scan(text) {
    if (typeof text !== 'string') throw new TypeError('push() expects a string')
    total += text.length
    if (total > maxTotalChars) throw new RangeError(`JSON stream exceeds ${maxTotalChars} characters`)
    const items = []
    for (const c of text) {
      if (buf !== null) {
        buf += c
        if (buf.length > maxItemChars) throw new RangeError(`JSON item exceeds ${maxItemChars} characters`)
      }
      if (inString) {
        if (escape) {
          escape = false
          str += c
        } else if (c === '\\') {
          escape = true
          str += c
        } else if (c === '"') {
          inString = false
          if (depth === 1) lastKey = keyText()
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

  return { push, complete: () => !failure && closed && arrayDone }
}
