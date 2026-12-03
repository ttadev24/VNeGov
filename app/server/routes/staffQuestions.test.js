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
import { HttpError } from '../forms.js'
import { contentHash } from '../knowledge.js'
import { citation } from '../assistant.js'

const NO_ROLE = 'Tài khoản không có quyền này'
const ID = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'
const NOW = new Date('2026-11-13T05:00:00Z')
const LAWS = [{ slug: 'luat-cu', number: '1/2000/QH10', title: 'Luật cũ', effective_from: '2000-01-01', effective_to: '2020-12-31' }, { slug: 'luat-ho-tich-2014', number: '60/2014/QH13', title: 'Luật Hộ tịch', effective_from: '2016-01-01', effective_to: null }]
const CHUNKS = [
  { source_kind: 'article', source_id: 'luat-ho-tich-2014/dieu-16', text: 'Điều 16. Thời hạn đăng ký khai sinh là 60 ngày.' },
  { source_kind: 'article', source_id: 'luat-ho-tich-2014/dieu-16#p1', text: 'Phần hai của điều 16.' },
  { source_kind: 'hoi-dap', source_id: 'KT-0001#p1', text: 'Đăng ký khai sinh trong 60 ngày.' },
]
const DRAFT = { title: 'Thời hạn khai sinh', text: 'Đăng ký khai sinh trong 60 ngày.', citations: [{ id: 'article:luat-ho-tich-2014/dieu-16', uri: 'http://x/id/law/a', label: 'Luật Hộ tịch, Điều 16' }] }
const GOOD = { citations: true, numbers: true, inForce: true }

const staff = (username, role) => ({ username, name: username, roles: [role], token: 'user' })
const CV = staff('chuyenvien.an', 'chuyen-vien-so')
const LD = staff('lanhdao.so', 'lanh-dao-so')

const row = (extra = {}) => ({ id: ID, code: 'HD-4F9K-2M0A', question: 'Đăng ký khai sinh trong bao lâu?', context: {}, status: 'moi', process_instance_id: 'pi-1',
  due_at: '2026-11-15T02:00:00.000Z', created_at: '2026-11-13T02:00:00.000Z', drafted_by: null, draft: null, checks: null, return_reason: null, knowledge_id: null, merged_into: null, answered_at: null, ...extra })

// A small stateful stand-in for the platform: questions, the open Flowable tasks, the knowledge items and the calls made.
async function start(t, { user = CV, rows = [row()], tasks = { 'pi-1': 'phan-loai' }, items = [], approvedBy = {}, rpcFails = false, chat, retrieve, stored = [], ruleSets = {}, recheck, embed = async (texts) => texts.map(() => [1, 0]), matches = [], laws = LAWS } = {}) {
  const state = { user, rows, tasks: { ...tasks }, calls: [], completed: [], rpc: [], messages: [], approved: { ...approvedBy }, items: [...items], unsearchable: new Set(), matchFails: false, failing: null, together: 0, held: [], now: NOW }
  const app = await buildApp({
    logger: false,
    now: () => state.now,
    verifyUser: async (header) => { if (!header) throw new HttpError(401, 'Chưa đăng nhập'); return state.user },
    bffToken: async () => 's',
    chat,
    retrieve,
    embed,
    sync: async () => {},
    recheck,
    gw: async (_token, path, { method = 'GET', body } = {}) => {
      state.calls.push({ method, path, body })
      const byId = (id) => state.rows.find((r) => r.id === id)
      if (state.broken && path.startsWith(`/data/questions?id=eq.${state.broken}`)) throw new Error('socket closed at 10.0.0.7')
      // Reads of one question held back until `together` of them have come, so each of those requests sees it before any writes.
      if (state.together && method === 'GET' && path.startsWith('/data/questions?id=eq.')) {
        const read = structuredClone(state.rows.filter((r) => path.includes(`id=eq.${r.id}`)))
        await new Promise((release) => {
          state.held.push(release)
          if (state.held.length === state.together) { state.together = 0; for (const go of state.held) go() }
        })
        return read
      }
      if (path.startsWith('/data/questions?id=eq.') && method === 'GET') return structuredClone(state.rows.filter((r) => r.id === decodeURIComponent(path.split('id=eq.')[1].split('&')[0])))
      if (path.startsWith('/data/questions?id=eq.') && method === 'PATCH') {
        const [, id, status] = /id=eq\.([^&]+)(?:&status=eq\.([^&]+))?/.exec(path)
        const found = byId(decodeURIComponent(id))
        if (!found || (status && found.status !== decodeURIComponent(status))) return []
        const drafter = /&drafted_by=(eq\.[^&]+|is\.null)/.exec(path)?.[1]
        if (drafter && (drafter === 'is.null' ? found.drafted_by !== null : `eq.${encodeURIComponent(found.drafted_by ?? '')}` !== drafter)) return []
        Object.assign(found, body)
        return [structuredClone(found)]
      }
      if (path.startsWith('/data/questions?merged_into=eq.') && method === 'PATCH') {
        const from = decodeURIComponent(/merged_into=eq\.([^&]+)/.exec(path)[1])
        const moved = state.rows.filter((r) => r.merged_into === from)
        for (const r of moved) Object.assign(r, body)
        return structuredClone(moved)
      }
      if (path.startsWith('/data/questions?status=eq.cho-duyet')) return structuredClone(state.rows.filter((r) => r.status === 'cho-duyet'))
      if (path.startsWith('/data/questions?status=')) return structuredClone(state.rows.filter((r) => ['moi', 'dang-soan', 'lam-ro', 'cho-dan', 'cho-duyet'].includes(r.status)))
      if (path.startsWith('/data/questions?knowledge_id=')) {
        const query = new URLSearchParams(path.split('?')[1])
        const found = state.rows.filter((r) => `eq.${r.knowledge_id}` === query.get('knowledge_id')
          && (query.get('drafted_by') !== 'not.is.null' || r.drafted_by) && (query.get('draft') !== 'not.is.null' || r.draft))
        if (query.get('order') === 'answered_at.asc') found.sort((a, b) => a.answered_at.localeCompare(b.answered_at))
        return structuredClone(found.slice(0, Number(query.get('limit') ?? found.length)))
      }
      if (path.startsWith('/data/questions?merged_into=eq.')) {
        if (state.failing === 'merged') throw new HttpError(502, 'Nền tảng từ chối yêu cầu')
        const into = decodeURIComponent(/merged_into=eq\.([^&]+)/.exec(path)[1])
        return structuredClone(state.rows.filter((r) => r.merged_into === into))
      }
      if (path.startsWith('/data/questions?merged_into=in.')) {
        const ids = decodeURIComponent(/merged_into=in\.([^&]+)/.exec(path)[1]).slice(1, -1).split(',')
        return state.rows.filter((r) => ids.includes(r.merged_into)).map((r) => ({ merged_into: r.merged_into }))
      }
      if (path.startsWith('/data/question_messages') && method === 'POST') { state.messages.push(body); return [body] }
      if (path.startsWith('/data/question_messages')) {
        const ids = decodeURIComponent(/question_id=(?:eq\.([^&]+)|in\.\(([^)]*)\))/.exec(path)?.slice(1).find(Boolean) ?? '').split(',')
        return structuredClone(stored.filter((m) => ids.includes(m.question_id) && (!path.includes('sender=eq.so') || m.sender === 'so')))
      }
      if (path.startsWith('/data/service_rules?service_code=eq.')) {
        const body = ruleSets[decodeURIComponent(path.split('service_code=eq.')[1].split('&')[0])]
        return body ? [{ body }] : []
      }
      if (path.startsWith('/data/knowledge_items?id=eq.')) return state.items.filter((i) => i.id === path.split('id=eq.')[1].split('&')[0] && !(path.includes('replaced_by=is.null') && i.replaced_by))
      if (path.startsWith('/data/knowledge_items?select=id,approved_at&order=approved_at.desc')) return [...state.items].sort((a, b) => b.approved_at.localeCompare(a.approved_at)).slice(0, 1)
      if (path.startsWith('/data/knowledge_items')) return state.items
      if (path.startsWith('/data/laws')) {
        if (state.failing === 'laws') throw new HttpError(502, 'Nền tảng từ chối yêu cầu')
        return laws
      }
      if (path.startsWith('/data/drafts')) return []
      if (path.startsWith('/data/services?code=eq.')) return []
      if (path.startsWith('/data/services?code=in.')) {
        if (state.servicesFail) throw new Error('services unavailable')
        return SERVICES.filter((sv) => decodeURIComponent(path).includes(sv.code))
      }
      if (path.startsWith('/data/chunks?') && path.includes('embedding=not.is.null')) {
        if (state.failing === 'probe') throw new HttpError(502, 'Nền tảng từ chối yêu cầu')
        const id = decodeURIComponent(/source_id=like\.([^&]+)/.exec(path)[1]).slice(0, -1)
        return state.unsearchable.has(id) ? [] : [{ source_id: `${id}#p1` }]
      }
      if (path.startsWith('/data/chunks?')) {
        const wanted = decodeURIComponent(/source_id=like\.([^&]+)/.exec(path)[1]).slice(0, -1)
        return CHUNKS.filter((c) => c.source_id.startsWith(wanted))
      }
      if (path === '/data/rpc/match_chunks') {
        if (state.matchFails) throw new HttpError(502, 'Nền tảng từ chối yêu cầu')
        return structuredClone(matches)
      }
      if (path === '/data/rpc/approve_answer') {
        state.rpc.push(body.p)
        if (rpcFails) throw Object.assign(new HttpError(502, 'Nền tảng từ chối yêu cầu'), { detail: 'POST /data/rpc/approve_answer -> 400 {"code":"P0403"}' })
        const q = byId(body.p.question_id)
        if (!state.approved[q.id]) {
          state.approved[q.id] = 'KT-0001'
          Object.assign(q, { status: 'da-tra-loi', knowledge_id: 'KT-0001' })
        }
        return state.approved[q.id]
      }
      if (path === '/workflow/query/tasks') {
        const key = state.tasks[body.processInstanceId]
        return { data: key === body.taskDefinitionKey ? [{ id: `task-${key}` }] : [] }
      }
      if (path.startsWith('/workflow/runtime/tasks/')) {
        state.completed.push({ id: path.split('/').pop(), variables: body.variables })
        state.tasks['pi-1'] = null
        return null
      }
      throw new Error(`Unexpected gateway request: ${method} ${path}`)
    },
  })
  t.after(() => app.close())
  const call = (method, url, payload) => app.inject({ method, url, headers: { authorization: 'Bearer x' }, ...(payload === undefined ? {} : { payload }) })
  return { state, call, app }
}

const writes = (calls) => calls.filter((c) => c.method !== 'GET')

test('classify attach answers at once with the existing item', async (t) => {
  const item = { id: 'KT-0007', title: 'Thời hạn khai sinh', answer: 'Trong 60 ngày.', citations: [{ kind: 'law', id: 'luat-ho-tich-2014/dieu-16' }] }
  const { state, call } = await start(t, { items: [item] })
  const res = await call('POST', `/api/questions/${ID}/classify`, { action: 'attach', knowledgeId: 'KT-0007' })
  assert.equal(res.statusCode, 200)
  assert.equal(state.rows[0].status, 'da-tra-loi')
  assert.equal(state.rows[0].knowledge_id, 'KT-0007')
  assert.equal(state.rows[0].draft.text, 'Trong 60 ngày.')
  assert.deepEqual(state.completed, [{ id: 'task-phan-loai', variables: [{ name: 'action', value: 'attach' }] }])
})

// A revised item has a new KT id that no question was answered with, so its citations are built as buildDraft builds them.
test('attaching an item no question was answered with gives citations with a link and a readable label', async (t) => {
  const item = { id: 'KT-0009', title: 'Thời hạn khai sinh', answer: 'Trong 60 ngày.', citations: [{ kind: 'law', id: 'luat-ho-tich-2014/dieu-16' }, { kind: 'service', id: '1.001193' }] }
  const { state, call } = await start(t, { items: [item] })
  assert.equal((await call('POST', `/api/questions/${ID}/classify`, { action: 'attach', knowledgeId: 'KT-0009' })).statusCode, 200)
  const law = { source_kind: 'article', source_id: 'luat-ho-tich-2014/dieu-16' }
  const service = { source_kind: 'service', source_id: '1.001193', text: '' }
  assert.deepEqual(state.rows[0].draft.citations, [
    { id: 'article:luat-ho-tich-2014/dieu-16', ...citation(law, { laws: new Map(LAWS.map((l) => [l.slug, l])) }) },
    { id: 'service:1.001193', ...citation(service, { laws: new Map() }) },
  ])
  assert.ok(state.rows[0].draft.citations.every((c) => c.uri.includes('/id/')))
  assert.notEqual(state.rows[0].draft.citations[0].label, 'luat-ho-tich-2014/dieu-16')
})

test('classify merge points at the open question and draft takes the question for the drafter', async (t) => {
  const { state, call } = await start(t, { rows: [row(), row({ id: OTHER, code: 'HD-AAAA-BBBB', process_instance_id: 'pi-2' })] })
  assert.equal((await call('POST', `/api/questions/${ID}/classify`, { action: 'merge', into: OTHER })).statusCode, 200)
  assert.equal(state.rows[0].status, 'da-gop')
  assert.equal(state.rows[0].merged_into, OTHER)
  const second = await start(t)
  assert.equal((await second.call('POST', `/api/questions/${ID}/classify`, { action: 'draft' })).statusCode, 200)
  assert.equal(second.state.rows[0].status, 'dang-soan')
  assert.equal(second.state.rows[0].drafted_by, 'chuyenvien.an')
})

const THIRD = '33333333-3333-4333-8333-333333333333'

test('merging a question that others were merged into points them at the new main question', async (t) => {
  const rows = [row(), row({ id: OTHER, code: 'HD-AAAA-BBBB', process_instance_id: 'pi-2' }), row({ id: THIRD, code: 'HD-CCCC-DDDD', status: 'da-gop', merged_into: ID, process_instance_id: 'pi-3' })]
  const { state, call } = await start(t, { rows })
  assert.equal((await call('POST', `/api/questions/${ID}/classify`, { action: 'merge', into: OTHER })).statusCode, 200)
  assert.equal(state.rows[0].merged_into, OTHER)
  assert.equal(state.rows[2].merged_into, OTHER, 'no chain is left behind')
  assert.equal(state.rows[2].status, 'da-gop')
})

test('a question cannot be merged into a question that is itself merged', async (t) => {
  const rows = [row(), row({ id: OTHER, code: 'HD-AAAA-BBBB', status: 'da-gop', merged_into: THIRD, process_instance_id: 'pi-2' })]
  const { state, call } = await start(t, { rows })
  const res = await call('POST', `/api/questions/${ID}/classify`, { action: 'merge', into: OTHER })
  assert.equal(res.statusCode, 409)
  assert.equal(state.rows[0].status, 'moi')
  assert.deepEqual(writes(state.calls), [])
})

test('attach refuses an item that cites a law no longer in force', async (t) => {
  const item = { id: 'KT-0008', title: 'Cũ', answer: 'Trong 30 ngày.', citations: [{ kind: 'law', id: 'luat-cu/dieu-1' }] }
  const { state, call } = await start(t, { items: [item] })
  const res = await call('POST', `/api/questions/${ID}/classify`, { action: 'attach', knowledgeId: 'KT-0008' })
  assert.equal(res.statusCode, 400)
  assert.match(res.json().message, /hết hiệu lực/)
  assert.deepEqual(writes(state.calls), [])
})

test('classify refuses an item that does not exist and writes nothing', async (t) => {
  const { state, call } = await start(t)
  const res = await call('POST', `/api/questions/${ID}/classify`, { action: 'attach', knowledgeId: 'KT-9999' })
  assert.equal(res.statusCode, 400)
  assert.deepEqual(writes(state.calls), [])
})

test('a task that cannot be completed puts the question back', async (t) => {
  const { state, call } = await start(t, { tasks: {} })
  const res = await call('POST', `/api/questions/${ID}/classify`, { action: 'draft' })
  assert.equal(res.statusCode, 409)
  assert.equal(state.rows[0].status, 'moi')
  assert.equal(state.rows[0].drafted_by, null)
})

test('submit with a failed check is 422', async (t) => {
  const { state, call } = await start(t, { rows: [row({ status: 'dang-soan', draft: DRAFT, checks: { ...GOOD, numbers: false }, drafted_by: 'chuyenvien.an' })], tasks: { 'pi-1': 'soan' } })
  const res = await call('POST', `/api/questions/${ID}/submit`, {})
  assert.equal(res.statusCode, 422)
  assert.equal(res.json().message, 'Câu trả lời chưa qua máy kiểm')
  assert.equal(state.rows[0].status, 'dang-soan')
  assert.deepEqual(state.completed, [])
})

test('submit with passing checks completes the soan task and waits for approval', async (t) => {
  const { state, call } = await start(t, { rows: [row({ status: 'dang-soan', draft: DRAFT, checks: GOOD, drafted_by: 'chuyenvien.an' })], tasks: { 'pi-1': 'soan' } })
  assert.equal((await call('POST', `/api/questions/${ID}/submit`, {})).statusCode, 200)
  assert.equal(state.rows[0].status, 'cho-duyet')
  assert.equal(state.completed[0].id, 'task-soan')
})

test('saving a draft runs the checks and records the drafter', async (t) => {
  const { state, call } = await start(t, { rows: [row({ status: 'dang-soan', drafted_by: 'chuyenvien.binh' })] })
  const res = await call('PUT', `/api/questions/${ID}/draft`, DRAFT)
  assert.equal(res.statusCode, 200)
  assert.deepEqual(res.json().checks, GOOD)
  assert.equal(state.rows[0].drafted_by, 'chuyenvien.an')
  assert.deepEqual(state.rows[0].checks, GOOD)
  const bad = await call('PUT', `/api/questions/${ID}/draft`, { ...DRAFT, text: 'Đăng ký khai sinh trong 90 ngày.' })
  assert.equal(bad.json().checks.numbers, false)
  const noSource = await call('PUT', `/api/questions/${ID}/draft`, { ...DRAFT, citations: [{ id: 'article:luat-la/dieu-1', uri: 'u', label: 'l' }] })
  assert.equal(noSource.statusCode, 400)
  const forged = await call('PUT', `/api/questions/${ID}/draft`, { ...DRAFT, citations: [{ id: DRAFT.citations[0].id, uri: 'http://evil', label: 'bậy' }] })
  assert.match(forged.json().draft.citations[0].label, /Điều 16/)
  assert.ok(!forged.json().draft.citations[0].uri.includes('evil'))
})

// A knowledge item keeps law and procedure sources only, so a draft whose sources are all other items would be approved with none.
test('a draft that cites only other knowledge items does not pass, and approving one with no kept source is refused', async (t) => {
  const onlyItem = { ...DRAFT, citations: [{ id: 'hoi-dap:KT-0001', uri: 'u', label: 'l' }] }
  const { call } = await start(t, { rows: [row({ status: 'dang-soan' })] })
  const saved = await call('PUT', `/api/questions/${ID}/draft`, onlyItem)
  assert.equal(saved.statusCode, 200)
  assert.equal(saved.json().checks.citations, false)
  assert.equal(saved.json().checks.numbers, true, 'the figure is in the cited item, only the basis is missing')
  const both = await call('PUT', `/api/questions/${ID}/draft`, { ...onlyItem, citations: [...onlyItem.citations, DRAFT.citations[0]] })
  assert.deepEqual(both.json().checks, GOOD, 'an item may be cited next to the law it rests on')

  const leader = await start(t, { user: LD, rows: [row({ status: 'cho-duyet', draft: onlyItem, checks: GOOD, drafted_by: 'chuyenvien.an' })], tasks: { 'pi-1': 'duyet' } })
  const res = await leader.call('POST', `/api/questions/${ID}/approve`, {})
  assert.equal(res.statusCode, 422)
  assert.match(res.json().message, /điều luật hoặc thủ tục/)
  assert.deepEqual(leader.state.rpc, [], 'nothing reaches approve_answer')
})

test('approve by the drafter is 409 before any DB call', async (t) => {
  const { state, call } = await start(t, { user: staff('chuyenvien.an', 'lanh-dao-so'), rows: [row({ status: 'cho-duyet', draft: DRAFT, checks: GOOD, drafted_by: 'chuyenvien.an' })], tasks: { 'pi-1': 'duyet' } })
  const res = await call('POST', `/api/questions/${ID}/approve`, {})
  assert.equal(res.statusCode, 409)
  assert.equal(res.json().message, 'Người duyệt phải khác người soạn')
  assert.deepEqual(state.rpc, [])
  assert.deepEqual(writes(state.calls), [])
  assert.ok(!state.calls.some((c) => c.path.startsWith('/workflow')))
})

test('approve twice returns the same id and completes the Flowable task once', async (t) => {
  const { state, call } = await start(t, { user: LD, rows: [row({ status: 'cho-duyet', draft: DRAFT, checks: GOOD, drafted_by: 'chuyenvien.an' })], tasks: { 'pi-1': 'duyet' } })
  const first = await call('POST', `/api/questions/${ID}/approve`, {})
  const second = await call('POST', `/api/questions/${ID}/approve`, {})
  assert.equal(first.statusCode, 200)
  assert.deepEqual(first.json(), { knowledgeId: 'KT-0001' })
  assert.deepEqual(second.json(), { knowledgeId: 'KT-0001' })
  assert.deepEqual(state.completed, [{ id: 'task-duyet', variables: [{ name: 'decision', value: 'approve' }] }])
  assert.equal(state.rpc[0].approved_by, 'lanhdao.so')
  assert.match(state.rpc[0].content_hash, /^[0-9a-f]{64}$/)
  assert.deepEqual(state.rpc[0].citations, [{ kind: 'law', id: 'luat-ho-tich-2014/dieu-16' }])
})

test('the database refusing the same person is also 409', async (t) => {
  const { state, call } = await start(t, { user: LD, rows: [row({ status: 'cho-duyet', draft: DRAFT, checks: GOOD, drafted_by: 'chuyenvien.an' })], tasks: { 'pi-1': 'duyet' }, rpcFails: true })
  const res = await call('POST', `/api/questions/${ID}/approve`, {})
  assert.equal(res.statusCode, 409)
  assert.equal(res.json().message, 'Người duyệt phải khác người soạn')
  assert.deepEqual(state.completed, [])
})

test('content_hash is reproducible from the stored item', async (t) => {
  const { state, call } = await start(t, { user: LD, rows: [row({ status: 'cho-duyet', draft: { ...DRAFT, serviceCode: '1.001193' }, checks: GOOD, drafted_by: 'chuyenvien.an' })], tasks: { 'pi-1': 'duyet' } })
  await call('POST', `/api/questions/${ID}/approve`, {})
  const { title, answer, citations, service_code, content_hash } = state.rpc[0]
  assert.equal(content_hash, contentHash({ service_code, citations, answer, title }))
  assert.deepEqual(Object.keys(state.rpc[0]).sort(), ['answer', 'approved_by', 'citations', 'content_hash', 'question_id', 'service_code', 'title'])
})

test('return needs a reason', async (t) => {
  const { state, call } = await start(t, { user: LD, rows: [row({ status: 'cho-duyet', draft: DRAFT, checks: GOOD, drafted_by: 'chuyenvien.an' })], tasks: { 'pi-1': 'duyet' } })
  for (const reason of [undefined, '', 'ngắn', 'x'.repeat(501)]) {
    assert.equal((await call('POST', `/api/questions/${ID}/return`, { reason })).statusCode, 400, String(reason).slice(0, 8))
  }
  assert.deepEqual(state.completed, [])
  const ok = await call('POST', `/api/questions/${ID}/return`, { reason: 'Thiếu căn cứ về lệ phí' })
  assert.equal(ok.statusCode, 200)
  assert.equal(state.rows[0].status, 'dang-soan')
  assert.equal(state.rows[0].return_reason, 'Thiếu căn cứ về lệ phí')
  assert.deepEqual(state.completed, [{ id: 'task-duyet', variables: [{ name: 'decision', value: 'return' }] }])
})

test('chuyen-vien-so cannot approve (403)', async (t) => {
  const { state, call } = await start(t, { user: CV, rows: [row({ status: 'cho-duyet', draft: DRAFT, checks: GOOD, drafted_by: 'someone.else' })] })
  for (const [path, payload] of [['approve', {}], ['return', { reason: 'Thiếu căn cứ về lệ phí' }]]) {
    const res = await call('POST', `/api/questions/${ID}/${path}`, payload)
    assert.equal(res.statusCode, 403)
    assert.equal(res.json().message, NO_ROLE)
  }
  assert.equal((await call('GET', '/api/approvals')).statusCode, 403)
  assert.deepEqual(state.calls, [])
})

test('lanh-dao-so cannot classify (403)', async (t) => {
  const { state, call } = await start(t, { user: LD })
  for (const [method, path, payload] of [['POST', 'classify', { action: 'draft' }], ['POST', 'draft-ai'], ['PUT', 'draft', DRAFT], ['POST', 'ask-citizen', { text: 'Bạn cần giấy gì?' }], ['POST', 'submit', {}]]) {
    const res = await call(method, `/api/questions/${ID}/${path}`, payload ?? {})
    assert.equal(res.statusCode, 403, path)
  }
  assert.deepEqual(state.calls, [])
})

// The one write is the AI text, kept so the leader sees what the officer changed; the draft and its checks stay the officer's to save.
test('draft-ai stores only the AI text on the question', async (t) => {
  const chunk = { source_kind: 'article', source_id: 'luat-ho-tich-2014/dieu-16', text: CHUNKS[0].text }
  const chat = async () => ({ tool_calls: [{ function: { name: 'answer', arguments: JSON.stringify({ text: 'Đăng ký khai sinh trong 60 ngày.', citations: ['article:luat-ho-tich-2014/dieu-16'] }) } }] })
  const { state, call } = await start(t, { rows: [row({ status: 'dang-soan', drafted_by: 'chuyenvien.an' })], chat, retrieve: async () => [chunk] })
  const res = await call('POST', `/api/questions/${ID}/draft-ai`, {})
  assert.equal(res.statusCode, 200)
  const body = res.json()
  assert.equal(body.text, 'Đăng ký khai sinh trong 60 ngày.')
  assert.deepEqual(body.citations.map((c) => c.id), ['article:luat-ho-tich-2014/dieu-16'])
  assert.deepEqual(body.checks, GOOD)
  assert.deepEqual(Object.keys(body).sort(), ['checks', 'citations', 'text'], 'the response is the draft, nothing more')
  assert.deepEqual(writes(state.calls).map((c) => [c.method, c.path, c.body]), [['PATCH', `/data/questions?id=eq.${ID}&status=eq.dang-soan&process_instance_id=eq.pi-1&drafted_by=eq.chuyenvien.an`, { ai_draft: 'Đăng ký khai sinh trong 60 ngày.' }]])
  assert.equal(state.rows[0].ai_draft, 'Đăng ký khai sinh trong 60 ngày.')
  assert.equal(state.rows[0].draft, null)
})

// Opening a question another officer drafts must never start the model, nor replace the AI text that officer works from.
test('draft-ai refuses a question another officer drafts, before asking the model', async (t) => {
  let asked = 0
  const chat = async () => { asked += 1; return { tool_calls: [] } }
  const { state, call } = await start(t, { rows: [row({ status: 'dang-soan', drafted_by: 'chuyenvien.binh', ai_draft: 'Bản AI của người soạn.' })], chat, retrieve: async () => [] })
  const res = await call('POST', `/api/questions/${ID}/draft-ai`, {})
  assert.equal(res.statusCode, 409)
  assert.equal(res.json().message, 'Câu hỏi này do cán bộ khác đang soạn, nên không soạn nháp AI thay được.')
  assert.equal(asked, 0)
  assert.deepEqual(writes(state.calls), [])
  assert.equal(state.rows[0].ai_draft, 'Bản AI của người soạn.')
})

test('draft-ai keeps the AI text of an officer who took the question meanwhile', async (t) => {
  const rows = [row({ status: 'dang-soan', drafted_by: null })]
  const chat = async () => {
    Object.assign(rows[0], { drafted_by: 'chuyenvien.binh', ai_draft: 'Bản AI của người soạn.' })
    return { tool_calls: [{ function: { name: 'answer', arguments: JSON.stringify({ text: 'Đăng ký khai sinh trong 60 ngày.', citations: ['article:luat-ho-tich-2014/dieu-16'] }) } }] }
  }
  const chunk = { source_kind: 'article', source_id: 'luat-ho-tich-2014/dieu-16', text: CHUNKS[0].text }
  const { state, call } = await start(t, { rows, chat, retrieve: async () => [chunk] })
  const res = await call('POST', `/api/questions/${ID}/draft-ai`, {})
  assert.equal(res.statusCode, 409)
  assert.equal(res.json().message, 'Câu hỏi này do cán bộ khác đang soạn, nên không soạn nháp AI thay được.')
  assert.deepEqual(writes(state.calls).map((c) => c.path), [`/data/questions?id=eq.${ID}&status=eq.dang-soan&process_instance_id=eq.pi-1&drafted_by=is.null`])
  assert.equal(state.rows[0].ai_draft, 'Bản AI của người soạn.')
})

test('ask-citizen sends a message from the department and waits for the citizen', async (t) => {
  const { state, call } = await start(t, { rows: [row({ status: 'lam-ro', wait_no: 0, wait_expired: false })], tasks: { 'pi-1': 'lam-ro' } })
  assert.equal((await call('POST', `/api/questions/${ID}/ask-citizen`, { text: '  Bạn đã có giấy chứng sinh chưa?  ' })).statusCode, 200)
  assert.equal(state.rows[0].status, 'cho-dan')
  assert.equal(state.messages[0].sender, 'so')
  assert.equal(state.messages[0].body, 'Bạn đã có giấy chứng sinh chưa?')
  // A second message during the wait is added without starting the wait again.
  assert.equal((await call('POST', `/api/questions/${ID}/ask-citizen`, { text: 'Lần hai' })).statusCode, 200)
  assert.equal(state.messages.length, 2)
  assert.equal(state.rows[0].wait_no, 1)
  assert.equal(state.completed.length, 1)
  assert.equal(state.completed[0].id, 'task-lam-ro')
})

test('ask-citizen is refused while drafting: the officer clarifies first', async (t) => {
  const { state, call } = await start(t, { rows: [row({ status: 'dang-soan' })], tasks: { 'pi-1': 'soan' } })
  assert.equal((await call('POST', `/api/questions/${ID}/ask-citizen`, { text: 'Bạn đã có giấy chứng sinh chưa?' })).statusCode, 409)
  assert.equal(state.rows[0].status, 'dang-soan')
  assert.deepEqual(state.messages, [])
  assert.deepEqual(state.completed, [])
})

test('the queue lists open questions with source and overdue flag, for both staff roles', async (t) => {
  const rows = [row({ context: { reason: 'Không có căn cứ' }, due_at: '2026-11-12T00:00:00.000Z' }), row({ id: OTHER, code: 'HD-AAAA-BBBB' })]
  for (const user of [CV, LD]) {
    const { call } = await start(t, { user, rows })
    const res = await call('GET', '/api/questions?status=moi')
    assert.equal(res.statusCode, 200)
    const list = res.json()
    assert.equal(list[0].source, 'tro-ly')
    assert.equal(list[0].overdue, true)
    assert.equal(list[1].source, 'nguoi-dan')
    assert.equal(list[1].overdue, false)
    assert.equal(list[0].similarCount, 1)
  }
  const { call } = await start(t, { rows })
  assert.equal((await call('GET', '/api/questions?status=bad')).statusCode, 400)
})

test('the queue names the drafter and when the question came, so a card can show them', async (t) => {
  const rows = [row({ status: 'dang-soan', drafted_by: 'chuyenvien.an' }), row({ id: OTHER, code: 'HD-AAAA-BBBB' })]
  const { call } = await start(t, { rows })
  const list = (await call('GET', '/api/questions')).json()
  assert.equal(list[0].draftedBy, 'chuyenvien.an')
  assert.equal(list[0].createdAt, '2026-11-13T02:00:00.000Z')
  assert.equal(list[1].draftedBy, null)
})

test('the detail holds messages and suggestions', async (t) => {
  const { call } = await start(t, { rows: [row(), row({ id: OTHER, code: 'HD-AAAA-BBBB' })] })
  const res = await call('GET', `/api/questions/${ID}`)
  assert.equal(res.statusCode, 200)
  const body = res.json()
  assert.equal(body.id, ID)
  assert.deepEqual(body.messages, [])
  assert.deepEqual(body.suggestions.similar, [{ id: OTHER, code: 'HD-AAAA-BBBB', question: row().question }])
  assert.deepEqual(body.suggestions.knowledge, [])
  assert.equal((await call('GET', '/api/questions/not-an-id')).statusCode, 404)
})

test('the detail holds the AI draft the officer started from, or null', async (t) => {
  const drafted = await start(t, { rows: [row({ status: 'dang-soan', ai_draft: 'Lệ phí 8.000 đồng, trả trong 3 ngày.' })] })
  assert.equal((await drafted.call('GET', `/api/questions/${ID}`)).json().aiDraft, 'Lệ phí 8.000 đồng, trả trong 3 ngày.')
  const blank = await start(t)
  assert.equal((await blank.call('GET', `/api/questions/${ID}`)).json().aiDraft, null)
})

test('the detail shows the citizen\'s earlier words with paper names', async (t) => {
  const history = { turns: ['Con tôi sinh năm 2025'], papers: ['giay-to-khac', 'to-khai-1.004873', 'khong-co-ma-nay'], summarized: true }
  const { call } = await start(t, { rows: [row({ context: { history } })] })
  const body = (await call('GET', `/api/questions/${ID}`)).json()
  // The test gateway cannot read the published procedures: the form drops out of the names, the rest still resolve.
  assert.deepEqual(body.askedBefore, { turns: ['Con tôi sinh năm 2025'], papers: ['Giấy tờ khác'], summarized: true })
})

test('the detail keeps the summary line when the citizen sent no earlier turn or paper', async (t) => {
  const history = { turns: [], papers: [], summarized: true }
  const { call } = await start(t, { rows: [row({ context: { history } })] })
  assert.deepEqual((await call('GET', `/api/questions/${ID}`)).json().askedBefore, { turns: [], papers: [], summarized: true })
})

test('the detail has no earlier words for a question without history', async (t) => {
  const { call } = await start(t)
  assert.equal((await call('GET', `/api/questions/${ID}`)).json().askedBefore, null)
})

const PRECHECK_RULES = { facts: [{ id: 'tinh-trang-truoc', question: 'Tình trạng trước đây?', options: [{ value: 'co', label: 'Có' }] }], rules: [] }
const PRECHECK = { others: { 'tinh-trang-truoc': 'ly hôn ở Hàn Quốc' }, papers: ['Bản án nước ngoài'] }

const SERVICES = [{ code: '1.004873', name: 'Đăng ký khai sinh' }]

test('the queue names the procedure of each question, by its published name, so the dashboard can show it', async (t) => {
  const rows = [row({ context: { serviceCode: '1.004873' } }), row({ id: OTHER, code: 'HD-AAAA-BBBB', context: { serviceCode: '9.999' } }), row({ id: THIRD, code: 'HD-CCCC-DDDD' })]
  const { call } = await start(t, { rows })
  const list = (await call('GET', '/api/questions')).json()
  assert.deepEqual(list.map((q) => q.service), [{ code: '1.004873', name: 'Đăng ký khai sinh' }, { code: '9.999', name: null }, null])
})

test('the queue still opens when the procedure names cannot be read', async (t) => {
  const { call, state } = await start(t, { rows: [row({ context: { serviceCode: '1.004873' } })] })
  state.servicesFail = true
  const res = await call('GET', '/api/questions')
  assert.equal(res.statusCode, 200)
  assert.deepEqual(res.json()[0].service, { code: '1.004873', name: null })
})

test('staffRow names the pre-check as the source', async (t) => {
  const { call } = await start(t, { rows: [row({ context: { precheck: PRECHECK } }), row({ id: OTHER, code: 'HD-AAAA-BBBB', context: { reason: 'x' } })] })
  const list = (await call('GET', '/api/questions')).json()
  assert.deepEqual(list.map((q) => q.source), ['tien-kiem', 'tro-ly'])
})

test('the staff detail lists the other case and the unknown paper, and never the file code or the address', async (t) => {
  const { call } = await start(t, { rows: [row({ notify_email: 'dan@example.test', context: { serviceCode: 'S1', precheck: PRECHECK } })], ruleSets: { S1: PRECHECK_RULES } })
  const res = await call('GET', `/api/questions/${ID}`)
  assert.deepEqual(res.json().precheck, { others: [{ id: 'tinh-trang-truoc', question: 'Tình trạng trước đây?', text: 'ly hôn ở Hàn Quốc' }], papers: ['Bản án nước ngoài'] })
  assert.doesNotMatch(res.body, /PCB-|example\.test/)
})

test('a question without a pre-check has none in the detail', async (t) => {
  const { call } = await start(t)
  assert.equal((await call('GET', `/api/questions/${ID}`)).json().precheck, null)
})

test('the detail says when no rule could be suggested', async (t) => {
  const none = await start(t, { rows: [row({ rule_suggested: false })] })
  assert.equal((await none.call('GET', `/api/questions/${ID}`)).json().ruleSuggested, false)
  const made = await start(t, { rows: [row({ rule_suggested: true })] })
  assert.equal((await made.call('GET', `/api/questions/${ID}`)).json().ruleSuggested, true)
  const untried = await start(t)
  assert.equal((await untried.call('GET', `/api/questions/${ID}`)).json().ruleSuggested, null)
})

test('approvals list the questions waiting for the leader, with no drafts yet', async (t) => {
  const { call } = await start(t, { user: LD, rows: [row({ status: 'cho-duyet', draft: DRAFT, checks: GOOD, drafted_by: 'chuyenvien.an' })] })
  const res = await call('GET', '/api/approvals')
  assert.equal(res.statusCode, 200)
  assert.equal(res.json().answers[0].draftedBy, 'chuyenvien.an')
  assert.equal(res.json().answers[0].aiDraft, null, 'an answer written by hand has no AI draft')
  assert.deepEqual(res.json().drafts, [])
})

test('approvals carry the exchange with the citizen and the facts it recorded, never the address', async (t) => {
  const ruleSet = { facts: [{ id: 'tinh-trang', question: 'Trước đây bạn đã từng kết hôn chưa?', options: [{ value: 'chua', label: 'Chưa từng' }, { value: 'ly-hon', label: 'Đã ly hôn' }] }] }
  const stored = [
    { question_id: ID, sender: 'so', body: 'Trước đây bạn đã từng kết hôn chưa?', at: '2026-11-12T15:05:00Z', options: [{ value: 'chua', label: 'Chưa từng' }, { value: 'ly-hon', label: 'Đã ly hôn' }] },
    { question_id: ID, sender: 'dan', body: 'Đã ly hôn', at: '2026-11-12T15:10:00Z', options: null },
    { question_id: OTHER, sender: 'so', body: 'Câu của người khác', at: '2026-11-12T16:00:00Z', options: null },
  ]
  const { call, state } = await start(t, {
    user: LD, stored, ruleSets: { '1.000001': ruleSet },
    rows: [
      row({ status: 'cho-duyet', draft: DRAFT, checks: GOOD, drafted_by: 'chuyenvien.an', notify_email: 'dan@example.vn', context: { serviceCode: '1.000001', facts: { 'tinh-trang': 'ly-hon' } } }),
      row({ id: OTHER, code: 'HD-AAAA-BBBB', status: 'cho-duyet', draft: DRAFT, checks: GOOD, drafted_by: 'chuyenvien.an' }),
    ],
  })
  const res = await call('GET', '/api/approvals')
  assert.equal(res.statusCode, 200)
  const [first, second] = res.json().answers
  assert.deepEqual(first.messages, [
    { from: 'so', text: 'Trước đây bạn đã từng kết hôn chưa?', at: '2026-11-12T15:05:00Z', options: [{ value: 'chua', label: 'Chưa từng' }, { value: 'ly-hon', label: 'Đã ly hôn' }] },
    { from: 'dan', text: 'Đã ly hôn', at: '2026-11-12T15:10:00Z' },
  ])
  assert.deepEqual(first.facts, [{ id: 'tinh-trang', question: 'Trước đây bạn đã từng kết hôn chưa?', label: 'Đã ly hôn' }])
  assert.deepEqual(second.messages, [{ from: 'so', text: 'Câu của người khác', at: '2026-11-12T16:00:00Z' }])
  assert.deepEqual(second.facts, [])
  assert.equal(first.notifies, true)
  assert.doesNotMatch(res.body, /dan@example\.vn/)
  assert.equal(state.calls.filter((c) => c.path.startsWith('/data/question_messages')).length, 1, 'one read for every answer waiting')
})

test('approvals with nothing waiting do not read any exchange', async (t) => {
  const { call, state } = await start(t, { user: LD, rows: [] })
  const res = await call('GET', '/api/approvals')
  assert.deepEqual(res.json().answers, [])
  assert.equal(state.calls.some((c) => c.path.startsWith('/data/question_messages')), false)
})

test('approvals carry the AI draft next to the answer submitted', async (t) => {
  const { call } = await start(t, { user: LD, rows: [row({ status: 'cho-duyet', draft: DRAFT, checks: GOOD, drafted_by: 'chuyenvien.an', ai_draft: 'Khai sinh trong 60 ngày.' })] })
  const res = await call('GET', '/api/approvals')
  assert.equal(res.json().answers[0].aiDraft, 'Khai sinh trong 60 ngày.')
  assert.equal(res.json().answers[0].draft.text, DRAFT.text)
})

test('the first approval of an answer calls onAnswered once, a second approval does not', async (t) => {
  const asked = []
  const { call } = await start(t, { user: LD, rows: [row({ status: 'cho-duyet', draft: DRAFT, checks: GOOD, drafted_by: 'chuyenvien.an', context: { serviceCode: '1.004873' } })], tasks: { 'pi-1': 'duyet' }, recheck: async (...args) => { asked.push(args) } })
  assert.equal((await call('POST', `/api/questions/${ID}/approve`, {})).statusCode, 200)
  assert.equal((await call('POST', `/api/questions/${ID}/approve`, {})).statusCode, 200)
  await new Promise((resolve) => setImmediate(resolve))
  assert.deepEqual(asked, [['1.004873', 'HD-4F9K-2M0A']])
})

const waiting = (id, extra = {}) => row({ id, code: `HD-${id.slice(0, 4)}-${id.slice(0, 4)}`, ...extra })
const MERGED = '44444444-4444-4444-8444-444444444444'
const item = (id, title, approvedAt) => ({ id, title, answer: 'Trong 60 ngày.', approved_at: approvedAt, citations: [{ kind: 'law', id: 'luat-ho-tich-2014/dieu-16' }] })
const match = (id, score) => ({ source_kind: 'hoi-dap', source_id: `${id}#p1`, text: 'Đăng ký khai sinh trong 60 ngày.', score })
const ITEMS = [item('KT-0001', 'Thời hạn khai sinh', '2026-11-10T02:00:00+00:00'), item('KT-0002', 'Lệ phí khai sinh', '2026-11-11T02:00:00+00:00')]
const MATCHES = [match('KT-0001', 0.91), match('KT-0002', 0.72)]
const matchCalls = (state) => state.calls.filter((c) => c.path === '/data/rpc/match_chunks').length
const clustersOf = async (call) => {
  const res = await call('GET', '/api/questions/clusters')
  assert.equal(res.statusCode, 200, res.body)
  return res.json()
}

test('clusters group two close questions and count the merged one', async (t) => {
  const embedded = []
  const embed = async (texts) => { embedded.push(...texts); return texts.map((text) => (text.includes('khai tử') ? [0, 1] : [1, 0])) }
  const rows = [
    waiting(OTHER, { created_at: '2026-11-13T03:00:00.000Z', due_at: '2026-11-14T02:00:00.000Z', context: { precheck: { others: { 'ket-hon': 'Đã ly hôn ở nước ngoài' }, papers: [] } }, question: 'Khai sinh: Đã ly hôn ở nước ngoài' }),
    row(),
    waiting(THIRD, { question: 'Thủ tục khai tử thế nào?' }),
    waiting(MERGED, { status: 'da-gop', merged_into: OTHER }),
  ]
  const { call } = await start(t, { rows, embed })
  const body = await clustersOf(call)
  assert.equal(body.grouped, true)
  assert.equal(body.capped, false)
  assert.deepEqual(body.clusters[0], {
    id: ID, representative: { id: ID, code: 'HD-4F9K-2M0A', question: row().question }, serviceCode: null, people: 3,
    dueAt: '2026-11-14T02:00:00.000Z', rows: [ID, OTHER], knowledge: null,
  })
  assert.deepEqual(body.clusters.map((c) => [c.id, c.people]), [[ID, 3], [THIRD, 1]])
  assert.ok(embedded.includes('Đã ly hôn ở nước ngoài'), 'a pre-check question is compared by the lines the citizen wrote')
})

test('a question waiting for the citizen sets no cluster deadline', async (t) => {
  const early = '2026-11-12T02:00:00.000Z'
  const withOne = await start(t, { rows: [row({ status: 'cho-dan', due_at: early }), waiting(OTHER, { context: { serviceCode: '1.001193' } }), waiting(THIRD, { context: { serviceCode: '1.001193' }, status: 'cho-dan', due_at: early })] })
  assert.deepEqual((await clustersOf(withOne.call)).clusters.map((c) => [c.id, c.serviceCode, c.dueAt]), [[ID, null, null], [OTHER, '1.001193', '2026-11-15T02:00:00.000Z']])
})

test('clusters of an empty queue are empty and ask for nothing else', async (t) => {
  const { state, call } = await start(t, { rows: [], items: ITEMS })
  assert.deepEqual(await clustersOf(call), { clusters: [], grouped: true, capped: false })
  assert.equal(state.calls.length, 1)
})

test('clusters answer 200 when embeddings are down', async (t) => {
  const embed = async () => { throw new Error('embed: HTTP 500') }
  const rows = [row(), waiting(OTHER), waiting(MERGED, { status: 'da-gop', merged_into: OTHER })]
  const { state, call } = await start(t, { rows, embed, items: ITEMS, matches: MATCHES })
  const body = await clustersOf(call)
  assert.equal(body.grouped, false)
  assert.equal(body.capped, false)
  assert.deepEqual(body.clusters.map((c) => [c.rows, c.people, c.knowledge]), [[[ID], 1, null], [[OTHER], 2, null]])
  assert.equal(matchCalls(state), 0)
})

test('a cluster names the knowledge entry closest to it', async (t) => {
  const { call } = await start(t, { rows: [row(), waiting(OTHER)], items: ITEMS, matches: MATCHES })
  assert.deepEqual((await clustersOf(call)).clusters.map((c) => c.knowledge), [{ id: 'KT-0001', title: 'Thời hạn khai sinh' }])
})

test('a suggestion is remembered until a newer knowledge entry is approved', async (t) => {
  const { state, call } = await start(t, { items: ITEMS, matches: MATCHES })
  await clustersOf(call)
  assert.deepEqual((await clustersOf(call)).clusters[0].knowledge, { id: 'KT-0001', title: 'Thời hạn khai sinh' })
  assert.equal(matchCalls(state), 1)
  state.items.push(item('KT-0003', 'Mới', '2026-11-13T04:00:00+00:00'))
  await clustersOf(call)
  assert.equal(matchCalls(state), 2)
})

// A law can stop applying at midnight in Vietnam with nothing else changed: what was found the day before is not kept.
test('a suggestion is found again on a new day, so an entry whose law lapsed is not offered', async (t) => {
  const lapsing = { slug: 'luat-het-hom-nay', number: '2/2000/QH10', title: 'Luật hết hôm nay', effective_from: '2000-01-01', effective_to: '2026-11-13' }
  const items = [{ ...ITEMS[0], citations: [{ kind: 'law', id: 'luat-het-hom-nay/dieu-1' }] }, ITEMS[1]]
  const { state, call } = await start(t, { items, matches: MATCHES, laws: [...LAWS, lapsing] })
  assert.equal((await clustersOf(call)).clusters[0].knowledge.id, 'KT-0001')
  state.now = new Date('2026-11-13T17:01:00Z') // 00:01 on 14 November in Vietnam
  assert.equal((await clustersOf(call)).clusters[0].knowledge.id, 'KT-0002')
})

// Chunks of a new entry are embedded after its approval; what is found in between may miss it, so it is not kept for long.
test('a suggestion found while the newest entry is being indexed is remembered for a minute', async (t) => {
  const { state, call } = await start(t, { items: ITEMS, matches: MATCHES })
  const after = async (seconds) => {
    state.now = new Date(NOW.getTime() + seconds * 1000)
    state.calls.length = 0
    assert.equal((await clustersOf(call)).clusters[0].knowledge.id, 'KT-0001')
    return state.calls.filter((c) => /^\/data\/(rpc\/match_chunks|chunks|laws)/.test(c.path)).length
  }
  state.unsearchable.add('KT-0002')
  assert.ok(await after(0) > 0)
  assert.equal(await after(59), 0, 'within the minute nothing is asked')
  assert.ok(await after(61) > 0, 'after the minute the search runs again')
  assert.equal(matchCalls(state), 1)
  state.unsearchable.clear()
  assert.equal(await after(100), 0, 'the second search is remembered for its own minute')
  assert.ok(await after(122) > 0)
  assert.equal(await after(3600), 0, 'once indexed the result stays')
})

for (const failing of ['probe', 'laws']) {
  test(`remembered suggestions are still given when the ${failing} read fails`, async (t) => {
    const rows = [row()]
    const { state, call } = await start(t, { rows, items: ITEMS, matches: MATCHES })
    await clustersOf(call)
    rows.push(waiting(OTHER, { question: 'Thủ tục khai tử thế nào?', context: { serviceCode: '1.001193' } }))
    state.failing = failing
    assert.deepEqual((await clustersOf(call)).clusters.map((c) => c.knowledge?.id ?? null), ['KT-0001', null])
    state.failing = null
    assert.deepEqual((await clustersOf(call)).clusters.map((c) => c.knowledge?.id ?? null), ['KT-0001', 'KT-0001'])
  })
}

test('a suggestion that cannot be read leaves the cluster without one and is asked again', async (t) => {
  const { state, call } = await start(t, { items: ITEMS, matches: MATCHES })
  state.matchFails = true
  assert.equal((await clustersOf(call)).clusters[0].knowledge, null)
  state.matchFails = false
  assert.equal((await clustersOf(call)).clusters[0].knowledge.id, 'KT-0001')
})

test('a hundred and one questions are capped and none is lost', async (t) => {
  const rows = Array.from({ length: 101 }, (_, i) => waiting(`${String(i).padStart(8, '0')}-1111-4111-8111-111111111111`))
  const { state, call } = await start(t, { rows, items: ITEMS, matches: MATCHES })
  const body = await clustersOf(call)
  assert.equal(body.capped, true)
  assert.equal(body.grouped, true)
  assert.deepEqual(body.clusters.flatMap((c) => c.rows).sort(), rows.map((r) => r.id).sort())
  assert.deepEqual(body.clusters.map((c) => c.rows.length), [100, 1])
  // The card past the limit is not compared with anything, so it costs no search either.
  assert.equal(body.clusters[1].knowledge, null)
  assert.equal(matchCalls(state), 1)
})

test('a citizen cannot read clusters', async (t) => {
  const { state, call, app } = await start(t)
  assert.equal((await app.inject({ method: 'GET', url: '/api/questions/clusters' })).statusCode, 401)
  state.user = staff('nguoi.dan', 'nguoi-dan')
  assert.equal((await call('GET', '/api/questions/clusters')).statusCode, 403)
  assert.deepEqual(state.calls, [])
})

test('the detail searches knowledge with the lines the citizen wrote', async (t) => {
  const searched = []
  const embed = async (texts) => texts.map((text) => { searched.push(text); return [1, 0] })
  const context = { precheck: { others: {}, papers: ['Bản án ly hôn của toà nước ngoài'] } }
  const { call } = await start(t, { rows: [row({ context, question: 'Khai sinh: Bản án ly hôn của toà nước ngoài' })], embed, items: ITEMS, matches: MATCHES })
  const res = await call('GET', `/api/questions/${ID}`)
  assert.deepEqual(res.json().suggestions.knowledge.map((k) => k.id), ['KT-0001', 'KT-0002'])
  assert.ok(searched.includes('Bản án ly hôn của toà nước ngoài'))
})

test('GET /api/questions/:id still reads one question', async (t) => {
  const { call } = await start(t, { rows: [row(), waiting(OTHER)] })
  const res = await call('GET', `/api/questions/${ID}`)
  assert.equal(res.statusCode, 200)
  assert.equal(res.json().id, ID)
  assert.equal(res.json().code, 'HD-4F9K-2M0A')
})


// Handing one approved entry to several questions.
const numbered = (n) => `${String(n).padStart(8, '0')}-1111-4111-8111-111111111111`
const handOver = (call, ids, knowledgeId = 'KT-0001') => call('POST', '/api/questions/attach', { knowledgeId, ids })
const sheet = (call, id = ID, knowledge = 'KT-0001') => call('GET', `/api/questions/clusters/${id}/attach?knowledge=${encodeURIComponent(knowledge)}`)
const threeOpen = (middle = {}) => [row(), waiting(OTHER, { process_instance_id: 'pi-2', ...middle }), waiting(THIRD, { process_instance_id: 'pi-3' })]
const THREE_TASKS = { 'pi-1': 'phan-loai', 'pi-2': 'phan-loai', 'pi-3': 'phan-loai' }
const ALREADY_SORTED = 'Câu hỏi đã được phân loại'
const GONE = 'Không tìm thấy mục tri thức còn hiệu lực'
const LAPSED = 'Mục tri thức này trích luật đã hết hiệu lực, hãy soạn câu trả lời mới'
const OLD_ITEM = { ...ITEMS[0], citations: [{ kind: 'law', id: 'luat-cu/dieu-1' }] }

test('attach answers several questions and keeps going after one that has moved on', async (t) => {
  const { state, call } = await start(t, { rows: threeOpen({ status: 'dang-soan' }), tasks: THREE_TASKS, items: ITEMS })
  const res = await handOver(call, [ID, OTHER, THIRD])
  assert.equal(res.statusCode, 200, res.body)
  assert.deepEqual(res.json(), { results: [{ id: ID, ok: true }, { id: OTHER, ok: false, error: ALREADY_SORTED, final: true }, { id: THIRD, ok: true }] })
  assert.deepEqual(state.rows.map((r) => [r.status, r.knowledge_id]), [['da-tra-loi', 'KT-0001'], ['dang-soan', null], ['da-tra-loi', 'KT-0001']])
  assert.equal(state.rows[2].draft.text, 'Trong 60 ngày.')
  assert.equal(state.rows[2].answered_at, NOW.toISOString())
  assert.equal(state.rows[2].drafted_by, null, 'an attached question has no drafter')
  assert.deepEqual(state.completed.map((c) => c.variables), [[{ name: 'action', value: 'attach' }], [{ name: 'action', value: 'attach' }]])
})

test('a row that breaks in an unexpected way tells nothing internal and does not stop the next', async (t) => {
  const { state, call } = await start(t, { rows: threeOpen(), tasks: THREE_TASKS, items: ITEMS })
  state.broken = OTHER
  const res = await handOver(call, [OTHER, numbered(9), THIRD])
  assert.deepEqual(res.json().results, [{ id: OTHER, ok: false, error: 'Lỗi hệ thống, vui lòng thử lại' }, { id: numbered(9), ok: false, error: 'Không tìm thấy câu hỏi', final: true }, { id: THIRD, ok: true }])
})

test('two officers handing over the same question at once attach it only once', async (t) => {
  const { state, call } = await start(t, { items: ITEMS })
  state.together = 2
  const both = await Promise.all([handOver(call, [ID]), handOver(call, [ID])])
  const results = both.map((res) => res.json().results[0])
  assert.deepEqual(results.map((r) => r.ok).sort(), [false, true])
  assert.equal(results.find((r) => !r.ok).error, 'Câu hỏi đã được xử lý ở bước khác, hãy tải lại')
  assert.equal(results.find((r) => !r.ok).final, true)
  assert.equal(state.completed.length, 1)
  assert.equal(state.rows[0].status, 'da-tra-loi')
})

test('attach refuses no ids, twenty-one ids, a repeated id and a malformed one', async (t) => {
  const { state, call } = await start(t, { items: ITEMS })
  const lettered = 'abcdefab-1111-4111-8111-111111111111'
  const refused = [
    undefined, {}, { knowledgeId: 'KT-0001' }, { knowledgeId: 'KT-0001', ids: [] }, { knowledgeId: 'KT-0001', ids: ID },
    { knowledgeId: 'KT-0001', ids: Array.from({ length: 21 }, (_, i) => numbered(i)) },
    { knowledgeId: 'KT-0001', ids: [ID, ID] }, { knowledgeId: 'KT-0001', ids: [lettered, lettered.toUpperCase()] },
    { knowledgeId: 'KT-0001', ids: [ID, 'x&status=neq.moi'] }, { knowledgeId: 'KT-0001', ids: [[ID]] }, { knowledgeId: 'KT-0001', ids: [null] },
    { ids: [ID] }, { knowledgeId: 'KT-0001&select=*', ids: [ID] }, { knowledgeId: ['KT-0001'], ids: [ID] },
  ]
  for (const payload of refused) {
    const res = await call('POST', '/api/questions/attach', payload)
    assert.equal(res.statusCode, 400, JSON.stringify(payload))
  }
  assert.deepEqual(state.calls, [])
  const twenty = await handOver(call, Array.from({ length: 20 }, (_, i) => numbered(i)))
  assert.equal(twenty.statusCode, 200, 'twenty is the most that is allowed')
  assert.equal(twenty.json().results.length, 20)
})

test('attach refuses a body over 8192 bytes', async (t) => {
  const { state, call } = await start(t, { items: ITEMS })
  const res = await call('POST', '/api/questions/attach', { knowledgeId: 'KT-0001', ids: [ID], filler: 'x'.repeat(8192) })
  assert.equal(res.statusCode, 413)
  assert.deepEqual(state.calls, [])
})

test('attach refuses an entry whose law has ended', async (t) => {
  const { state, call } = await start(t, { rows: threeOpen(), tasks: THREE_TASKS, items: [OLD_ITEM] })
  const res = await handOver(call, [ID, OTHER, THIRD])
  assert.equal(res.statusCode, 200, res.body)
  assert.deepEqual(res.json().results, [ID, OTHER, THIRD].map((id) => ({ id, ok: false, error: LAPSED, final: true })))
  assert.deepEqual(writes(state.calls).filter((c) => c.method === 'PATCH'), [])
  assert.deepEqual(state.completed, [])
})

test('an entry replaced or lapsed after the sheet was opened is not attached', async (t) => {
  for (const [change, error] of [[{ replaced_by: 'KT-0002' }, GONE], [{ citations: OLD_ITEM.citations }, LAPSED]]) {
    const { state, call } = await start(t, { items: [{ ...ITEMS[0] }] })
    assert.equal((await sheet(call)).statusCode, 200)
    Object.assign(state.items[0], change)
    assert.deepEqual((await handOver(call, [ID])).json().results, [{ id: ID, ok: false, error, final: true }])
    assert.deepEqual(writes(state.calls).filter((c) => c.method === 'PATCH'), [])
  }
})

test('classify refuses a knowledge id that is not one before it enters an address', async (t) => {
  const { state, call } = await start(t, { items: ITEMS })
  const res = await call('POST', `/api/questions/${ID}/classify`, { action: 'attach', knowledgeId: 'KT-0001&replaced_by=not.is.null' })
  assert.equal(res.statusCode, 400)
  assert.equal(res.json().message, GONE)
  assert.deepEqual(state.calls.filter((c) => c.path.startsWith('/data/knowledge_items')), [])
})

test('attaching a pre-check question checks its files again', async (t) => {
  const checked = []
  const recheck = async (...args) => { checked.push(args) }
  const context = { serviceCode: '1.001193', precheck: PRECHECK }
  const rows = [row({ context }), waiting(OTHER, { process_instance_id: 'pi-2', context: { serviceCode: '1.001193' } }), waiting(THIRD, { process_instance_id: 'pi-3', status: 'dang-soan', context })]
  const { call } = await start(t, { rows, tasks: THREE_TASKS, items: ITEMS, recheck })
  await handOver(call, [ID, OTHER, THIRD])
  assert.deepEqual(checked, [['1.001193', 'HD-4F9K-2M0A']], 'not for a plain question, nor for one that was not attached')
  const single = await start(t, { rows: [row({ context })], items: ITEMS, recheck })
  assert.equal((await single.call('POST', `/api/questions/${ID}/classify`, { action: 'attach', knowledgeId: 'KT-0001' })).statusCode, 200)
  assert.deepEqual(checked.at(-1), ['1.001193', 'HD-4F9K-2M0A'])
  assert.equal(checked.length, 2)
})

// What runs after the answer was sent has finished once the queued work has.
const settled = () => new Promise((done) => { setImmediate(done) })
const mergedInto = (id, into, extra) => waiting(id, { status: 'da-gop', merged_into: into, ...extra })
const precheckOf = (serviceCode) => ({ context: { serviceCode, precheck: PRECHECK } })

test('attaching a plain question checks the files of a pre-check question merged into it', async (t) => {
  const checked = []
  const recheck = async (...args) => { checked.push(args) }
  const rows = [row(), mergedInto(MERGED, ID, precheckOf('1.004873')), mergedInto(OTHER, THIRD, precheckOf('1.001193'))]
  const { call } = await start(t, { rows, items: ITEMS, recheck })
  assert.deepEqual((await handOver(call, [ID])).json().results, [{ id: ID, ok: true }])
  await settled()
  assert.deepEqual(checked, [['1.004873', 'HD-4F9K-2M0A']])
})

test('each procedure among the attached and merged pre-check questions is checked once, with the attached code', async (t) => {
  const checked = []
  const recheck = async (...args) => { checked.push(args) }
  const rows = [
    row(precheckOf('1.001193')),
    mergedInto(OTHER, ID, precheckOf('1.004873')), mergedInto(THIRD, ID, precheckOf('1.004873')),
    mergedInto(MERGED, ID, precheckOf('1.001193')), mergedInto(numbered(7), ID, { context: { serviceCode: '2.000986' } }),
  ]
  const { call } = await start(t, { rows, items: ITEMS, recheck })
  assert.equal((await call('POST', `/api/questions/${ID}/classify`, { action: 'attach', knowledgeId: 'KT-0001' })).statusCode, 200)
  await settled()
  assert.deepEqual(checked.sort(), [['1.001193', 'HD-4F9K-2M0A'], ['1.004873', 'HD-4F9K-2M0A']])
})

test('attaching a question with no pre-check anywhere checks nothing', async (t) => {
  const checked = []
  const recheck = async (...args) => { checked.push(args) }
  const rows = [row({ context: { serviceCode: '1.001193' } }), mergedInto(MERGED, ID, { context: { serviceCode: '1.001193' } })]
  const { call } = await start(t, { rows, items: ITEMS, recheck })
  await handOver(call, [ID])
  await settled()
  assert.deepEqual(checked, [])
})

test('merged questions that cannot be read leave the attach in place and the own files still checked', async (t) => {
  const checked = []
  const recheck = async (...args) => { checked.push(args) }
  const { state, call } = await start(t, { rows: [row(precheckOf('1.004873'))], items: ITEMS, recheck })
  state.failing = 'merged'
  assert.deepEqual((await handOver(call, [ID])).json().results, [{ id: ID, ok: true }])
  await settled()
  assert.equal(state.rows[0].status, 'da-tra-loi')
  assert.deepEqual(checked, [['1.004873', 'HD-4F9K-2M0A']])
  assert.ok(state.calls.some((c) => c.path.startsWith(`/data/questions?merged_into=eq.${ID}`)), 'the merged questions were asked for')
})

test('a re-check that fails does not undo an attach', async (t) => {
  const recheck = async () => { throw new Error('down') }
  const { state, call } = await start(t, { rows: [row({ context: { serviceCode: '1.001193', precheck: PRECHECK } })], items: ITEMS, recheck })
  assert.deepEqual((await handOver(call, [ID])).json().results, [{ id: ID, ok: true }])
  assert.equal(state.rows[0].status, 'da-tra-loi')
})

test('the leader cannot attach', async (t) => {
  const { state, call } = await start(t, { user: LD, items: ITEMS })
  for (const res of [await sheet(call), await handOver(call, [ID])]) {
    assert.equal(res.statusCode, 403)
    assert.equal(res.json().message, NO_ROLE)
  }
  assert.deepEqual(state.calls, [])
})

const SHEET_RULES = {
  facts: [{ id: 'tinh-trang-truoc', question: 'Tình trạng trước đây?', options: [{ value: 'co', label: 'Có' }, { value: 'khong', label: 'Không' }] }],
  rules: [{ when: { any: [{ fact: 'tinh-trang-truoc', in: ['co'] }] } }],
}
const facing = (value) => ({ serviceCode: 'S1', ...(value ? { facts: { 'tinh-trang-truoc': value } } : {}) })
const answered = (n, extra) => row({ id: numbered(n), code: `HD-DONE-000${n}`, status: 'da-tra-loi', knowledge_id: 'KT-0001', draft: DRAFT, drafted_by: 'chuyenvien.binh', context: facing('khong'), answered_at: '2026-11-12T02:00:00.000Z', ...extra })

test('the attach sheet ticks only the same case and locks a question being drafted', async (t) => {
  const FIFTH = '55555555-5555-4555-8555-555555555555'
  const SIXTH = '66666666-6666-4666-8666-666666666666'
  const open = [
    row({ context: facing('co') }),
    waiting(OTHER, { context: facing('khong') }),
    waiting(THIRD, { context: facing('co'), status: 'dang-soan' }),
    waiting(MERGED, { context: facing(), status: 'lam-ro' }),
    waiting(FIFTH, { context: facing('co'), status: 'cho-dan' }),
    waiting(SIXTH, { context: facing('co'), status: 'cho-duyet' }),
  ]
  // The case compared with is that of the question the entry came from: the earliest one a person drafted. A question attached
  // earlier has no drafter, and one answered later is not it either.
  const done = [
    answered(1, { drafted_by: null, answered_at: '2026-11-10T02:00:00.000Z' }),
    answered(2, { answered_at: '2026-11-13T02:00:00.000Z' }),
    answered(3, { context: facing('co'), answered_at: '2026-11-11T02:00:00.000Z' }),
  ]
  const { state, call } = await start(t, { rows: [...open, ...done], items: ITEMS, ruleSets: { S1: SHEET_RULES } })
  const res = await sheet(call)
  assert.equal(res.statusCode, 200, res.body)
  assert.deepEqual(res.json().knowledge, { id: 'KT-0001', title: 'Thời hạn khai sinh', answer: 'Trong 60 ngày.' })
  const { rows } = res.json()
  assert.deepEqual(rows.map((r) => [r.id, r.same, r.attachable, r.reason]), [
    [ID, true, true, null], [OTHER, false, true, null], [THIRD, true, false, 'Đang soạn'],
    [MERGED, false, false, 'Đang làm rõ'], [FIFTH, true, false, 'Đang làm rõ'], [SIXTH, true, false, 'Chờ duyệt'],
  ])
  assert.deepEqual(rows[0], { id: ID, code: 'HD-4F9K-2M0A', question: row().question, same: true, differs: [], unknown: [], attachable: true, reason: null })
  assert.deepEqual(rows[1].differs, [{ question: 'Tình trạng trước đây?', a: 'Có', b: 'Không' }])
  assert.deepEqual(rows[3].unknown, ['Tình trạng trước đây?'])
  assert.deepEqual(writes(state.calls), [])
  assert.ok(state.calls.some((c) => c.path.startsWith('/data/questions?knowledge_id=eq.KT-0001&drafted_by=not.is.null&draft=not.is.null&order=answered_at.asc&limit=1')))
})

test('the attach sheet ticks nothing when no question gave rise to the entry', async (t) => {
  const rows = [row({ context: facing('co') }), answered(1, { drafted_by: null, context: facing('co') })]
  const { call } = await start(t, { rows, items: ITEMS, ruleSets: { S1: SHEET_RULES } })
  assert.deepEqual((await sheet(call)).json().rows.map((r) => [r.same, r.differs, r.unknown]), [[false, [], []]])
})

test('the attach sheet is only for the representative of an open cluster and an entry that can be attached', async (t) => {
  const rows = [row(), waiting(OTHER), answered(1)]
  const { state, call } = await start(t, { rows, items: [...ITEMS, { ...OLD_ITEM, id: 'KT-0003' }, { ...ITEMS[0], id: 'KT-0004', replaced_by: 'KT-0001' }] })
  for (const id of [OTHER, numbered(1), numbered(9), 'x']) assert.equal((await sheet(call, id)).statusCode, 404, id)
  state.calls.length = 0
  for (const knowledge of ['', 'KT-9&select=*', 'kt-0001']) assert.equal((await sheet(call, ID, knowledge)).statusCode, 400, knowledge)
  assert.equal((await call('GET', `/api/questions/clusters/${ID}/attach`)).statusCode, 400)
  assert.deepEqual(state.calls.filter((c) => c.path.startsWith('/data/knowledge_items?id=')), [])
  assert.deepEqual([(await sheet(call, ID, 'KT-0003')).json().message, (await sheet(call, ID, 'KT-0004')).json().message, (await sheet(call, ID, 'KT-9999')).json().message], [LAPSED, GONE, GONE])
})

test('attach answers ok for a question already answered with the same entry, and changes nothing', async (t) => {
  const done = answered(1)
  // The entry has lapsed since, which does not take back an answer already given.
  const { state, call } = await start(t, { rows: [done], items: [OLD_ITEM] })
  assert.deepEqual((await handOver(call, [done.id])).json().results, [{ id: done.id, ok: true }])
  assert.deepEqual(writes(state.calls), [])
  assert.deepEqual(state.completed, [])
})

test('a question answered with another entry is refused for good, and Phân loại still refuses an answered one', async (t) => {
  const other = answered(1, { knowledge_id: 'KT-0002' })
  const same = answered(2)
  const { state, call } = await start(t, { rows: [other, same], items: ITEMS })
  assert.deepEqual((await handOver(call, [other.id])).json().results, [{ id: other.id, ok: false, error: ALREADY_SORTED, final: true }])
  const classified = await call('POST', `/api/questions/${same.id}/classify`, { action: 'attach', knowledgeId: 'KT-0001' })
  assert.equal(classified.statusCode, 409)
  assert.deepEqual(writes(state.calls), [])
})

test('a question whose process is not at the step yet can be tried again', async (t) => {
  const { state, call } = await start(t, { items: ITEMS, tasks: {} })
  assert.deepEqual((await handOver(call, [ID])).json().results, [{ id: ID, ok: false, error: 'Quy trình của câu hỏi chưa ở bước này' }])
  assert.equal(state.rows[0].status, 'moi')
})

const drafted = (text) => ({ ...DRAFT, text })

test('an attached answer is copied from the question the sheet compares with: the earliest one a person drafted', async (t) => {
  const done = [
    answered(1, { drafted_by: null, draft: drafted('Bản của câu được gắn'), answered_at: '2026-11-10T02:00:00.000Z' }),
    answered(2, { draft: drafted('Bản soạn sau'), answered_at: '2026-11-13T02:00:00.000Z' }),
    answered(3, { draft: drafted('Bản soạn đầu tiên'), answered_at: '2026-11-11T02:00:00.000Z' }),
  ]
  const { state, call } = await start(t, { rows: [row(), ...done], items: ITEMS })
  assert.deepEqual((await handOver(call, [ID])).json().results, [{ id: ID, ok: true }])
  assert.equal(state.rows[0].draft.text, 'Bản soạn đầu tiên')
})

test('with no drafted question an attached answer is copied from one answered with the entry', async (t) => {
  const done = answered(1, { drafted_by: null, draft: drafted('Bản của câu được gắn') })
  const { state, call } = await start(t, { rows: [row(), done], items: ITEMS })
  await handOver(call, [ID])
  assert.equal(state.rows[0].draft.text, 'Bản của câu được gắn')
})
