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
import { readFileSync } from 'node:fs'
import { HttpError } from './forms.js'
import { ruleSuggestion, aiSuggestions, setService } from './clarifySuggest.js'

const MARRIAGE = JSON.parse(readFileSync(new URL('../data/rules/1.004873.json', import.meta.url), 'utf8'))
const NOW = new Date('2026-11-13T09:30:00Z')
const CHUNK = { source_kind: 'article', source_id: 'luat-ho-tich-2014/dieu-22', text: 'Người yêu cầu cấp Giấy xác nhận tình trạng hôn nhân nộp Tờ khai theo mẫu quy định.' }

const question = (extra = {}) => ({ id: 'q-1', code: 'HD-4F9K-2M0A', question: 'Tôi cần giấy xác nhận tình trạng hôn nhân', context: { serviceCode: '1.004873' }, status: 'lam-ro',
  process_instance_id: 'pi-1', ...extra })

// Published procedures, rule sets and the question rows, as setService and aiSuggestions read them.
function platform({ rows = [question()], published = ['1.004873', '1.000001'], ruleSets = { '1.004873': MARRIAGE } } = {}) {
  const state = { rows, calls: [] }
  const param = (path, key) => { const m = new RegExp(`[?&]${key}=eq\\.([^&]+)`).exec(path); return m && decodeURIComponent(m[1]) }
  const gw = async (_t, path, { method = 'GET', body } = {}) => {
    state.calls.push({ method, path, body })
    if (path.startsWith('/data/services?')) {
      const code = param(path, 'code')
      return path.includes('status=eq.xuat-ban') && published.includes(code) ? [{ code, name: 'Thủ tục', jsonld: {} }] : []
    }
    if (path.startsWith('/data/service_rules?')) return ruleSets[param(path, 'service_code')] ? [{ body: ruleSets[param(path, 'service_code')] }] : []
    if (path.startsWith('/data/questions?') && method === 'PATCH') {
      const found = state.rows.filter((r) => r.id === param(path, 'id') && r.status === param(path, 'status'))
      for (const r of found) Object.assign(r, structuredClone(body))
      return structuredClone(found)
    }
    if (path.startsWith('/data/laws') || path.startsWith('/data/knowledge_items')) return []
    throw new Error(`unexpected ${method} ${path}`)
  }
  return { gw, state }
}

const writes = (calls) => calls.filter((c) => c.method !== 'GET')
const suggestCall = (suggestions) => ({ tool_calls: [{ function: { name: 'goi_y_cau_hoi', arguments: JSON.stringify({ suggestions }) } }] })

test('the rule suggestion is the first missing fact of the rule set, with its options', () => {
  assert.deepEqual(ruleSuggestion({ ruleSet: MARRIAGE, facts: {} }), {
    factId: 'tinh-trang-truoc',
    text: 'Trước đây bạn đã từng kết hôn chưa?',
    options: [{ value: 'chua', label: 'Chưa từng' }, { value: 'ly-hon', label: 'Đã ly hôn' }, { value: 'vo-chong-chet', label: 'Vợ/chồng đã mất' }],
  })
})

test('there is no rule suggestion once every fact is known, or without a rule set', () => {
  const all = Object.fromEntries(MARRIAGE.facts.map((f) => [f.id, f.options[0].value]))
  assert.equal(ruleSuggestion({ ruleSet: MARRIAGE, facts: all }), null)
  assert.equal(ruleSuggestion({ ruleSet: null, facts: {} }), null)
  assert.equal(ruleSuggestion({ ruleSet: null }), null)
})

test('the model suggests at most two questions, each with none or 2 to 4 options', async () => {
  const { gw } = platform()
  const chat = async () => suggestCall([
    { text: '  Bạn đã từng kết hôn chưa?  ', options: [] },
    { text: 'Một lựa chọn', options: ['Có'] },
    { text: 'Năm lựa chọn', options: ['1', '2', '3', '4', '5'] },
    { text: 'Bạn tự nộp hay nhờ người khác?', options: [' Tự nộp ', 'Nhờ người khác'] },
    { text: 'Câu thứ ba hợp lệ', options: ['A', 'B', 'C'] },
  ])
  const suggestions = await aiSuggestions({ row: question(), messages: [], chat, retrieve: async () => [CHUNK], gw, token: 's', now: NOW })
  assert.deepEqual(suggestions, [
    { text: 'Bạn đã từng kết hôn chưa?', options: [] },
    { text: 'Bạn tự nộp hay nhờ người khác?', options: ['Tự nộp', 'Nhờ người khác'] },
  ])
})

test('a model that fails, answers without the tool or cannot retrieve is a 503 that asks the officer to write', async () => {
  const { gw } = platform()
  const failing = [async () => { throw new Error('LLM HTTP 500') }, async () => ({ content: 'Bạn đã kết hôn chưa?' })]
  const embeddingDown = async () => { throw new Error('embed HTTP 500') }
  const cases = [...failing.map((chat) => [chat, async () => [CHUNK]]), [async () => suggestCall([]), embeddingDown]]
  for (const [chat, retrieve] of cases) {
    await assert.rejects(aiSuggestions({ row: question(), messages: [], chat, retrieve, gw, token: 's', now: NOW }), (err) => {
      assert.ok(err instanceof HttpError)
      assert.equal(err.status, 503)
      assert.equal(err.message, 'AI chưa gợi ý được lúc này, bạn hãy tự viết câu hỏi')
      return true
    })
  }
})

test('the model reads the question and the exchange with identity numbers hidden', async () => {
  const { gw } = platform()
  let sent = null
  const chat = async (messages) => { sent = messages; return suggestCall([]) }
  const messages = [
    { sender: 'so', body: 'Bạn đăng ký ở phường nào?' },
    { sender: 'dan', body: 'Phường Bến Thành, căn cước của tôi là 012345678901' },
  ]
  assert.deepEqual(await aiSuggestions({ row: question(), messages, chat, retrieve: async () => [CHUNK], gw, token: 's', now: NOW }), [])
  const text = JSON.stringify(sent)
  assert.ok(!text.includes('012345678901'))
  assert.ok(text.includes('Phường Bến Thành'))
  assert.ok(text.includes('Bạn đăng ký ở phường nào?'))
  assert.ok(text.includes(question().question))
})

test('the model reads a long exchange cut to 8000 characters: the question, the first citizen message and the newest ones', async () => {
  const { gw } = platform()
  let sent = null
  let query = null
  const chat = async (messages) => { sent = messages; return suggestCall([]) }
  const long = (who, n) => ({ sender: who, body: `Tin số ${n} ${'x'.repeat(980)}` })
  const messages = [long('so', 0), ...Array.from({ length: 30 }, (_, i) => long(i % 2 ? 'so' : 'dan', i + 1))]
  await aiSuggestions({ row: question(), messages, chat, retrieve: async (_t, q) => { query = q; return [CHUNK] }, gw, token: 's', now: NOW })
  const user = sent.find((m) => m.role === 'user').content
  for (const text of [query, user]) {
    assert.ok(text.length <= 8000, `${text.length} characters`)
    assert.ok(text.startsWith(`Câu hỏi của người dân: ${question().question}`))
    assert.ok(text.includes(`Người dân: ${long('dan', 1).body}`), 'the first citizen message, whole')
    assert.ok(text.includes(`Sở: ${long('so', 30).body}`) && text.includes(`Người dân: ${long('dan', 29).body}`), 'the newest messages, whole')
    assert.ok(!text.includes('Tin số 0 ') && !text.includes('Tin số 10 '), 'older messages are left out')
    assert.ok(text.includes('(Một số tin ở giữa đã được lược bớt.)'))
  }
})

test('choosing a procedure without rules leaves no facts', async () => {
  const row = question({ context: { serviceCode: '1.004873', facts: { 'tinh-trang-truoc': 'ly-hon' } } })
  const { gw, state } = platform({ rows: [row] })
  assert.deepEqual(await setService({ gw, token: 's', row: structuredClone(row), serviceCode: '1.000001' }), { serviceCode: '1.000001' })
  assert.equal(state.rows[0].context.serviceCode, '1.000001')
  assert.deepEqual(state.rows[0].context.facts ?? {}, {})
})

test('choosing a procedure keeps only the facts its rules declare', async () => {
  const row = question({ context: { facts: { 'tinh-trang-truoc': 'ly-hon', vo: 'co' } } })
  const { gw, state } = platform({ rows: [row] })
  await setService({ gw, token: 's', row: structuredClone(row), serviceCode: '1.004873' })
  assert.deepEqual(state.rows[0].context, { serviceCode: '1.004873', facts: { 'tinh-trang-truoc': 'ly-hon' } })
})

test('setService keeps context.history', async () => {
  const history = { turns: ['x y z'], papers: [] }
  const row = question({ context: { serviceCode: 'a', history } })
  const { gw, state } = platform({ rows: [row] })
  await setService({ gw, token: 's', row: structuredClone(row), serviceCode: '1.004873' })
  assert.deepEqual(state.rows[0].context.history, history)
})

test('a procedure that is not published, a bad code or a closed question changes nothing', async () => {
  const cases = [
    [question(), '1.999999', 400],
    [question(), '1.004873&status=eq.nhap', 400],
    [question({ status: 'cho-duyet' }), '1.004873', 409],
  ]
  for (const [row, serviceCode, status] of cases) {
    const { gw, state } = platform({ rows: [row] })
    await assert.rejects(setService({ gw, token: 's', row: structuredClone(row), serviceCode }), (err) => err.status === status)
    assert.deepEqual(writes(state.calls), [], serviceCode)
  }
})
