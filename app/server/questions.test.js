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
import { submitQuestion, publicView, citizenReply, cleanContext, dueDays, staffRow } from './questions.js'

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
      Object.assign(row, body)
      return [row]
    }
    if (path.startsWith('/workflow/runtime/process-instances/') && method === 'DELETE') return null
    if (path.startsWith('/data/questions?id=eq.') && method === 'DELETE') { state.rows = state.rows.filter((r) => r.id !== path.split('id=eq.')[1]); return null }
    if (path.startsWith('/data/question_messages?') && method === 'GET') {
      const list = state.messages.filter((m) => m.question_id === path.split('question_id=eq.')[1].split('&')[0])
      return path.includes('sender=eq.so') ? list.filter((m) => m.sender === 'so').slice(-1) : list
    }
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
  assert.deepEqual(view.steps.map((s) => [s.key, s.done]), [['da-gui', true], ['soan', true], ['duyet', true], ['da-tra-loi', true]])
})

test('public view of an unanswered question has no answer and an open third step', async () => {
  const { gw } = platform({ rows: [{ ...question, status: 'cho-duyet', draft: { text: 'bản nháp chưa duyệt' } }] })
  const view = await publicView({ gw, token: 't', code: question.code })
  assert.equal(view.answer, undefined)
  assert.deepEqual(view.steps.map((s) => s.done), [true, true, false, false])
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

test('reply is refused unless waiting for the citizen', async () => {
  for (const status of ['moi', 'dang-soan', 'cho-duyet', 'da-tra-loi', 'da-gop']) {
    const { gw, state } = platform({ rows: [{ ...question, status }] })
    await assert.rejects(citizenReply({ gw, token: 't', code: question.code, text: 'Đã ghi chú', now: () => NOW }), (e) => e.status === 409)
    assert.equal(state.messages.length, 0)
  }
})

test('reply extends the due time by the waiting time', async () => {
  const asked = '2026-11-13T05:00:00.000Z'
  const { gw, state } = platform({ rows: [{ ...question, status: 'cho-dan' }], messages: [{ question_id: 'q-1', sender: 'so', body: 'Bản án do toà nào cấp?', at: asked }] })
  await citizenReply({ gw, token: 't', code: question.code, text: 'Toà án Pháp, đã ghi chú.', now: () => new Date('2026-11-13T09:30:00Z') })
  const row = state.rows[0]
  assert.equal(row.status, 'dang-soan')
  assert.equal(row.due_at, '2026-11-15T06:30:00.000Z') // 4.5 hours waited
  assert.deepEqual(state.messages.at(-1), { id: 101, question_id: 'q-1', sender: 'dan', body: 'Toà án Pháp, đã ghi chú.', at: '2026-11-13T09:30:00.000Z' })
})

test('reply refuses an empty or oversized text', async () => {
  const { gw } = platform({ rows: [{ ...question, status: 'cho-dan' }] })
  for (const text of ['', '   ', 'x'.repeat(1001), 5]) {
    await assert.rejects(citizenReply({ gw, token: 't', code: question.code, text, now: () => NOW }), (e) => e.status === 400)
  }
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

test('reply takes its message back when the status cannot move, so the status never flips without it', async () => {
  const { gw, state } = platform({ rows: [{ ...question, status: 'cho-dan' }], failPatch: true })
  await assert.rejects(citizenReply({ gw, token: 't', code: question.code, text: 'Đã ghi chú', now: () => NOW }), (e) => e.status === 502)
  assert.equal(state.messages.length, 0)
  assert.equal(state.rows[0].status, 'cho-dan')
})

test('reply that loses the race keeps no message', async () => {
  const { gw: inner, state } = platform({ rows: [{ ...question, status: 'cho-dan' }] })
  // Another reply moves the status between the read and the guarded update.
  const gw = (t, path, o = {}) => { if (o.method === 'PATCH') state.rows[0].status = 'dang-soan'; return inner(t, path, o) }
  await assert.rejects(citizenReply({ gw, token: 't', code: question.code, text: 'Đã ghi chú', now: () => NOW }), (e) => e.status === 409)
  assert.equal(state.messages.length, 0)
})

test('reply that loses the race still answers 409 when taking the message back fails', async () => {
  const { gw: inner, state } = platform({ rows: [{ ...question, status: 'cho-dan' }] })
  const gw = (t, path, o = {}) => {
    if (o.method === 'PATCH') state.rows[0].status = 'dang-soan'
    if (o.method === 'DELETE' && path.startsWith('/data/question_messages?')) return Promise.reject(new Error('db down'))
    return inner(t, path, o)
  }
  const logs = []
  await assert.rejects(citizenReply({ gw, token: 't', code: question.code, text: 'Đã ghi chú', now: () => NOW, log: { error: (...a) => logs.push(a) } }), (e) => e.status === 409)
  assert.equal(logs.length, 1)
})

// Spec 7.2: the clock stops while the department waits for the citizen, and the reply moves due_at by the time waited.
test('a question waiting for the citizen is not overdue, an open one past its due time is', () => {
  const late = { ...question, due_at: '2026-11-12T00:00:00.000Z' }
  assert.equal(staffRow({ ...late, status: 'cho-dan' }, NOW).overdue, false)
  for (const status of ['moi', 'dang-soan', 'cho-duyet']) assert.equal(staffRow({ ...late, status }, NOW).overdue, true, status)
  assert.equal(staffRow({ ...late, status: 'da-tra-loi' }, NOW).overdue, false)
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

test('context facts are kept only against a rule set', () => {
  assert.deepEqual(cleanContext({ serviceCode: '1.001', facts: { vo: 'co' } }), { serviceCode: '1.001' })
  assert.deepEqual(cleanContext({ serviceCode: '1.001', facts: { vo: 'co' } }, RULES), { serviceCode: '1.001', facts: { vo: 'co' } })
  assert.deepEqual(cleanContext({ serviceCode: '1.001', facts: ['co'] }, RULES), { serviceCode: '1.001' })
})
