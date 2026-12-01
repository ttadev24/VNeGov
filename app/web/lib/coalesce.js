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
 * `task(parts)` run so that a burst of calls costs one run in flight and one after it. A call while a run is in flight
 * waits, and every call that waited joins one run, after that one, with the union of their parts. A call resolves or
 * rejects with the run that took its parts. `queued()` says a run waits after the one in flight, `busy()` that one is in
 * flight or waits; `drop()` gives up the one that waits, and its callers resolve with nothing.
 */
export function coalesce(task) {
  let running = false
  let next = null // { parts, settle, done }: the run waiting after the one in flight
  async function run(parts) {
    running = true
    try {
      return await task([...parts])
    } finally {
      running = false
      if (next) {
        const queued = next
        next = null
        queued.settle(run(queued.parts))
      }
    }
  }
  const call = (parts = []) => {
    if (!running) return run(new Set(parts))
    if (!next) {
      let settle
      const done = new Promise((resolve) => { settle = resolve })
      next = { parts: new Set(), settle, done }
    }
    for (const part of parts) next.parts.add(part)
    return next.done
  }
  call.queued = () => next !== null
  call.busy = () => running || next !== null
  call.drop = () => {
    next?.settle()
    next = null
  }
  return call
}
