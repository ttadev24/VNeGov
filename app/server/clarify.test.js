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
import { HttpError } from './forms.js'
import { durationMs, clarifyClock, enterClarify, askCitizen, citizenMessage, markClear, closeQuestion, expireWait } from './clarify.js'
import { publicView } from './questions.js'

const NOW = new Date('2026-11-13T09:30:00Z')
const ASKED = '2026-11-13T05:00:00.000Z'
const DUE = '2026-11-15T02:00:00.000Z'
const DUE_AFTER_WAIT = '2026-11-15T06:30:00.000Z' // 4.5 hours waited
const RULES = { facts: [{ id: 'tinh-trang', question: 'Trước đây bạn đã từng kết hôn chưa?', options: [{ value: 'chua', label: 'Chưa từng' }, { value: 'ly-hon', label: 'Đã ly hôn' }] }], rules: [] }

const question = (extra = {}) => ({ id: 'q-1', code: 'HD-4F9K-2M0A', question: 'Tôi cần giấy xác nhận tình trạng hôn nhân', context: { serviceCode: '1.001' }, status: 'lam-ro',
  process_instance_id: 'pi-1', due_at: DUE, created_at: '2026-11-13T02:00:00.000Z', answered_at: null, draft: null, knowledge_id: null, merged_into: null, drafted_by: 'chuyenvien.an',
  waiting_since: null, wait_no: 0, wait_expired: false, citizen_wrote_at: null, closed_reason: null, closed_at: null, notify_email: null, ...extra })
const DRAFT = { title: 'T', text: 'Văn bản', citations: [] }

// The answer loop of vong-tra-loi.bpmn20.xml: where completing a step with these variables takes the process.
const NEXT = {
  'phan-loai': (v) => (v.action === 'clarify' ? 'lam-ro' : v.action === 'draft' ? 'soan' : null),
  soan: (v) => (v.next === 'clarify' ? 'lam-ro' : 'duyet'),
  'lam-ro': (v) => ({ ask: 'cho-nguoi-dan', clear: 'soan', close: null })[v.outcome],
  'cho-nguoi-dan': () => 'lam-ro',
  duyet: (v) => (v.decision === 'approve' ? null : 'soan'),
}

const filtersOf = (query) => [...new URLSearchParams(query)].filter(([k]) => !['select', 'order', 'limit'].includes(k))
const matches = (row, filters) => filters.every(([k, cond]) => {
  const [op, ...rest] = cond.split('.')
  const v = rest.join('.')
  if (op === 'eq') return String(row[k] ?? '') === v
  if (op === 'is') return v === 'null' ? row[k] == null : String(row[k]) === v
  throw new Error(`filter ${k}=${cond} not understood`)
})

/**
 * The platform as these functions see it: the two tables with every eq/is filter applied, the rule sets, and Flowable's open step
 * per instance moving as the BPMN does. `on(call)` runs before each call, to play a request that arrives in between.
 */
function platform({ rows = [question()], messages = [], tasks = { 'pi-1': 'lam-ro' }, ruleSets = { '1.001': RULES }, on } = {}) {
  const state = { rows, messages, tasks: { ...tasks }, completed: [], calls: [], nextId: 100 }
  const gw = async (_t, path, { method = 'GET', body } = {}) => {
    state.calls.push({ method, path, body })
    await on?.({ method, path, body, state })
    const [base, query = ''] = path.split('?')
    if (base === '/data/questions') {
      const found = state.rows.filter((r) => matches(r, filtersOf(query)))
      if (method === 'GET') return structuredClone(found)
      if (method === 'PATCH') { for (const r of found) Object.assign(r, structuredClone(body)); return structuredClone(found) }
    }
    if (base === '/data/question_messages') {
      if (method === 'POST') { const saved = { id: state.nextId++, ...body }; state.messages.push(saved); return [structuredClone(saved)] }
      const found = state.messages.filter((m) => matches(m, filtersOf(query)))
      if (method === 'DELETE') { state.messages = state.messages.filter((m) => !found.includes(m)); return null }
      const params = new URLSearchParams(query)
      const sorted = params.get('order')?.startsWith('at.desc') ? [...found].reverse() : found
      return structuredClone(params.get('limit') ? sorted.slice(0, Number(params.get('limit'))) : sorted)
    }
    if (base === '/data/service_rules') {
      const code = new URLSearchParams(query).get('service_code').slice(3)
      return ruleSets[code] ? [{ body: ruleSets[code] }] : []
    }
    if (path === '/workflow/query/tasks') {
      const key = state.tasks[body.processInstanceId]
      if (!key || (body.taskDefinitionKey && body.taskDefinitionKey !== key)) return { data: [] }
      return { data: [{ id: `task-${body.processInstanceId}-${key}`, taskDefinitionKey: key }] }
    }
    if (path.startsWith('/workflow/runtime/tasks/') && method === 'POST') {
      const [, pid, key] = /^task-(pi-\d+)-(.+)$/.exec(path.split('/').pop())
      if (state.tasks[pid] !== key) throw Object.assign(new HttpError(502, 'Nền tảng từ chối yêu cầu'), { detail: 'POST -> 404' })
      const variables = Object.fromEntries(body.variables.map((v) => [v.name, v.value]))
      state.completed.push({ key, variables })
      state.tasks[pid] = NEXT[key](variables)
      return null
    }
    throw new Error(`unexpected ${method} ${path}`)
  }
  return { gw, state }
}

const flowableCalls = (state) => state.calls.filter((c) => c.path.startsWith('/workflow'))
const rejectsWith = (status, message) => (e) => e.status === status && (message === undefined || e.message === message)
const ask = (gw, row, extra = {}) => askCitizen({ gw, token: 't', row, text: 'Trước đây bạn đã từng kết hôn chưa?', now: () => new Date(ASKED), env: {}, ...extra })
const reply = (gw, extra = {}) => citizenMessage({ gw, token: 't', code: 'HD-4F9K-2M0A', text: 'Tôi đã ly hôn năm 2020', now: () => NOW, ...extra })
const waiting = (extra = {}) => question({ status: 'cho-dan', waiting_since: ASKED, wait_no: 1, ...extra })
const ruleAsk = { question_id: 'q-1', sender: 'so', body: 'Trước đây bạn đã từng kết hôn chưa?', at: ASKED, options: RULES.facts[0].options, fact_id: 'tinh-trang' }

test('durationMs reads days, hours, minutes and seconds and nothing else', () => {
  assert.equal(durationMs('P2D'), 2 * 86_400_000)
  assert.equal(durationMs('PT5M'), 5 * 60_000)
  assert.equal(durationMs('PT20S'), 20_000)
  assert.equal(durationMs('P1DT2H'), 26 * 3_600_000)
  for (const bad of ['2 days', 'P', 'PT', 'P1W', '', undefined, 5]) assert.equal(durationMs(bad), null, String(bad))
})

test('clarifyClock takes the two durations and falls back to two and seven days', () => {
  assert.deepEqual(clarifyClock({ CLARIFY_REMIND_AFTER: 'PT5M', CLARIFY_WAIT_LIMIT: 'PT20M' }), { remindAfter: 'PT5M', waitLimit: 'PT20M' })
  assert.deepEqual(clarifyClock({ CLARIFY_REMIND_AFTER: '2 days', CLARIFY_WAIT_LIMIT: 'PT0S' }), { remindAfter: 'P2D', waitLimit: 'P7D' })
  assert.deepEqual(clarifyClock({}), { remindAfter: 'P2D', waitLimit: 'P7D' })
})

// ---- every move of spec 6.1 ----

test('choosing to clarify at the classify step takes the question for the officer', async () => {
  const { gw, state } = platform({ rows: [question({ status: 'moi', drafted_by: null })], tasks: { 'pi-1': 'phan-loai' } })
  assert.deepEqual(await enterClarify({ gw, token: 't', row: question({ status: 'moi', drafted_by: null }), username: 'chuyenvien.an', from: 'moi' }), { status: 'lam-ro' })
  assert.equal(state.rows[0].status, 'lam-ro')
  assert.equal(state.rows[0].drafted_by, 'chuyenvien.an')
  assert.deepEqual(state.completed, [{ key: 'phan-loai', variables: { action: 'clarify' } }])
  assert.equal(state.tasks['pi-1'], 'lam-ro')
})

test('choosing to clarify while drafting keeps the draft and leaves soan with next clarify', async () => {
  const row = question({ status: 'dang-soan', draft: { title: 'Nháp', text: 'Bản nháp đang có' } })
  const { gw, state } = platform({ rows: [structuredClone(row)], tasks: { 'pi-1': 'soan' } })
  await enterClarify({ gw, token: 't', row, username: 'chuyenvien.an', from: 'dang-soan' })
  assert.equal(state.rows[0].status, 'lam-ro')
  assert.deepEqual(state.rows[0].draft, row.draft)
  assert.deepEqual(state.completed, [{ key: 'soan', variables: { next: 'clarify' } }])
})

test('the first message to the citizen starts a wait with fresh clock variables', async () => {
  const { gw, state } = platform()
  assert.deepEqual(await ask(gw, question(), { env: { CLARIFY_REMIND_AFTER: 'PT5M', CLARIFY_WAIT_LIMIT: 'PT20M' } }), { status: 'cho-dan' })
  const row = state.rows[0]
  assert.equal(row.status, 'cho-dan')
  assert.equal(row.waiting_since, ASKED)
  assert.equal(row.wait_no, 1)
  assert.equal(row.wait_expired, false)
  assert.deepEqual(state.completed, [{ key: 'lam-ro', variables: { outcome: 'ask', remindAfter: 'PT5M', waitLimit: 'PT20M', remindDue: false, waitExpired: false } }])
  assert.equal(state.tasks['pi-1'], 'cho-nguoi-dan')
  assert.deepEqual(state.messages.map(({ sender, body, options, fact_id }) => ({ sender, body, options, fact_id })), [{ sender: 'so', body: 'Trước đây bạn đã từng kết hôn chưa?', options: null, fact_id: null }])
})

test('asking again after the wait expired removes the mark and starts the next wait', async () => {
  const row = question({ wait_no: 1, wait_expired: true })
  const { gw, state } = platform({ rows: [structuredClone(row)] })
  await ask(gw, row)
  assert.equal(state.rows[0].wait_no, 2)
  assert.equal(state.rows[0].wait_expired, false)
  assert.equal(state.completed[0].variables.waitExpired, false)
})

test('a message of the officer can carry two to four options whose values the server sets', async () => {
  const { gw, state } = platform()
  await ask(gw, question(), { options: [' Bản chính ', 'Bản sao'] })
  assert.deepEqual(state.messages[0].options, [{ value: '1', label: 'Bản chính' }, { value: '2', label: 'Bản sao' }])
  for (const options of [['Một'], ['a', 'b', 'c', 'd', 'e'], ['a', 'x'.repeat(81)], ['a', ' '], ['a', 'a'], 'a,b', [1, 2]]) {
    const other = platform()
    await assert.rejects(ask(other.gw, question(), { options }), rejectsWith(400), JSON.stringify(options))
    assert.equal(other.state.messages.length, 0)
  }
})

test('a rule question takes its options from the fact and ignores the options sent', async () => {
  const { gw, state } = platform()
  await ask(gw, question(), { factId: 'tinh-trang', ruleSet: RULES, options: ['Khác', 'Không biết'] })
  assert.deepEqual(state.messages[0].options, RULES.facts[0].options)
  assert.equal(state.messages[0].fact_id, 'tinh-trang')
  const other = platform()
  await assert.rejects(ask(other.gw, question(), { factId: 'khong-co', ruleSet: RULES }), rejectsWith(400))
  await assert.rejects(ask(other.gw, question(), { factId: 'tinh-trang', ruleSet: null }), rejectsWith(400))
  assert.equal(other.state.messages.length, 0)
})

test('the citizen\'s answer during a wait hands the question back to the officer', async () => {
  const { gw, state } = platform({ rows: [waiting()], messages: [ruleAsk], tasks: { 'pi-1': 'cho-nguoi-dan' } })
  await reply(gw)
  const row = state.rows[0]
  assert.equal(row.status, 'lam-ro')
  assert.equal(row.waiting_since, null)
  assert.equal(row.citizen_wrote_at, NOW.toISOString(), 'the queue reads the answer as the citizen writing after the department')
  assert.deepEqual(state.completed.map((c) => c.key), ['cho-nguoi-dan'])
  assert.equal(state.tasks['pi-1'], 'lam-ro')
  assert.deepEqual(state.messages.at(-1), { id: 100, question_id: 'q-1', sender: 'dan', body: 'Tôi đã ly hôn năm 2020', at: NOW.toISOString() })
})

test('a message while the department holds the question is kept and marked, the status stays', async () => {
  for (const status of ['moi', 'lam-ro', 'dang-soan']) {
    const { gw, state } = platform({ rows: [question({ status })], tasks: { 'pi-1': status === 'moi' ? 'phan-loai' : status === 'lam-ro' ? 'lam-ro' : 'soan' } })
    await reply(gw)
    assert.equal(state.rows[0].status, status)
    assert.equal(state.rows[0].citizen_wrote_at, NOW.toISOString(), status)
    assert.equal(state.messages.length, 1)
    assert.deepEqual(flowableCalls(state), [], status)
  }
})

test('clear from the clarify step goes to drafting', async () => {
  const { gw, state } = platform()
  assert.deepEqual(await markClear({ gw, token: 't', row: question(), username: 'chuyenvien.an', now: () => NOW }), { status: 'dang-soan' })
  assert.equal(state.rows[0].status, 'dang-soan')
  assert.deepEqual(state.completed, [{ key: 'lam-ro', variables: { outcome: 'clear' } }])
  assert.equal(state.tasks['pi-1'], 'soan')
})

test('the officer who presses "Đã rõ" takes the question, whoever clarified it', async () => {
  for (const row of [question(), waiting()]) {
    const { gw, state } = platform({ rows: [structuredClone(row)], tasks: { 'pi-1': row.status === 'cho-dan' ? 'cho-nguoi-dan' : 'lam-ro' } })
    await markClear({ gw, token: 't', row, username: 'chuyenvien.binh', now: () => NOW })
    assert.equal(state.rows[0].drafted_by, 'chuyenvien.binh', row.status)
  }
})

test('"Đã rõ" on a saved draft keeps its drafter, so whoever wrote the text cannot come to approve it', async () => {
  for (const row of [question({ draft: DRAFT }), waiting({ draft: DRAFT })]) {
    const { gw, state } = platform({ rows: [structuredClone(row)], tasks: { 'pi-1': row.status === 'cho-dan' ? 'cho-nguoi-dan' : 'lam-ro' } })
    await markClear({ gw, token: 't', row, username: 'chuyenvien.binh', now: () => NOW })
    assert.equal(state.rows[0].status, 'dang-soan', row.status)
    assert.equal(state.rows[0].drafted_by, 'chuyenvien.an', row.status)
  }
})

test('a clear of a saved draft whose step fails leaves its drafter as it was', async () => {
  const row = question({ draft: DRAFT })
  const { gw, state } = platform({ rows: [structuredClone(row)], tasks: { 'pi-1': 'soan' } })
  await assert.rejects(markClear({ gw, token: 't', row, username: 'chuyenvien.binh', now: () => NOW }), rejectsWith(409))
  assert.equal(state.rows[0].status, 'lam-ro')
  assert.equal(state.rows[0].drafted_by, 'chuyenvien.an')
})

test('a clear whose step fails gives the question back to the officer who held it', async () => {
  const { gw, state } = platform({ tasks: { 'pi-1': 'soan' } })
  await assert.rejects(markClear({ gw, token: 't', row: question(), username: 'chuyenvien.binh', now: () => NOW }), rejectsWith(409))
  assert.equal(state.rows[0].status, 'lam-ro')
  assert.equal(state.rows[0].drafted_by, 'chuyenvien.an')
})

test('clear during a wait ends the wait, then goes to drafting', async () => {
  const { gw, state } = platform({ rows: [waiting()], tasks: { 'pi-1': 'cho-nguoi-dan' } })
  await markClear({ gw, token: 't', row: waiting(), username: 'chuyenvien.an', now: () => NOW })
  assert.equal(state.rows[0].status, 'dang-soan')
  assert.equal(state.rows[0].waiting_since, null)
  assert.deepEqual(state.completed, [{ key: 'cho-nguoi-dan', variables: {} }, { key: 'lam-ro', variables: { outcome: 'clear' } }])
  assert.equal(state.tasks['pi-1'], 'soan')
})

test('closing after the wait expired ends the question with its reason', async () => {
  const row = question({ wait_no: 1, wait_expired: true })
  const { gw, state } = platform({ rows: [structuredClone(row)] })
  assert.deepEqual(await closeQuestion({ gw, token: 't', row, reason: '  Người dân không bổ sung thông tin  ', now: () => NOW }), { status: 'da-dong' })
  assert.equal(state.rows[0].status, 'da-dong')
  assert.equal(state.rows[0].closed_reason, 'Người dân không bổ sung thông tin')
  assert.equal(state.rows[0].closed_at, NOW.toISOString())
  assert.deepEqual(state.completed, [{ key: 'lam-ro', variables: { outcome: 'close' } }])
  assert.equal(state.tasks['pi-1'], null)
})

test('the sweep hands an expired wait back with the expired mark and leaves Flowable alone', async () => {
  const { gw, state } = platform({ rows: [waiting()], tasks: { 'pi-1': 'lam-ro' } })
  assert.equal(await expireWait({ gw, token: 't', row: waiting(), now: () => NOW }), true)
  assert.equal(state.rows[0].status, 'lam-ro')
  assert.equal(state.rows[0].wait_expired, true)
  assert.equal(state.rows[0].waiting_since, null)
  assert.deepEqual(flowableCalls(state), [])
})

// ---- refused moves ----

test('the department cannot ask the citizen outside the clarify stage', async () => {
  const { gw, state } = platform({ rows: [question({ status: 'dang-soan' })], tasks: { 'pi-1': 'soan' } })
  await assert.rejects(ask(gw, question({ status: 'dang-soan' })), rejectsWith(409))
  assert.equal(state.messages.length, 0)
  assert.deepEqual(flowableCalls(state), [])
  assert.equal(state.rows[0].status, 'dang-soan')
})

test('clear is refused outside the clarify stage, and clarify only from its two entries', async () => {
  const { gw, state } = platform({ rows: [question({ status: 'moi' })], tasks: { 'pi-1': 'phan-loai' } })
  await assert.rejects(markClear({ gw, token: 't', row: question({ status: 'moi' }), username: 'chuyenvien.an', now: () => NOW }), rejectsWith(409))
  await assert.rejects(enterClarify({ gw, token: 't', row: question({ status: 'moi' }), username: 'a', from: 'dang-soan' }), rejectsWith(409))
  await assert.rejects(enterClarify({ gw, token: 't', row: question({ status: 'cho-duyet' }), username: 'a', from: 'moi' }), rejectsWith(409))
  assert.equal(state.rows[0].status, 'moi')
  assert.deepEqual(state.completed, [])
})

test('a question whose wait has not expired cannot be closed', async () => {
  const { gw, state } = platform()
  await assert.rejects(closeQuestion({ gw, token: 't', row: question(), reason: 'Người dân không bổ sung thông tin', now: () => NOW }), rejectsWith(409, 'Chỉ đóng được khi người dân đã hết hạn trả lời'))
  await assert.rejects(closeQuestion({ gw, token: 't', row: waiting({ wait_expired: true }), reason: 'Người dân không bổ sung thông tin', now: () => NOW }), rejectsWith(409, 'Chỉ đóng được khi người dân đã hết hạn trả lời'))
  assert.equal(state.rows[0].status, 'lam-ro')
  assert.deepEqual(state.completed, [])
})

test('closing needs a reason of 10 to 500 characters', async () => {
  const row = question({ wait_expired: true })
  const { gw, state } = platform({ rows: [structuredClone(row)] })
  for (const reason of ['Thiếu', undefined, 'x'.repeat(501)]) {
    await assert.rejects(closeQuestion({ gw, token: 't', row, reason, now: () => NOW }), rejectsWith(400), String(reason).slice(0, 8))
  }
  assert.equal(state.rows[0].status, 'lam-ro')
  assert.deepEqual(state.completed, [])
})

test('a question no longer takes messages once it waits for approval, is answered, merged or closed', async () => {
  for (const status of ['cho-duyet', 'da-tra-loi', 'da-gop', 'da-dong']) {
    const { gw, state } = platform({ rows: [question({ status })] })
    await assert.rejects(reply(gw), rejectsWith(409, 'Câu hỏi này không còn nhận tin'), status)
    assert.equal(state.messages.length, 0)
    assert.deepEqual(flowableCalls(state), [])
  }
})

// Every message goes to the model each time an officer asks the AI, so one question takes at most 30 from the citizen.
test('a question takes at most 30 messages from the citizen; the next is a 409 and is not kept', async () => {
  const said = Array.from({ length: 30 }, (_, i) => ({ id: i + 1, question_id: 'q-1', sender: 'dan', body: `Tin ${i + 1}`, at: NOW.toISOString() }))
  const asked = { id: 99, question_id: 'q-1', sender: 'so', body: 'Bạn đã ly hôn chưa?', at: NOW.toISOString() }
  for (const status of ['moi', 'lam-ro', 'dang-soan']) {
    const { gw, state } = platform({ rows: [question({ status })], messages: [asked, ...said.slice(0, 29)] })
    await reply(gw)
    assert.equal(state.messages.filter((m) => m.sender === 'dan').length, 30, `${status}: the 30th is kept`)
    await assert.rejects(reply(gw), rejectsWith(409, 'Câu hỏi đã nhận đủ 30 tin của bạn, Sở sẽ đọc những tin bạn đã gửi'), status)
    assert.equal(state.messages.filter((m) => m.sender === 'dan').length, 30, `${status}: the 31st is not kept`)
    assert.equal(state.rows[0].status, status)
  }
})

// Each wait is started by an officer, so the answer to the Sở's open question is taken past the cap; a note outside a wait is not.
test('past 30 messages the citizen can still answer the question the Sở waits on, but not write a note after it', async () => {
  const said = Array.from({ length: 30 }, (_, i) => ({ id: i + 1, question_id: 'q-1', sender: 'dan', body: `Tin ${i + 1}`, at: NOW.toISOString() }))
  const { gw, state } = platform({ rows: [waiting()], messages: [...said, ruleAsk], tasks: { 'pi-1': 'cho-nguoi-dan' } })
  await reply(gw)
  assert.equal(state.rows[0].status, 'lam-ro', 'the answer ends the wait')
  assert.equal(state.messages.filter((m) => m.sender === 'dan').length, 31)
  await assert.rejects(reply(gw), rejectsWith(409, 'Câu hỏi đã nhận đủ 30 tin của bạn, Sở sẽ đọc những tin bạn đã gửi'))
  assert.equal(state.messages.filter((m) => m.sender === 'dan').length, 31, 'the note after the answer is not kept')
})

test('a message needs exactly one of text and choice, and text of 1 to 1000 characters', async () => {
  const { gw, state } = platform({ rows: [waiting()], messages: [ruleAsk], tasks: { 'pi-1': 'cho-nguoi-dan' } })
  for (const body of [{ text: 'Đã ly hôn', choice: 'ly-hon' }, { text: undefined }, { text: '' }, { text: '   ' }, { text: 'x'.repeat(1001) }, { text: 5 }]) {
    await assert.rejects(citizenMessage({ gw, token: 't', code: 'HD-4F9K-2M0A', now: () => NOW, ...body }), rejectsWith(400), JSON.stringify(body).slice(0, 40))
  }
  assert.equal(state.messages.length, 1)
  assert.equal(state.rows[0].status, 'cho-dan')
})

test('a message for an unknown code is a 404', async () => {
  const { gw } = platform({ rows: [] })
  await assert.rejects(reply(gw), rejectsWith(404))
})

// ---- the due time ----

test('the due time moves by the whole wait however the wait ends: the citizen answers', async () => {
  const { gw, state } = platform({ rows: [waiting()], tasks: { 'pi-1': 'cho-nguoi-dan' } })
  await reply(gw)
  assert.equal(state.rows[0].due_at, DUE_AFTER_WAIT)
})

test('the due time moves by the whole wait however the wait ends: the officer marks it clear', async () => {
  const { gw, state } = platform({ rows: [waiting()], tasks: { 'pi-1': 'cho-nguoi-dan' } })
  await markClear({ gw, token: 't', row: waiting(), username: 'chuyenvien.an', now: () => NOW })
  assert.equal(state.rows[0].due_at, DUE_AFTER_WAIT)
})

test('the due time moves by the whole wait however the wait ends: the wait expires', async () => {
  const { gw, state } = platform({ rows: [waiting()], tasks: { 'pi-1': 'lam-ro' } })
  await expireWait({ gw, token: 't', row: waiting(), now: () => NOW })
  assert.equal(state.rows[0].due_at, DUE_AFTER_WAIT)
})

test('the due time moves by each wait over several rounds', async () => {
  const { gw, state } = platform({ rows: [question()] })
  const at = (iso) => () => new Date(iso)
  const row = () => structuredClone(state.rows[0])
  await askCitizen({ gw, token: 't', row: row(), text: 'Câu một', env: {}, now: at('2026-11-13T05:00:00Z') })
  await reply(gw, { now: at('2026-11-13T06:00:00Z') })
  await askCitizen({ gw, token: 't', row: row(), text: 'Câu hai', env: {}, now: at('2026-11-13T08:00:00Z') })
  await reply(gw, { now: at('2026-11-13T10:00:00Z') })
  assert.equal(state.rows[0].due_at, '2026-11-15T05:00:00.000Z') // one hour, then two
  assert.equal(state.rows[0].wait_no, 2)
})

test('a second message from the department during a wait does not restart the wait', async () => {
  const { gw, state } = platform({ rows: [waiting()], messages: [ruleAsk], tasks: { 'pi-1': 'cho-nguoi-dan' } })
  assert.deepEqual(await ask(gw, waiting(), { text: 'Bạn nhớ năm nào không?', now: () => NOW }), { status: 'cho-dan' })
  assert.equal(state.rows[0].waiting_since, ASKED)
  assert.equal(state.rows[0].wait_no, 1)
  assert.equal(state.messages.length, 2)
  assert.deepEqual(flowableCalls(state), [])
})

// ---- choices and facts ----

test('a chosen option of a rule question becomes a fact', async () => {
  const { gw, state } = platform({ rows: [waiting()], messages: [ruleAsk], tasks: { 'pi-1': 'cho-nguoi-dan' } })
  await citizenMessage({ gw, token: 't', code: 'HD-4F9K-2M0A', choice: 'ly-hon', now: () => NOW })
  assert.equal(state.messages.at(-1).body, 'Đã ly hôn')
  assert.deepEqual(state.rows[0].context, { serviceCode: '1.001', facts: { 'tinh-trang': 'ly-hon' } })
  assert.equal(state.rows[0].status, 'lam-ro')
})

test('a chosen option overwrites the fact of the same id', async () => {
  const { gw, state } = platform({ rows: [waiting({ context: { serviceCode: '1.001', facts: { 'tinh-trang': 'chua' } } })], messages: [ruleAsk], tasks: { 'pi-1': 'cho-nguoi-dan' } })
  await citizenMessage({ gw, token: 't', code: 'HD-4F9K-2M0A', choice: 'ly-hon', now: () => NOW })
  assert.deepEqual(state.rows[0].context.facts, { 'tinh-trang': 'ly-hon' })
})

test('a chosen option is stored with its value, a typed answer with none', async () => {
  const chosen = platform({ rows: [waiting()], messages: [ruleAsk], tasks: { 'pi-1': 'cho-nguoi-dan' } })
  await citizenMessage({ gw: chosen.gw, token: 't', code: 'HD-4F9K-2M0A', choice: 'ly-hon', now: () => NOW })
  assert.equal(chosen.state.messages.at(-1).choice, 'ly-hon')
  const typed = platform({ rows: [waiting()], messages: [ruleAsk], tasks: { 'pi-1': 'cho-nguoi-dan' } })
  await reply(typed.gw, { text: 'Đã ly hôn' })
  assert.equal(typed.state.messages.at(-1).choice ?? null, null)
})

test('typed text never becomes a fact', async () => {
  const { gw, state } = platform({ rows: [waiting()], messages: [ruleAsk], tasks: { 'pi-1': 'cho-nguoi-dan' } })
  await reply(gw, { text: 'ly-hon' })
  assert.deepEqual(state.rows[0].context, { serviceCode: '1.001' })
})

test('an option of an AI question does not become a fact', async () => {
  const aiAsk = { ...ruleAsk, options: [{ value: '1', label: 'Có' }, { value: '2', label: 'Không' }], fact_id: null }
  const { gw, state } = platform({ rows: [waiting()], messages: [aiAsk], tasks: { 'pi-1': 'cho-nguoi-dan' } })
  await citizenMessage({ gw, token: 't', code: 'HD-4F9K-2M0A', choice: '1', now: () => NOW })
  assert.equal(state.messages.at(-1).body, 'Có')
  assert.deepEqual(state.rows[0].context, { serviceCode: '1.001' })
})

test('a choice that is not an option of the latest message is refused, with no message and no fact', async () => {
  const { gw, state } = platform({ rows: [waiting()], messages: [ruleAsk], tasks: { 'pi-1': 'cho-nguoi-dan' } })
  for (const choice of ['da-mat', 'Đã ly hôn', 5]) {
    await assert.rejects(citizenMessage({ gw, token: 't', code: 'HD-4F9K-2M0A', choice, now: () => NOW }), rejectsWith(400), String(choice))
  }
  assert.equal(state.messages.length, 1)
  assert.deepEqual(state.rows[0].context, { serviceCode: '1.001' })
  assert.equal(state.rows[0].status, 'cho-dan')
})

test('a choice of an older message that a newer one replaced is refused', async () => {
  const newer = { question_id: 'q-1', sender: 'so', body: 'Bạn ly hôn ở đâu?', at: '2026-11-13T06:00:00.000Z', options: null, fact_id: null }
  const { gw, state } = platform({ rows: [waiting()], messages: [ruleAsk, newer], tasks: { 'pi-1': 'cho-nguoi-dan' } })
  await assert.rejects(citizenMessage({ gw, token: 't', code: 'HD-4F9K-2M0A', choice: 'ly-hon', now: () => NOW }), rejectsWith(400))
  assert.equal(state.messages.length, 2)
  assert.deepEqual(state.rows[0].context, { serviceCode: '1.001' })
})

// ---- the sweep and the citizen at the same moment (review focus 1) ----

test('the sweep that comes after the answer changes nothing and sets no expired mark', async () => {
  const { gw, state } = platform({ rows: [waiting()], tasks: { 'pi-1': 'cho-nguoi-dan' } })
  await reply(gw)
  const after = structuredClone(state.rows[0])
  assert.equal(await expireWait({ gw, token: 't', row: waiting(), now: () => NOW }), false)
  assert.deepEqual(state.rows[0], after)
  assert.equal(state.rows[0].wait_expired, false)
})

test('an answer that comes after the sweep is kept, removes the expired mark and gives no error', async () => {
  const { gw, state } = platform({ rows: [waiting()], tasks: { 'pi-1': 'lam-ro' } })
  await expireWait({ gw, token: 't', row: waiting(), now: () => NOW })
  await reply(gw)
  assert.equal(state.rows[0].status, 'lam-ro')
  assert.equal(state.rows[0].wait_expired, false)
  assert.equal(state.messages.length, 1)
})

test('an answer after the timer fired but before the sweep ran still lands in lam-ro', async () => {
  const { gw, state } = platform({ rows: [waiting()], tasks: { 'pi-1': 'lam-ro' } })
  await reply(gw)
  assert.equal(state.rows[0].status, 'lam-ro')
  assert.equal(state.rows[0].wait_expired, false)
  assert.equal(state.rows[0].due_at, DUE_AFTER_WAIT)
  assert.equal(state.messages.length, 1)
  assert.deepEqual(state.completed, [])
})

test('the sweep moving the question between the read and the answer\'s write: the answer lands in lam-ro', async () => {
  let swept = false
  const { gw, state } = platform({
    rows: [waiting()], tasks: { 'pi-1': 'lam-ro' },
    on: async ({ method, path, state: s }) => {
      if (!swept && method === 'PATCH' && path.includes('status=eq.cho-dan')) { swept = true; Object.assign(s.rows[0], { status: 'lam-ro', wait_expired: true, waiting_since: null, due_at: DUE_AFTER_WAIT }) }
    },
  })
  await reply(gw)
  assert.equal(state.rows[0].status, 'lam-ro')
  assert.equal(state.rows[0].wait_expired, false)
  assert.equal(state.rows[0].due_at, DUE_AFTER_WAIT, 'moved once, by the sweep')
  assert.equal(state.messages.length, 1)
})

test('an answer that read an earlier wait answers the wait the question is in now, with its own start', async () => {
  // The officer cleared and asked again between the citizen's read and write: wait 2 started at 08:30.
  let moved = false
  const { gw, state } = platform({ rows: [waiting()], tasks: { 'pi-1': 'cho-nguoi-dan' }, on: ({ method, path, state: s }) => {
    if (!moved && method === 'PATCH' && path.includes('status=eq.cho-dan')) { moved = true; Object.assign(s.rows[0], { wait_no: 2, waiting_since: '2026-11-13T08:30:00.000Z' }) }
  } })
  await reply(gw)
  assert.equal(state.rows[0].status, 'lam-ro')
  assert.equal(state.rows[0].due_at, '2026-11-15T03:00:00.000Z') // the one hour of wait 2
})

test('a late reply removes the expired mark, so the question can no longer be closed', async () => {
  const { gw, state } = platform({ rows: [waiting()], tasks: { 'pi-1': 'lam-ro' } })
  await expireWait({ gw, token: 't', row: waiting(), now: () => NOW })
  const expired = structuredClone(state.rows[0])
  await reply(gw)
  await assert.rejects(closeQuestion({ gw, token: 't', row: structuredClone(state.rows[0]), reason: 'Người dân không bổ sung thông tin', now: () => NOW }), rejectsWith(409))
  // The officer's screen still showed the mark: the guarded write refuses it all the same.
  await assert.rejects(closeQuestion({ gw, token: 't', row: expired, reason: 'Người dân không bổ sung thông tin', now: () => NOW }), rejectsWith(409, 'Chỉ đóng được khi người dân đã hết hạn trả lời'))
  assert.equal(state.rows[0].status, 'lam-ro')
  assert.deepEqual(state.completed, [])
})

test('a sweep that read an earlier wait does not expire the next one', async () => {
  const { gw, state } = platform({ rows: [waiting({ wait_no: 2, waiting_since: NOW.toISOString() })], tasks: { 'pi-1': 'cho-nguoi-dan' } })
  assert.equal(await expireWait({ gw, token: 't', row: waiting({ wait_no: 1 }), now: () => NOW }), false)
  assert.equal(state.rows[0].status, 'cho-dan')
  assert.equal(state.rows[0].wait_expired, false)
})

// ---- writes that fail or lose a race keep no stray message ----

test('a message takes itself back when the status cannot move, so the status never flips without it', async () => {
  const { gw, state } = platform({ rows: [waiting()], tasks: { 'pi-1': 'cho-nguoi-dan' }, on: ({ method, path }) => {
    if (method === 'PATCH' && path.startsWith('/data/questions')) throw Object.assign(new HttpError(502, 'Nền tảng từ chối yêu cầu'), { detail: 'PATCH -> 500' })
  } })
  await assert.rejects(reply(gw), rejectsWith(502))
  assert.equal(state.messages.length, 0)
  assert.equal(state.rows[0].status, 'cho-dan')
})

test('a message that loses the race to a status that takes no messages keeps no message', async () => {
  // The officer submits the draft between the read and the guarded update.
  const { gw, state } = platform({ rows: [question({ status: 'dang-soan' })], on: ({ method, path, state: s }) => { if (method === 'PATCH' && path.startsWith('/data/questions')) s.rows[0].status = 'cho-duyet' } })
  await assert.rejects(reply(gw), rejectsWith(409, 'Câu hỏi này không còn nhận tin'))
  assert.equal(state.messages.length, 0)
})

test('a message that loses the race still answers 409 when taking the message back fails', async () => {
  const { gw, state } = platform({ rows: [question({ status: 'dang-soan' })], on: ({ method, path, state: s }) => {
    if (method === 'PATCH' && path.startsWith('/data/questions')) s.rows[0].status = 'cho-duyet'
    if (method === 'DELETE') throw new Error('db down')
  } })
  const logs = []
  await assert.rejects(reply(gw, { log: { error: (...a) => logs.push(a) } }), rejectsWith(409))
  assert.equal(logs.length, 1)
  assert.equal(state.rows[0].status, 'cho-duyet')
})

test('an answer whose Flowable step fails gives the wait back and keeps no message', async () => {
  const { gw, state } = platform({ rows: [waiting()], tasks: { 'pi-1': 'cho-nguoi-dan' }, on: ({ path }) => {
    if (path.startsWith('/workflow/runtime/tasks/')) throw Object.assign(new HttpError(502, 'Nền tảng từ chối yêu cầu'), { detail: 'POST -> 500' })
  } })
  await assert.rejects(reply(gw), rejectsWith(502))
  assert.deepEqual(state.rows[0], waiting())
  assert.equal(state.messages.length, 0)
})

test('a first message whose Flowable step fails puts the question back and keeps no message', async () => {
  const { gw, state } = platform({ on: ({ path }) => {
    if (path.startsWith('/workflow/runtime/tasks/')) throw Object.assign(new HttpError(502, 'Nền tảng từ chối yêu cầu'), { detail: 'POST -> 500' })
  } })
  await assert.rejects(ask(gw, question()), rejectsWith(502))
  assert.deepEqual(state.rows[0], question())
  assert.equal(state.messages.length, 0)
})

test('two first messages at once start one wait and keep one message', async () => {
  const { gw, state } = platform()
  const results = await Promise.allSettled([ask(gw, question()), ask(gw, question(), { text: 'Câu khác' })])
  assert.deepEqual(results.map((r) => r.status).sort(), ['fulfilled', 'rejected'])
  assert.equal(state.messages.length, 1)
  assert.equal(state.rows[0].wait_no, 1)
  assert.equal(state.completed.length, 1)
})

test('a first message from a screen that missed a whole wait is taken back and counts no wait', async () => {
  // Read at wait 0; meanwhile another officer asked, the citizen answered, and the question is back in lam-ro at wait 1.
  const { gw, state } = platform({ rows: [question({ wait_no: 1 })] })
  await assert.rejects(ask(gw, question()), rejectsWith(409))
  assert.equal(state.rows[0].wait_no, 1)
  assert.equal(state.rows[0].status, 'lam-ro')
  assert.equal(state.messages.length, 0)
  assert.deepEqual(state.completed, [])
})

test('a message during a wait that ended meanwhile is taken back', async () => {
  // The citizen answered between the officer's read and the officer's send.
  const { gw, state } = platform({ rows: [question({ wait_no: 1 })], tasks: { 'pi-1': 'lam-ro' } })
  await assert.rejects(ask(gw, waiting()), rejectsWith(409))
  assert.equal(state.messages.length, 0)
  assert.equal(state.rows[0].status, 'lam-ro')
})

test('a clear during a wait whose second step fails leaves row and process together in lam-ro', async () => {
  let failed = false
  const { gw, state } = platform({ rows: [waiting()], tasks: { 'pi-1': 'cho-nguoi-dan' }, on: ({ path, state: s }) => {
    if (!failed && path.startsWith('/workflow/runtime/tasks/') && path.endsWith('lam-ro') && s.tasks['pi-1'] === 'lam-ro') { failed = true; throw Object.assign(new HttpError(502, 'Nền tảng từ chối yêu cầu'), { detail: 'POST -> 500' }) }
  } })
  await assert.rejects(markClear({ gw, token: 't', row: waiting(), username: 'chuyenvien.an', now: () => NOW }), rejectsWith(502))
  assert.equal(state.rows[0].status, 'lam-ro')
  assert.equal(state.tasks['pi-1'], 'lam-ro')
  assert.equal(state.rows[0].due_at, DUE_AFTER_WAIT)
})

// ---- what the citizen sees ----

const view = async (rows, messages = []) => publicView({ gw: platform({ rows, messages }).gw, token: 't', code: rows[0].code })

test('the holder names who has the question in each status', async () => {
  const holders = { moi: 'so-nhan', 'cho-dan': 'cho-ban', 'lam-ro': 'so-doc', 'dang-soan': 'so-soan', 'cho-duyet': 'so-duyet', 'da-tra-loi': 'da-tra-loi', 'da-dong': 'da-dong' }
  for (const [status, holder] of Object.entries(holders)) {
    assert.equal((await view([question({ status, draft: { text: 'Trả lời' } })])).holder, holder, status)
  }
})

test('the clarify step is shown only once the question entered the stage', async () => {
  const keys = async (row, messages) => (await view([row], messages)).steps.map((s) => [s.key, s.state])
  assert.deepEqual(await keys(question({ status: 'dang-soan' })), [['da-gui', 'done'], ['soan', 'now'], ['duyet', 'todo'], ['da-tra-loi', 'todo']])
  assert.deepEqual(await keys(question({ status: 'dang-soan' }), [ruleAsk]), [['da-gui', 'done'], ['lam-ro', 'done'], ['soan', 'now'], ['duyet', 'todo'], ['da-tra-loi', 'todo']])
  assert.deepEqual(await keys(question({ status: 'lam-ro' })), [['da-gui', 'done'], ['lam-ro', 'now'], ['soan', 'todo'], ['duyet', 'todo'], ['da-tra-loi', 'todo']])
  assert.deepEqual(await keys(question({ status: 'moi' })), [['da-gui', 'done'], ['soan', 'todo'], ['duyet', 'todo'], ['da-tra-loi', 'todo']])
  const closed = await view([question({ status: 'da-dong', closed_reason: 'Người dân không bổ sung thông tin', closed_at: NOW.toISOString() })], [ruleAsk])
  assert.deepEqual(closed.steps.at(-1), { key: 'da-dong', state: 'done', at: NOW.toISOString() })
  assert.equal(closed.closedReason, 'Người dân không bổ sung thông tin')
  assert.equal(closed.canWrite, false)
})

test('the question asked of the citizen is shown only while the department waits for them', async () => {
  const asked = await view([waiting()], [ruleAsk])
  assert.deepEqual(asked.ask, { text: ruleAsk.body, options: RULES.facts[0].options })
  assert.deepEqual(asked.messages, [{ from: 'so', text: ruleAsk.body, at: ASKED, options: RULES.facts[0].options }])
  assert.equal(asked.canWrite, true)
  assert.equal((await view([question()], [ruleAsk])).ask, undefined)
  for (const status of ['moi', 'lam-ro', 'dang-soan']) assert.equal((await view([question({ status })])).canWrite, true, status)
  for (const status of ['cho-duyet', 'da-tra-loi']) assert.equal((await view([question({ status })])).canWrite, false, status)
})

test('a merged question never shows the main question\'s exchange and takes no message', async () => {
  const main = waiting({ id: 'q-2', code: 'HD-AAAA-BBBB' })
  const merged = question({ id: 'q-3', code: 'HD-CCCC-DDDD', status: 'da-gop', merged_into: 'q-2' })
  const seen = await view([merged, main], [{ ...ruleAsk, question_id: 'q-2' }])
  assert.equal(seen.holder, 'gop-lam-ro')
  assert.equal(seen.canWrite, false)
  assert.deepEqual(seen.messages, [])
  assert.equal(seen.ask, undefined)
  assert.ok(!JSON.stringify(seen).includes(ruleAsk.body))
  assert.equal((await view([merged, { ...main, status: 'lam-ro' }])).holder, 'gop-lam-ro')
})

test('only an answer given by a choice is marked as picked', async () => {
  const dan = { question_id: 'q-1', sender: 'dan', body: 'Đã ly hôn', at: NOW.toISOString() }
  const seen = await view([waiting()], [ruleAsk, { ...dan, choice: 'ly-hon' }, { ...dan, choice: null }])
  assert.equal(seen.messages[1].picked, true)
  assert.equal('picked' in seen.messages[2], false)
  assert.ok(seen.messages.every((m) => !('choice' in m)))
})

test('the public view says whether an email is kept but never the address', async () => {
  const shown = await view([question({ notify_email: 'nguoidan@example.com' })])
  assert.equal(shown.hasEmail, true)
  assert.ok(!JSON.stringify(shown).includes('nguoidan@example.com'))
  assert.equal((await view([question()])).hasEmail, false)
})
