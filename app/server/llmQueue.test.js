// SPDX-License-Identifier: Apache-2.0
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
