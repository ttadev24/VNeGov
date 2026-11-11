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
import { HttpError } from './forms.js'

const MAX_WAITING = 50
// How long a call may wait for its turn. ai-notes uses the same queue: 30 s wait + the 60 s call timeout (agent.js)
// stays inside the BPMN 2-minute timer, so a busy hall drops only the LLM notes, not the rule notes.
const MAX_WAIT_MS = 30_000
export const BUSY_MESSAGE = 'Hệ thống đang bận, vui lòng thử lại sau ít phút'
const busy = () => new HttpError(503, BUSY_MESSAGE)

/**
 * Returns enqueue(fn, { first, signal }): runs fn when fewer than `limit` jobs run. Rejects with 503 when `maxWaiting` already wait,
 * or when the job has waited `maxWaitMs` without starting (a started job is never cut). `first` puts the job at the head of the line;
 * a `signal` aborted while the job waits takes it out of the line and rejects with AbortError.
 */
export function createQueue(limit, maxWaiting = MAX_WAITING, maxWaitMs = MAX_WAIT_MS) {
  let running = 0
  let waiting = []
  const drain = () => {
    while (running < limit && waiting.length) {
      const { fn, resolve, reject, timer, leave } = waiting.shift()
      clearTimeout(timer)
      leave()
      running++
      Promise.resolve().then(fn).then(resolve, reject).finally(() => { running--; drain() })
    }
  }
  return (fn, { first = false, signal } = {}) => {
    if (signal?.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'))
    if (running >= limit && waiting.length >= maxWaiting) return Promise.reject(busy())
    return new Promise((resolve, reject) => {
      const job = { fn, resolve, reject, leave: () => signal?.removeEventListener('abort', onAbort) }
      const onAbort = () => { waiting = waiting.filter((j) => j !== job); clearTimeout(job.timer); reject(new DOMException('Aborted', 'AbortError')) }
      signal?.addEventListener('abort', onAbort, { once: true })
      job.timer = setTimeout(() => { waiting = waiting.filter((j) => j !== job); job.leave(); reject(busy()) }, maxWaitMs)
      if (first) waiting.unshift(job)
      else waiting.push(job)
      drain()
    })
  }
}

const env = (name, fallback) => Math.max(1, Number(process.env[name]) || fallback)
export const enqueue = createQueue(env('LLM_CONCURRENCY', 1), MAX_WAITING, env('LLM_MAX_WAIT_SECONDS', MAX_WAIT_MS / 1000) * 1000)

// The MCP's own door to the queue above (design D11): few jobs inside at once, so an account that floods the assistant holds
// at most MCP_LLM_CONCURRENCY of the shared slots while citizens keep theirs. A job past `maxWaiting` or `maxWaitMs` gets the same 503.
export const createGate = (limit, maxWaiting, maxWaitMs = MAX_WAIT_MS) => createQueue(limit, maxWaiting, maxWaitMs)
export const mcpGate = createGate(env('MCP_LLM_CONCURRENCY', 1), env('MCP_LLM_MAX_WAITING', 5))
