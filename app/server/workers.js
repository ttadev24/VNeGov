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
import { gw, bffToken } from './platform.js'

const REFRESH_EVERY = 15
const RENEW_EVERY = 1440

// Same chain as startWorker: the next tick is armed only after this one ends, so two never overlap.
// Re-signing follows every renewal check, not only a renewal: it touches only packages signed by an older certificate, so a failed
// or skipped one is retried the next day, and start-up catches a renewal ensurePki made at boot.
export function startPackageTicker(store, sources, log, { intervalMs = 60000, renew = async () => {} } = {}) {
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
    if ((ticks - 1) % RENEW_EVERY === 0) {
      await step(renew, 'publisher certificate renewal failed')
      await step(() => store.resignOwn(), 're-signing own packages failed')
    }
    await step(() => store.applyDue(new Date()), 'scheduled package upgrades failed')
    if (ticks % REFRESH_EVERY === 0) {
      await step(() => sources.refresh(), 'package source refresh failed')
      await step(() => store.adoptResigned(), 'adopting re-signed packages failed')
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

// Every 5 minutes; like the package ticker, the next run is armed only after this one ends.
export function startGuestSweeper(sweep, log, { intervalMs = 300000, label = 'guest sweep failed' } = {}) {
  let timer = null
  let stopped = false
  const tick = async () => {
    try {
      await sweep()
    } catch (e) {
      log.error({ err: e, detail: e.detail }, label)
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

export function startWorker(topic, handler, log) {
  const workerId = `bff-${process.pid}`
  const tick = async () => {
    try {
      const svc = await bffToken()
      const jobs = await gw(svc, '/workflow-jobs/acquire/jobs', {
        method: 'POST',
        body: { topic, lockDuration: 'PT5M', numberOfTasks: 1, workerId },
      })
      for (const job of jobs) {
        let variables
        try {
          const list = await gw(svc, `/workflow/runtime/process-instances/${encodeURIComponent(job.processInstanceId)}/variables`)
          variables = await handler(job, Object.fromEntries(list.map((v) => [v.name, v.value])))
        } catch (e) {
          log.error({ err: e, detail: e.detail, job: job.id, topic }, 'worker failed')
          variables = [{ name: 'workerError', type: 'string', value: String(e.message).slice(0, 500) }]
        }
        await gw(await bffToken(), `/workflow-jobs/acquire/jobs/${job.id}/complete`, {
          method: 'POST',
          body: { workerId, variables },
        })
      }
    } catch (e) {
      log.error({ err: e, detail: e.detail, topic }, 'worker loop')
    }
    setTimeout(tick, 3000)
  }
  tick()
}
