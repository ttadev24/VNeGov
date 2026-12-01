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
 * Calls run now (unless immediate is false), then again one interval after each run ends, until the returned stop() is called.
 * A run never starts on top of an unfinished one, and a failing run only means the next one tries again.
 */
export function startPolling(run, intervalMs, { immediate = true } = {}) {
  let timer = null
  let stopped = false
  const tick = async () => {
    try {
      await run()
    } catch { /* the next run tries again */ }
    if (!stopped) timer = setTimeout(tick, intervalMs)
  }
  if (immediate) tick()
  else timer = setTimeout(tick, intervalMs)
  return () => {
    stopped = true
    clearTimeout(timer)
  }
}
