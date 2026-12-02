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
import { randomUUID } from 'node:crypto'
import { HttpError } from '../forms.js'
import { buildApp } from '../index.js'
import { createRunFiles } from '../agent/files.js'
import { createRunStore } from '../agent/runStore.js'
import { pruneRuns, retentionDays } from './agentRuns.js'

const CODE = '2.000815'
const OTHER_CODE = '1.004873'
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const DOCX_BODY = Buffer.from('PK\x03\x04 a form', 'latin1')
const BUSY = 'Đang có một lượt chạy cho thủ tục này'
const IN_REVIEW = 'Thủ tục có phần đang chờ duyệt'
const UNKNOWN_CODE = 'Mã này chưa có trong danh mục quốc gia. Bạn nhập tên thủ tục và nơi nộp rồi chạy lại.'

const tick = () => new Promise((r) => setImmediate(r))
async function waitFor(check, what) {
  for (let i = 0; i < 500; i++) {
    if (check()) return
    await new Promise((r) => setTimeout(r, 2))
  }
  throw new Error(`timed out waiting for ${what}`)
}

function matches(row, q) {
  return [...q].filter(([k]) => !['select', 'order', 'limit'].includes(k)).every(([k, cond]) => {
    const [op, ...rest] = cond.split('.')
    const want = rest.join('.')
    const have = row[k]
    if (op === 'eq') return String(have ?? '') === want
    if (op === 'neq') return String(have ?? '') !== want
    if (op === 'in') return want.slice(1, -1).split(',').includes(String(have))
    if (op === 'gt') return Number(have) > Number(want)
    throw new Error(`filter ${k}=${cond} not understood`)
  })
}

/** PostgREST in miniature for the runs, their events, the drafts and the procedures; every call waits a turn, as a real one does. */
function platform({ drafts = [], services = [] } = {}) {
  const w = { runs: [], events: [], drafts, services, calls: [], rpc: [] }
  let made = 0
  w.gw = async (token, path, { method = 'GET', body, prefer } = {}) => {
    assert.equal(token, 'svc')
    await tick()
    w.calls.push(`${method} ${path}`)
    const url = new URL(path, 'http://gw')
    const q = url.searchParams
    const rows = (table) => table.filter((r) => matches(r, q))
    switch (url.pathname) {
      case '/data/agent_runs': {
        if (method === 'POST') {
          const row = { id: randomUUID(), started_at: new Date(Date.UTC(2026, 10, 25, 0, 0, ++made)).toISOString(), ended_at: null, bundle: null, ...structuredClone(body) }
          w.runs.push(row)
          return [structuredClone(row)]
        }
        const found = rows(w.runs)
        if (method === 'PATCH') {
          for (const r of found) Object.assign(r, structuredClone(body))
          return prefer?.includes('return=representation') ? structuredClone(found) : null
        }
        assert.equal(method, 'GET')
        const sorted = q.get('order') === 'started_at.desc' ? [...found].sort((a, b) => b.started_at.localeCompare(a.started_at)) : found
        const limit = q.get('limit')
        return structuredClone(limit ? sorted.slice(0, Number(limit)) : sorted)
      }
      case '/data/agent_events': {
        if (method === 'POST') {
          w.events.push({ ...structuredClone(body), at: `at-${body.seq}` })
          const { run_id: _, ...row } = w.events.at(-1)
          return [structuredClone(row)]
        }
        const found = rows(w.events).sort((a, b) => a.seq - b.seq)
        if (q.get('order') === 'seq.desc') return found.slice(-1).map(({ seq }) => ({ seq }))
        return found.map(({ run_id: _, ...row }) => structuredClone(row))
      }
      case '/data/drafts': return structuredClone(rows(w.drafts))
      case '/data/services': return structuredClone(rows(w.services))
      case '/data/law_articles': case '/data/laws': return []
      case '/data/rpc/prune_agent_runs': w.rpc.push(body); return 3
      default: throw new Error(`unexpected ${method} ${path}`)
    }
  }
  return w
}

/** A run already in the database, with its events. */
function seed(w, { status, by = 'cv1', code = CODE, events = [] }) {
  const run = { id: randomUUID(), service_code: code, agent: 'dung-thu-tuc', created_by: by, status, model: 'm', provider: 'ollama', files: [], prompt: 'Dựng', started_at: '2026-11-24T00:00:00.000Z', ended_at: ['xong', 'loi', 'huy'].includes(status) ? '2026-11-24T00:05:00.000Z' : null, bundle: null }
  w.runs.push(run)
  events.forEach((type, i) => w.events.push({ run_id: run.id, seq: i + 1, at: `at-${i + 1}`, type, data: {} }))
  return run
}

function gate() {
  let open
  const wait = new Promise((r) => { open = r })
  return { wait, open }
}

/** The script stood in for: each function writes a few events as the real one does, and is recorded with its arguments. */
function fakeRunner(over = {}) {
  const calls = []
  const finish = async (args) => {
    await args.store.append(args.run.id, 'run.done', { todo: [] })
    await args.store.setStatus(args.run.id, 'xong')
  }
  const base = {
    startRun: async (args) => {
      await args.store.append(args.run.id, 'run.start', { input: args.input })
      await args.store.append(args.run.id, 'say', { text: 'Bắt đầu' })
      await args.store.append(args.run.id, 'step.start', { step: 'tra_ma_thu_tuc' })
      await finish(args)
    },
    answerRun: async (args) => {
      await args.store.append(args.run.id, 'answer', { id: 'mode', choice: args.choice })
      await finish(args)
    },
    retryStep: async (args) => {
      await args.store.append(args.run.id, 'step.start', { step: args.step })
      await finish(args)
    },
    reviseRun: async (args) => {
      await args.store.append(args.run.id, 'answer', { id: 'message', prompt: args.prompt })
      await finish(args)
    },
  }
  const runner = {}
  for (const name of Object.keys(base)) {
    const run = over[name] ?? base[name]
    runner[name] = (args) => {
      calls.push([name, args])
      return run(args, { finish })
    }
  }
  return { runner, calls }
}

async function setup(t, { w = platform(), over = {}, ready = true, clock = { t: 0 }, pingMs, store } = {}) {
  const { runner, calls } = fakeRunner(over)
  const runFiles = createRunFiles({ ttlMinutes: 120, now: () => clock.t })
  const app = await buildApp({
    logger: false,
    verifyUser: async (header) => {
      if (!header) throw new HttpError(401, 'Chưa đăng nhập')
      const username = header.replace('Bearer ', '')
      return { username, name: username, roles: username.startsWith('ld') ? ['lanh-dao-so'] : ['chuyen-vien-so'], token: 'user' }
    },
    bffToken: async () => 'svc',
    gw: w.gw,
    providerInfo: () => ({ provider: 'ollama', model: 'qwen3:4b-instruct' }),
    agentRunner: runner,
    agentRunsReady: ready,
    runFiles,
    ...(store && { runStore: store }),
    ...(pingMs && { agentPingMs: pingMs }),
  })
  t.after(() => app.close())
  const as = (user) => ({ authorization: `Bearer ${user}` })
  const upload = (user, { label = 'to-khai', name = 'to-khai.docx', body = DOCX_BODY, type = DOCX } = {}) => app.inject({
    method: 'POST', url: '/api/designer/agent/files', headers: { ...as(user), 'content-type': type, 'x-file-name': encodeURIComponent(name), 'x-file-label': label }, payload: body,
  })
  const create = (user, payload = {}, code = CODE) => app.inject({ method: 'POST', url: `/api/designer/services/${code}/agent/runs`, headers: as(user), payload: { prompt: 'Dựng thủ tục', files: [], ...payload } })
  const events = (user, id, headers = {}, query = '') => app.inject({ method: 'GET', url: `/api/designer/agent/runs/${id}/events${query}`, headers: { ...as(user), ...headers } })
  const post = (user, id, what, payload = {}) => app.inject({ method: 'POST', url: `/api/designer/agent/runs/${id}/${what}`, headers: as(user), payload })
  const runOf = (id) => w.runs.find((r) => r.id === id)
  return { app, w, calls, runFiles, clock, as, upload, create, events, post, runOf }
}

/** The events of an SSE body, without the comment lines. */
function frames(body) {
  return body.split('\n\n').filter((f) => f && !f.startsWith(':')).map((f) => {
    const fields = Object.fromEntries(f.split('\n').map((line) => [line.slice(0, line.indexOf(':')), line.slice(line.indexOf(':') + 2)]))
    return { id: Number(fields.id), event: fields.event, data: JSON.parse(fields.data) }
  })
}

const ended = (s, id) => () => ['xong', 'loi', 'huy'].includes(s.runOf(id)?.status)

test('a run started with a dropped file is followed over SSE from its run.start, which has id 1', async (t) => {
  const s = await setup(t)
  const up = await s.upload('cv1', { label: 'quy-trinh', name: 'Quy trình nội bộ.docx' })
  assert.equal(up.statusCode, 200)
  const file = up.json()
  assert.deepEqual({ name: file.name, label: file.label }, { name: 'Quy trình nội bộ.docx', label: 'quy-trinh' })

  const res = await s.create('cv1', { files: [{ id: file.id }], name: 'Đăng ký', jurisdiction: 'noi-cu-tru' })
  assert.equal(res.statusCode, 202)
  const { runId } = res.json()
  const row = s.runOf(runId)
  assert.equal(row.created_by, 'cv1')
  assert.equal(row.service_code, CODE)
  assert.equal(row.agent, 'dung-thu-tuc')
  assert.equal(row.model, 'qwen3:4b-instruct')
  assert.equal(row.files[0].label, 'quy-trinh')
  assert.match(row.files[0].sha256, /^[0-9a-f]{64}$/)

  const [[name, args]] = s.calls
  assert.equal(name, 'startRun')
  assert.equal(args.mode, undefined)
  assert.deepEqual(args.input, { code: CODE, prompt: 'Dựng thủ tục', name: 'Đăng ký', jurisdiction: 'noi-cu-tru', files: [{ id: file.id, label: 'quy-trinh' }] })
  assert.equal(args.ctx.user.username, 'cv1')
  assert.equal(args.ctx.code, CODE)
  assert.equal(args.agent.name, 'dung-thu-tuc')
  assert.ok(args.files.get(file.id, 'cv1'))
  assert.equal(typeof args.ctx.chat.sketch, 'function')

  await waitFor(ended(s, runId), 'the run to end')
  const ev = await s.events('cv1', runId)
  assert.equal(ev.statusCode, 200)
  assert.ok(ev.headers['content-type'].startsWith('text/event-stream'))
  assert.equal(ev.headers['cache-control'], 'no-store')
  assert.ok(ev.body.startsWith('id: 1\nevent: run.start\ndata: '))
  const got = frames(ev.body)
  assert.deepEqual(got.map((f) => [f.id, f.event]), [[1, 'run.start'], [2, 'say'], [3, 'step.start'], [4, 'run.done']])
  assert.deepEqual(got[0].data, { seq: 1, at: 'at-1', type: 'run.start', data: { input: args.input } })
})

test('Last-Event-ID or ?after= sends only the events after it; anything but a seq replays from the start', async (t) => {
  const s = await setup(t)
  const run = seed(s.w, { status: 'xong', events: ['run.start', 'say', 'step.start', 'step.done', 'run.done'] })
  const ids = async (headers, query) => frames((await s.events('cv1', run.id, headers, query)).body).map((f) => f.id)
  assert.deepEqual(await ids({ 'last-event-id': '2' }), [3, 4, 5])
  assert.deepEqual(await ids({}, '?after=2'), [3, 4, 5])
  assert.deepEqual(await ids({ 'last-event-id': '4' }, '?after=1'), [5])
  // Nothing left to send of a run that ended: the stream ends at once.
  assert.deepEqual(await ids({ 'last-event-id': '5' }), [])
  for (const bad of ['abc', '-1', '1.5', '1e3', '99999999999999999999']) assert.deepEqual(await ids({ 'last-event-id': bad }), [1, 2, 3, 4, 5], bad)
})

test('a second run of the same officer on the same procedure is refused while the first runs; others still start', async (t) => {
  const hold = gate()
  const s = await setup(t, { over: { startRun: async (args, { finish }) => { await args.store.append(args.run.id, 'run.start', {}); await hold.wait; await finish(args) } } })
  const first = await s.create('cv1')
  assert.equal(first.statusCode, 202)
  const again = await s.create('cv1')
  assert.equal(again.statusCode, 409)
  assert.equal(again.json().message, BUSY)
  assert.equal((await s.create('cv2')).statusCode, 202)
  assert.equal((await s.create('cv1', {}, OTHER_CODE)).statusCode, 202)
  assert.equal(s.w.runs.length, 3)
  hold.open()
  await waitFor(() => s.w.runs.every((r) => r.status === 'xong'), 'the runs to end')
  // Once the first has ended, the officer may start again.
  assert.equal((await s.create('cv1')).statusCode, 202)
})

test('a run waiting for an answer also keeps the officer from starting another on that procedure', async (t) => {
  const s = await setup(t)
  seed(s.w, { status: 'cho', events: ['run.start', 'ask'] })
  const res = await s.create('cv1')
  assert.equal(res.statusCode, 409)
  assert.equal(res.json().message, BUSY)
})

test('two runs asked for at once by the same officer make one run, and the other is told why', async (t) => {
  const s = await setup(t)
  const both = await Promise.all([s.create('cv1'), s.create('cv1')])
  assert.deepEqual(both.map((r) => r.statusCode).sort(), [202, 409])
  assert.equal(both.find((r) => r.statusCode === 409).json().message, BUSY)
  assert.equal(s.w.runs.length, 1)
})

test('a procedure with a part waiting for approval starts no run and writes nothing', async (t) => {
  const w = platform({ drafts: [{ id: 'd1', kind: 'quy-trinh', ref: CODE, status: 'cho-duyet' }] })
  const s = await setup(t, { w })
  const res = await s.create('cv1')
  assert.equal(res.statusCode, 409)
  assert.equal(res.json().message, IN_REVIEW)
  assert.equal(s.w.runs.length, 0)
  assert.equal(s.calls.length, 0)
  // The reservation is let go, so the officer can start once the part is approved.
  s.w.drafts[0].status = 'da-duyet'
  assert.equal((await s.create('cv1')).statusCode, 202)
})

test('a file id no longer held, or one held for someone else, is a 400 and starts nothing', async (t) => {
  const s = await setup(t)
  const mine = (await s.upload('cv1')).json()
  const theirs = (await s.upload('cv2')).json()
  for (const files of [[{ id: theirs.id }], [{ id: randomUUID() }], [{ id: 5 }], 'x']) {
    const res = await s.create('cv1', { files })
    assert.equal(res.statusCode, 400, JSON.stringify(files))
  }
  s.clock.t = 120 * 60_000
  const expired = await s.create('cv1', { files: [{ id: mine.id }] })
  assert.equal(expired.statusCode, 400)
  assert.equal(expired.json().message, 'Tệp đã hết hạn giữ, hãy thả lại tệp')
  assert.equal(s.w.runs.length, 0)
})

test('a run takes the five files of one request, while an officer\'s files beyond 10 let go of the oldest', async (t) => {
  const s = await setup(t)
  const labels = ['to-khai', 'quy-trinh', 'quy-trinh', 'quyet-dinh', 'quyet-dinh']
  const ids = []
  for (const label of labels) ids.push((await s.upload('cv1', { label })).json().id)
  const res = await s.create('cv1', { files: ids.map((id) => ({ id })) })
  assert.equal(res.statusCode, 202)
  assert.deepEqual(s.calls[0][1].input.files.map((f) => f.label), labels)
  await waitFor(ended(s, res.json().runId), 'the run to end')
  for (let i = 0; i < 6; i++) await s.upload('cv1')
  const late = await s.create('cv1', { files: [{ id: ids[0] }] })
  assert.equal(late.statusCode, 400)
  assert.equal(late.json().message, 'Tệp đã hết hạn giữ, hãy thả lại tệp')
})

test('a run asks for a prompt, and a known place to file it when one is given', async (t) => {
  const s = await setup(t)
  assert.equal((await s.create('cv1', { prompt: '' })).statusCode, 400)
  assert.equal((await s.create('cv1', { jurisdiction: 'mars' })).statusCode, 400)
  assert.equal((await s.create('cv1', { name: 5 })).statusCode, 400)
  assert.equal((await s.create('cv1', {}, 'NO_CODE')).statusCode, 404)
  assert.equal(s.w.runs.length, 0)
})

test('the upload takes a PDF or Word file with one of the three labels, its name cleaned', async (t) => {
  const s = await setup(t)
  const pdf = await s.upload('cv1', { label: 'quyet-dinh', name: 'QĐ\u202e.pdf', body: Buffer.from('%PDF-1.7'), type: 'application/pdf' })
  assert.equal(pdf.statusCode, 200)
  assert.deepEqual({ name: pdf.json().name, label: pdf.json().label }, { name: 'QĐ.pdf', label: 'quyet-dinh' })
  assert.equal((await s.upload('cv1', { label: 'khac' })).statusCode, 400)
  assert.equal((await s.upload('cv1', { body: Buffer.from('not a zip') })).statusCode, 415)
  assert.equal((await s.upload('cv1', { type: 'text/plain' })).statusCode, 415)
  assert.equal((await s.upload('ld1')).statusCode, 403)
})

test('Lãnh đạo may follow a run and list the runs, and may not start one', async (t) => {
  const s = await setup(t)
  const res = await s.create('ld1')
  assert.equal(res.statusCode, 403)
  const run = seed(s.w, { status: 'xong', events: ['run.start', 'run.done'] })
  const ev = await s.events('ld1', run.id)
  assert.equal(ev.statusCode, 200)
  assert.deepEqual(frames(ev.body).map((f) => f.event), ['run.start', 'run.done'])
})

test('the runs of a procedure are listed newest first, 5 unless asked, never more than 50, for any staff', async (t) => {
  const s = await setup(t)
  for (let i = 0; i < 7; i++) seed(s.w, { status: 'xong', by: i % 2 ? 'cv2' : 'cv1' }).started_at = `2026-11-2${i}T00:00:00.000Z`
  const list = (user, query = '') => s.app.inject({ method: 'GET', url: `/api/designer/services/${CODE}/agent/runs${query}`, headers: s.as(user) })
  const five = await list('ld1')
  assert.equal(five.statusCode, 200)
  assert.deepEqual(five.json().map((r) => r.started_at.slice(0, 10)), ['2026-11-26', '2026-11-25', '2026-11-24', '2026-11-23', '2026-11-22'])
  assert.equal((await list('cv2', '?limit=2')).json().length, 2)
  await list('cv1', '?limit=500')
  assert.ok(s.w.calls.some((c) => c.includes('agent_runs?service_code=eq.2.000815&order=started_at.desc&limit=50')))
})

test('only the officer who started a run may answer, cancel, retry or write to it', async (t) => {
  const s = await setup(t)
  const run = seed(s.w, { status: 'cho', events: ['run.start', 'ask'] })
  for (const [user, what, body] of [['cv2', 'answer', { choice: 'full' }], ['ld1', 'answer', { choice: 'full' }], ['cv2', 'cancel', {}], ['cv2', 'retry', { step: 'doc_to_khai' }], ['cv2', 'messages', { prompt: 'Thêm bước' }]]) {
    const res = await s.post(user, run.id, what, body)
    assert.equal(res.statusCode, 403, `${user} ${what}`)
  }
  assert.equal(s.runOf(run.id).status, 'cho')
  assert.equal(s.calls.length, 0)
})

test('a run id that is not a uuid, or no run, is a 404 on every route', async (t) => {
  const s = await setup(t)
  for (const id of ['u1', randomUUID()]) {
    assert.equal((await s.events('cv1', id)).statusCode, 404, id)
    for (const what of ['answer', 'cancel', 'retry', 'messages']) assert.equal((await s.post('cv1', id, what, { choice: 'full', step: 'x', prompt: 'p' })).statusCode, 404, `${id} ${what}`)
  }
})

test('an answer takes a waiting run back to running, and only a waiting one', async (t) => {
  const s = await setup(t)
  const run = seed(s.w, { status: 'cho', events: ['run.start', 'ask'] })
  const res = await s.post('cv1', run.id, 'answer', { choice: 'missing' })
  assert.equal(res.statusCode, 202)
  const [[name, args]] = s.calls
  assert.equal(name, 'answerRun')
  assert.equal(args.choice, 'missing')
  assert.equal(args.run.id, run.id)
  assert.equal(args.ctx.code, CODE)
  assert.ok(s.w.calls.includes(`PATCH /data/agent_runs?id=eq.${run.id}&status=eq.cho`))
  await waitFor(ended(s, run.id), 'the run to end')
  const again = await s.post('cv1', run.id, 'answer', { choice: 'full' })
  assert.equal(again.statusCode, 409)
  assert.equal(s.calls.length, 1)
})

test('an answer the script refuses before writing gives its error and leaves the run waiting', async (t) => {
  const s = await setup(t, { over: { answerRun: async () => { throw new HttpError(400, 'Lựa chọn không hợp lệ') } } })
  const run = seed(s.w, { status: 'cho', events: ['run.start', 'ask'] })
  const res = await s.post('cv1', run.id, 'answer', { choice: 'later' })
  assert.equal(res.statusCode, 400)
  assert.equal(res.json().message, 'Lựa chọn không hợp lệ')
  assert.equal(s.runOf(run.id).status, 'cho')
  assert.equal(s.runOf(run.id).ended_at, null)
  // Nothing of this process still holds the run: the cancel the officer may send next goes through.
  assert.equal((await s.post('cv1', run.id, 'cancel')).statusCode, 202)
  assert.equal(s.runOf(run.id).status, 'huy')
})

test('a retry or a chat sentence goes on from a run that ended, not from one that runs or waits', async (t) => {
  const s = await setup(t)
  const failed = seed(s.w, { status: 'loi', events: ['run.start', 'step.start', 'step.error', 'run.done'] })
  const res = await s.post('cv1', failed.id, 'retry', { step: 'doc_to_khai' })
  assert.equal(res.statusCode, 202)
  assert.equal(s.calls[0][0], 'retryStep')
  assert.equal(s.calls[0][1].step, 'doc_to_khai')
  await waitFor(ended(s, failed.id), 'the retry to end')
  const msg = await s.post('cv1', failed.id, 'messages', { prompt: 'Thêm bước kết thúc' })
  assert.equal(msg.statusCode, 202)
  assert.equal(s.calls[1][0], 'reviseRun')
  assert.equal(s.calls[1][1].prompt, 'Thêm bước kết thúc')
  await waitFor(ended(s, failed.id), 'the revise to end')

  const running = seed(s.w, { status: 'chay', code: OTHER_CODE, events: ['run.start'] })
  assert.equal((await s.post('cv1', running.id, 'retry', { step: 'doc_to_khai' })).statusCode, 409)
  assert.equal((await s.post('cv1', running.id, 'messages', { prompt: 'Sửa' })).statusCode, 409)
  assert.equal((await s.post('cv1', failed.id, 'retry', {})).statusCode, 400)
  assert.equal((await s.post('cv1', failed.id, 'messages', { prompt: ' ' })).statusCode, 400)
  assert.equal(s.calls.length, 2)
})

test('a retry or a chat sentence is refused while another run of the officer is active on the procedure, or a part waits for approval', async (t) => {
  const s = await setup(t)
  const old = seed(s.w, { status: 'xong', events: ['run.start', 'run.done'] })
  const other = seed(s.w, { status: 'chay', events: ['run.start'] })
  for (const [what, body] of [['retry', { step: 'doc_to_khai' }], ['messages', { prompt: 'Sửa' }]]) {
    const res = await s.post('cv1', old.id, what, body)
    assert.equal(res.statusCode, 409, what)
    assert.equal(res.json().message, BUSY)
  }
  other.status = 'xong'
  s.w.drafts.push({ id: 'd1', kind: 'quy-tac', ref: CODE, status: 'cho-duyet' })
  const res = await s.post('cv1', old.id, 'messages', { prompt: 'Sửa' })
  assert.equal(res.statusCode, 409)
  assert.equal(res.json().message, IN_REVIEW)
  assert.equal(s.runOf(old.id).status, 'xong')
  assert.equal(s.calls.length, 0)
})

test('a retry the script refuses gives back the status the run had, with its end time', async (t) => {
  const s = await setup(t, { over: { retryStep: async () => { throw new HttpError(409, 'Việc này không lỗi, không cần thử lại') } } })
  const run = seed(s.w, { status: 'xong', events: ['run.start', 'run.done'] })
  const res = await s.post('cv1', run.id, 'retry', { step: 'doc_to_khai' })
  assert.equal(res.statusCode, 409)
  assert.equal(res.json().message, 'Việc này không lỗi, không cần thử lại')
  assert.equal(s.runOf(run.id).status, 'xong')
  assert.equal(s.runOf(run.id).ended_at, '2026-11-24T00:05:00.000Z')
})

test('cancel of a waiting run, or of one left running without a runner, ends it with run.cancel', async (t) => {
  const s = await setup(t)
  for (const status of ['cho', 'chay']) {
    const run = seed(s.w, { status, events: ['run.start', 'ask'] })
    const res = await s.post('cv1', run.id, 'cancel')
    assert.equal(res.statusCode, 202, status)
    assert.equal(s.runOf(run.id).status, 'huy')
    assert.ok(s.runOf(run.id).ended_at)
    const last = s.w.events.filter((e) => e.run_id === run.id).at(-1)
    assert.deepEqual([last.seq, last.type], [3, 'run.cancel'])
    assert.equal((await s.post('cv1', run.id, 'cancel')).statusCode, 409)
  }
})

test('cancel of a run that is running stops it through its signal', async (t) => {
  const s = await setup(t, {
    over: {
      startRun: async (args) => {
        await args.store.append(args.run.id, 'run.start', {})
        await new Promise((r) => args.ctx.signal.addEventListener('abort', r))
        await args.store.append(args.run.id, 'run.cancel', {})
        await args.store.setStatus(args.run.id, 'huy')
      },
    },
  })
  const { runId } = (await s.create('cv1')).json()
  await waitFor(() => s.w.events.length === 1, 'run.start')
  assert.equal((await s.post('cv1', runId, 'cancel')).statusCode, 202)
  await waitFor(ended(s, runId), 'the cancel')
  assert.equal(s.runOf(runId).status, 'huy')
  assert.deepEqual(s.w.events.map((e) => e.type), ['run.start', 'run.cancel'])
})

test('a stream over an old run.done followed by a retry stays open until the retry ends', async (t) => {
  const s = await setup(t)
  const run = seed(s.w, { status: 'chay', events: ['run.start', 'step.error', 'run.done', 'step.start'] })
  let done = false
  const stream = s.events('cv1', run.id).then((r) => { done = true; return r })
  await waitFor(() => s.w.calls.includes(`GET /data/agent_runs?id=eq.${run.id}&select=status`), 'the stream to follow')
  await new Promise((r) => setTimeout(r, 20))
  assert.equal(done, false)
  const store = s.app.agentRuns.store
  await store.append(run.id, 'step.done', { step: 'doc_to_khai' })
  await store.append(run.id, 'run.done', { todo: [] })
  const res = await stream
  assert.deepEqual(frames(res.body).map((f) => f.id), [1, 2, 3, 4, 5, 6])
})

test('a stream ends once a waiting run has sent its ask, and on a live ask', async (t) => {
  const s = await setup(t)
  const waiting = seed(s.w, { status: 'cho', events: ['run.start', 'ask'] })
  assert.deepEqual(frames((await s.events('cv1', waiting.id)).body).map((f) => f.event), ['run.start', 'ask'])
  const running = seed(s.w, { status: 'chay', events: ['run.start'] })
  const stream = s.events('cv1', running.id)
  await waitFor(() => s.w.calls.includes(`GET /data/agent_runs?id=eq.${running.id}&select=status`), 'the stream to follow')
  await s.app.agentRuns.store.append(running.id, 'ask', { id: 'mode' })
  assert.deepEqual(frames((await stream).body).map((f) => f.event), ['run.start', 'ask'])
})

test('a stream ends on a last event read back before the run\'s status is written', async (t) => {
  const s = await setup(t)
  const run = seed(s.w, { status: 'chay', events: ['run.start', 'step.done', 'run.done'] })
  assert.deepEqual(frames((await s.events('cv1', run.id)).body).map((f) => f.id), [1, 2, 3])
})

test('a stream sends a ping comment while nothing happens', async (t) => {
  const s = await setup(t, { pingMs: 5 })
  const run = seed(s.w, { status: 'chay', events: ['run.start'] })
  const address = await s.app.listen({ host: '127.0.0.1', port: 0 })
  const res = await fetch(`${address}/api/designer/agent/runs/${run.id}/events`, { headers: s.as('cv1') })
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let body = ''
  while (!body.includes('\n\n: ping\n\n')) body += decoder.decode((await reader.read()).value)
  await s.app.agentRuns.store.append(run.id, 'run.error', { code: 'internal' })
  for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) body += decoder.decode(chunk.value)
  assert.deepEqual(frames(body).map((f) => f.event), ['run.start', 'run.error'])
})

test('a reader who goes away is no longer followed', async (t) => {
  const w = platform()
  const store = createRunStore({ gw: w.gw, bffToken: async () => 'svc', log: { error: () => {} } })
  let following = 0
  const subscribe = store.subscribe
  store.subscribe = (runId, onEvent) => {
    following++
    const off = subscribe(runId, onEvent)
    return () => { following--; off() }
  }
  const s = await setup(t, { w, store })
  const run = seed(w, { status: 'chay', events: ['run.start'] })
  const address = await s.app.listen({ host: '127.0.0.1', port: 0 })
  const gone = new AbortController()
  const res = await fetch(`${address}/api/designer/agent/runs/${run.id}/events`, { headers: s.as('cv1'), signal: gone.signal })
  const reader = res.body.getReader()
  const first = new TextDecoder().decode((await reader.read()).value)
  assert.match(first, /^id: 1\nevent: run.start/)
  await waitFor(() => following === 1, 'the stream to follow')
  gone.abort()
  await waitFor(() => following === 0, 'the follower to be let go')
})

test('no run is started or steered before the runs lost with the last process are recovered', async (t) => {
  const s = await setup(t, { ready: false })
  const res = await s.create('cv1')
  assert.equal(res.statusCode, 503)
  const run = seed(s.w, { status: 'cho', events: ['run.start', 'ask'] })
  assert.equal((await s.post('cv1', run.id, 'answer', { choice: 'full' })).statusCode, 503)
  assert.equal((await s.post('cv1', run.id, 'cancel')).statusCode, 503)
  assert.equal(s.w.runs.length, 1)
  assert.equal(s.runOf(run.id).status, 'cho')
  s.app.agentRuns.ready = true
  assert.equal((await s.post('cv1', run.id, 'cancel')).statusCode, 202)
})

test('the days a run is kept come from AGENT_RUN_RETENTION_DAYS, a positive whole number, else 90 with a warning', async () => {
  const warned = []
  const log = { warn: (...args) => warned.push(args) }
  assert.equal(retentionDays({}, log), 90)
  assert.equal(retentionDays({ AGENT_RUN_RETENTION_DAYS: '30' }, log), 30)
  assert.equal(warned.length, 0)
  for (const bad of ['abc', '0', '-1', '1.5', '', ' ', '1e2']) assert.equal(retentionDays({ AGENT_RUN_RETENTION_DAYS: bad }, log), 90, bad)
  assert.equal(warned.length, 7)
})

test('pruning calls prune_agent_runs with the days to keep', async () => {
  const w = platform()
  assert.equal(await pruneRuns({ gw: w.gw, token: 'svc', days: 30 }), 3)
  assert.deepEqual(w.rpc, [{ p_days: 30 }])
})

test('a code with neither a national snapshot nor a row needs a name and a place: 400, nothing written, and the officer can go on', async (t) => {
  const s = await setup(t)
  const unknown = 'ma-rieng.1'
  for (const payload of [{}, { name: 'Đăng ký' }, { name: '  ', jurisdiction: 'noi-cu-tru' }, { jurisdiction: 'bat-ky' }]) {
    const res = await s.create('cv1', payload, unknown)
    assert.equal(res.statusCode, 400, JSON.stringify(payload))
    assert.equal(res.json().message, UNKNOWN_CODE)
  }
  assert.deepEqual([s.w.runs.length, s.w.events.length, s.calls.length], [0, 0, 0])
  // The reservation was let go: the same officer is not told a run is going on.
  assert.equal((await s.create('cv1', { name: 'Đăng ký', jurisdiction: 'noi-cu-tru' }, unknown)).statusCode, 202)
})

test('a code the province already has runs without a name, as does one of the national snapshots', async (t) => {
  const s = await setup(t, { w: platform({ services: [{ code: 'ma-rieng.2', status: 'nhap', draft: { name: 'Thủ tục riêng' }, jsonld: null }] }) })
  assert.equal((await s.create('cv1', {}, 'ma-rieng.2')).statusCode, 202)
  assert.equal((await s.create('cv2', {}, CODE)).statusCode, 202)
})
