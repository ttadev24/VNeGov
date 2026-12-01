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
import nodemailer from 'nodemailer'
import { createMailer, mailBudget } from './mail.js'
import { messagesTtlDays, oneAtATime, purgeQuestionMessages, sweepQuestions, sweepSeconds } from './questionSweep.js'

const ON = { SMTP_HOST: 'smtp.example.test', MAIL_FROM: 'no-reply@example.test' }
const URL_BASE = 'http://example.test'
const HOUR = 3_600_000
const DAY = 24 * HOUR
const START = '2026-11-10T02:00:00.000Z'
const at = (ms) => new Date(Date.parse(START) + ms)
const CLOCK = { remindAfter: 'P2D', waitLimit: 'P7D' }

// The rows and processes of the platform in memory. Every filter is applied as PostgREST would; a filter or a path it does not
// know throws, so a query the sweep gets wrong fails here instead of matching nothing in silence.
function world({ questions = [], messages = [], flows = {}, before = () => {} } = {}) {
  const state = { questions: structuredClone(questions), messages: structuredClone(messages), flows: structuredClone(flows), calls: [] }
  const tables = { questions: 'questions', question_messages: 'messages' }
  const matches = (row, key, cond) => {
    const value = row[key]
    if (cond === 'not.is.null') return value !== null && value !== undefined
    if (cond === 'is.null') return value === null || value === undefined
    if (cond === 'is.true') return value === true
    const [op, ...rest] = cond.split('.')
    const arg = rest.join('.')
    if (op === 'eq') return (value !== null && typeof value === 'object' ? JSON.stringify(value) : String(value)) === arg
    if (op === 'in') return arg.replace(/^\(|\)$/g, '').split(',').includes(String(value))
    if (op === 'lt') return value !== null && value !== undefined && Date.parse(value) < Date.parse(arg)
    throw new Error(`filter ${key}=${cond} is not known to the fake`)
  }
  const project = (row, select) => (select ? Object.fromEntries(select.split(',').map((c) => [c, row[c] ?? null])) : structuredClone(row))
  const gw = async (_t, path, { method = 'GET', body, prefer } = {}) => {
    state.calls.push({ method, path, body })
    await before({ method, path, state })
    const [base, query = ''] = path.split('?')
    if (base === '/workflow/query/tasks' && method === 'POST') {
      const task = state.flows[body.processInstanceId]?.task
      return { data: task ? [{ taskDefinitionKey: task }] : [] }
    }
    const vars = /^\/workflow\/runtime\/process-instances\/([^/]+)\/variables$/.exec(base)
    if (vars && method === 'GET') {
      const flow = state.flows[decodeURIComponent(vars[1])]
      if (flow?.down) throw Object.assign(new Error('Nền tảng từ chối yêu cầu'), { status: 502, detail: 'GET -> 500' })
      if (!flow || !flow.task) throw Object.assign(new Error('Không tìm thấy'), { status: 404, detail: 'GET -> 404' })
      return Object.entries(flow.vars).map(([name, value]) => ({ name, value }))
    }
    const table = tables[/^\/data\/(\w+)$/.exec(base)?.[1]]
    if (!table) throw new Error(`unexpected ${method} ${path}`)
    const q = new URLSearchParams(query)
    const select = q.get('select')
    const filters = [...q.entries()].filter(([k]) => !['select', 'order', 'limit'].includes(k))
    const hit = state[table].filter((row) => filters.every(([k, v]) => matches(row, k, v)))
    if (method === 'GET') return hit.map((row) => project(row, select))
    if (method === 'PATCH') {
      for (const row of hit) Object.assign(row, structuredClone(body))
      return prefer === 'return=representation' ? hit.map((row) => project(row, select)) : null
    }
    if (method === 'DELETE') {
      state[table] = state[table].filter((row) => !hit.includes(row))
      return prefer === 'return=representation' ? hit.map((row) => project(row, select)) : null
    }
    throw new Error(`unexpected ${method} ${path}`)
  }
  return { gw, state }
}

function outbox({ failFor = [] } = {}) {
  const sent = []
  const transport = nodemailer.createTransport({ jsonTransport: true })
  transport.sendMail = async (message) => {
    if (failFor.includes(message.to)) throw Object.assign(new Error(`550 mailbox ${message.to} unavailable`), { code: 'EENVELOPE' })
    sent.push(message)
    return { messageId: String(sent.length) }
  }
  return { sent, mailer: createMailer({ env: ON, transport }) }
}

function logger() {
  const lines = []
  const at = (level) => (obj, msg) => lines.push(JSON.stringify({ level, ...obj, msg }))
  return { lines, log: { info: at('info'), warn: at('warn'), error: at('error'), debug: at('debug') } }
}

const waiting = (id, extra = {}) => ({
  id, code: `HD-${id.toUpperCase()}-0000`, status: 'cho-dan', due_at: '2026-11-12T02:00:00.000Z', waiting_since: START, wait_no: 1,
  wait_expired: false, process_instance_id: `pi-${id}`, notify_email: `${id}@example.test`, mails: [], ...extra,
})
const remindDue = { task: 'cho-nguoi-dan', vars: { ...CLOCK, remindDue: true, waitExpired: false } }
const expired = { task: 'lam-ro', vars: { ...CLOCK, remindDue: true, waitExpired: true } }

const sweep = (gw, { now, mailer, env = ON, budget = mailBudget({ dailyMax: 100 }), log } = {}) =>
  sweepQuestions({ gw, token: 't', mailer, budget, env, publicUrl: URL_BASE, now: () => now, log })

test('a due reminder is mailed once', async () => {
  const { gw, state } = world({ questions: [waiting('a')], flows: { 'pi-a': remindDue } })
  const { sent, mailer } = outbox()
  const first = await sweep(gw, { now: at(2 * DAY + HOUR), mailer })
  const second = await sweep(gw, { now: at(2 * DAY + 2 * HOUR), mailer })
  assert.equal(sent.length, 1)
  assert.equal(sent[0].to, 'a@example.test')
  assert.ok(sent[0].subject.includes('vẫn chờ'))
  assert.ok(sent[0].text.includes('17/11/2026'), 'the end of the wait is the start plus the wait limit of the process')
  assert.deepEqual(state.questions[0].mails, [{ kind: 'nhac', wait: 1 }])
  assert.equal(state.questions[0].status, 'cho-dan')
  assert.equal(first.reminded, 1)
  assert.equal(second.reminded, 0)
})

test('an expired wait goes back to the officer with the mark', async () => {
  const { gw, state } = world({ questions: [waiting('a')], flows: { 'pi-a': expired } })
  const { sent, mailer } = outbox()
  const now = at(7 * DAY + 10_000)
  const result = await sweep(gw, { now, mailer })
  const row = state.questions[0]
  assert.equal(row.status, 'lam-ro')
  assert.equal(row.wait_expired, true)
  assert.equal(row.waiting_since, null)
  // The department's clock stood still for the whole wait.
  assert.equal(row.due_at, new Date(Date.parse('2026-11-12T02:00:00.000Z') + 7 * DAY + 10_000).toISOString())
  assert.equal(result.expired, 1)
  assert.equal(sent.length, 0, 'a wait that is over gets no "still waiting" mail')
})

// The row moves to cho-dan before the lam-ro step completes, so for a moment Flowable is still at lam-ro with the marks of the
// wait before.
test('a new wait read before its step completes is neither expired nor reminded by the marks of the wait before', async () => {
  const now = at(7 * DAY + 10_000)
  const fresh = waiting('a', { wait_no: 2, waiting_since: new Date(now.getTime() - 1000).toISOString(), mails: [{ kind: 'nhac', wait: 1 }] })
  const { gw, state } = world({ questions: [fresh], flows: { 'pi-a': expired } })
  const { sent, mailer } = outbox()
  const result = await sweep(gw, { now, mailer })
  assert.equal(state.questions[0].status, 'cho-dan')
  assert.equal(state.questions[0].wait_expired, false)
  assert.equal(sent.length, 0)
  assert.deepEqual(result, { reminded: 0, expired: 0, finalMails: 0 })
})

test('a failed mail does not stop the next question, and a restart sends no second mail', async () => {
  const questions = [waiting('a'), waiting('b')]
  const flows = { 'pi-a': remindDue, 'pi-b': remindDue }
  const first = world({ questions, flows })
  const failing = outbox({ failFor: ['a@example.test'] })
  const { lines, log } = logger()
  await sweep(first.gw, { now: at(2 * DAY + HOUR), mailer: failing.mailer, log })
  assert.deepEqual(failing.sent.map((m) => m.to), ['b@example.test'])
  assert.ok(!lines.join('').includes('a@example.test') && !lines.join('').includes('b@example.test'), 'no address in the log')
  // As after a restart: a new platform client over the same rows, a new mailer and a new count of the day.
  const again = world({ questions: first.state.questions, flows })
  const fresh = outbox()
  const result = await sweep(again.gw, { now: at(2 * DAY + 2 * HOUR), mailer: fresh.mailer })
  assert.equal(fresh.sent.length, 0)
  assert.equal(result.reminded, 0)
})

test('a question whose platform call fails does not stop the others, and its error is logged with its code only', async () => {
  const questions = [waiting('a'), waiting('b'), waiting('c')]
  const flows = { 'pi-a': { ...remindDue, down: true }, 'pi-b': remindDue }
  const { gw } = world({ questions, flows })
  const { sent, mailer } = outbox()
  const { lines, log } = logger()
  await sweep(gw, { now: at(2 * DAY + HOUR), mailer, log })
  assert.deepEqual(sent.map((m) => m.to), ['b@example.test'])
  const failed = lines.map((l) => JSON.parse(l)).find((l) => l.code === 'HD-A-0000')
  assert.ok(failed, 'the failure names the question')
  assert.ok(!lines.join('').includes('@example.test'))
  // pi-c has ended: nothing to do and nothing broken.
  assert.ok(lines.map((l) => JSON.parse(l)).some((l) => l.code === 'HD-C-0000' && l.level === 'warn'))
})

test('a wait from before the clock marks, with no start, still expires when its timer has fired', async () => {
  const { gw, state } = world({ questions: [waiting('a', { waiting_since: null })], flows: { 'pi-a': expired } })
  const { sent, mailer } = outbox()
  const result = await sweep(gw, { now: at(7 * DAY + 10_000), mailer })
  assert.equal(state.questions[0].status, 'lam-ro')
  assert.equal(state.questions[0].wait_expired, true)
  assert.equal(state.questions[0].due_at, '2026-11-12T02:00:00.000Z', 'a wait with no start moves the due time by nothing')
  assert.equal(result.expired, 1)
  const reminder = world({ questions: [waiting('b', { waiting_since: null })], flows: { 'pi-b': remindDue } })
  await sweep(reminder.gw, { now: at(3 * DAY), mailer })
  assert.equal(sent.length, 0, 'no reminder without an end date to give')
})

test('a citizen who answers between the read and the expiry keeps the question in lam-ro without the mark', async () => {
  const reply = { id: 1, question_id: 'a', sender: 'dan', body: 'Đã ly hôn', at: at(7 * DAY).toISOString() }
  const { gw, state } = world({
    questions: [waiting('a')], flows: { 'pi-a': expired },
    // The reply lands while the sweep reads Flowable: leaveWait moves the row first, then completes the step.
    before: ({ path, state: s }) => {
      if (!path.endsWith('/variables') || s.messages.length) return
      Object.assign(s.questions[0], { status: 'lam-ro', waiting_since: null, wait_expired: false, citizen_wrote_at: reply.at })
      s.messages.push(reply)
    },
  })
  const result = await sweep(gw, { now: at(7 * DAY + 10_000), mailer: outbox().mailer })
  assert.equal(state.questions[0].status, 'lam-ro')
  assert.equal(state.questions[0].wait_expired, false)
  assert.deepEqual(state.messages, [reply])
  assert.equal(result.expired, 0)
})

const closed = (id, extra) => ({ id, code: `HD-${id.toUpperCase()}-0000`, wait_no: 0, mails: [], notify_email: `${id}@example.test`, merged_into: null, answered_at: null, closed_at: null, closed_reason: null, ...extra })

test('the last mail goes out and the address is deleted', async () => {
  const now = at(HOUR)
  const questions = [
    closed('a', { status: 'da-tra-loi', answered_at: START }),
    closed('b', { status: 'da-dong', closed_at: START, closed_reason: 'Người dân không bổ sung thông tin' }),
    // Merged into a question answered after the merge: approve_answer moved the merged row to da-tra-loi with it.
    closed('c', { status: 'da-tra-loi', merged_into: 'm1', answered_at: START }),
    closed('m1', { status: 'da-tra-loi', answered_at: START, notify_email: null }),
    // Merged into a question that was then closed: the merged row stays da-gop and gets the main question's reason.
    closed('d', { status: 'da-gop', merged_into: 'm2' }),
    closed('m2', { status: 'da-dong', closed_at: START, closed_reason: 'Câu hỏi không thuộc thẩm quyền của Sở', notify_email: null }),
    // Merged into a question still open: nothing yet.
    closed('e', { status: 'da-gop', merged_into: 'm3' }),
    closed('m3', { status: 'dang-soan', notify_email: null }),
    // Merged into a question already answered (attach): the merged row stays da-gop with no answered_at of its own.
    closed('g', { status: 'da-gop', merged_into: 'm4' }),
    closed('m4', { status: 'da-tra-loi', answered_at: START, notify_email: null }),
    closed('f', { status: 'moi' }),
  ]
  const { gw, state } = world({ questions })
  const { sent, mailer } = outbox()
  const result = await sweep(gw, { now, mailer })
  const byTo = Object.fromEntries(sent.map((m) => [m.to, m]))
  assert.deepEqual(Object.keys(byTo).sort(), ['a@example.test', 'b@example.test', 'c@example.test', 'd@example.test', 'g@example.test'])
  assert.ok(byTo['g@example.test'].subject.includes('HD-G-0000') && byTo['g@example.test'].subject.includes('đã có câu trả lời'))
  assert.ok(byTo['a@example.test'].subject.includes('đã có câu trả lời'))
  assert.ok(byTo['b@example.test'].text.includes('Lý do: Người dân không bổ sung thông tin'))
  assert.ok(byTo['c@example.test'].subject.includes('HD-C-0000'))
  assert.ok(byTo['d@example.test'].subject.includes('HD-D-0000'))
  assert.ok(byTo['d@example.test'].text.includes('Lý do: Câu hỏi không thuộc thẩm quyền của Sở'))
  const address = Object.fromEntries(state.questions.map((r) => [r.id, r.notify_email]))
  assert.deepEqual(address, { a: null, b: null, c: null, m1: null, d: null, m2: null, e: 'e@example.test', m3: null, g: null, m4: null, f: 'f@example.test' })
  assert.equal(result.finalMails, 5)
  assert.equal((await sweep(gw, { now: at(2 * HOUR), mailer })).finalMails, 0)
  assert.equal(sent.length, 5)
})

test('an address whose last mail keeps failing is deleted 24 hours after closing', async () => {
  const questions = [
    closed('a', { status: 'da-tra-loi', answered_at: START }),
    // A merged question with no answered_at of its own counts from the answer of its main question.
    closed('g', { status: 'da-gop', merged_into: 'm' }),
    closed('m', { status: 'da-tra-loi', answered_at: START, notify_email: null }),
  ]
  const { gw, state } = world({ questions })
  const { sent, mailer } = outbox({ failFor: ['a@example.test', 'g@example.test'] })
  const address = () => state.questions.map((r) => r.notify_email)
  await sweep(gw, { now: at(23 * HOUR), mailer })
  assert.deepEqual(address(), ['a@example.test', 'g@example.test', null], 'tried again later')
  assert.ok(state.questions.every((r) => r.mails.length === 0))
  await sweep(gw, { now: at(DAY + HOUR), mailer })
  assert.deepEqual(address(), [null, null, null])
  assert.equal(sent.length, 0)
})

test('a last mail the day has no unit for is tried again, until 24 hours after closing', async () => {
  const questions = [closed('a', { status: 'da-dong', closed_at: START, closed_reason: 'Người dân không bổ sung thông tin' })]
  const { gw, state } = world({ questions })
  const { sent, mailer } = outbox()
  await sweep(gw, { now: at(HOUR), mailer, budget: mailBudget({ dailyMax: 0 }) })
  assert.equal(state.questions[0].notify_email, 'a@example.test')
  await sweep(gw, { now: at(2 * HOUR), mailer })
  assert.equal(sent.length, 1)
  assert.equal(state.questions[0].notify_email, null)
})

test('an address whose last mail went out but was not deleted is deleted on the next sweep, without a second mail', async () => {
  const { gw, state } = world({ questions: [closed('a', { status: 'da-tra-loi', answered_at: START, mails: [{ kind: 'tra-loi', wait: 0 }] })] })
  const { sent, mailer } = outbox()
  await sweep(gw, { now: at(HOUR), mailer })
  assert.equal(sent.length, 0)
  assert.equal(state.questions[0].notify_email, null)
})

test('messages of a question closed longer than the limit are deleted, the question stays', async () => {
  const now = at(40 * DAY)
  const old = new Date(now.getTime() - 31 * DAY).toISOString()
  const recent = new Date(now.getTime() - 5 * DAY).toISOString()
  const questions = [
    closed('a', { status: 'da-dong', closed_at: old, closed_reason: 'x'.repeat(12), notify_email: null }),
    closed('b', { status: 'da-tra-loi', answered_at: recent, notify_email: null }),
    closed('c', { status: 'lam-ro', notify_email: null }),
    closed('d', { status: 'da-gop', merged_into: 'a', notify_email: null }),
    closed('e', { status: 'da-tra-loi', answered_at: old, notify_email: null }),
  ]
  const msg = (id, qid) => ({ id, question_id: qid, sender: 'dan', body: 'tin', at: START })
  const messages = [msg(1, 'a'), msg(2, 'a'), msg(3, 'b'), msg(4, 'c'), msg(5, 'd'), msg(6, 'e')]
  const { gw, state } = world({ questions, messages })
  assert.equal(await purgeQuestionMessages({ gw, token: 't', env: {}, now: () => now }), 4)
  assert.deepEqual(state.messages.map((m) => m.id), [3, 4])
  assert.equal(state.questions.length, 5)
  const shorter = world({ questions, messages })
  await purgeQuestionMessages({ gw: shorter.gw, token: 't', env: { QUESTION_MESSAGES_TTL_DAYS: '3' }, now: () => now })
  assert.deepEqual(shorter.state.messages.map((m) => m.id), [4])
})

// Spec 6.7: the exchange is purged by the hourly purge, next to the checklists, not by the sweep that runs every minute.
test('the sweep leaves the exchanges of closed questions to the hourly purge', async () => {
  const old = new Date(at(40 * DAY).getTime() - 31 * DAY).toISOString()
  const { gw, state } = world({
    questions: [closed('a', { status: 'da-dong', closed_at: old, closed_reason: 'x'.repeat(12), notify_email: null })],
    messages: [{ id: 1, question_id: 'a', sender: 'dan', body: 'tin', at: START }],
  })
  await sweep(gw, { now: at(40 * DAY), mailer: outbox().mailer })
  assert.equal(state.messages.length, 1)
  assert.ok(!state.calls.some((c) => c.path.startsWith('/data/question_messages')))
})

test('nothing is mailed and nothing breaks without SMTP', async () => {
  const questions = [
    waiting('a'), waiting('b'),
    closed('c', { status: 'da-tra-loi', answered_at: START }),
    closed('d', { status: 'da-tra-loi', answered_at: new Date(at(7 * DAY + 10_000).getTime() - HOUR).toISOString() }),
  ]
  const { gw, state } = world({ questions, flows: { 'pi-a': remindDue, 'pi-b': expired } })
  const { sent, mailer } = outbox()
  const result = await sweep(gw, { now: at(7 * DAY + 10_000), mailer, env: {} })
  assert.equal(sent.length, 0)
  assert.deepEqual(result, { reminded: 0, expired: 1, finalMails: 0 })
  assert.equal(state.questions.find((r) => r.id === 'b').status, 'lam-ro')
  assert.equal(state.questions.find((r) => r.id === 'c').notify_email, null, 'past 24 hours the address goes even with mail off')
  assert.equal(state.questions.find((r) => r.id === 'd').notify_email, 'd@example.test')
  assert.ok(state.questions.every((r) => r.mails.length === 0))
})

test('a tick is skipped while the last sweep still runs', { timeout: 2000 }, async () => {
  let release
  let runs = 0
  const tick = oneAtATime(() => { runs += 1; return new Promise((r) => { release = r }) })
  const first = tick()
  await tick()
  assert.equal(runs, 1)
  release()
  await first
  const again = tick()
  assert.equal(runs, 2)
  release()
  await again
})

test('a failing sweep is logged and the next tick runs', async () => {
  const { lines, log } = logger()
  let runs = 0
  const tick = oneAtATime(async () => { runs += 1; throw Object.assign(new Error('down'), { status: 502 }) }, log)
  await tick()
  await tick()
  assert.equal(runs, 2)
  assert.equal(JSON.parse(lines[0]).level, 'error')
})

test('the sweep period and the message limit come from the environment, with defaults for any bad value', () => {
  assert.equal(sweepSeconds({ QUESTION_SWEEP_SECONDS: '15' }), 15)
  assert.equal(messagesTtlDays({ QUESTION_MESSAGES_TTL_DAYS: '7' }), 7)
  for (const bad of [undefined, '', '0', '-3', 'abc']) {
    assert.equal(sweepSeconds({ QUESTION_SWEEP_SECONDS: bad }), 60)
    assert.equal(messagesTtlDays({ QUESTION_MESSAGES_TTL_DAYS: bad }), 30)
  }
})
