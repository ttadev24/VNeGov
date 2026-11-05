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
// Bounds concurrent LLM calls: one local model serves everyone, so excess callers wait in line or are turned away.
import { HttpError } from './forms.js'

const MAX_WAITING = 50
// How long a call may wait for its turn. ai-notes uses the same queue: 30 s wait + the 60 s call timeout (agent.js)
// stays inside the BPMN 2-minute timer, so a busy hall drops only the LLM notes, not the rule notes.
const MAX_WAIT_MS = 30_000
const busy = () => new HttpError(503, 'Hệ thống đang bận, vui lòng thử lại sau ít phút')

/**
 * Returns enqueue(fn): runs fn when fewer than `limit` jobs run. Rejects with 503 when `maxWaiting` already wait,
 * or when the job has waited `maxWaitMs` without starting (a started job is never cut).
 */
export function createQueue(limit, maxWaiting = MAX_WAITING, maxWaitMs = MAX_WAIT_MS) {
  let running = 0
  let waiting = []
  const drain = () => {
    while (running < limit && waiting.length) {
      const { fn, resolve, reject, timer } = waiting.shift()
      clearTimeout(timer)
      running++
      Promise.resolve().then(fn).then(resolve, reject).finally(() => { running--; drain() })
    }
  }
  return (fn) => {
    if (running >= limit && waiting.length >= maxWaiting) return Promise.reject(busy())
    return new Promise((resolve, reject) => {
      const job = { fn, resolve, reject }
      job.timer = setTimeout(() => { waiting = waiting.filter((j) => j !== job); reject(busy()) }, maxWaitMs)
      waiting.push(job)
      drain()
    })
  }
}

const env = (name, fallback) => Math.max(1, Number(process.env[name]) || fallback)
export const enqueue = createQueue(env('LLM_CONCURRENCY', 1), MAX_WAITING, env('LLM_MAX_WAIT_SECONDS', MAX_WAIT_MS / 1000) * 1000)
