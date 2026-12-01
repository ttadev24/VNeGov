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
import { setTimeout as sleep } from 'node:timers/promises'
import { createRunStore, replayAndFollow } from './runStore.js'

/** PostgREST for agent_runs and agent_events, answering only the queries the store sends. */
function fakeDb({ runs = [], events = [] } = {}) {
  const db = { runs, events, calls: [], onPost: async () => {}, onPatch: async () => {}, onRead: async (rows) => rows }
  let made = 0
  db.gw = async (token, path, { method = 'GET', body, prefer } = {}) => {
    assert.equal(token, 'svc')
    db.calls.push({ method, path, body, prefer })
    const url = new URL(path, 'http://gw')
    const q = url.searchParams
    const eq = (name) => q.get(name)?.replace(/^eq\./, '')
    if (url.pathname === '/data/agent_events') {
      if (method === 'POST') {
        await db.onPost(body)
        if (db.events.some((e) => e.run_id === body.run_id && e.seq === body.seq)) throw Object.assign(new Error('duplicate key'), { status: 502 })
        db.events.push({ ...structuredClone(body), at: `db-${body.run_id}-${body.seq}` })
        const { run_id: _, ...row } = db.events.at(-1)
        return [structuredClone(row)]
      }
      const after = Number(q.get('seq')?.replace(/^gt\./, '') ?? 0)
      const rows = db.events.filter((e) => e.run_id === eq('run_id') && e.seq > after).sort((a, b) => a.seq - b.seq)
      if (q.get('order') === 'seq.desc') return rows.slice(-Number(q.get('limit'))).reverse().map(({ seq }) => ({ seq }))
      return db.onRead(rows.map(({ run_id: _, ...row }) => structuredClone(row)))
    }
    assert.equal(url.pathname, '/data/agent_runs')
    if (method === 'POST') {
      const row = { id: `new-${++made}`, ...structuredClone(body) }
      db.runs.push(row)
      return [row]
    }
    if (method === 'PATCH') {
      await db.onPatch(eq('id'), body)
      for (const r of db.runs.filter((r) => r.id === eq('id'))) Object.assign(r, body)
      return null
    }
    const wanted = /^in\.\((.*)\)$/.exec(q.get('status') ?? '')?.[1].split(',')
    const found = db.runs.filter((r) => (!wanted || wanted.includes(r.status)) && (!q.has('service_code') || r.service_code === eq('service_code')))
    return structuredClone(q.has('limit') ? found.slice(0, Number(q.get('limit'))) : found)
  }
  return db
}

function setup(rows, options = {}) {
  const db = fakeDb(rows)
  const logged = []
  const store = createRunStore({ gw: db.gw, bffToken: async () => 'svc', log: { error: (...args) => logged.push(args) }, ...options })
  return { db, store, logged }
}

const event = (run_id, seq, type = 'step.progress') => ({ run_id, seq, at: `db-${run_id}-${seq}`, type, data: {} })
const seqs = (events) => events.map((e) => e.seq)

test('create stores a running run, keeping only the name, hash and label of its files', async () => {
  const { db, store } = setup()
  const run = await store.create({
    code: '1.000001', agent: 'dung-thu-tuc', user: { username: 'cv1', roles: ['chuyen-vien'] }, prompt: 'Dựng thủ tục', model: 'm', provider: 'ollama',
    files: [{ id: 'f1', name: 'a.docx', sha256: 'abc', label: 'to-khai', body: Buffer.from('secret'), docKind: 'docx' }],
  })
  assert.equal(run.id, 'new-1')
  assert.deepEqual(db.calls[0].body, {
    service_code: '1.000001', agent: 'dung-thu-tuc', created_by: 'cv1', status: 'chay', model: 'm', provider: 'ollama', prompt: 'Dựng thủ tục',
    files: [{ name: 'a.docx', sha256: 'abc', label: 'to-khai' }],
  })
  assert.equal((await store.append(run.id, 'run.start')).seq, 1)
  assert.deepEqual(db.calls.map((c) => c.method), ['POST', 'POST'], 'a new run has no seq to look up')
})

test('three appends at once get seq 1, 2, 3, each in the database before any listener hears it, in order', async () => {
  const { db, store } = setup()
  // The first write is the slowest, so only serialising keeps the order.
  db.onPost = ({ type }) => sleep({ a: 20, b: 10, c: 0 }[type])
  const heard = []
  store.subscribe('r1', (e) => heard.push({ ...e, stored: db.events.some((row) => row.seq === e.seq) }))
  const made = await Promise.all(['a', 'b', 'c'].map((type) => store.append('r1', type, { type })))
  assert.deepEqual(made, [1, 2, 3].map((seq, i) => ({ seq, at: `db-r1-${seq}`, type: 'abc'[i], data: { type: 'abc'[i] } })))
  assert.deepEqual(heard, made.map((e) => ({ ...e, stored: true })))
  assert.deepEqual(await store.events('r1'), made, 'a replayed event looks like the live one')
})

test('appending to a run this process has not seen continues from its highest seq', async () => {
  const { store } = setup({ events: [event('r1', 1), event('r1', 2), event('r1', 3), event('r2', 9)] })
  assert.equal((await store.append('r1', 'say')).seq, 4)
})

test('the data of an event is taken when it is appended', async () => {
  const { db, store } = setup()
  const data = { steps: ['a'] }
  const pending = store.append('r1', 'step.done', data)
  data.steps.push('b')
  assert.deepEqual((await pending).data, { steps: ['a'] })
  assert.deepEqual(db.events[0].data, { steps: ['a'] })
})

test('a failed write rejects that append, tells nobody, burns no seq and blocks nothing', async () => {
  const { db, store } = setup()
  await store.append('r1', 'one')
  const heard = []
  store.subscribe('r1', (e) => heard.push(e.type))
  db.onPost = async ({ type }) => { if (type === 'lost') throw new Error('db down') }
  const [lost, next] = await Promise.allSettled([store.append('r1', 'lost'), store.append('r1', 'two')])
  assert.equal(lost.reason.message, 'db down')
  assert.equal(next.value.seq, 2)
  assert.deepEqual(heard, ['two'])
  assert.equal((await store.append('r1', 'three')).seq, 3)
})

test('a write that landed although its answer was lost does not make later appends collide', async () => {
  const { db, store } = setup()
  await store.append('r1', 'one')
  db.onPost = async (body) => {
    if (body.type !== 'lost') return
    db.events.push({ ...body, at: 'db' })
    throw new Error('connection reset')
  }
  await assert.rejects(store.append('r1', 'lost'), /connection reset/)
  assert.equal((await store.append('r1', 'two')).seq, 3)
})

test('a listener that throws breaks neither the append nor the other listeners, and is logged without the data', async () => {
  const { store, logged } = setup()
  const heard = []
  store.subscribe('r1', () => { throw new TypeError('quoted text of a document') })
  store.subscribe('r1', async () => { throw new RangeError('quoted text of a document') })
  const stop = store.subscribe('r1', (e) => heard.push(e.seq))
  store.subscribe('r2', () => heard.push('other run'))
  assert.equal((await store.append('r1', 'say')).seq, 1)
  stop()
  await store.append('r1', 'say')
  await sleep(0)
  assert.deepEqual(heard, [1])
  assert.deepEqual(logged.map(([o]) => o.errName).sort(), ['RangeError', 'RangeError', 'TypeError', 'TypeError'])
  assert.doesNotMatch(JSON.stringify(logged), /quoted text/)
})

test('events asks for the rows after a seq, and takes anything but a seq as the start', async () => {
  const { db, store } = setup({ events: [event('r1', 1), event('r1', 2), event('r1', 3)] })
  assert.deepEqual(seqs(await store.events('r1', 1)), [2, 3])
  assert.deepEqual(seqs(await store.events('r1', '2')), [3])
  for (const bad of ['0&run_id=eq.r2', -4, 1.5, NaN, undefined, null]) assert.deepEqual(seqs(await store.events('r1', bad)), [1, 2, 3])
  await store.events('r1&seq=gt.0')
  assert.match(db.calls.at(-1).path, /run_id=eq\.r1%26seq%3Dgt\.0&/)
})

for (const [when, appendAndRead] of [
  ['after the read', async (store, rows) => { await store.append('r1', 'say'); return rows }],
  ['before the read, so it is both read and buffered', async (store) => {
    await store.append('r1', 'say')
    return [event('r1', 2), event('r1', 3), event('r1', 4, 'say')].map(({ run_id: _, ...row }) => row)
  }],
]) {
  test(`replayAndFollow delivers 2, 3, 4 once each when 4 is appended ${when}`, async () => {
    const { db, store } = setup({ events: [event('r1', 1), event('r1', 2), event('r1', 3)] })
    db.onRead = (rows) => { db.onRead = async (r) => r; return appendAndRead(store, rows) }
    const sent = []
    const stop = await replayAndFollow(store, 'r1', 1, (e) => sent.push(e.seq))
    assert.deepEqual(sent, [2, 3, 4])
    await store.append('r1', 'say')
    assert.deepEqual(sent, [2, 3, 4, 5])
    stop()
    await store.append('r1', 'say')
    assert.deepEqual(sent, [2, 3, 4, 5])
  })
}

/** A store that counts the listeners still following. */
function counted(store) {
  const open = new Set()
  return {
    open,
    events: store.events,
    subscribe(runId, onEvent) {
      const stop = store.subscribe(runId, onEvent)
      open.add(stop)
      return () => { open.delete(stop); stop() }
    },
  }
}

test('replayAndFollow stops following when reading or sending the past events fails', async () => {
  const { db, store } = setup({ events: [event('r1', 1)] })
  const watched = counted(store)
  await assert.rejects(replayAndFollow(watched, 'r1', 0, () => { throw new Error('socket gone') }), /socket gone/)
  assert.equal(watched.open.size, 0)
  db.onRead = async () => { throw new Error('db down') }
  await assert.rejects(replayAndFollow(watched, 'r1', 0, () => assert.fail('nothing to send')), /db down/)
  assert.equal(watched.open.size, 0)
})

/** Two ways a send fails; a socket write may do either. */
const failing = {
  throws: (e) => { throw new Error(`socket gone at ${e.seq}`) },
  rejects: async (e) => { throw new Error(`socket gone at ${e.seq}`) },
}

for (const [how, fail] of Object.entries(failing)) {
  test(`replayAndFollow rejects and stops following when send ${how} on a past event`, async () => {
    const { store } = setup({ events: [event('r1', 1), event('r1', 2)] })
    const watched = counted(store)
    const tried = []
    await assert.rejects(replayAndFollow(watched, 'r1', 0, (e) => { tried.push(e.seq); return fail(e) }), /socket gone at 1/)
    assert.deepEqual([tried, watched.open.size], [[1], 0])
  })

  test(`replayAndFollow rejects and stops following when send ${how} on a held event`, async () => {
    const { db, store } = setup({ events: [event('r1', 1)] })
    let appended
    db.onRead = async (rows) => { appended = await store.append('r1', 'say'); return rows }
    const watched = counted(store)
    await assert.rejects(replayAndFollow(watched, 'r1', 0, (e) => (e.seq === 2 ? fail(e) : undefined)), /socket gone at 2/)
    assert.deepEqual([appended.seq, watched.open.size], [2, 0])
  })

  test(`a follower whose send ${how} on a live event stops following, and nothing else is touched`, async () => {
    const { store, logged } = setup()
    const watched = counted(store)
    const tried = []
    const heard = []
    await replayAndFollow(watched, 'r1', 0, (e) => { tried.push(e.seq); return fail(e) })
    store.subscribe('r1', (e) => heard.push(e.seq))
    assert.equal((await store.append('r1', 'say')).seq, 1)
    await sleep(0)
    assert.equal((await store.append('r1', 'say')).seq, 2)
    await sleep(0)
    assert.deepEqual([tried, heard, watched.open.size], [[1], [1, 2], 0])
    assert.deepEqual(logged.map(([o]) => o.errName), ['Error'])
  })
}

test('an async send is given one event at a time, in order, and nothing waiting goes out after a stop', async () => {
  const { db, store } = setup({ events: [event('r1', 1), event('r1', 2)] })
  db.onRead = async (rows) => { await store.append('r1', 'say'); return rows }
  const sent = []
  // The earlier the event, the slower its send, so sends running side by side would finish out of order.
  const stop = await replayAndFollow(store, 'r1', 0, async (e) => { await sleep(40 - e.seq * 5); sent.push(e.seq) })
  assert.deepEqual(sent, [1, 2, 3])
  await store.append('r1', 'say')
  await store.append('r1', 'say')
  await sleep(80)
  assert.deepEqual(sent, [1, 2, 3, 4, 5])
  await store.append('r1', 'say')
  await store.append('r1', 'say')
  stop()
  await sleep(40)
  assert.deepEqual(sent, [1, 2, 3, 4, 5, 6], 'the send under way ends, the waiting one is dropped')
})

test('events waiting behind a send that fails are never sent', async () => {
  const { store, logged } = setup()
  const tried = []
  await replayAndFollow(store, 'r1', 0, async (e) => { tried.push(e.seq); await sleep(10); throw new Error('socket gone') })
  for (let i = 0; i < 3; i++) await store.append('r1', 'say')
  await sleep(30)
  assert.deepEqual(tried, [1])
  assert.ok(logged.length)
})

test('replayAndFollow takes anything but a seq as the start, as events does', async () => {
  const { store } = setup({ events: [event('r1', 1), event('r1', 2)] })
  for (const bad of [Infinity, 1e20, 2 ** 53, 1.5, -1, 'abc', undefined]) {
    const sent = []
    const stop = await replayAndFollow(store, 'r1', bad, (e) => sent.push(e.seq))
    stop()
    assert.deepEqual(sent, [1, 2], String(bad))
  }
  const sent = []
  const stop = await replayAndFollow(store, 'r1', Infinity, (e) => sent.push(e.seq))
  await store.append('r1', 'say')
  assert.deepEqual(sent, [1, 2, 3])
  stop()
})

test('setStatus sets ended_at for a finished run and clears it for a run that goes on', async () => {
  const { db, store } = setup({ runs: [{ id: 'r1' }] }, { now: () => new Date('2026-11-25T01:02:03Z') })
  for (const status of ['xong', 'loi', 'huy', 'chay', 'cho']) await store.setStatus('r1', status)
  const at = '2026-11-25T01:02:03.000Z'
  assert.deepEqual(db.calls.map((c) => c.body), [
    { status: 'xong', ended_at: at }, { status: 'loi', ended_at: at }, { status: 'huy', ended_at: at },
    { status: 'chay', ended_at: null }, { status: 'cho', ended_at: null },
  ])
  assert.ok(db.calls.every((c) => c.method === 'PATCH' && c.path === '/data/agent_runs?id=eq.r1'))
})

test('latest and list read the runs of a procedure, newest first', async () => {
  const { db, store } = setup({ runs: [{ id: 'b', service_code: '1.1' }, { id: 'a', service_code: '1.1' }] })
  assert.equal((await store.latest('1.1')).id, 'b')
  assert.equal(await store.latest('2.2'), null)
  assert.equal((await store.list('1.1', 2)).length, 2)
  for (const call of db.calls) assert.match(call.path, /service_code=eq\.[\d.]+&order=started_at\.desc&limit=\d+$/)
  const limits = []
  for (const limit of [undefined, 0, 500, '7', '1&select=prompt']) {
    await store.list('1.1', limit)
    limits.push(db.calls.at(-1).path.split('limit=')[1])
  }
  assert.deepEqual(limits, ['5', '5', '50', '7', '5'])
})

test('recoverOnBoot ends every run left running or waiting, after its last event', async () => {
  const { db, store } = setup({
    runs: [{ id: 'r1', status: 'chay' }, { id: 'r2', status: 'cho' }, { id: 'r3', status: 'xong' }],
    events: [event('r1', 1), event('r1', 2), event('r1', 3)],
  })
  assert.equal(await store.recoverOnBoot(), 2)
  assert.deepEqual(db.runs.map((r) => r.status), ['loi', 'loi', 'xong'])
  assert.deepEqual(db.calls.filter((c) => c.method === 'POST').map((c) => c.body), [
    { run_id: 'r1', seq: 4, type: 'run.error', data: { code: 'bff-restart' } },
    { run_id: 'r2', seq: 1, type: 'run.error', data: { code: 'bff-restart' } },
  ])
  const patches = db.calls.filter((c) => c.method === 'PATCH')
  assert.ok(patches.every((c) => c.body.status === 'loi' && c.body.ended_at))
})

test('one run that cannot be recovered does not stop the others, and stays to be recovered next time', async () => {
  const { db, store, logged } = setup({ runs: [{ id: 'r1', status: 'chay' }, { id: 'r2', status: 'chay' }, { id: 'r3', status: 'chay' }] })
  db.onPost = async ({ run_id }) => { if (run_id === 'r1') throw new Error('db down') }
  db.onPatch = async (id) => { if (id === 'r2') throw new Error('db down') }
  assert.equal(await store.recoverOnBoot(), 1)
  assert.deepEqual(db.runs.map((r) => r.status), ['chay', 'chay', 'loi'])
  assert.deepEqual(logged.map(([o]) => o.runId), ['r1', 'r2'])
})
