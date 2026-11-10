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
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { HttpError } from './forms.js'
import { BUSY, MAX_JOBS, RUNNING, aiDraft, createJobs } from './lawUpdateJobs.js'

const deferred = () => {
  let resolve
  const promise = new Promise((r) => { resolve = r })
  return { promise, resolve }
}

test('one job per update and at most two at once; a finished job frees its slot', async () => {
  assert.equal(MAX_JOBS, 2)
  const jobs = createJobs()
  const a = deferred()
  const b = deferred()
  const doneA = jobs.claim('a').run(() => a.promise)
  assert.equal(jobs.running('a'), true)
  assert.throws(() => jobs.claim('a'), (e) => e instanceof HttpError && e.status === 409 && e.message === RUNNING)
  jobs.claim('b').run(() => b.promise)
  assert.throws(() => jobs.claim('c'), (e) => e instanceof HttpError && e.status === 503 && e.message === BUSY)
  a.resolve()
  await doneA
  assert.equal(jobs.running('a'), false)
  b.resolve()
  await jobs.idle()
  jobs.claim('c').release()
  assert.equal(jobs.running('c'), false)
})

test('a failing job is logged, frees its slot and does not reject idle()', async () => {
  const logged = []
  const jobs = createJobs({ log: { error: (obj, msg) => logged.push([obj, msg]) } })
  jobs.claim('a').run(async () => { throw new HttpError(502, 'Nền tảng từ chối yêu cầu') })
  await jobs.idle()
  assert.equal(jobs.running('a'), false)
  assert.equal(logged.length, 1)
  assert.equal(logged[0][0].update, 'a')
})

test('a claimed slot that is never run is freed by release, and cannot be run twice', () => {
  const jobs = createJobs({ max: 1 })
  const slot = jobs.claim('a')
  slot.release()
  const again = jobs.claim('b')
  again.run(async () => {})
  assert.throws(() => again.run(async () => {}), TypeError)
})

test('aiDraft maps one article at a time, in order, and inserts each line as it finishes', async () => {
  let inFlight = 0
  let most = 0
  const seen = []
  const inserted = []
  const map = async (article) => {
    inFlight++
    most = Math.max(most, inFlight)
    seen.push(article.id)
    await new Promise((r) => setImmediate(r))
    inFlight--
    return { source: 'ai', to: [], quote_old: '', note: '', checks: { old: false, new: [] }, model: 'm' }
  }
  const insert = async (line) => { assert.equal(inFlight, 0); inserted.push(line.old_article) }
  await aiDraft({ articles: [{ id: 'l/dieu-5' }, { id: 'l/dieu-11' }, { id: 'l/dieu-13' }], map, insert, model: 'm' })
  assert.equal(most, 1)
  assert.deepEqual(seen, ['l/dieu-5', 'l/dieu-11', 'l/dieu-13'])
  assert.deepEqual(inserted, seen)
})

test('aiDraft: a mapping that throws still inserts its line, with an error and no target', async () => {
  const inserted = []
  const map = async (article) => {
    if (article.id === 'l/dieu-11') throw new Error('boom')
    return { source: 'ai', to: [{ article: 3, quote_new: 'x' }], quote_old: 'y', note: '', checks: { old: true, new: [true] }, model: 'm' }
  }
  await aiDraft({ articles: [{ id: 'l/dieu-5' }, { id: 'l/dieu-11' }], map, insert: async (line) => inserted.push(line), model: 'm' })
  assert.equal(inserted.length, 2)
  assert.deepEqual(inserted[1].proposal.to, [])
  assert.equal(inserted[1].proposal.source, 'ai')
  assert.equal(inserted[1].proposal.model, 'm')
  assert.equal(typeof inserted[1].proposal.error, 'string')
})

test('aiDraft logs the kind of fault of a mapping that throws, never its message', async () => {
  const logged = []
  const log = { error: (obj, msg) => logged.push([obj, msg]) }
  const map = async () => { throw new TypeError('model said: <<<secret quote>>>') }
  await aiDraft({ articles: [{ id: 'l/dieu-5' }], map, insert: async () => {}, model: 'm', log })
  assert.deepEqual(logged, [[{ article: 'l/dieu-5', cause: 'TypeError' }, 'law mapping failed']])
})

test('aiDraft stops at the first line it cannot store, so resume can continue from there', async () => {
  const mapped = []
  const map = async (article) => { mapped.push(article.id); return { source: 'ai', to: [] } }
  const insert = async () => { throw new HttpError(502, 'Nền tảng từ chối yêu cầu') }
  await assert.rejects(aiDraft({ articles: [{ id: 'l/dieu-5' }, { id: 'l/dieu-11' }], map, insert, model: 'm' }), HttpError)
  assert.deepEqual(mapped, ['l/dieu-5'])
})
