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
const REFRESH_EVERY = 15

// Same chain as startWorker: the next tick is armed only after this one ends, so two never overlap.
export function startPackageTicker(store, sources, log, { intervalMs = 60000 } = {}) {
  let ticks = 0
  let timer = null
  let stopped = false
  const step = async (work, message) => {
    try {
      return await work()
    } catch (e) {
      log.error({ err: e, detail: e.detail }, message)
    }
  }
  const tick = async () => {
    ticks += 1
    await step(() => store.applyDue(new Date()), 'scheduled package upgrades failed')
    if (ticks % REFRESH_EVERY === 0) {
      await step(() => sources.refresh(), 'package source refresh failed')
    }
    if (!stopped) timer = setTimeout(tick, intervalMs)
  }
  tick()
  return {
    stop() {
      stopped = true
      clearTimeout(timer)
    },
  }
}
