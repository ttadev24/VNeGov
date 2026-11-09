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
import { useEffect, useRef } from 'react'
import { api } from './api.js'

// DESIGN: the check follows the edits; the wait keeps a burst of edits to one call.
export const CHECK_MS = 300

/**
 * Asks flow-check about `key`, the JSON of its body, once the key has stood still for CHECK_MS, and hands `onAnswer`
 * either `{ key, result }` or `{ key, error }`. A null key asks nothing; a new `again` asks about the same key once more.
 * Each call has its own token and controller: an answer for a key that has changed since, or for a screen that has
 * closed, is dropped, so a slow old answer never replaces a newer one.
 */
export function useFlowCheck(key, again, onAnswer) {
  const latest = useRef(onAnswer)
  latest.current = onAnswer
  useEffect(() => {
    if (key === null) return undefined
    let live = true
    const controller = new AbortController()
    const timer = setTimeout(() => {
      api('/designer/flow-check', { method: 'POST', body: JSON.parse(key), signal: controller.signal })
        .then((result) => { if (live) latest.current({ key, result }) })
        .catch((error) => { if (live && error.name !== 'AbortError') latest.current({ key, error }) })
    }, CHECK_MS)
    return () => {
      live = false
      clearTimeout(timer)
      controller.abort()
    }
  }, [key, again])
}
