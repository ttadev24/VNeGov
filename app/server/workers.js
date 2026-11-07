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

// Each step logs its own failure: a dead source must not stop the CRLs or the token renewal.
// `ok` is false when a step threw; one CRL address that failed is, like one dead source, not that.
export async function refreshAll({ sources, crl, bao }, log) {
  let ok = true
  const attempt = async (failure, work) => {
    try {
      return await work()
    } catch (e) {
      ok = false
      log.error({ err: e, detail: e.detail }, failure)
      return undefined
    }
  }
  const rows = await attempt('package source refresh failed', () => sources.refresh())
  const failed = (await attempt('CRL refresh failed', () => crl.refresh()))?.filter((r) => !r.ok) ?? []
  if (failed.length) log.warn({ failed }, 'some CRLs were not refreshed')
  await attempt('app token renewal failed', () => bao.renewSelf())
  return { rows, ok }
}

// Same chain as startWorker: the next tick is armed only after this one ends, so two never overlap.
export function startPackageTicker(store, refreshing, log, { intervalMs = 60000 } = {}) {
  let ticks = 0
  let timer = null
  let stopped = false
  const tick = async () => {
    ticks += 1
    try {
      await store.applyDue(new Date())
    } catch (e) {
      log.error({ err: e, detail: e.detail }, 'scheduled package upgrades failed')
    }
    if (ticks % REFRESH_EVERY === 0) await refreshAll(refreshing, log)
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
