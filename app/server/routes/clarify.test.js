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
import { buildApp } from '../index.js'
import { readFileSync } from 'node:fs'
import nodemailer from 'nodemailer'
import { HttpError } from '../forms.js'
import { createMailer } from '../mail.js'
import { gw as platformGw } from '../platform.js'

const ID = '11111111-1111-4111-8111-111111111111'
const NOW = new Date('2026-11-13T09:30:00Z')
const ASKED = '2026-11-13T05:00:00.000Z'
const RULES = { facts: [{ id: 'tinh-trang', question: 'Trước đây bạn đã từng kết hôn chưa?', options: [{ value: 'chua', label: 'Chưa từng' }, { value: 'ly-hon', label: 'Đã ly hôn' }] }], rules: [] }
const GOOD = { citations: true, numbers: true, inForce: true }
const MARRIAGE = JSON.parse(readFileSync(new URL('../../data/rules/1.004873.json', import.meta.url), 'utf8'))
const PUBLISHED = ['1.001', '1.004873']

const staff = (username, role) => ({ username, name: username, roles: [role], token: 'user' })
const CV = staff('chuyenvien.an', 'chuyen-vien-so')
const LD = staff('lanhdao.so', 'lanh-dao-so')

const row = (extra = {}) => ({ id: ID, code: 'HD-4F9K-2M0A', question: 'Tôi cần giấy xác nhận tình trạng hôn nhân', context: { serviceCode: '1.001' }, status: 'lam-ro', process_instance_id: 'pi-1',
  due_at: '2026-11-15T02:00:00.000Z', created_at: '2026-11-13T02:00:00.000Z', drafted_by: 'chuyenvien.an', draft: null, checks: null, knowledge_id: null, merged_into: null, answered_at: null,
  waiting_since: null, wait_no: 0, wait_expired: false, citizen_wrote_at: null, notify_email: null, email_changes: 0, mails: [], closed_reason: null, closed_at: null, ...extra })

// The platform behind the routes: one question, its messages, the rule set of 1.001 and the open Flowable step.
async function start(t, { user = CV, rows = [row()], task = 'lam-ro', messages = [], ruleSets = { '1.001': RULES }, chat, retrieve, env, mailer, logger = false, refuse = () => false } = {}) {
  const state = { user, rows, task, messages, completed: [], calls: [] }
  const eq = (path, key) => { const m = new RegExp(`[?&]${key}=eq\\.([^&]+)`).exec(path); return m && decodeURIComponent(m[1]) }
  // The guards of the mail mark and of an address change, applied as PostgREST would.
  const guarded = (path, r) => (eq(path, 'mails') === null || eq(path, 'mails') === JSON.stringify(r.mails ?? []))
    && (!path.includes('notify_email=not.is.null') || Boolean(r.notify_email))
  const app = await buildApp({
    logger,
    env,
    mailer,
    now: () => NOW,
    verifyUser: async (header) => { if (!header) throw new HttpError(401, 'Chưa đăng nhập'); return state.user },
    bffToken: async () => 's',
    embed: async (texts) => texts.map(() => [1, 0]),
    sync: async () => {},
    chat,
    retrieve,
    gw: async (_token, path, { method = 'GET', body } = {}) => {
      state.calls.push({ method, path, body })
      // A write the database refuses, answered as platform.js answers it: the detail quotes the start of PostgREST's answer, which
      // names the row as stored, address included (also for the PATCH that clears it).
      if (refuse(method, path)) throw Object.assign(new HttpError(502, 'Nền tảng từ chối yêu cầu'), { detail: `${method} ${path} -> 400 {"message":"new row violates check constraint","details":"Failing row contains (q-1, ${ADDRESS})."}` })
      if (path.startsWith('/data/questions?')) {
        const found = state.rows.filter((r) => ['id', 'code', 'status', 'wait_no', 'email_changes'].every((k) => eq(path, k) === null || String(r[k]) === eq(path, k)) && guarded(path, r))
        if (method === 'PATCH') found.forEach((r) => Object.assign(r, body))
        return structuredClone(found)
      }
      // Submitting a question: the row, then its process (the cases that refuse the link of the two need both).
      if (path === '/data/questions' && method === 'POST') { const made = { id: '33333333-3333-4333-8333-333333333333', ...body }; state.rows.push(made); return [structuredClone(made)] }
      if (path === '/workflow/runtime/process-instances' && method === 'POST') return { id: 'pi-9' }
      if (path.startsWith('/workflow/runtime/process-instances/') && method === 'DELETE') return null
      if (path.startsWith('/data/question_messages') && method === 'POST') { const saved = { id: state.messages.length + 1, ...body }; state.messages.push(saved); return [saved] }
      if (path.startsWith('/data/question_messages?question_id=in.')) {
        const ids = decodeURIComponent(/question_id=in\.\(([^)]*)\)/.exec(decodeURIComponent(path))[1]).split(',')
        const asked = state.messages.filter((m) => ids.includes(m.question_id) && (!path.includes('sender=eq.so') || m.sender === 'so'))
        return structuredClone(path.includes('order=at.asc') ? [...asked].sort((a, b) => a.at.localeCompare(b.at)) : asked)
      }
      if (path.startsWith('/data/question_messages')) {
        if (path.includes('sender=eq.dan')) return structuredClone(state.messages.filter((m) => m.sender === 'dan'))
        return structuredClone(path.includes('sender=eq.so') ? state.messages.filter((m) => m.sender === 'so').slice(-1) : state.messages)
      }
      if (path.startsWith('/data/service_rules?')) return ruleSets[eq(path, 'service_code')] ? [{ body: ruleSets[eq(path, 'service_code')] }] : []
      if (path.startsWith('/data/services?')) return path.includes('status=eq.xuat-ban') && PUBLISHED.includes(eq(path, 'code')) ? [{ code: eq(path, 'code'), name: 'Thủ tục', jsonld: {} }] : []
      if (path.startsWith('/data/laws') || path.startsWith('/data/knowledge_items') || path.startsWith('/data/drafts')) return []
      if (path === '/data/rpc/match_chunks') return []
      if (path === '/workflow/query/tasks') return { data: state.task && (!body.taskDefinitionKey || body.taskDefinitionKey === state.task) ? [{ id: `task-${state.task}`, taskDefinitionKey: state.task }] : [] }
      if (path.startsWith('/workflow/runtime/tasks/')) {
        state.completed.push({ id: path.split('/').pop(), variables: Object.fromEntries(body.variables.map((v) => [v.name, v.value])) })
        state.task = null
        return null
      }
      throw new Error(`Unexpected gateway request: ${method} ${path}`)
    },
  })
  t.after(() => app.close())
  const call = (method, url, payload) => app.inject({ method, url, headers: { authorization: 'Bearer x' }, ...(payload === undefined ? {} : { payload }) })
  return { state, call, app }
}

test('lanh-dao-so cannot clarify, ask, clear, close, get suggestions or choose the procedure (403)', async (t) => {
  const { state, call } = await start(t, { user: LD })
  for (const [method, path, payload] of [['POST', 'clarify', {}], ['POST', 'ask-citizen', { text: 'Bạn đã ly hôn chưa?' }], ['POST', 'clear', {}], ['POST', 'close', { reason: 'Người dân không bổ sung thông tin' }],
    ['POST', 'suggest-ai', {}], ['PUT', 'service', { serviceCode: '1.004873' }]]) {
    const res = await call(method, `/api/questions/${ID}/${path}`, payload)
    assert.equal(res.statusCode, 403, path)
  }
  assert.deepEqual(state.calls, [])
})

test('a reply that sends both text and a choice is a 400', async (t) => {
  const { state, app } = await start(t, { rows: [row({ status: 'cho-dan', waiting_since: ASKED, wait_no: 1 })], task: 'cho-nguoi-dan' })
  const res = await app.inject({ method: 'POST', url: '/public/questions/HD-4F9K-2M0A/reply', payload: { text: 'Đã ly hôn', choice: 'ly-hon' } })
  assert.equal(res.statusCode, 400)
  assert.deepEqual(state.messages, [])
})

test('a reply by choice answers with the new public view', async (t) => {
  const asked = { question_id: ID, sender: 'so', body: RULES.facts[0].question, at: ASKED, options: RULES.facts[0].options, fact_id: 'tinh-trang' }
  const { state, app } = await start(t, { rows: [row({ status: 'cho-dan', waiting_since: ASKED, wait_no: 1 })], task: 'cho-nguoi-dan', messages: [asked] })
  const res = await app.inject({ method: 'POST', url: '/public/questions/hd-4f9k-2m0a/reply', payload: { choice: 'ly-hon' } })
  assert.equal(res.statusCode, 200)
  assert.equal(res.headers['cache-control'], 'no-store')
  assert.equal(res.json().holder, 'so-doc')
  assert.equal(res.json().messages.at(-1).text, 'Đã ly hôn')
  assert.deepEqual(state.rows[0].context.facts, { 'tinh-trang': 'ly-hon' })
})

test('classify with clarify moves the question to lam-ro', async (t) => {
  const { state, call } = await start(t, { rows: [row({ status: 'moi', drafted_by: null })], task: 'phan-loai' })
  const res = await call('POST', `/api/questions/${ID}/classify`, { action: 'clarify' })
  assert.equal(res.statusCode, 200)
  assert.deepEqual(res.json(), { status: 'lam-ro' })
  assert.equal(state.rows[0].drafted_by, 'chuyenvien.an')
  assert.deepEqual(state.completed, [{ id: 'task-phan-loai', variables: { action: 'clarify' } }])
})

test('"Đã rõ" pressed by another officer gives them the question and the AI draft', async (t) => {
  const { state, call } = await start(t, { user: staff('chuyenvien.binh', 'chuyen-vien-so') })
  assert.deepEqual((await call('POST', `/api/questions/${ID}/clear`, {})).json(), { status: 'dang-soan' })
  assert.equal(state.rows[0].drafted_by, 'chuyenvien.binh')
})

test('"Đã rõ" pressed by another officer on a saved draft leaves its writer the drafter', async (t) => {
  const draft = { title: 'T', text: 'Văn bản', citations: [] }
  const { state, call } = await start(t, { user: staff('chuyenvien.binh', 'chuyen-vien-so'), rows: [row({ draft })] })
  assert.deepEqual((await call('POST', `/api/questions/${ID}/clear`, {})).json(), { status: 'dang-soan' })
  assert.equal(state.rows[0].drafted_by, 'chuyenvien.an')
})

test('submit sends next submit to Flowable', async (t) => {
  const draft = { title: 'T', text: 'Văn bản', citations: [{ id: 'article:luat/dieu-1', uri: 'u', label: 'l' }] }
  const { state, call } = await start(t, { rows: [row({ status: 'dang-soan', draft, checks: GOOD })], task: 'soan' })
  assert.equal((await call('POST', `/api/questions/${ID}/submit`, {})).statusCode, 200)
  assert.equal(state.rows[0].status, 'cho-duyet')
  assert.deepEqual(state.completed, [{ id: 'task-soan', variables: { next: 'submit' } }])
})

test('clarify, ask with a rule question, clear and close go through the routes', async (t) => {
  const drafting = await start(t, { rows: [row({ status: 'dang-soan' })], task: 'soan' })
  assert.deepEqual((await drafting.call('POST', `/api/questions/${ID}/clarify`, {})).json(), { status: 'lam-ro' })
  assert.deepEqual(drafting.state.completed, [{ id: 'task-soan', variables: { next: 'clarify' } }])

  const asking = await start(t)
  const asked = await asking.call('POST', `/api/questions/${ID}/ask-citizen`, { text: 'Trước đây bạn đã từng kết hôn chưa?', factId: 'tinh-trang', options: ['Khác', 'Lạ'] })
  assert.deepEqual(asked.json(), { status: 'cho-dan' })
  assert.deepEqual(asking.state.messages[0].options, RULES.facts[0].options)
  assert.equal(asking.state.completed[0].variables.outcome, 'ask')

  const clearing = await start(t)
  assert.deepEqual((await clearing.call('POST', `/api/questions/${ID}/clear`, {})).json(), { status: 'dang-soan' })

  const closing = await start(t, { rows: [row({ wait_expired: true, wait_no: 1 })] })
  assert.equal((await closing.call('POST', `/api/questions/${ID}/close`, { reason: 'ngắn' })).statusCode, 400)
  assert.deepEqual((await closing.call('POST', `/api/questions/${ID}/close`, { reason: 'Người dân không bổ sung thông tin' })).json(), { status: 'da-dong' })
  assert.equal(closing.state.rows[0].closed_reason, 'Người dân không bổ sung thông tin')
})

test('the detail carries the wait clock, readable facts, the options and no email address', async (t) => {
  const asked = { question_id: ID, sender: 'so', body: RULES.facts[0].question, at: ASKED, options: RULES.facts[0].options, fact_id: 'tinh-trang' }
  const waiting = row({ status: 'cho-dan', waiting_since: ASKED, wait_no: 1, context: { serviceCode: '1.001', facts: { 'tinh-trang': 'ly-hon' } }, notify_email: 'nguoidan@example.com' })
  const { call } = await start(t, { rows: [waiting], task: 'cho-nguoi-dan', messages: [asked] })
  const res = await call('GET', `/api/questions/${ID}`)
  assert.equal(res.statusCode, 200)
  const body = res.json()
  assert.deepEqual(body.messages, [{ from: 'so', text: asked.body, at: ASKED, options: RULES.facts[0].options }])
  assert.deepEqual(body.facts, [{ id: 'tinh-trang', question: 'Trước đây bạn đã từng kết hôn chưa?', label: 'Đã ly hôn' }])
  assert.equal(body.remindAt, '2026-11-15T05:00:00.000Z')
  assert.equal(body.expiresAt, '2026-11-20T05:00:00.000Z')
  assert.equal(body.waitExpired, false)
  assert.equal(body.notifies, true)
  assert.ok(!JSON.stringify(body).includes('nguoidan@example.com'))

  const { call: other } = await start(t, { rows: [row({ wait_expired: true, citizen_wrote_at: NOW.toISOString() })], messages: [asked] })
  const held = (await other('GET', `/api/questions/${ID}`)).json()
  assert.equal(held.remindAt, null)
  assert.equal(held.expiresAt, null)
  assert.equal(held.waitExpired, true)
  assert.equal(held.citizenWrote, true)
  assert.deepEqual(held.facts, [])
})

test('the queue counts a citizen message as new only after the department\'s latest message', async (t) => {
  // Stored out of time order, so only the query's ordering can pick the latest.
  const messages = [
    { question_id: ID, sender: 'so', body: 'Câu hỏi thứ hai', at: '2026-11-13T08:00:00.000Z', options: null, fact_id: null },
    { question_id: ID, sender: 'so', body: 'Câu hỏi thứ nhất', at: '2026-11-13T05:00:00.000Z', options: null, fact_id: null },
  ]
  const before = await start(t, { rows: [row({ citizen_wrote_at: '2026-11-13T06:00:00.000Z' })], messages: structuredClone(messages) })
  const [stale] = (await before.call('GET', '/api/questions')).json()
  assert.equal(stale.citizenWrote, false, 'written after the first message but before the second')
  assert.ok(before.state.calls.some((c) => c.path.startsWith('/data/question_messages?question_id=in.') && c.path.includes('sender=eq.so')))

  const after = await start(t, { rows: [row({ citizen_wrote_at: '2026-11-13T09:00:00.000Z' })], messages: structuredClone(messages) })
  assert.equal((await after.call('GET', '/api/questions')).json()[0].citizenWrote, true)

  const none = await start(t, { rows: [row()], messages: structuredClone(messages) })
  assert.equal((await none.call('GET', '/api/questions')).json()[0].citizenWrote, false)
  assert.ok(!none.state.calls.some((c) => c.path.includes('question_id=in.')), 'no lookup when no citizen wrote')
})

test('the detail suggests the next rule question, and none for a question without a procedure', async (t) => {
  const { call } = await start(t, { rows: [row({ context: { serviceCode: '1.004873', facts: { 'tinh-trang-truoc': 'chua' } } })], ruleSets: { '1.004873': MARRIAGE } })
  const { suggestion } = (await call('GET', `/api/questions/${ID}`)).json()
  assert.equal(suggestion.factId, 'cap-lai')
  assert.equal(suggestion.text, 'Bạn xin cấp lại giấy đã được cấp trước đó?')
  assert.deepEqual(suggestion.options.map((o) => o.value), ['khong', 'co'])

  const plain = await start(t, { rows: [row({ context: {} })] })
  const res = await plain.call('GET', `/api/questions/${ID}`)
  assert.equal(res.statusCode, 200)
  assert.equal(res.json().suggestion, null)
  // Without a procedure the question is still clarified: the officer writes the question.
  assert.deepEqual((await plain.call('POST', `/api/questions/${ID}/ask-citizen`, { text: 'Bạn đăng ký kết hôn ở đâu?', options: ['Trong nước', 'Nước ngoài'] })).json(), { status: 'cho-dan' })
})

// A citizen who answered a pre-check question with "Trường hợp khác" has answered it: the officer is not offered it again.
test('the detail does not suggest a rule question the citizen answered with another case', async (t) => {
  const context = { serviceCode: '1.004873', facts: { 'tinh-trang-truoc': 'chua' }, precheck: { others: { 'cap-lai': 'Tôi xin bản sao, không phải cấp lại' }, papers: [] } }
  const { call } = await start(t, { rows: [row({ context })], ruleSets: { '1.004873': MARRIAGE } })
  const { suggestion } = (await call('GET', `/api/questions/${ID}`)).json()
  assert.equal(suggestion.factId, 'uy-quyen', 'the next question the rules need, not the one answered with another case')
})

test('suggest-ai answers the model\'s suggestions in the Làm rõ stage only', async (t) => {
  const chat = async () => ({ tool_calls: [{ function: { name: 'goi_y_cau_hoi', arguments: JSON.stringify({ suggestions: [{ text: 'Bạn kết hôn ở nước nào?', options: ['Việt Nam', 'Nước ngoài'] }] }) } }] })
  const retrieve = async () => []
  const { call } = await start(t, { chat, retrieve, messages: [{ question_id: ID, sender: 'dan', body: 'Tôi kết hôn năm 2019', at: ASKED }] })
  const res = await call('POST', `/api/questions/${ID}/suggest-ai`, {})
  assert.equal(res.statusCode, 200)
  assert.deepEqual(res.json(), { suggestions: [{ text: 'Bạn kết hôn ở nước nào?', options: ['Việt Nam', 'Nước ngoài'] }] })

  const drafting = await start(t, { chat, retrieve, rows: [row({ status: 'dang-soan' })], task: 'soan' })
  assert.equal((await drafting.call('POST', `/api/questions/${ID}/suggest-ai`, {})).statusCode, 409)
})

test('choosing the procedure writes it with the facts its rules declare', async (t) => {
  const { state, call } = await start(t, { rows: [row({ context: { facts: { 'tinh-trang': 'chua' } } })], ruleSets: { '1.001': RULES, '1.004873': MARRIAGE } })
  const res = await call('PUT', `/api/questions/${ID}/service`, { serviceCode: '1.004873' })
  assert.equal(res.statusCode, 200)
  assert.deepEqual(res.json(), { serviceCode: '1.004873' })
  assert.deepEqual(state.rows[0].context, { serviceCode: '1.004873' })
  assert.equal((await call('PUT', `/api/questions/${ID}/service`, { serviceCode: '1.999999' })).statusCode, 400)
  assert.equal(state.rows[0].context.serviceCode, '1.004873')
})

const SMTP = { SMTP_HOST: 'smtp.example.test', MAIL_FROM: 'no-reply@example.test', PUBLIC_URL: 'http://example.test/' }
const ADDRESS = 'nguoidan@example.com'

// The mails go after the request has answered: mailed(n) waits until n of them went out, and settled() lets pending work run, so
// a check that nothing more was sent does not pass only because the send had not happened yet.
function capture() {
  const sent = []
  const waiting = []
  const transport = nodemailer.createTransport({ jsonTransport: true })
  const real = transport.sendMail.bind(transport)
  transport.sendMail = async (message) => {
    sent.push(message)
    const info = await real(message)
    waiting.filter((w) => sent.length >= w.n).forEach((w) => w.resolve())
    return info
  }
  const mailed = (n) => (sent.length >= n ? Promise.resolve() : new Promise((resolve) => waiting.push({ n, resolve })))
  return { sent, mailed, mailer: createMailer({ env: SMTP, transport }) }
}
const settled = () => new Promise((resolve) => setImmediate(resolve))

test('the first message of a wait mails the citizen the question and its options; a second message in the wait does not', { timeout: 2000 }, async (t) => {
  const { sent, mailed, mailer } = capture()
  const { state, call } = await start(t, { rows: [row({ notify_email: ADDRESS })], env: SMTP, mailer })
  const res = await call('POST', `/api/questions/${ID}/ask-citizen`, { text: 'Trước đây bạn đã từng kết hôn chưa?', factId: 'tinh-trang' })
  assert.equal(res.statusCode, 200)
  await mailed(1)
  assert.equal(sent.length, 1)
  assert.equal(sent[0].to, ADDRESS)
  for (const part of ['Trước đây bạn đã từng kết hôn chưa?', '- Chưa từng', '- Đã ly hôn', 'http://example.test/theo-doi?ma=HD-4F9K-2M0A']) assert.ok(sent[0].text.includes(part), part)
  assert.ok(!sent[0].text.includes(row().question), 'the mail never quotes the citizen\'s question')
  assert.deepEqual(state.rows[0].mails, [{ kind: 'hoi-them', wait: 1 }])

  state.task = 'cho-nguoi-dan'
  assert.equal((await call('POST', `/api/questions/${ID}/ask-citizen`, { text: 'Bạn ly hôn ở đâu?' })).statusCode, 200)
  await settled()
  assert.equal(sent.length, 1)
})

test('the department\'s message answers without waiting for the mail to the citizen', { timeout: 2000 }, async (t) => {
  const { state, call } = await start(t, { rows: [row({ notify_email: ADDRESS })], env: SMTP, mailer: { send: () => new Promise(() => {}) } })
  const res = await call('POST', `/api/questions/${ID}/ask-citizen`, { text: 'Bạn đã ly hôn chưa?' })
  assert.deepEqual(res.json(), { status: 'cho-dan' })
  assert.deepEqual(state.rows[0].mails, [{ kind: 'hoi-them', wait: 1 }])
})

test('a mail that cannot be sent does not stop the department\'s message, and the log has no address', { timeout: 2000 }, async (t) => {
  const lines = []
  // The failure is logged after the request has answered; the test waits for that line.
  let logged
  const failureLogged = new Promise((resolve) => { logged = resolve })
  const write = (line) => { lines.push(line); if (line.includes('"kind":"hoi-them","sent":false')) logged() }
  const mailer = { send: async ({ to }) => { throw Object.assign(new Error(`550 ${to} unknown`), { code: 'EENVELOPE' }) } }
  const { state, call } = await start(t, { rows: [row({ notify_email: ADDRESS })], env: SMTP, mailer, logger: { level: 'trace', stream: { write } } })
  const res = await call('POST', `/api/questions/${ID}/ask-citizen`, { text: 'Bạn đã ly hôn chưa?' })
  assert.deepEqual(res.json(), { status: 'cho-dan' })
  assert.equal(state.rows[0].status, 'cho-dan')
  await failureLogged
  assert.ok(lines.join('').includes('"kind":"hoi-them","sent":false'))
  assert.ok(!lines.join('').includes(ADDRESS))
})

test('the track page sets, changes and removes the address, and only says whether there is one', { timeout: 2000 }, async (t) => {
  const { sent, mailed, mailer } = capture()
  const { state, app } = await start(t, { rows: [row()], env: SMTP, mailer })
  const put = (email) => app.inject({ method: 'PUT', url: '/public/questions/hd-4f9k-2m0a/email', payload: { email } })
  const first = await put(ADDRESS)
  await mailed(1)
  assert.equal(first.statusCode, 200)
  assert.equal(first.headers['cache-control'], 'no-store')
  assert.equal(first.json().hasEmail, true)
  assert.equal(first.json().canEmail, true)
  assert.ok(!first.body.includes(ADDRESS))
  assert.equal(state.rows[0].notify_email, ADDRESS)
  assert.equal(sent.length, 1)
  assert.equal((await put('a@b')).statusCode, 400)
  for (const n of [2, 3]) assert.equal((await put(`lan${n}@example.com`)).statusCode, 200)
  const fourth = await put('lan4@example.com')
  assert.equal(fourth.statusCode, 429)
  assert.equal(fourth.json().message, 'Bạn đã đổi địa chỉ quá số lần cho phép')
  const removed = await app.inject({ method: 'DELETE', url: '/public/questions/HD-4F9K-2M0A/email' })
  assert.equal(removed.statusCode, 200)
  assert.equal(removed.json().hasEmail, false)
  assert.equal(state.rows[0].notify_email, null)
  const detail = await app.inject({ method: 'GET', url: `/api/questions/${ID}`, headers: { authorization: 'Bearer x' } })
  assert.ok(!detail.body.includes('lan3@example.com'))
})

test('the staff detail and queue carry no address, also of the similar questions shown beside it', async (t) => {
  const other = row({ id: '22222222-2222-4222-8222-222222222222', code: 'HD-AAAA-BBBB', notify_email: 'khac@example.com' })
  const { call } = await start(t, { rows: [row({ notify_email: ADDRESS }), other] })
  const detail = await call('GET', `/api/questions/${ID}`)
  assert.equal(detail.json().suggestions.similar[0].code, 'HD-AAAA-BBBB', 'the other question is shown as similar')
  const queue = await call('GET', '/api/questions')
  for (const body of [detail.body, queue.body]) for (const address of [ADDRESS, 'khac@example.com']) assert.ok(!body.includes(address), address)
})

test('the address routes take five requests an hour from one address', async (t) => {
  const { app } = await start(t, { env: SMTP, mailer: capture().mailer })
  const codes = []
  for (let i = 0; i < 6; i++) codes.push((await app.inject({ method: 'DELETE', url: '/public/questions/HD-4F9K-2M0A/email' })).statusCode)
  assert.deepEqual(codes, [200, 200, 200, 200, 200, 429])
})

test('the assistant flags and the track page say whether the server sends mail', async (t) => {
  const on = await start(t, { env: SMTP, mailer: capture().mailer })
  assert.equal((await on.app.inject({ url: '/public/assistant' })).json().mailOn, true)
  assert.equal((await on.app.inject({ url: '/public/questions/HD-4F9K-2M0A' })).json().canEmail, true)
  const off = await start(t, { env: {} })
  assert.equal((await off.app.inject({ url: '/public/assistant' })).json().mailOn, false)
  assert.equal((await off.app.inject({ url: '/public/questions/HD-4F9K-2M0A' })).json().canEmail, false)
  assert.equal((await off.app.inject({ method: 'PUT', url: '/public/questions/HD-4F9K-2M0A/email', payload: { email: ADDRESS } })).statusCode, 503)
})

// A refused write may quote the row it was given, address included; the log of the failed request keeps only the method, the path
// and the status.
test('a refused write of the address logs no address', async (t) => {
  const asked = { question: 'Tôi cần giấy xác nhận tình trạng hôn nhân', email: ADDRESS }
  // [method, url, body, the refused write, status, the log line of the failure]
  const cases = [
    ['POST', '/public/questions', asked, (m, p) => m === 'POST' && p === '/data/questions', 502, 'request failed'],
    // The link of the row to its process: the row then holds the address, and the question is taken back (503).
    ['POST', '/public/questions', asked, (m, p) => m === 'PATCH' && p.startsWith('/data/questions?id=eq.33333333-'), 503, 'question not started in Flowable'],
    ['PUT', '/public/questions/HD-4F9K-2M0A/email', { email: ADDRESS }, (m, p) => m === 'PATCH' && p.includes('email_changes='), 502, 'request failed'],
    ['DELETE', '/public/questions/HD-4F9K-2M0A/email', undefined, (m, p) => m === 'PATCH' && p.includes('notify_email=not.is.null'), 502, 'request failed'],
  ]
  for (const [method, url, payload, refuse, status, message] of cases) {
    const lines = []
    const { app } = await start(t, { rows: [row({ notify_email: ADDRESS })], env: SMTP, mailer: capture().mailer, refuse, logger: { level: 'trace', stream: { write: (line) => lines.push(line) } } })
    const res = await app.inject({ method, url, ...(payload ? { payload } : {}) })
    assert.equal(res.statusCode, status, url)
    const failed = lines.find((l) => l.includes(message))
    assert.ok(failed, `${method} ${url}: the failure is logged`)
    assert.ok(failed.includes('-> 400'), `${method} ${url}: the log still says which write failed and how`)
    assert.ok(!lines.join('').includes(ADDRESS), `${method} ${url}: no address in the log`)
  }
})

// A step that fails puts the row or the message back; a refused put-back is logged, and that log keeps only the method, the path
// and the status, as the row may hold the address.
test('a refused put-back logs no address', async (t) => {
  const failsStep = (m, p) => p.startsWith('/workflow/runtime/tasks/')
  const asked = { question_id: ID, sender: 'so', body: 'Bạn đã ly hôn chưa?', at: ASKED, options: null, fact_id: null }
  // [name, start options, request, the refused writes, the log line of the put-back]
  const cases = [
    ['move back (questions.js)', { rows: [row({ status: 'moi', notify_email: ADDRESS })], task: 'phan-loai' },
      { method: 'POST', url: `/api/questions/${ID}/classify`, payload: { action: 'clarify' } },
      (m, p) => failsStep(m, p) || (m === 'PATCH' && !p.includes('status=')), 'could not put the question back'],
    ['wait back (clarify.js putBack)', { rows: [row({ status: 'cho-dan', waiting_since: ASKED, wait_no: 1, notify_email: ADDRESS })], task: 'cho-nguoi-dan', messages: [asked] },
      { method: 'POST', url: '/public/questions/HD-4F9K-2M0A/reply', payload: { text: 'Tôi đã ly hôn năm 2020' } },
      (m, p) => failsStep(m, p) || (m === 'PATCH' && !p.includes('status=')) || (m === 'DELETE' && p.startsWith('/data/question_messages')), 'could not put the question back'],
    ['ask taken back (clarify.js)', { rows: [row({ notify_email: ADDRESS })] },
      { method: 'POST', url: `/api/questions/${ID}/ask-citizen`, payload: { text: 'Bạn đã ly hôn chưa?' } },
      (m, p) => failsStep(m, p) || (m === 'DELETE' && p.startsWith('/data/question_messages')), 'could not take back the message'],
    ['reply taken back (clarify.js)', { rows: [row({ status: 'moi', notify_email: ADDRESS })], task: 'phan-loai' },
      { method: 'POST', url: '/public/questions/HD-4F9K-2M0A/reply', payload: { text: 'Tôi đã ly hôn năm 2020' } },
      (m, p) => (m === 'PATCH' && p.includes('status=eq.moi')) || (m === 'DELETE' && p.startsWith('/data/question_messages')), 'could not take back the reply'],
  ]
  for (const [name, options, request, refuse, message] of cases) {
    const lines = []
    const { app } = await start(t, { ...options, env: SMTP, mailer: capture().mailer, refuse, logger: { level: 'trace', stream: { write: (line) => lines.push(line) } } })
    const res = await app.inject({ ...request, headers: { authorization: 'Bearer x' } })
    assert.equal(res.statusCode, 502, name)
    const failed = lines.find((l) => l.includes(message))
    assert.ok(failed, `${name}: the put-back is logged`)
    assert.ok(failed.includes('-> 400'), `${name}: the log still says which write failed and how`)
    assert.ok(!failed.includes(ADDRESS), `${name}: no address in the put-back log`)
  }
})

// The real gateway client behind the routes: a write to a question that the database refuses and nothing catches reaches the
// error handler, whose log then holds the method, the path and the status, never the row the database quoted.
test('an uncaught refused write to a question reaches the error log without the address', async (t) => {
  for (const status of [400, 500]) {
    const lines = []
    t.mock.method(globalThis, 'fetch', async (url, { method }) => {
      const path = new URL(url).pathname
      if (method === 'GET' && path === '/data/questions') return Response.json([row({ status: 'moi', notify_email: ADDRESS })])
      if (method === 'GET' && path === '/data/question_messages') return Response.json([])
      if (method === 'POST' && path === '/data/question_messages') return Response.json([{ id: 1 }], { status: 201 })
      if (method === 'DELETE' && path === '/data/question_messages') return new Response(null, { status: 204 })
      if (method === 'PATCH' && path === '/data/questions') return new Response(`{"message":"violates check constraint","details":"Failing row contains (${ID}, ${ADDRESS})."}`, { status })
      return new Response('not here', { status: 404 })
    })
    const app = await buildApp({
      logger: { level: 'trace', stream: { write: (line) => lines.push(line) } },
      env: {}, now: () => NOW, gw: platformGw, bffToken: async () => 's', embed: async (texts) => texts.map(() => [1, 0]), sync: async () => {},
      verifyUser: async () => CV,
    })
    t.after(() => app.close())
    const res = await app.inject({ method: 'POST', url: '/public/questions/HD-4F9K-2M0A/reply', payload: { text: 'Tôi đã ly hôn năm 2020' } })
    assert.equal(res.statusCode, 502, `platform ${status}`)
    const failed = lines.find((l) => l.includes('request failed'))
    assert.ok(failed?.includes(`-> ${status}`), `platform ${status}: the log says which write failed and how`)
    assert.ok(!lines.join('').includes(ADDRESS), `platform ${status}: no address in the log`)
    t.mock.restoreAll()
  }
})
