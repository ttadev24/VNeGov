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
import { updateChecklist } from './checklists.js'
import { HttpError } from './forms.js'
import { createMailer, mailBudget } from './mail.js'
import { submitQuestion, submitPrecheckQuestion, publicView, cleanContext, dueDays, staffRow, draftWithAi, setNotifyEmail, clearNotifyEmail, moveAndComplete, fitExchange } from './questions.js'

const NOW = new Date('2026-11-13T02:00:00Z')

// A tiny in-memory stand-in for the platform: only the calls these functions make.
function platform({ flowable = 'ok', rows = [], messages = [], failPatch = false, ruleSets = {}, rulesDown = false } = {}) {
  const state = { rows, messages, calls: [] }
  const gw = async (_t, path, { method = 'GET', body } = {}) => {
    state.calls.push({ method, path, body })
    if (path === '/workflow/runtime/process-instances') {
      if (flowable !== 'ok') throw Object.assign(new HttpError(502, 'Nền tảng từ chối yêu cầu'), { detail: 'POST -> 500' })
      return { id: 'pi-1' }
    }
    if (path.startsWith('/data/service_rules?')) {
      if (rulesDown) throw Object.assign(new HttpError(502, 'Nền tảng từ chối yêu cầu'), { detail: 'GET -> 500' })
      const code = decodeURIComponent(/service_code=eq\.([^&]+)/.exec(path)[1])
      return ruleSets[code] ? [{ body: ruleSets[code] }] : []
    }
    if (path === '/data/questions' && method === 'POST') {
      const row = { id: 'q-1', ...body }
      state.rows.push(row)
      return [row]
    }
    if (path.startsWith('/data/questions?code=eq.')) return state.rows.filter((r) => r.code === decodeURIComponent(path.split('code=eq.')[1].split('&')[0]))
    if (path.startsWith('/data/questions?id=eq.') && method === 'GET') return state.rows.filter((r) => r.id === path.split('id=eq.')[1].split('&')[0])
    if (path.startsWith('/data/questions?id=eq.') && method === 'PATCH') {
      if (failPatch) throw Object.assign(new HttpError(502, 'Nền tảng từ chối yêu cầu'), { detail: 'PATCH -> 500' })
      const row = state.rows.find((r) => r.id === path.split('id=eq.')[1].split('&')[0])
      if (path.includes('status=eq.cho-dan') && row.status !== 'cho-dan') return []
      // The guards of the mail mark and of an address change, applied as PostgREST would.
      const q = new URLSearchParams(path.split('?')[1])
      if (q.has('mails') && q.get('mails') !== `eq.${JSON.stringify(row.mails ?? [])}`) return []
      if (q.has('email_changes') && q.get('email_changes') !== `eq.${row.email_changes ?? 0}`) return []
      if (q.get('notify_email') === 'not.is.null' && !row.notify_email) return []
      if (q.has('process_instance_id') && q.get('process_instance_id') !== `eq.${row.process_instance_id}`) return []
      Object.assign(row, body)
      return [row]
    }
    if (path.startsWith('/workflow/runtime/process-instances/') && method === 'DELETE') return null
    if (path.startsWith('/data/questions?id=eq.') && method === 'DELETE') { state.rows = state.rows.filter((r) => r.id !== path.split('id=eq.')[1]); return null }
    if (path.startsWith('/data/question_messages?') && method === 'GET') {
      const list = state.messages.filter((m) => m.question_id === path.split('question_id=eq.')[1].split('&')[0])
      if (path.includes('sender=eq.dan')) return list.filter((m) => m.sender === 'dan')
      return path.includes('sender=eq.so') ? list.filter((m) => m.sender === 'so').slice(-1) : list
    }
    if (path.startsWith('/data/laws') || path.startsWith('/data/knowledge_items')) return []
    if (path === '/data/question_messages' && method === 'POST') {
      const saved = { id: state.messages.length + 100, ...body }
      state.messages.push(saved)
      return [saved]
    }
    if (path.startsWith('/data/question_messages?id=eq.') && method === 'DELETE') {
      state.messages = state.messages.filter((m) => String(m.id) !== path.split('id=eq.')[1])
      return null
    }
    throw new Error(`unexpected ${method} ${path}`)
  }
  return { gw, state }
}

const question = { id: 'q-1', code: 'HD-4F9K-2M0A', question: 'Ly hôn ở nước ngoài thì làm gì?', context: { serviceCode: '1.001' }, status: 'dang-soan',
  due_at: '2026-11-15T02:00:00.000Z', created_at: '2026-11-13T02:00:00.000Z', answered_at: null, draft: null, knowledge_id: null, merged_into: null }

const RULES = { facts: [{ id: 'vo', question: 'Đã có vợ?', options: [{ value: 'co', label: 'Có' }, { value: 'khong', label: 'Không' }] }], rules: [] }

test('submit creates the row, starts the process with the row id and stores the instance', async () => {
  const { gw, state } = platform({ ruleSets: { '1.001': RULES } })
  const made = await submitQuestion({ gw, token: 't', question: '  Ly hôn ở nước ngoài thì làm gì?  ', context: { serviceCode: '1.001', name: 'Nguyễn Văn A', wardCode: '26740', facts: { vo: 'co', ten: 'x'.repeat(300) }, reason: 'khong ro' }, now: () => NOW })
  assert.match(made.code, /^HD-[0-9A-Z]{4}-[0-9A-Z]{4}$/)
  const post = state.calls.find((c) => c.path === '/data/questions' && c.method === 'POST').body
  assert.equal(post.question, 'Ly hôn ở nước ngoài thì làm gì?')
  assert.deepEqual(post.context, { serviceCode: '1.001', wardCode: '26740', facts: { vo: 'co' }, reason: 'khong ro' })
  assert.equal(post.due_at, '2026-11-15T02:00:00.000Z') // two calendar days
  const start = state.calls.find((c) => c.path === '/workflow/runtime/process-instances').body
  assert.equal(start.processDefinitionKey, 'vong-tra-loi')
  assert.equal(start.businessKey, 'q-1')
  assert.deepEqual(state.calls.find((c) => c.method === 'PATCH').body, { process_instance_id: 'pi-1' })
})

// A migration may move the row to a new instance between the officer's read and the claim: the step of the old instance is then
// not completed for it, so the row never points at an instance that sits at an earlier step.
test('a move claims the row only on the process instance it was read with', async () => {
  const { gw, state } = platform({ rows: [{ ...question, status: 'moi', process_instance_id: 'pi-2' }] })
  const read = { ...question, status: 'moi', process_instance_id: 'pi-1' }
  await assert.rejects(moveAndComplete({ gw, token: 't', row: read, from: 'moi', patch: { status: 'dang-soan' }, taskKey: 'phan-loai', variables: { action: 'draft' } }),
    (e) => e.status === 409)
  assert.equal(state.rows[0].status, 'moi')
  assert.ok(state.calls.find((c) => c.method === 'PATCH').path.includes('process_instance_id=eq.pi-1'))
  assert.ok(!state.calls.some((c) => c.path.startsWith('/workflow/')), 'no step of the old instance is touched')
})

// gw ends the detail of a refused write to a question at the status, so a code that is taken is still read as one and tried again.
test('a code already taken is tried again with a new one', async () => {
  const { gw: inner, state } = platform()
  let refusals = 1
  const gw = async (t, path, options = {}) => {
    if (path === '/data/questions' && options.method === 'POST' && refusals-- > 0) {
      state.calls.push({ method: 'POST', path, body: options.body })
      throw Object.assign(new HttpError(502, 'Nền tảng từ chối yêu cầu'), { detail: 'POST /data/questions -> 409' })
    }
    return inner(t, path, options)
  }
  const made = await submitQuestion({ gw, token: 't', question: 'Ly hôn ở nước ngoài thì làm gì?', context: {}, now: () => NOW })
  const tried = state.calls.filter((c) => c.path === '/data/questions' && c.method === 'POST').map((c) => c.body.code)
  assert.equal(tried.length, 2)
  assert.equal(made.code, tried[1])
})

test('submit removes the row when Flowable fails', async () => {
  const { gw, state } = platform({ flowable: 'down' })
  await assert.rejects(submitQuestion({ gw, token: 't', question: 'Một câu hỏi hợp lệ', context: {}, now: () => NOW }), (e) => e.status === 503)
  assert.ok(state.calls.some((c) => c.method === 'DELETE' && c.path.startsWith('/data/questions?id=eq.')))
  assert.equal(state.rows.length, 0)
})

test('submit refuses a question that is too short or too long', async () => {
  const { gw } = platform()
  for (const q of ['ab', '    ', 'x'.repeat(1001), undefined]) {
    await assert.rejects(submitQuestion({ gw, token: 't', question: q, context: {}, now: () => NOW }), (e) => e.status === 400)
  }
})

test('due time follows ANSWER_DUE_DAYS and falls back to two days', () => {
  assert.equal(dueDays({ ANSWER_DUE_DAYS: '3' }), 3)
  assert.equal(dueDays({ ANSWER_DUE_DAYS: 'abc' }), 2)
  assert.equal(dueDays({ ANSWER_DUE_DAYS: '0' }), 2)
  assert.equal(dueDays({}), 2)
})

test('context keeps only the four known keys', () => {
  assert.deepEqual(cleanContext({ name: 'A', cccd: '0123', serviceCode: 'bad code!', wardCode: '123' }), {})
  assert.deepEqual(cleanContext(['x']), {})
  assert.deepEqual(cleanContext(null), {})
})

test('public view hides staff names', async () => {
  const row = { ...question, status: 'da-tra-loi', answered_at: '2026-11-14T08:40:00.000Z', knowledge_id: 'k-1',
    draft: { text: 'Cần ghi chú ly hôn trước.', citations: [{ id: 'article:nd-123/22', uri: '/id/x', label: 'NĐ 123/2015 · Điều 22', by: 'chuyenvien.an' }], serviceCode: '1.001' },
    drafted_by: 'chuyenvien.an', approved_by: 'lanhdao.binh' }
  const { gw, state } = platform({ rows: [row], messages: [{ question_id: 'q-1', sender: 'so', body: 'Bản án do toà nào cấp?', at: '2026-11-13T05:00:00Z' }] })
  const view = await publicView({ gw, token: 't', code: row.code })
  const text = JSON.stringify(view)
  assert.ok(!text.includes('chuyenvien.an') && !text.includes('lanhdao.binh'))
  assert.ok(!state.calls.some((c) => /drafted_by|approved_by/.test(c.path)), 'those columns are never selected')
  assert.equal(view.answer.approverLabel, 'Lãnh đạo Sở Tư pháp')
  assert.deepEqual(view.answer.citations, [{ id: 'article:nd-123/22', uri: '/id/x', label: 'NĐ 123/2015 · Điều 22' }])
  assert.deepEqual(view.messages, [{ from: 'so', text: 'Bản án do toà nào cấp?', at: '2026-11-13T05:00:00Z' }])
  assert.deepEqual(view.steps.map((s) => [s.key, s.state]), [['da-gui', 'done'], ['lam-ro', 'done'], ['soan', 'done'], ['duyet', 'done'], ['da-tra-loi', 'done']])
})

test('the Làm rõ step stays once the exchange of a closed question is purged', async () => {
  const row = { ...question, status: 'da-tra-loi', wait_no: 1, answered_at: '2026-11-14T08:40:00.000Z', draft: { text: 'Trả lời.' } }
  const { gw, state } = platform({ rows: [row], messages: [] })
  const view = await publicView({ gw, token: 't', code: row.code })
  assert.deepEqual(view.steps.map((s) => [s.key, s.state]), [['da-gui', 'done'], ['lam-ro', 'done'], ['soan', 'done'], ['duyet', 'done'], ['da-tra-loi', 'done']])
  assert.ok(state.calls[0].path.split('select=')[1].split(',').includes('wait_no'), 'the row is read with its wait count')
  const never = await publicView({ gw: platform({ rows: [{ ...row, wait_no: 0 }] }).gw, token: 't', code: row.code })
  assert.ok(!never.steps.some((s) => s.key === 'lam-ro'), 'a question never asked about has no Làm rõ step')
})

test('public view of an unanswered question has no answer and is on the approval step', async () => {
  const { gw } = platform({ rows: [{ ...question, status: 'cho-duyet', draft: { text: 'bản nháp chưa duyệt' } }] })
  const view = await publicView({ gw, token: 't', code: question.code })
  assert.equal(view.answer, undefined)
  assert.deepEqual(view.steps.map((s) => s.state), ['done', 'done', 'now', 'todo'])
})

test('public view answers null for an unknown code', async () => {
  const { gw } = platform()
  assert.equal(await publicView({ gw, token: 't', code: 'HD-0000-0000' }), null)
})

// After approve_answer the merged row is da-tra-loi with the main question's knowledge id, but no draft of its own.
test('a merged question shows the answer of the question it was merged into', async () => {
  const target = { ...question, id: 'q-2', code: 'HD-AAAA-BBBB', status: 'da-tra-loi', answered_at: '2026-11-14T08:40:00.000Z', knowledge_id: 'KT-0001', draft: { text: 'Trả lời chung.' } }
  const merged = { ...question, id: 'q-3', code: 'HD-CCCC-DDDD', status: 'da-tra-loi', answered_at: '2026-11-14T08:40:00.000Z', knowledge_id: 'KT-0001', draft: null, merged_into: 'q-2' }
  const { gw } = platform({ rows: [target, merged] })
  const view = await publicView({ gw, token: 't', code: 'HD-CCCC-DDDD' })
  assert.equal(view.code, 'HD-CCCC-DDDD')
  assert.equal(view.status, 'da-tra-loi')
  assert.equal(view.answer.text, 'Trả lời chung.')
  assert.equal(view.answer.knowledgeId, 'KT-0001')
})

test('a merged question waiting for its main question shows the main question\'s progress', async () => {
  const target = { ...question, id: 'q-2', code: 'HD-AAAA-BBBB', status: 'cho-duyet', draft: { text: 'bản nháp chưa duyệt' } }
  const merged = { ...question, id: 'q-3', code: 'HD-CCCC-DDDD', status: 'da-gop', merged_into: 'q-2' }
  const { gw } = platform({ rows: [target, merged] })
  const view = await publicView({ gw, token: 't', code: 'HD-CCCC-DDDD' })
  assert.equal(view.status, 'cho-duyet')
  assert.equal(view.answer, undefined)
})

test('a question merged into a merged question follows the chain to the answer', async () => {
  const main = { ...question, id: 'q-1', code: 'HD-MAIN-0001', status: 'da-tra-loi', answered_at: '2026-11-14T08:40:00.000Z', knowledge_id: 'KT-0001', draft: { text: 'Trả lời chung.' } }
  const middle = { ...question, id: 'q-2', code: 'HD-MIDL-0002', status: 'da-tra-loi', answered_at: '2026-11-14T08:40:00.000Z', knowledge_id: 'KT-0001', draft: null, merged_into: 'q-1' }
  const first = { ...question, id: 'q-3', code: 'HD-FRST-0003', status: 'da-gop', draft: null, merged_into: 'q-2' }
  const { gw } = platform({ rows: [main, middle, first] })
  const view = await publicView({ gw, token: 't', code: 'HD-FRST-0003' })
  assert.equal(view.code, 'HD-FRST-0003')
  assert.equal(view.question, first.question)
  assert.equal(view.status, 'da-tra-loi')
  assert.equal(view.answer.text, 'Trả lời chung.')
})

test('a merge cycle ends without looping and shows the question as being drafted', async () => {
  const a = { ...question, id: 'q-1', code: 'HD-AAAA-0001', status: 'da-gop', merged_into: 'q-2' }
  const b = { ...question, id: 'q-2', code: 'HD-BBBB-0002', status: 'da-gop', merged_into: 'q-1' }
  const { gw, state } = platform({ rows: [a, b] })
  const view = await publicView({ gw, token: 't', code: 'HD-AAAA-0001' })
  assert.equal(view.status, 'dang-soan')
  assert.equal(view.answer, undefined)
  assert.ok(state.calls.filter((c) => c.path.startsWith('/data/questions?id=eq.')).length <= 2)
})

test('submit stops the started process and removes the row when linking it fails', async () => {
  const { gw, state } = platform({ failPatch: true })
  await assert.rejects(submitQuestion({ gw, token: 't', question: 'Một câu hỏi hợp lệ', context: {}, now: () => NOW }), (e) => e.status === 503)
  assert.ok(state.calls.some((c) => c.method === 'DELETE' && c.path === '/workflow/runtime/process-instances/pi-1'))
  assert.ok(state.calls.some((c) => c.method === 'DELETE' && c.path.startsWith('/data/questions?id=eq.')))
})

test('submit still removes the row when stopping the process also fails', async () => {
  const { gw: inner, state } = platform({ failPatch: true })
  const gw = (t, path, o = {}) => (path.startsWith('/workflow/runtime/process-instances/') && o.method === 'DELETE' ? Promise.reject(new Error('flowable down')) : inner(t, path, o))
  const logs = []
  await assert.rejects(submitQuestion({ gw, token: 't', question: 'Một câu hỏi hợp lệ', context: {}, now: () => NOW, log: { error: (...a) => logs.push(a) } }), (e) => e.status === 503)
  assert.equal(state.rows.length, 0)
  assert.ok(logs.length >= 2)
})

// Spec 7.2: the clock stops while the department waits for the citizen, and the reply moves due_at by the time waited.
test('a question waiting for the citizen is not overdue, an open one past its due time is', () => {
  const late = { ...question, due_at: '2026-11-12T00:00:00.000Z' }
  assert.equal(staffRow({ ...late, status: 'cho-dan' }, NOW).overdue, false)
  for (const status of ['moi', 'dang-soan', 'lam-ro', 'cho-duyet']) assert.equal(staffRow({ ...late, status }, NOW).overdue, true, status)
  for (const status of ['da-tra-loi', 'da-dong']) assert.equal(staffRow({ ...late, status }, NOW).overdue, false, status)
})

test('a staff row marks an expired wait, a citizen message newer than the department\'s, and mail without the address', () => {
  const row = { ...question, status: 'lam-ro', wait_expired: true, citizen_wrote_at: '2026-11-13T06:00:00.000Z', notify_email: 'nguoidan@example.com' }
  const shown = staffRow(row, NOW, '2026-11-13T05:00:00.000Z')
  assert.equal(shown.waitExpired, true)
  assert.equal(shown.citizenWrote, true)
  assert.equal(shown.notifies, true)
  assert.ok(!JSON.stringify(shown).includes('nguoidan@example.com'))
  assert.equal(staffRow(row, NOW, '2026-11-13T07:00:00.000Z').citizenWrote, false, 'the department wrote after')
  assert.equal(staffRow(row, NOW).citizenWrote, true, 'the department never wrote')
  assert.deepEqual([staffRow(question, NOW).waitExpired, staffRow(question, NOW).citizenWrote, staffRow(question, NOW).notifies], [false, false, false])
})

// Spec 6.2/6.4: only answers to the procedure's own questions are kept, so a name or an ID number sent as a fact is never stored.
test('submit keeps only facts the procedure\'s rule set declares, with one of their options', async () => {
  const facts = { vo: 'co', chong: 'co', cccd: '079123456789' }
  const sent = async (context, options) => {
    const { gw, state } = platform(options)
    await submitQuestion({ gw, token: 't', question: 'Ly hôn ở nước ngoài thì làm gì?', context, now: () => NOW })
    return state.calls.find((c) => c.path === '/data/questions' && c.method === 'POST').body.context
  }
  assert.deepEqual(await sent({ serviceCode: '1.001', facts }, { ruleSets: { '1.001': RULES } }), { serviceCode: '1.001', facts: { vo: 'co' } })
  assert.deepEqual(await sent({ serviceCode: '1.001', facts: { vo: '079123456789' } }, { ruleSets: { '1.001': RULES } }), { serviceCode: '1.001' }, 'a value that is not an option')
  assert.deepEqual(await sent({ facts }, { ruleSets: { '1.001': RULES } }), {}, 'no procedure, no facts')
  assert.deepEqual(await sent({ serviceCode: '1.002', facts }, { ruleSets: { '1.001': RULES } }), { serviceCode: '1.002' }, 'a procedure with no rule set')
  assert.deepEqual(await sent({ serviceCode: '1.001', facts }, { ruleSets: { '1.001': RULES }, rulesDown: true }), { serviceCode: '1.001' }, 'rules that cannot be read keep no facts, the question still goes')
})

test('cleanContext keeps a clean history', () => {
  const history = { turns: ['Con tôi sinh 2025'], papers: ['can-cuoc'] }
  assert.deepEqual(cleanContext({ history }), { history })
})

test('context facts are kept only against a rule set', () => {
  assert.deepEqual(cleanContext({ serviceCode: '1.001', facts: { vo: 'co' } }), { serviceCode: '1.001' })
  assert.deepEqual(cleanContext({ serviceCode: '1.001', facts: { vo: 'co' } }, RULES), { serviceCode: '1.001', facts: { vo: 'co' } })
  assert.deepEqual(cleanContext({ serviceCode: '1.001', facts: ['co'] }, RULES), { serviceCode: '1.001' })
})

test('the staff draft is asked with the facts and the citizen\'s replies', async () => {
  const row = { ...question, context: { serviceCode: '1.001', facts: { vo: 'khong' } } }
  const messages = [
    { question_id: 'q-1', sender: 'so', body: 'Bạn đã có vợ chưa?', at: '2026-11-13T03:00:00.000Z' },
    { question_id: 'q-1', sender: 'dan', body: 'Tôi đăng ký kết hôn ở Hàn Quốc năm 2019', at: '2026-11-13T04:00:00.000Z' },
    ...[1, 2, 3, 4, 5].map((n) => ({ question_id: 'q-1', sender: 'dan', body: `Trả lời số ${n}`, at: `2026-11-13T05:0${n}:00.000Z` })),
  ]
  const { gw } = platform({ rows: [row], messages, ruleSets: { '1.001': RULES } })
  const chunk = { source_kind: 'article', source_id: 'luat-ho-tich-2014/dieu-37', text: 'Ghi vào Sổ hộ tịch việc ly hôn đã được giải quyết ở nước ngoài.' }
  let query = null
  let sent = null
  const retrieve = async (_t, q) => { query = q; return [chunk] }
  const chat = async (m) => { sent = m; return { tool_calls: [{ function: { name: 'answer', arguments: JSON.stringify({ text: 'Bạn ghi chú ly hôn.', citations: ['article:luat-ho-tich-2014/dieu-37'] }) } }] } }
  await draftWithAi({ gw, token: 's', row, chat, retrieve, now: NOW })
  const user = sent.find((m) => m.role === 'user').content
  for (const text of [query, user]) {
    assert.ok(text.startsWith(row.question), 'the question comes first')
    assert.ok(text.includes('Đã có vợ?: Không'), 'the fact as "question: label"')
    assert.ok(text.includes('Tôi đăng ký kết hôn ở Hàn Quốc năm 2019'), 'the citizen\'s first reply, before five more')
    assert.ok(text.includes('Trả lời số 5'), 'the citizen\'s last reply')
    assert.ok(!text.includes('Bạn đã có vợ chưa?'), 'only the citizen\'s messages')
  }
  assert.ok(!sent.find((m) => m.role === 'system').content.includes('Hàn Quốc'), 'nothing the citizen wrote goes in the system prompt')
})

// Prod pays the model per token: a long thread is cut to about 8000 characters, dropping whole messages from the middle.
test('the staff draft of a long thread keeps the question, the facts, the first and the newest replies within 8000 characters', async () => {
  const row = { ...question, context: { serviceCode: '1.001', facts: { vo: 'khong' } } }
  const long = (n) => `Trả lời số ${n} ${'x'.repeat(980)}`
  const messages = [
    { question_id: 'q-1', sender: 'so', body: 'Bạn đã có vợ chưa?', at: '2026-11-13T03:00:00.000Z' },
    ...Array.from({ length: 30 }, (_, i) => ({ question_id: 'q-1', sender: 'dan', body: long(i + 1), at: `2026-11-13T04:${String(i).padStart(2, '0')}:00.000Z` })),
  ]
  const { gw } = platform({ rows: [row], messages, ruleSets: { '1.001': RULES } })
  const chunk = { source_kind: 'article', source_id: 'luat-ho-tich-2014/dieu-37', text: 'Ghi vào Sổ hộ tịch việc ly hôn đã được giải quyết ở nước ngoài.' }
  let query = null
  let sent = null
  const retrieve = async (_t, q) => { query = q; return [chunk] }
  const chat = async (m) => { sent = m; return { tool_calls: [{ function: { name: 'answer', arguments: JSON.stringify({ text: 'Bạn ghi chú ly hôn.', citations: ['article:luat-ho-tich-2014/dieu-37'] }) } }] } }
  await draftWithAi({ gw, token: 's', row, chat, retrieve, now: NOW })
  const user = sent.find((m) => m.role === 'user').content
  for (const text of [query, user]) {
    assert.ok(text.length <= 8000, `${text.length} characters`)
    assert.ok(text.startsWith(row.question), 'the question comes first')
    assert.ok(text.includes('Đã có vợ?: Không'), 'the facts')
    assert.ok(text.includes(long(1)), 'the first reply, whole')
    assert.ok(text.includes(long(30)) && text.includes(long(29)), 'the newest replies, whole')
    assert.ok(!text.includes('Trả lời số 10 '), 'a reply from the middle is left out')
    assert.ok(text.includes('(Một số tin ở giữa đã được lược bớt.)'), 'and the gap is said')
  }
})

test('a head longer than the limit with no messages is cut to the limit', () => {
  const head = ['x'.repeat(30), 'y'.repeat(30)]
  assert.equal(fitExchange(head, [], { max: 40 }), head.join('\n').slice(0, 40))
  assert.equal(fitExchange(['ngắn'], [], { max: 40 }), 'ngắn')
})

const SMTP = { SMTP_HOST: 'smtp.example.test', MAIL_FROM: 'no-reply@example.test' }
const ADDRESS = 'nguoidan@example.com'

// The mails go after the call has answered: mailed(n) waits until n of them went out, and settled() lets pending work run, so
// a check that nothing was sent does not pass only because the send had not happened yet.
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
  return { sent, mailed, settled, mail: { mailer: createMailer({ env: SMTP, transport }), budget: mailBudget({ dailyMax: 100 }) } }
}
const settled = () => new Promise((resolve) => setImmediate(resolve))

test('without SMTP the address given with a question is not stored and the public view says there is none', async () => {
  const { gw, state } = platform()
  const { sent, mail } = capture()
  const made = await submitQuestion({ gw, token: 't', question: 'Ly hôn ở nước ngoài thì làm gì?', context: {}, email: ADDRESS, now: () => NOW, env: {}, ...mail })
  await settled()
  assert.ok(!JSON.stringify(state.calls).includes(ADDRESS))
  const view = await publicView({ gw, token: 't', code: made.code, env: {} })
  assert.equal(view.hasEmail, false)
  assert.equal(view.canEmail, false)
  assert.equal(sent.length, 0)
})

test('with SMTP a bad address is a 400 before any question is made', async () => {
  const { gw, state } = platform()
  for (const email of ['a@b', 'a@b.c, d@e.f', 42]) {
    await assert.rejects(submitQuestion({ gw, token: 't', question: 'Ly hôn ở nước ngoài thì làm gì?', context: {}, email, now: () => NOW, env: SMTP, ...capture().mail }),
      (e) => e.status === 400 && e.message === 'Địa chỉ email không hợp lệ.')
  }
  assert.equal(state.rows.length, 0)
  assert.ok(!state.calls.some((c) => c.method === 'POST'))
})

test('with SMTP a good address is stored and gets the mail that the question was received', { timeout: 2000 }, async () => {
  const { gw, state } = platform()
  const { sent, mailed, mail } = capture()
  const made = await submitQuestion({ gw, token: 't', question: 'Ly hôn ở nước ngoài thì làm gì?', context: {}, email: ` ${ADDRESS} `, now: () => NOW, env: SMTP, ...mail })
  await mailed(1)
  assert.equal(state.rows[0].notify_email, ADDRESS)
  assert.deepEqual(state.rows[0].mails, [{ kind: 'nhan', wait: 0 }])
  assert.equal(sent.length, 1)
  assert.equal(sent[0].to, ADDRESS)
  assert.ok(sent[0].text.includes(`/theo-doi?ma=${made.code}`))
  assert.ok(!sent[0].text.includes('Ly hôn ở nước ngoài thì làm gì?'), 'the mail never quotes the question')
  const view = await publicView({ gw, token: 't', code: made.code, env: SMTP })
  assert.equal(view.hasEmail, true)
  assert.equal(view.canEmail, true)
  assert.ok(!JSON.stringify(view).includes(ADDRESS))
})

// A slow SMTP server must not hold the citizen's request: the question is stored and the code goes back while the mail waits.
test('submitting with an address and setting one answer without waiting for the mail', { timeout: 2000 }, async () => {
  const stalled = { send: () => new Promise(() => {}) }
  const budget = mailBudget({ dailyMax: 100 })
  const { gw, state } = platform()
  const made = await submitQuestion({ gw, token: 't', question: 'Ly hôn ở nước ngoài thì làm gì?', context: {}, email: ADDRESS, now: () => NOW, env: SMTP, mailer: stalled, budget })
  assert.match(made.code, /^HD-/)
  assert.deepEqual(state.rows[0].mails, [{ kind: 'nhan', wait: 0 }], 'the mark is written before the send')
  await setNotifyEmail({ gw, token: 't', code: made.code, email: 'lan@example.com', env: SMTP, mailer: stalled, budget })
  assert.equal(state.rows[0].notify_email, 'lan@example.com')
})

test('an address can be changed three times, each new one gets a received mail, and the fourth change is a 429', { timeout: 2000 }, async () => {
  const { gw, state } = platform({ rows: [{ ...question, notify_email: ADDRESS, email_changes: 0, mails: [{ kind: 'nhan', wait: 0 }] }] })
  const { sent, mailed, mail } = capture()
  for (const n of [1, 2, 3]) {
    await setNotifyEmail({ gw, token: 't', code: question.code, email: `lan${n}@example.com`, env: SMTP, ...mail })
    await mailed(n)
  }
  assert.equal(state.rows[0].notify_email, 'lan3@example.com')
  assert.deepEqual(sent.map((m) => m.to), ['lan1@example.com', 'lan2@example.com', 'lan3@example.com'])
  await assert.rejects(setNotifyEmail({ gw, token: 't', code: question.code, email: 'lan4@example.com', env: SMTP, ...mail }),
    (e) => e.status === 429 && e.message === 'Bạn đã đổi địa chỉ quá số lần cho phép')
  await settled()
  assert.equal(state.rows[0].notify_email, 'lan3@example.com')
  assert.equal(sent.length, 3)
})

test('an address is refused on a closed question, when it is bad, and when the server sends no mail', async () => {
  const { gw, state } = platform({ rows: [{ ...question, status: 'da-tra-loi', email_changes: 0, mails: [] }] })
  const { mail } = capture()
  await assert.rejects(setNotifyEmail({ gw, token: 't', code: question.code, email: ADDRESS, env: SMTP, ...mail }), (e) => e.status === 409)
  state.rows[0].status = 'lam-ro'
  await assert.rejects(setNotifyEmail({ gw, token: 't', code: question.code, email: 'a@b', env: SMTP, ...mail }), (e) => e.status === 400)
  await assert.rejects(setNotifyEmail({ gw, token: 't', code: question.code, email: ADDRESS, env: {}, ...mail }), (e) => e.status === 503)
  assert.equal(state.rows[0].notify_email, undefined)
})

test('removing the address clears the column', async () => {
  const { gw, state } = platform({ rows: [{ ...question, notify_email: ADDRESS, email_changes: 1, mails: [] }] })
  await clearNotifyEmail({ gw, token: 't', code: question.code })
  assert.equal(state.rows[0].notify_email, null)
  assert.equal((await publicView({ gw, token: 't', code: question.code })).hasEmail, false)
})

// A saved pre-check file for a procedure with a declaration and approved rules, on top of the question stand-in.
const PRE_SERVICE = { identifier: 'S1', name: 'Đổi hộ chiếu', provider: 'UBND', documentsRequired: [], 'x:fields': [{ id: 'holderName', label: 'Họ tên', type: 'text', required: true }] }
const PRE_RULES = { facts: [{ id: 'tinh-trang-truoc', question: 'Tình trạng trước đây?', options: [{ value: 'co', label: 'Có' }] }, { id: 'khac-hoan-toan', question: 'Không dùng?', options: [{ value: 'a', label: 'A' }] }],
  rules: [{ id: 'r1', when: { any: [{ fact: 'tinh-trang-truoc', in: ['co'] }] }, then: [{ op: 'note', text: 'Ghi chú' }] }] }
const FILE = 'PCB-7K2Q-9M'
const MAIL = 'dan@example.test'
function filed(extra = {}, { outcome } = {}) {
  const { gw: inner, state } = platform({ ruleSets: { S1: PRE_RULES } })
  const file = { code: FILE, service_code: 'S1', ward_code: '26740', facts: {}, confirmed: [], ticked: [], issues: [], form: { holderName: 'Trần Văn H' },
    others: { 'tinh-trang-truoc': 'ly hôn nước ngoài' }, unknown_papers: [{ source: 'anh-1', name: 'Bản án nước ngoài' }], question_code: null, notify_email: MAIL, ...extra }
  state.file = file
  state.patches = []
  state.patchPaths = []
  const gw = async (t, path, options = {}) => {
    if (path.startsWith('/data/checklists?code=eq.') && !options.method) return decodeURIComponent(path.split('code=eq.')[1].split('&')[0]) === FILE ? [structuredClone(file)] : []
    if (path.startsWith('/data/checklists?code=eq.') && options.method === 'PATCH') { state.patches.push(options.body); state.patchPaths.push(path); Object.assign(file, options.body); return [file] }
    if (path.startsWith('/data/services?')) return [{ jsonld: PRE_SERVICE }]
    if (path.startsWith('/data/areas?')) { state.calls.push({ method: 'GET', path }); return [{ name: 'Phường 1' }] }
    return inner(t, path, options)
  }
  return { gw, state, file, outcome }
}
const send = (gw, lines, code = FILE) => submitPrecheckQuestion({ gw, token: 't', code, lines, catalog: [], now: () => NOW, env: { SMTP_HOST: 'x', MAIL_FROM: 'a@b.test' } })
const LINES = { others: { 'tinh-trang-truoc': 'tôi ly hôn ở Hàn Quốc, hộ chiếu 123456789' }, papers: [] }

test('a pre-check question carries the situation and no form value', async () => {
  const { gw, state, file } = filed()
  const made = await send(gw, LINES)
  assert.match(made.code, /^HD-/)
  const row = state.rows[0]
  assert.deepEqual(row.context.precheck, { others: { 'tinh-trang-truoc': 'tôi ly hôn ở Hàn Quốc, hộ chiếu [đã ẩn]' }, papers: [] })
  assert.equal(row.context.serviceCode, 'S1')
  assert.equal(row.question, 'Đổi hộ chiếu: tôi ly hôn ở Hàn Quốc, hộ chiếu [đã ẩn]')
  const { notify_email: _address, ...stored } = row
  for (const bad of ['123456789', 'Trần Văn H', 'PCB-', MAIL]) assert.ok(!JSON.stringify(stored).includes(bad), bad)
  assert.equal(row.notify_email, MAIL)
  assert.ok(state.calls.some((c) => c.path === '/data/areas?code=eq.26740&select=name'), 'the ward of the file is looked up')
  // The re-check reads the ward from the file: the preview does not show it, so the question does not hold it.
  assert.ok(!('wardCode' in row.context) && !JSON.stringify(stored).includes('26740'))
  assert.deepEqual(state.patches, [{ question_code: made.code }])
  assert.equal(file.question_code, made.code)
  assert.ok(state.patchPaths[0].endsWith('&question_code=is.null'), 'a repeated or concurrent send cannot overwrite a link')
})

test('an answer saved before another case never travels with the question', async () => {
  const { gw, state } = filed({ facts: { 'tinh-trang-truoc': 'co', 'khac-hoan-toan': 'a' } })
  // Even a list that names it: the file marks that question as another case.
  await send(gw, { ...LINES, facts: ['tinh-trang-truoc', 'khac-hoan-toan'] })
  const { notify_email: _address, ...stored } = state.rows[0]
  assert.deepEqual(stored.context.facts, { 'khac-hoan-toan': 'a' })
  for (const bad of ['123456789', 'Trần Văn H', 'PCB-', MAIL]) assert.ok(!JSON.stringify(stored).includes(bad), bad)
})

test('an answer withdrawn after a save stays in the file and is not sent', async () => {
  const { gw, state, file } = filed({ facts: { 'khac-hoan-toan': 'a' }, others: {} })
  // The citizen withdraws that answer (another case with nothing written yet) and describes another one: the update names no
  // answer for it, and answers merge, so the old one stays stored.
  const others = { 'tinh-trang-truoc': 'đang ở nước ngoài' }
  await updateChecklist({ gw, svc: 't', code: FILE, facts: {}, others, env: {}, catalog: [], now: () => NOW })
  assert.deepEqual(file.facts, { 'khac-hoan-toan': 'a' })
  await send(gw, { facts: [], others, papers: [] })
  assert.deepEqual(state.rows[0].context.precheck.others, others)
  assert.deepEqual(state.rows[0].context.facts ?? {}, {})
})

test('only the answers listed as shown are sent, and anything but a short list of ids sends none', async () => {
  const facts = { 'tinh-trang-truoc': 'co', 'khac-hoan-toan': 'a' }
  const sentWith = async (listed) => {
    const { gw, state } = filed({ facts, others: {} })
    await send(gw, { ...(listed !== undefined && { facts: listed }), others: {}, papers: ['Bản án'] })
    return state.rows[0].context.facts ?? {}
  }
  assert.deepEqual(await sentWith(['khac-hoan-toan', 'khong-co']), { 'khac-hoan-toan': 'a' })
  for (const listed of [undefined, 'khac-hoan-toan', { 'khac-hoan-toan': 'a' }, ['khac-hoan-toan', 5], Array.from({ length: 51 }, () => 'khac-hoan-toan')]) {
    assert.deepEqual(await sentWith(listed), {}, JSON.stringify(listed)?.slice(0, 60))
  }
})

test('sending twice gives the same code and one question', async () => {
  const { gw, state } = filed()
  const first = await send(gw, LINES)
  const second = await send(gw, LINES)
  assert.equal(second.code, first.code)
  assert.equal(state.rows.length, 1)
})

test('a file that is not "Chưa đủ căn cứ" is refused', async () => {
  const { gw, state } = filed({ others: {}, unknown_papers: [], facts: { 'tinh-trang-truoc': 'co' }, form: { holderName: 'A' } })
  await assert.rejects(send(gw, { others: {}, papers: [] }), (e) => e.status === 409 && e.message === 'Hồ sơ này không cần hỏi cán bộ')
  assert.equal(state.rows.length, 0)
})

test('a line for a question the file did not mark as another case is dropped', async () => {
  const { gw, state } = filed()
  await send(gw, { others: { ...LINES.others, 'khac-hoan-toan': 'không liên quan', constructor: 'x' }, papers: ['a', 'b', 'c'] })
  assert.deepEqual(Object.keys(state.rows[0].context.precheck.others), ['tinh-trang-truoc'])
  assert.deepEqual(state.rows[0].context.precheck.papers, ['a'], 'one unknown paper on the file allows one line')
})

test('an unknown file code is 404', async () => {
  const { gw, state } = filed()
  for (const code of ['PCB-0000-00', 'nonsense']) await assert.rejects(send(gw, LINES, code), (e) => e.status === 404)
  assert.equal(state.rows.length, 0)
})

test('a question that did not start in Flowable leaves the file unlinked', async () => {
  const { gw: inner, state, file } = filed()
  const gw = async (t, path, options) => { if (path === '/workflow/runtime/process-instances') throw Object.assign(new HttpError(502, 'x'), { detail: 'POST -> 500' }); return inner(t, path, options) }
  await assert.rejects(send(gw, LINES), (e) => e.status === 503)
  assert.deepEqual(state.patches, [])
  assert.equal(file.question_code, null)
})

test('with no lines at all a paper is asked about by its name', async () => {
  const { gw, state } = filed({ others: { 'tinh-trang-truoc': 'x' } })
  await send(gw, undefined)
  assert.match(state.rows[0].question, /giấy «Bản án nước ngoài» có dùng được không\?/)
})

test('lines of which none is left are refused, never replaced by words the citizen did not see', async () => {
  for (const lines of [{ others: {}, papers: [] }, { others: { 'khac-hoan-toan': 'không hỏi' }, papers: ['  '] }, {}, null]) {
    const { gw, state } = filed()
    await assert.rejects(send(gw, lines), (e) => e.status === 400 && e.message === 'Hãy mô tả điều bạn muốn hỏi cán bộ', JSON.stringify(lines))
    assert.equal(state.rows.length, 0)
  }
})

test('cleanContext keeps the pre-check lines and nothing else under it', () => {
  const out = cleanContext({ serviceCode: 'S1', precheck: { others: { a: 'x', b: 5, '': 'y' }, papers: ['p', 7], form: { holderName: 'A' } } })
  assert.deepEqual(out.precheck, { others: { a: 'x' }, papers: ['p'] })
})
