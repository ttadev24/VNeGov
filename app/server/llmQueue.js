// SPDX-License-Identifier: Apache-2.0
// Bounds concurrent LLM calls: one local model serves everyone, so excess callers wait in line or are turned away.
import { HttpError } from './forms.js'

const MAX_WAITING = 50

/** Returns enqueue(fn): runs fn when fewer than `limit` jobs run; rejects with 503 when `maxWaiting` already wait. */
export function createQueue(limit, maxWaiting = MAX_WAITING) {
  let running = 0
  const waiting = []
  const drain = () => {
    while (running < limit && waiting.length) {
      const { fn, resolve, reject } = waiting.shift()
      running++
      Promise.resolve().then(fn).then(resolve, reject).finally(() => { running--; drain() })
    }
  }
  return (fn) => {
    if (running >= limit && waiting.length >= maxWaiting) {
      return Promise.reject(new HttpError(503, 'Hệ thống đang bận, vui lòng thử lại sau ít phút'))
    }
    return new Promise((resolve, reject) => { waiting.push({ fn, resolve, reject }); drain() })
  }
}

export const enqueue = createQueue(Math.max(1, Number(process.env.LLM_CONCURRENCY) || 4))
