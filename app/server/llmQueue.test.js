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
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createQueue } from './llmQueue.js'

const gate = () => {
  let open
  const opened = new Promise((r) => { open = r })
  return { opened, open }
}

test('runs at most N at once', async () => {
  const enqueue = createQueue(2, 50)
  const g = gate()
  let running = 0, peak = 0
  const job = async () => { running++; peak = Math.max(peak, running); await g.opened; running--; return 'ok' }
  const all = Promise.all(Array.from({ length: 5 }, () => enqueue(job)))
  await new Promise((r) => setImmediate(r))
  assert.equal(running, 2)
  g.open()
  assert.deepEqual(await all, ['ok', 'ok', 'ok', 'ok', 'ok'])
  assert.equal(peak, 2)
})

test('rejects the 51st waiter with 503', async () => {
  const enqueue = createQueue(1, 50)
  const g = gate()
  const accepted = Array.from({ length: 51 }, () => enqueue(() => g.opened)) // 1 running + 50 waiting
  await assert.rejects(enqueue(() => 'x'), (e) => e.status === 503 && e.message === 'Hệ thống đang bận, vui lòng thử lại sau ít phút')
  g.open()
  await Promise.all(accepted)
})

test('a failing job frees its slot', async () => {
  const enqueue = createQueue(1, 50)
  await assert.rejects(enqueue(async () => { throw new Error('down') }), /down/)
  assert.equal(await enqueue(() => 'next'), 'next')
})

test('a job that waited past the deadline gets 503 and never runs; the running job is not cut', async () => {
  const enqueue = createQueue(1, 50, 20)
  const g = gate()
  let ran = false
  const first = enqueue(() => g.opened.then(() => 'first'))
  const late = enqueue(() => { ran = true })
  await assert.rejects(late, (e) => e.status === 503 && e.message === 'Hệ thống đang bận, vui lòng thử lại sau ít phút')
  g.open()
  assert.equal(await first, 'first')
  assert.equal(await enqueue(() => 'next'), 'next')
  assert.equal(ran, false)
})

test('a job marked first runs before the jobs that came earlier', async () => {
  const enqueue = createQueue(1, 50)
  const g = gate()
  const order = []
  const running = enqueue(() => g.opened)
  const a = enqueue(() => { order.push('a') })
  const urgent = enqueue(() => { order.push('first') }, { first: true })
  g.open()
  await Promise.all([running, a, urgent])
  assert.deepEqual(order, ['first', 'a'])
})

test('cancelling a waiting job removes it from the line and it never runs', async () => {
  const enqueue = createQueue(1, 50)
  const g = gate()
  const ctl = new AbortController()
  let ran = false
  const running = enqueue(() => g.opened)
  const waiting = enqueue(() => { ran = true }, { signal: ctl.signal })
  ctl.abort()
  await assert.rejects(waiting, (e) => e.name === 'AbortError')
  g.open()
  await running
  await enqueue(() => 'next')
  assert.equal(ran, false)
})

test('a job already cancelled is refused at once, and a started job is not cut by a later cancel', async () => {
  const enqueue = createQueue(1, 50)
  const done = new AbortController()
  done.abort()
  await assert.rejects(enqueue(() => 'x', { signal: done.signal }), (e) => e.name === 'AbortError')
  const g = gate()
  const ctl = new AbortController()
  const started = enqueue(() => g.opened.then(() => 'finished'), { signal: ctl.signal })
  await new Promise((r) => setImmediate(r))
  ctl.abort()
  g.open()
  assert.equal(await started, 'finished')
})

test('test_mcp_gate_lets_one_job_into_the_main_queue', async () => {
  const main = createQueue(4, 50)
  const mcp = createQueue(1, 5)
  const g = gate()
  let inMain = 0, peak = 0
  const job = () => mcp(() => main(async () => { inMain++; peak = Math.max(peak, inMain); await g.opened; inMain-- }))
  const all = Promise.all(Array.from({ length: 4 }, job))
  await new Promise((r) => setImmediate(r))
  assert.equal(inMain, 1)
  g.open()
  await all
  assert.equal(peak, 1)
})

test('test_mcp_gate_rejects_the_sixth_waiting_job_with_503', async () => {
  const mcp = createQueue(1, 5)
  const g = gate()
  const accepted = Array.from({ length: 6 }, () => mcp(() => g.opened)) // 1 running + 5 waiting
  await assert.rejects(mcp(() => 'x'), (e) => e.status === 503 && e.message === 'Hệ thống đang bận, vui lòng thử lại sau ít phút')
  g.open()
  await Promise.all(accepted)
})

test('test_citizen_job_runs_while_mcp_gate_is_full', async () => {
  const main = createQueue(2, 50, 1000)
  const mcp = createQueue(1, 5)
  const g = gate()
  const flood = Array.from({ length: 6 }, () => mcp(() => main(() => g.opened)))
  await new Promise((r) => setImmediate(r))
  const citizen = await Promise.race([main(() => 'served'), new Promise((r) => setTimeout(() => r('starved'), 500))])
  assert.equal(citizen, 'served')
  g.open()
  await Promise.all(flood)
})

test('test_mcp_gate_never_holds_more_slots_than_the_main_queue', async (t) => {
  const saved = { mcp: process.env.MCP_LLM_CONCURRENCY, main: process.env.LLM_CONCURRENCY }
  t.after(() => {
    for (const [name, value] of [['MCP_LLM_CONCURRENCY', saved.mcp], ['LLM_CONCURRENCY', saved.main]]) {
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
    }
  })
  process.env.MCP_LLM_CONCURRENCY = '4'
  process.env.LLM_CONCURRENCY = '2'
  const { mcpGate } = await import('./llmQueue.js?clamp')
  const g = gate()
  let running = 0
  const all = Promise.all(Array.from({ length: 4 }, () => mcpGate(async () => { running++; await g.opened })))
  await new Promise((r) => setImmediate(r))
  assert.equal(running, 2)
  g.open()
  await all
})
