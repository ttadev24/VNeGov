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
import { existsSync } from 'node:fs'
import { buildApp } from '../index.js'
import { HttpError } from '../forms.js'
import { contentHash, approvedHash } from '../knowledge.js'

const NOW = new Date('2026-11-13T05:00:00Z')
const TODAY = '2026-11-13'
const TOMORROW = '2026-11-14'
const ARTICLE = 'luat-ho-tich-2014/dieu-16'
const ARTICLE_TEXT = 'Điều 16. Thời hạn đăng ký khai sinh là 60 ngày. Người đi đăng ký khai sinh phải nộp tờ khai.'
const LAWS = [
  { slug: 'luat-cu', number: '1/2000/QH10', title: 'Luật cũ', effective_from: '2000-01-01', effective_to: '2020-12-31' },
  { slug: 'luat-ho-tich-2014', number: '60/2014/QH13', title: 'Luật Hộ tịch', effective_from: '2016-01-01', effective_to: null },
]
const CHUNKS = [
  { source_kind: 'article', source_id: ARTICLE, text: ARTICLE_TEXT },
  { source_kind: 'article', source_id: `${ARTICLE}#p1`, text: 'Phần hai của điều 16.' },
]

const staff = (username, role) => ({ username, name: username, roles: [role], token: 'user' })
const CV = staff('chuyenvien.an', 'chuyen-vien-so')
const LD = staff('lanhdao.so', 'lanh-dao-so')

const SERVICE = {
  identifier: 'dv.1', name: 'Đăng ký khai sinh', documentsRequired: [{ key: 'to-khai', name: 'Tờ khai', required: true }],
  legislation: [ARTICLE], 'x:fields': [], 'x:steps': [{ title: 'Nộp hồ sơ' }], 'x:jurisdiction': 'bat-ky',
  processingTime: 'P3D', offers: { price: 0, description: 'Miễn lệ phí' },
}
const RULES = (quote) => ({
  service: 'dv.1',
  facts: [{ id: 'cu-tru', question: 'Nơi cư trú?', options: [{ value: 'trong', label: 'Trong tỉnh' }, { value: 'ngoai', label: 'Ngoài tỉnh' }] }],
  rules: [{ id: 'r1', when: { any: [{ fact: 'cu-tru', in: ['ngoai'] }] }, then: [{ op: 'note', text: 'Mang theo giấy xác nhận cư trú' }], basis: { article: ARTICLE, quote } }],
})
const KT_BODY = { title: 'Thời hạn khai sinh', text: 'Đăng ký khai sinh trong 60 ngày.', citations: [{ id: `article:${ARTICLE}` }] }

// A small stateful stand-in for the platform: drafts, the open Flowable tasks, knowledge items and what the approval function would write.
async function start(t, { user = CV, items = [], services = ['dv.1'], drafts = [], racingDrafter, versions = [], failPublish = false, failCompleteOnce = false, failPidPatch = false, serviceDraft = null, serviceStatus = 'xuat-ban', recheck, laws = LAWS, chunks = CHUNKS } = {}) {
  const state = { suggestionPaths: [], user, drafts: structuredClone(drafts), items: structuredClone(items), services: [...services], tasks: {}, calls: [], completed: [], rpc: [], ledger: [], rules: [], versions: [], publishes: [], syncs: 0, files: [], deleted: [], resets: [] }
  state.versions = structuredClone(versions)
  let completeFailed = !failCompleteOnce
  const taskIds = new Map()
  const app = await buildApp({
    logger: false,
    now: () => NOW,
    verifyUser: async (header) => { if (!header) throw new HttpError(401, 'Chưa đăng nhập'); return state.user },
    bffToken: async () => 's',
    embed: async (texts) => texts.map(() => [1, 0]),
    sync: async () => { state.syncs += 1 },
    recheck,
    putFile: async (name) => { state.files.push(name) },
    gw: async (_token, path, { method = 'GET', body } = {}) => {
      state.calls.push({ method, path, body })
      const draft = (id) => state.drafts.find((d) => d.id === id)
      if (path === '/data/drafts' && method === 'POST') {
        const row = { id: randomUUID(), status: 'nhap', effective_from: null, approved_by: null, return_reason: null, process_instance_id: null, created_at: NOW.toISOString(), updated_at: NOW.toISOString(), ...structuredClone(body) }
        state.drafts.push(row)
        return [structuredClone(row)]
      }
      if (path.startsWith('/data/drafts?id=eq.') && method === 'GET') return structuredClone(state.drafts.filter((d) => d.id === /id=eq\.([^&]+)/.exec(path)[1]))
      if (path.startsWith('/data/drafts?id=eq.') && method === 'PATCH') {
        const found = draft(/id=eq\.([^&]+)/.exec(path)[1])
        const status = /status=eq\.([^&]+)/.exec(path)?.[1]
        if (!found || (status && found.status !== status)) return []
        if (failPidPatch && body.process_instance_id) throw new Error('platform down')
        Object.assign(found, body)
        return [structuredClone(found)]
      }
      if (path.startsWith('/data/drafts?select=')) {
        const status = /status=eq\.([^&]+)/.exec(path)?.[1]
        return structuredClone(state.drafts.filter((d) => !status || d.status === status))
      }
      if (path.startsWith('/data/drafts?bundle=eq.')) return structuredClone(state.drafts.filter((d) => d.bundle === /bundle=eq\.([^&]+)/.exec(path)[1]))
      if (path.startsWith('/data/drafts?ref=eq.') && method === 'DELETE') return null
      if (path.startsWith('/data/drafts?ref=eq.') && path.includes('status=in.(cho-duyet)')) return structuredClone(state.drafts.filter((d) => d.status === 'cho-duyet'))
      if (path.startsWith('/data/drafts?ref=eq.')) return []
      if (path.startsWith('/data/drafts?kind=eq.tri-thuc&ref=eq.')) {
        const ref = /ref=eq\.([^&]+)/.exec(path)[1]
        const wanted = /status=in\.\(([^)]*)\)/.exec(path)[1].split(',')
        return structuredClone(state.drafts.filter((d) => d.kind === 'tri-thuc' && d.ref === ref && wanted.includes(d.status)))
      }
      if (path.startsWith('/data/service_rules?') || path.startsWith('/data/service_workflows?') || path.startsWith('/data/service_readings?') || path.startsWith('/data/rule_suggestions?')) { state.suggestionPaths.push(path); return [] }
      if (path.startsWith('/data/questions')) return []
      if (path === '/data/services?select=code') return state.services.map((code) => ({ code }))
      if (path.startsWith('/data/services?code=eq.') && method !== 'GET') return null
      if (path.startsWith('/data/services?code=eq.')) {
        const code = /code=eq\.([^&]+)/.exec(path)[1]
        return state.services.includes(code) ? [{ code, status: serviceStatus, jsonld: structuredClone(SERVICE), draft: structuredClone(serviceDraft) }] : []
      }
      if (path.startsWith('/data/service_versions?')) {
        const code = /code=eq\.([^&]+)/.exec(path)[1]
        const after = /effective_from=gt\.([\d-]+)/.exec(path)[1]
        const upTo = /effective_from=lte\.([\d-]+)/.exec(path)[1]
        return structuredClone(state.versions.filter((v) => v.code === code && v.effective_from > after && v.effective_from <= upTo))
      }
      if (path === '/data/services' && method === 'POST') {
        if (failPublish && body[0].status === 'xuat-ban') throw new Error('platform down')
        state.publishes.push(body[0]); if (!state.services.includes(body[0].code)) state.services.push(body[0].code)
        return null
      }
      if (path === '/data/law_articles?select=id') return [{ id: ARTICLE }]
      if (path.startsWith('/data/law_articles?id=in.')) return decodeURIComponent(/id=in\.([^&]+)/.exec(path)[1]).slice(1, -1).split(',').filter((id) => id === ARTICLE).map((id) => ({ id, text: ARTICLE_TEXT }))
      if (path.startsWith('/data/laws')) return laws
      if (path.startsWith('/data/knowledge_items')) {
        const id = /[?&]id=eq\.([^&]+)/.exec(path)?.[1]
        return structuredClone(state.items.filter((i) => !id || i.id === id))
      }
      if (path.startsWith('/data/chunks?')) {
        const wanted = decodeURIComponent(/source_id=like\.([^&]+)/.exec(path)[1]).slice(0, -1)
        return chunks.filter((c) => c.source_id.startsWith(wanted))
      }
      if (path === '/data/rpc/reset_service_draft') {
        const refuse = (code) => { throw Object.assign(new HttpError(502, 'Nền tảng từ chối yêu cầu'), { detail: `POST /data/rpc/reset_service_draft -> 400 {"code":"${code}"}` }) }
        if (!state.services.includes(body.p_code)) refuse('P0404')
        if (state.drafts.some((d) => d.ref === body.p_code && d.status === 'cho-duyet')) refuse('P0409')
        state.drafts = state.drafts.filter((d) => d.ref !== body.p_code || !['nhap', 'tra-ve'].includes(d.status))
        state.resets.push(body.p_code)
        return null
      }
      if (path === '/data/rpc/approve_draft') {
        state.rpc.push(body.p)
        const d = draft(body.p.draft_id)
        if ((racingDrafter ?? d.drafted_by) === body.p.approved_by) throw Object.assign(new HttpError(502, 'Nền tảng từ chối yêu cầu'), { detail: 'POST /data/rpc/approve_draft -> 400 {"code":"P0403"}' })
        let ref = d.ref
        if (d.kind === 'quy-tac') state.rules.push({ service_code: d.ref, body: d.body })
        if (d.kind === 'tri-thuc') {
          ref = 'KT-0008'
          state.items.find((i) => i.id === d.ref).replaced_by = ref
          state.items.push({ id: ref, title: d.body.title, answer: d.body.text, citations: body.p.citations, service_code: null, drafted_by: d.drafted_by, approved_by: body.p.approved_by, approved_at: NOW.toISOString(), replaced_by: null })
        }
        const seq = state.ledger.push({ kind: d.kind, ref, content_hash: body.p.content_hash, drafted_by: d.drafted_by, approved_by: body.p.approved_by })
        const effective_from = d.kind === 'thu-tuc' ? d.effective_from ?? body.p.today : null
        if (d.kind === 'thu-tuc') state.versions.push({ code: d.ref, effective_from, jsonld: d.body, approved_seq: seq })
        Object.assign(d, { status: 'da-duyet', approved_by: body.p.approved_by })
        return { ref, seq, effective_from }
      }
      if (path === '/workflow/runtime/process-instances') {
        const id = `pi-${Object.keys(state.tasks).length + 1}`
        state.tasks[id] = 'duyet'
        return { id }
      }
      if (path === '/workflow/query/tasks') {
        const key = state.tasks[body.processInstanceId]
        if (key !== body.taskDefinitionKey) return { data: [] }
        const id = `task-${body.processInstanceId}-${key}`
        taskIds.set(id, body.processInstanceId)
        return { data: [{ id }] }
      }
      if (path.startsWith('/workflow/runtime/process-instances/') && method === 'DELETE') { state.deleted.push(path.split('/').pop()); return null }
      if (path.startsWith('/workflow/runtime/tasks/')) {
        if (!completeFailed) { completeFailed = true; throw new Error('platform down') }
        const id = decodeURIComponent(path.split('/').pop())
        const pi = taskIds.get(id)
        const decision = body.variables.find((v) => v.name === 'decision')?.value
        state.completed.push({ id, decision })
        state.tasks[pi] = state.tasks[pi] === 'sua' ? 'duyet' : decision === 'return' ? 'sua' : null
        return null
      }
      throw new Error(`Unexpected gateway request: ${method} ${path}`)
    },
  })
  t.after(() => app.close())
  const call = (method, url, payload) => app.inject({ method, url, headers: { authorization: 'Bearer x' }, ...(payload === undefined ? {} : { payload }) })
  return { state, call }
}

const writes = (calls) => calls.filter((c) => c.method !== 'GET')

async function draftSubmitted(call, state, payload) {
  const made = await call('POST', '/api/drafts', payload)
  assert.equal(made.statusCode, 200, made.body)
  const id = made.json().id
  const sent = await call('POST', `/api/drafts/${id}/submit`)
  assert.equal(sent.statusCode, 200, sent.body)
  state.user = LD
  return id
}

test('approving a rule draft writes service_rules and one ledger row', async (t) => {
  const { state, call } = await start(t)
  const body = RULES('Thời hạn đăng ký khai sinh là 60 ngày')
  const id = await draftSubmitted(call, state, { kind: 'quy-tac', ref: 'dv.1', body })
  assert.equal(state.drafts[0].status, 'cho-duyet')
  assert.equal(state.drafts[0].process_instance_id, 'pi-1')

  const res = await call('POST', `/api/drafts/${id}/approve`)
  assert.equal(res.statusCode, 200, res.body)
  assert.equal(res.json().status, 'da-duyet')
  assert.equal(state.rpc.length, 1)
  assert.equal(state.rpc[0].approved_by, 'lanhdao.so')
  assert.equal(state.rpc[0].updated_at, state.drafts[0].updated_at, 'the approval names the draft version it checked')
  assert.equal(state.rpc[0].content_hash, contentHash(body))
  assert.deepEqual(state.rules, [{ service_code: 'dv.1', body }])
  assert.deepEqual(state.ledger.map((e) => [e.kind, e.ref, e.drafted_by, e.approved_by]), [['quy-tac', 'dv.1', 'chuyenvien.an', 'lanhdao.so']])
  assert.deepEqual(state.completed, [{ id: 'task-pi-1-duyet', decision: 'approve' }])
  // The rule table and the ledger are written by the database function, never by a direct BFF write.
  assert.deepEqual(writes(state.calls).map((c) => `${c.method} ${c.path.split('?')[0]}`).filter((p) => /service_rules|approval_events/.test(p)), [])
})

test('procedure draft effective tomorrow is versioned but not published', async (t) => {
  const { state, call } = await start(t)
  const id = await draftSubmitted(call, state, { kind: 'thu-tuc', ref: 'dv.1', body: SERVICE, effectiveFrom: TOMORROW })
  const res = await call('POST', `/api/drafts/${id}/approve`)
  assert.equal(res.statusCode, 200, res.body)
  assert.deepEqual(res.json(), { status: 'da-duyet', ref: 'dv.1', effectiveFrom: TOMORROW, published: false })
  assert.equal(state.rpc[0].today, TODAY)
  assert.deepEqual(state.versions.map((v) => [v.code, v.effective_from]), [['dv.1', TOMORROW]])
  assert.deepEqual(state.publishes, [])
  assert.equal(state.ledger.length, 1)
})

test('a procedure draft with no day is versioned for today and published', async (t) => {
  const { state, call } = await start(t)
  const id = await draftSubmitted(call, state, { kind: 'thu-tuc', ref: 'dv.1', body: SERVICE })
  const res = await call('POST', `/api/drafts/${id}/approve`)
  assert.equal(res.statusCode, 200, res.body)
  assert.deepEqual(state.versions.map((v) => [v.code, v.effective_from]), [['dv.1', TODAY]])
  assert.equal(state.publishes.length, 1)
  assert.equal(state.publishes[0].updated_by, 'lanhdao.so')
  assert.equal(res.json().published, true)
})

test('approving a procedure keeps a Xưởng draft saved after it was submitted', async (t) => {
  const later = { ...SERVICE, name: 'Đăng ký khai sinh (bản sửa tiếp)' }
  const { state, call } = await start(t, { serviceDraft: later })
  const id = await draftSubmitted(call, state, { kind: 'thu-tuc', ref: 'dv.1', body: SERVICE })
  const res = await call('POST', `/api/drafts/${id}/approve`)
  assert.equal(res.statusCode, 200, res.body)
  assert.equal(state.publishes.length, 1)
  assert.deepEqual(state.publishes[0].jsonld, SERVICE)
  assert.ok(!('draft' in state.publishes[0]), 'the newer draft is left as it is')
})

test('approving a procedure clears the Xưởng draft when it is the body approved', async (t) => {
  const { state, call } = await start(t, { serviceDraft: SERVICE })
  const id = await draftSubmitted(call, state, { kind: 'thu-tuc', ref: 'dv.1', body: SERVICE })
  assert.equal((await call('POST', `/api/drafts/${id}/approve`)).statusCode, 200)
  assert.equal(state.publishes[0].draft, null)
})

// The same font the toKhai tests need; without it the form cannot be rendered.
test('publishing an approved procedure rebuilds its blank form', { skip: !existsSync(process.env.FONT_PATH ?? '/usr/share/fonts/truetype/noto/NotoSerif-Regular.ttf') }, async (t) => {
  const { state, call } = await start(t)
  const id = await draftSubmitted(call, state, { kind: 'thu-tuc', ref: 'dv.1', body: SERVICE })
  assert.equal((await call('POST', `/api/drafts/${id}/approve`)).statusCode, 200)
  assert.deepEqual(state.files, ['mau/dv.1.pdf'])
})

test('a new procedure code effective tomorrow is versioned and stays a draft', async (t) => {
  const { state, call } = await start(t, { services: [] })
  const id = await draftSubmitted(call, state, { kind: 'thu-tuc', ref: 'dv.1', body: SERVICE, effectiveFrom: TOMORROW })
  const res = await call('POST', `/api/drafts/${id}/approve`)
  assert.equal(res.statusCode, 200, res.body)
  assert.equal(res.json().published, false)
  // The service row exists only so the version can reference it; citizens read status xuat-ban only.
  assert.deepEqual(state.publishes.map((p) => [p.code, p.status]), [['dv.1', 'nhap']])
  assert.deepEqual(state.versions.map((v) => [v.code, v.effective_from]), [['dv.1', TOMORROW]])
  const order = state.calls.map((c) => c.path).filter((p) => p === '/data/services' || p === '/data/rpc/approve_draft')
  assert.deepEqual(order, ['/data/services', '/data/rpc/approve_draft'])
})

test('a new procedure code effective today is recorded first and published after', async (t) => {
  const { state, call } = await start(t, { services: [] })
  const id = await draftSubmitted(call, state, { kind: 'thu-tuc', ref: 'dv.1', body: SERVICE })
  const res = await call('POST', `/api/drafts/${id}/approve`)
  assert.equal(res.statusCode, 200, res.body)
  assert.equal(res.json().published, true)
  assert.deepEqual(state.publishes.map((p) => p.status), ['nhap', 'xuat-ban'])
  const order = state.calls.map((c) => c.path).filter((p) => p === '/data/services' || p === '/data/rpc/approve_draft')
  assert.deepEqual(order, ['/data/services', '/data/rpc/approve_draft', '/data/services'])
})

test('an approval older than the version in force is refused', async (t) => {
  const inForce = { code: 'dv.1', effective_from: '2026-11-01', jsonld: { v: 'newer' } }
  const { state, call } = await start(t, { versions: [inForce] })
  const made = await call('POST', '/api/drafts', { kind: 'thu-tuc', ref: 'dv.1', body: SERVICE, effectiveFrom: '2026-10-01' })
  const res = await call('POST', `/api/drafts/${made.json().id}/submit`)
  assert.equal(res.statusCode, 422)
  assert.match(res.json().errors.join(' '), /phiên bản mới hơn/)
  assert.equal(state.drafts[0].status, 'nhap')
  // A draft that got to the leader before the newer version was approved is refused at approval too.
  const waiting = { id: randomUUID(), kind: 'thu-tuc', ref: 'dv.1', body: SERVICE, effective_from: '2026-10-01', status: 'cho-duyet', drafted_by: 'chuyenvien.an', approved_by: null, return_reason: null, process_instance_id: 'pi-9', updated_at: NOW.toISOString() }
  state.drafts.push(waiting)
  state.user = LD
  const late = await call('POST', `/api/drafts/${waiting.id}/approve`)
  assert.equal(late.statusCode, 422)
  assert.deepEqual(state.rpc, [])
  // A day equal to the version's, or later, is accepted.
  state.user = CV
  const same = await call('POST', '/api/drafts', { kind: 'thu-tuc', ref: 'dv.1', body: SERVICE, effectiveFrom: '2026-11-01' })
  assert.equal((await call('POST', `/api/drafts/${same.json().id}/submit`)).statusCode, 200)
})

test('a second approve on da-duyet finishes the task and writes no second ledger row', async (t) => {
  const { state, call } = await start(t, { failCompleteOnce: true })
  const id = await draftSubmitted(call, state, { kind: 'quy-tac', ref: 'dv.1', body: RULES('Thời hạn đăng ký khai sinh là 60 ngày') })
  const first = await call('POST', `/api/drafts/${id}/approve`)
  assert.equal(first.statusCode, 500)
  assert.equal(state.drafts[0].status, 'da-duyet')
  assert.equal(state.completed.length, 0)
  const second = await call('POST', `/api/drafts/${id}/approve`)
  assert.equal(second.statusCode, 200, second.body)
  assert.deepEqual(state.completed, [{ id: 'task-pi-1-duyet', decision: 'approve' }])
  assert.equal(state.rpc.length, 1)
  assert.equal(state.ledger.length, 1)
})

test('a failed publish returns published false and keeps the version row', async (t) => {
  const { state, call } = await start(t, { failPublish: true })
  const id = await draftSubmitted(call, state, { kind: 'thu-tuc', ref: 'dv.1', body: SERVICE })
  const res = await call('POST', `/api/drafts/${id}/approve`)
  assert.equal(res.statusCode, 200, res.body)
  assert.equal(res.json().published, false)
  assert.equal(state.versions.length, 1)
  assert.equal(state.ledger.length, 1)
  assert.equal(state.drafts[0].status, 'da-duyet')
  assert.equal(state.completed.length, 1)
})

test('a draft with no recorded process is not ready to approve', async (t) => {
  const row = { id: randomUUID(), kind: 'quy-tac', ref: 'dv.1', body: RULES('Thời hạn đăng ký khai sinh là 60 ngày'), effective_from: null, status: 'cho-duyet', drafted_by: 'chuyenvien.an', approved_by: null, return_reason: null, process_instance_id: null, updated_at: NOW.toISOString() }
  const { state, call } = await start(t, { user: LD, drafts: [row] })
  const res = await call('POST', `/api/drafts/${row.id}/approve`)
  assert.equal(res.statusCode, 409)
  assert.match(res.json().message, /chưa sẵn sàng/)
  assert.deepEqual(state.rpc, [])
})

test('a process that could not be recorded is cancelled and the draft goes back', async (t) => {
  const { state, call } = await start(t, { failPidPatch: true })
  const made = await call('POST', '/api/drafts', { kind: 'quy-tac', ref: 'dv.1', body: RULES('Thời hạn đăng ký khai sinh là 60 ngày') })
  const res = await call('POST', `/api/drafts/${made.json().id}/submit`)
  assert.equal(res.statusCode, 500)
  assert.deepEqual(state.deleted, ['pi-1'])
  assert.equal(state.drafts[0].status, 'nhap')
})

test('revising an item replaces the old one', async (t) => {
  const item = { id: 'KT-0007', title: 'Thời hạn khai sinh', answer: 'Trong 60 ngày.', citations: [{ kind: 'law', id: ARTICLE }], service_code: null, drafted_by: 'a', approved_by: 'b', approved_at: '2026-10-01T00:00:00Z', replaced_by: null }
  const { state, call } = await start(t, { items: [item] })
  const revised = await call('POST', '/api/knowledge/KT-0007/revise')
  assert.equal(revised.statusCode, 200, revised.body)
  const { id, body } = revised.json()
  assert.equal(body.text, 'Trong 60 ngày.')
  assert.deepEqual(body.citations.map((c) => c.id), [`article:${ARTICLE}`])

  const saved = await call('PUT', `/api/drafts/${id}`, { body: KT_BODY })
  assert.equal(saved.statusCode, 200, saved.body)
  // The page sent only an id: the label and uri are rebuilt on the server.
  assert.match(saved.json().body.citations[0].label, /Luật Hộ tịch 2014, Điều 16/)
  assert.equal((await call('POST', `/api/drafts/${id}/submit`)).statusCode, 200)
  state.user = LD
  const res = await call('POST', `/api/drafts/${id}/approve`)
  assert.equal(res.statusCode, 200, res.body)
  assert.equal(res.json().ref, 'KT-0008')
  assert.deepEqual(state.rpc[0].citations, [{ kind: 'law', id: ARTICLE }])
  assert.equal(state.rpc[0].content_hash, approvedHash({ title: KT_BODY.title, answer: KT_BODY.text, citations: [{ kind: 'law', id: ARTICLE }], service_code: null }))
  assert.equal(state.ledger[0].ref, 'KT-0008')
  assert.equal(state.syncs, 1)

  const replaced = (await call('GET', '/api/knowledge?status=da-thay')).json()
  assert.deepEqual(replaced.map((i) => [i.id, i.replacedBy]), [['KT-0007', 'KT-0008']])
  assert.deepEqual((await call('GET', '/api/knowledge?status=dang-dung')).json().map((i) => i.id), ['KT-0008'])
  // The replaced item cannot be revised again.
  state.user = CV
  assert.equal((await call('POST', '/api/knowledge/KT-0007/revise')).statusCode, 409)
})

const STORED_ITEM = { id: 'KT-0007', title: 'Thời hạn khai sinh', answer: 'Trong 60 ngày.', citations: [{ kind: 'law', id: ARTICLE }], service_code: null, drafted_by: 'a', approved_by: 'b', approved_at: '2026-10-01T00:00:00Z', replaced_by: null }

test('revising an entry twice opens the same draft', async (t) => {
  const { state, call } = await start(t, { items: [STORED_ITEM] })
  const revise = async () => {
    const res = await call('POST', '/api/knowledge/KT-0007/revise')
    assert.equal(res.statusCode, 200, res.body)
    return res.json()
  }
  const first = await revise()
  // The same draft in every open state, with what was saved in it.
  const saved = await call('PUT', `/api/drafts/${first.id}`, { body: KT_BODY })
  assert.equal(saved.statusCode, 200, saved.body)
  for (const status of ['nhap', 'tra-ve', 'cho-duyet']) {
    state.drafts[0].status = status
    const again = await revise()
    assert.deepEqual([again.id, again.status, again.body.text], [first.id, status, KT_BODY.text])
  }
  assert.equal(state.drafts.length, 1)
  // An approved revision is no longer open: the entry takes a new one.
  state.drafts[0].status = 'da-duyet'
  assert.notEqual((await revise()).id, first.id)
  assert.equal(state.drafts.length, 2)
})

test('an entry another officer is revising is refused', async (t) => {
  const { state, call } = await start(t, { items: [STORED_ITEM] })
  const first = await call('POST', '/api/knowledge/KT-0007/revise')
  assert.equal(first.statusCode, 200, first.body)
  state.user = staff('chuyenvien.binh', 'chuyen-vien-so')
  const refused = await call('POST', '/api/knowledge/KT-0007/revise')
  assert.equal(refused.statusCode, 409, refused.body)
  assert.equal(refused.json().message, 'Mục này đang có bản cập nhật của người khác')
  assert.equal(state.drafts.length, 1)
  // An older draft of one's own is still reopened when a newer one of someone else stands beside it.
  state.drafts.unshift({ ...state.drafts[0], id: randomUUID(), drafted_by: 'chuyenvien.binh' })
  state.user = CV
  const own = await call('POST', '/api/knowledge/KT-0007/revise')
  assert.equal(own.statusCode, 200, own.body)
  assert.equal(own.json().id, first.json().id)
})

test('a revision citing a law not yet in force can be saved and not submitted', async (t) => {
  const next = 'luat-ho-tich-2026/dieu-3'
  const { state, call } = await start(t, {
    items: [STORED_ITEM],
    laws: [...LAWS, { slug: 'luat-ho-tich-2026', number: '1/2026/QH16', title: 'Luật Hộ tịch', effective_from: '2027-03-01', effective_to: null }],
    chunks: [...CHUNKS, { source_kind: 'article', source_id: next, text: 'Điều 3. Đăng ký khai sinh trong 60 ngày.' }],
  })
  const revised = await call('POST', '/api/knowledge/KT-0007/revise')
  assert.equal(revised.statusCode, 200, revised.body)
  const { id } = revised.json()
  const saved = await call('PUT', `/api/drafts/${id}`, { body: { ...KT_BODY, citations: [{ id: `article:${ARTICLE}` }, { id: `article:${next}` }] } })
  assert.equal(saved.statusCode, 200, `saving: ${saved.body}`)
  const sent = await call('POST', `/api/drafts/${id}/submit`)
  assert.equal(sent.statusCode, 422, `submitting: ${sent.body}`)
  assert.deepEqual(sent.json().errors, ['Có căn cứ trích luật chưa có hiệu lực'])
  assert.equal(state.drafts[0].status, 'nhap')
  assert.deepEqual(state.tasks, {})
})

test('a revision names an expired law and a waiting one apart', async (t) => {
  const old = 'luat-cu/dieu-3'
  const next = 'luat-ho-tich-2026/dieu-3'
  const { state, call } = await start(t, {
    items: [STORED_ITEM],
    laws: [...LAWS, { slug: 'luat-ho-tich-2026', number: '1/2026/QH16', title: 'Luật Hộ tịch', effective_from: '2999-03-01', effective_to: null }],
    chunks: [...CHUNKS, ...[old, next].map((source_id) => ({ source_kind: 'article', source_id, text: 'Điều 3. Đăng ký khai sinh trong 60 ngày.' }))],
  })
  const { id } = (await call('POST', '/api/knowledge/KT-0007/revise')).json()
  const submitWith = async (...articles) => {
    const saved = await call('PUT', `/api/drafts/${id}`, { body: { ...KT_BODY, citations: [ARTICLE, ...articles].map((a) => ({ id: `article:${a}` })) } })
    assert.equal(saved.statusCode, 200, `saving: ${saved.body}`)
    const sent = await call('POST', `/api/drafts/${id}/submit`)
    assert.equal(sent.statusCode, 422, `submitting: ${sent.body}`)
    return sent.json().errors
  }
  assert.deepEqual(await submitWith(old), ['Có căn cứ trích luật đã hết hiệu lực'])
  assert.deepEqual(await submitWith(old, next), ['Có căn cứ trích luật đã hết hiệu lực', 'Có căn cứ trích luật chưa có hiệu lực'])
  assert.equal(state.drafts[0].status, 'nhap')
})

test('submitting a rule set with a paraphrased quote is 422', async (t) => {
  const { state, call } = await start(t)
  const made = await call('POST', '/api/drafts', { kind: 'quy-tac', ref: 'dv.1', body: RULES('Người dân phải đăng ký khai sinh trong vòng hai tháng') })
  const { id } = made.json()
  const res = await call('POST', `/api/drafts/${id}/submit`)
  assert.equal(res.statusCode, 422)
  assert.match(res.json().errors.join(' '), /không khớp nguyên văn/)
  assert.equal(state.drafts[0].status, 'nhap')
  assert.deepEqual(state.tasks, {})
})

test('submitting a knowledge revision whose figure is not in its sources is 422', async (t) => {
  const item = { id: 'KT-0007', title: 'Hỏi', answer: 'Đáp', citations: [{ kind: 'law', id: ARTICLE }], service_code: null, drafted_by: 'a', approved_by: 'b', approved_at: '2026-10-01T00:00:00Z', replaced_by: null }
  const { state, call } = await start(t, { items: [item] })
  const made = await call('POST', '/api/drafts', { kind: 'tri-thuc', ref: 'KT-0007', body: { ...KT_BODY, text: 'Đăng ký khai sinh trong 90 ngày.' } })
  assert.equal(made.statusCode, 200, made.body)
  const res = await call('POST', `/api/drafts/${made.json().id}/submit`)
  assert.equal(res.statusCode, 422)
  assert.match(res.json().errors[0], /số liệu/)
  assert.equal(state.drafts[0].status, 'nhap')
})

test('an unknown citation id in a knowledge draft is 400', async (t) => {
  const item = { id: 'KT-0007', title: 'Hỏi', answer: 'Đáp', citations: [], service_code: null, drafted_by: 'a', approved_by: 'b', approved_at: '2026-10-01T00:00:00Z', replaced_by: null }
  const { call } = await start(t, { items: [item] })
  const res = await call('POST', '/api/drafts', { kind: 'tri-thuc', ref: 'KT-0007', body: { ...KT_BODY, citations: [{ id: 'article:khong-co/dieu-1' }] } })
  assert.equal(res.statusCode, 400)
})

test('the drafter cannot approve (409)', async (t) => {
  const mine = { id: randomUUID(), kind: 'quy-tac', ref: 'dv.1', body: RULES('Thời hạn đăng ký khai sinh là 60 ngày'), effective_from: null, status: 'cho-duyet', drafted_by: 'lanhdao.so', approved_by: null, return_reason: null, process_instance_id: 'pi-9' }
  const { state, call } = await start(t, { user: LD, drafts: [mine] })
  const res = await call('POST', `/api/drafts/${mine.id}/approve`)
  assert.equal(res.statusCode, 409)
  assert.equal(res.json().message, 'Người duyệt phải khác người soạn')
  assert.deepEqual(writes(state.calls), [])
  assert.deepEqual(state.rpc, [])
})

test('a leader cannot approve a draft made through the MCP account of their own email (409)', async (t) => {
  const mine = { id: randomUUID(), kind: 'quy-tac', ref: 'dv.1', body: RULES('Thời hạn đăng ký khai sinh là 60 ngày'), effective_from: null, status: 'cho-duyet', drafted_by: 'mcp.Lanhdao.So@vnegov.local', approved_by: null, return_reason: null, process_instance_id: 'pi-9' }
  const { state, call } = await start(t, { user: { ...LD, email: 'lanhdao.so@VNeGov.local' }, drafts: [mine] })
  const res = await call('POST', `/api/drafts/${mine.id}/approve`)
  assert.equal(res.statusCode, 409)
  assert.equal(res.json().message, 'Người duyệt phải khác người soạn')
  assert.deepEqual(writes(state.calls), [])
  assert.deepEqual(state.rpc, [])
})

test('an MCP draft of another email is approved', async (t) => {
  const theirs = { id: randomUUID(), kind: 'quy-tac', ref: 'dv.1', body: RULES('Thời hạn đăng ký khai sinh là 60 ngày'), effective_from: null, status: 'cho-duyet', drafted_by: 'mcp.khac@vnegov.local', approved_by: null, return_reason: null, process_instance_id: 'pi-9' }
  const { state, call } = await start(t, { user: { ...LD, email: 'lanhdao.so@vnegov.local' }, drafts: [theirs] })
  const res = await call('POST', `/api/drafts/${theirs.id}/approve`)
  assert.equal(res.statusCode, 200, res.body)
  assert.equal(state.rpc.length, 1)
})

test('a database refusal of the same person is also 409', async (t) => {
  // The drafter changed between the BFF read and the call; the database check is the second layer.
  const row = { id: randomUUID(), kind: 'quy-tac', ref: 'dv.1', body: RULES('Thời hạn đăng ký khai sinh là 60 ngày'), effective_from: null, status: 'cho-duyet', drafted_by: 'khac', approved_by: null, return_reason: null, process_instance_id: 'pi-9' }
  const { state, call } = await start(t, { user: LD, drafts: [row], racingDrafter: 'lanhdao.so' })
  const res = await call('POST', `/api/drafts/${row.id}/approve`)
  assert.equal(res.statusCode, 409)
  assert.equal(res.json().message, 'Người duyệt phải khác người soạn')
  assert.equal(state.completed.length, 0)
})

test('a return sends the draft back to its drafter, and the resubmission goes to the same process', async (t) => {
  const { state, call } = await start(t)
  const id = await draftSubmitted(call, state, { kind: 'quy-tac', ref: 'dv.1', body: RULES('Thời hạn đăng ký khai sinh là 60 ngày') })
  assert.equal((await call('POST', `/api/drafts/${id}/return`, { reason: 'ok' })).statusCode, 400)
  const back = await call('POST', `/api/drafts/${id}/return`, { reason: 'Thiếu căn cứ cho trường hợp ngoài tỉnh' })
  assert.deepEqual(back.json(), { status: 'tra-ve' })
  assert.equal(state.drafts[0].return_reason, 'Thiếu căn cứ cho trường hợp ngoài tỉnh')
  assert.deepEqual(state.completed.at(-1), { id: 'task-pi-1-duyet', decision: 'return' })

  state.user = CV
  const edited = await call('PUT', `/api/drafts/${id}`, { body: RULES('Người đi đăng ký khai sinh phải nộp tờ khai') })
  assert.equal(edited.statusCode, 200, edited.body)
  const again = await call('POST', `/api/drafts/${id}/submit`)
  assert.deepEqual(again.json(), { status: 'cho-duyet' })
  assert.equal(state.drafts[0].process_instance_id, 'pi-1')
  assert.deepEqual(state.completed.at(-1), { id: 'task-pi-1-sua', decision: undefined })
  assert.equal(Object.keys(state.tasks).length, 1)
})

test('a single draft return stores a valid part and refuses an unknown one', async (t) => {
  const { state, call } = await start(t)
  const id = await draftSubmitted(call, state, { kind: 'quy-tac', ref: 'dv.1', body: RULES('Thời hạn đăng ký khai sinh là 60 ngày') })
  const reason = 'Thiếu căn cứ cho trường hợp ngoài tỉnh'
  assert.equal((await call('POST', `/api/drafts/${id}/return`, { reason, part: 'khac' })).statusCode, 400)
  assert.equal(state.drafts[0].status, 'cho-duyet')
  assert.equal((await call('POST', `/api/drafts/${id}/return`, { reason, part: 'quy-tac' })).statusCode, 200)
  assert.equal(state.drafts[0].return_part, 'quy-tac')
})

test('a draft that is waiting or approved cannot be edited', async (t) => {
  const { state, call } = await start(t)
  const id = await draftSubmitted(call, state, { kind: 'quy-tac', ref: 'dv.1', body: RULES('Thời hạn đăng ký khai sinh là 60 ngày') })
  state.user = CV
  assert.equal((await call('PUT', `/api/drafts/${id}`, { body: RULES('Thời hạn đăng ký khai sinh là 60 ngày') })).statusCode, 409)
})

test('the approvals list carries drafts waiting for the leader', async (t) => {
  const { state, call } = await start(t)
  await draftSubmitted(call, state, { kind: 'quy-tac', ref: 'dv.1', body: RULES('Thời hạn đăng ký khai sinh là 60 ngày') })
  const res = await call('GET', '/api/approvals')
  assert.equal(res.statusCode, 200)
  assert.deepEqual(res.json().drafts.map((d) => [d.kind, d.ref, d.status, d.draftedBy]), [['quy-tac', 'dv.1', 'cho-duyet', 'chuyenvien.an']])
  assert.equal(res.json().drafts[0].process_instance_id, undefined)
})

test('roles guard the draft routes', async (t) => {
  const { state, call } = await start(t)
  state.user = LD
  assert.equal((await call('POST', '/api/drafts', { kind: 'quy-tac', ref: 'dv.1', body: { rules: [] } })).statusCode, 403)
  state.user = CV
  const id = (await call('POST', '/api/drafts', { kind: 'quy-tac', ref: 'dv.1', body: { rules: [] } })).json().id
  assert.equal((await call('POST', `/api/drafts/${id}/approve`)).statusCode, 403)
  assert.equal((await call('POST', `/api/drafts/${id}/return`, { reason: 'Không đủ căn cứ' })).statusCode, 403)
  assert.equal((await call('GET', '/api/drafts?status=nhap')).statusCode, 200)
  assert.equal((await call('GET', '/api/drafts?status=la')).statusCode, 400)
  assert.equal((await call('POST', '/api/drafts', { kind: 'khac', ref: 'dv.1', body: {} })).statusCode, 400)
  assert.equal((await call('POST', '/api/drafts', { kind: 'thu-tuc', ref: 'dv.1', body: SERVICE, effectiveFrom: '2026-02-30' })).statusCode, 400)
})

test('the knowledge list flags items citing a law that has ended, and shows one JSON-LD document', async (t) => {
  const items = [
    { id: 'KT-0001', title: 'Cũ', answer: 'Theo luật cũ.', citations: [{ kind: 'law', id: 'luat-cu/dieu-1' }], service_code: null, drafted_by: 'a', approved_by: 'b', approved_at: '2026-10-01T00:00:00Z', replaced_by: null },
    { id: 'KT-0002', title: 'Mới', answer: 'Theo luật mới.', citations: [{ kind: 'law', id: ARTICLE }], service_code: null, drafted_by: 'a', approved_by: 'b', approved_at: '2026-10-02T00:00:00Z', replaced_by: null },
  ]
  const { call } = await start(t, { items })
  const flagged = (await call('GET', '/api/knowledge?status=gan-co')).json()
  assert.deepEqual(flagged.map((i) => [i.id, i.flag.lawSlug]), [['KT-0001', 'luat-cu']])
  assert.deepEqual((await call('GET', '/api/knowledge?status=dang-dung')).json().map((i) => i.id), ['KT-0002'])
  assert.equal((await call('GET', '/api/knowledge?status=la')).statusCode, 400)
  const one = (await call('GET', '/api/knowledge/KT-0002')).json()
  assert.equal(one.jsonld['@type'], 'Question')
  assert.equal(one.status, 'dang-dung')
  assert.equal((await call('GET', '/api/knowledge/KT-0099')).statusCode, 404)
  assert.equal((await call('GET', '/api/knowledge/xyz')).statusCode, 404)
})

test('a workflow draft reads the numbers of an edited step from its time text', async (t) => {
  const { state, call } = await start(t)
  const step = (id, status, time) => ({ id, kind: 'task', title: id, lane: 'l', next: [], status, ...(time ? { time } : {}) })
  const body = { lanes: [{ id: 'l', name: 'Công chức', color: 0 }], steps: [step('a', 'edited', { text: '03 giờ làm việc', hours: 99, days: null }), step('b', 'edited', { text: 'theo giấy hẹn' }), step('c', 'edited'), step('d', 'kept', { text: '2 ngày', hours: null, days: null })] }
  const made = await call('POST', '/api/drafts', { kind: 'quy-trinh', ref: 'dv.1', body })
  assert.equal(made.statusCode, 200, made.body)
  const times = (steps) => steps.map((s) => s.time ?? null)
  const expected = [{ text: '03 giờ làm việc', hours: 3, days: null }, { text: 'theo giấy hẹn', hours: null, days: null }, null, { text: '2 ngày', hours: null, days: null }]
  assert.deepEqual(times(state.drafts[0].body.steps), expected)
  const edit = structuredClone(body)
  edit.steps[1].time.text = '2 ngày'
  const put = await call('PUT', `/api/drafts/${made.json().id}`, { body: edit })
  assert.equal(put.statusCode, 200, put.body)
  assert.deepEqual(state.drafts[0].body.steps[1].time, { text: '2 ngày', hours: null, days: 2 })
})

test('the bundle routes check the role, the code, the id and the date before they touch anything', async (t) => {
  const { state, call } = await start(t, { serviceDraft: null })
  const bundle = randomUUID()
  const check = await call('GET', '/api/designer/services/dv.1/check')
  assert.equal(check.statusCode, 200, check.body)
  assert.deepEqual(check.json(), { parts: [], blockers: [], returnReason: null, returnPart: null })
  const asked = state.suggestionPaths.filter((p) => /^\/data\/(service_readings|rule_suggestions)\?/.test(p))
  assert.ok(asked.length === 2 && asked.every((p) => p.includes(`created_by=eq.${CV.username}`)), 'the check asks about the caller')
  assert.equal((await call('GET', '/api/designer/services/%20x/check')).statusCode, 400)
  assert.equal((await call('GET', '/api/designer/services/dv.1/check?effectiveFrom=2026-02-30')).statusCode, 400)
  const bad = await call('POST', '/api/designer/services/dv.1/submit', { effectiveFrom: '2026-02-30' })
  assert.equal(bad.statusCode, 400)
  assert.equal(bad.json().error ?? bad.json().message, 'Ngày hiệu lực không hợp lệ')
  assert.equal((await call('POST', '/api/designer/services/dv.1/submit', { effectiveFrom: null })).statusCode, 422, 'nothing changed')
  assert.equal((await call('POST', `/api/bundles/${bundle}/approve`)).statusCode, 403)
  assert.equal((await call('POST', `/api/bundles/${bundle}/return`, { reason: 'Không đủ căn cứ' })).statusCode, 403)
  state.user = LD
  assert.equal((await call('POST', '/api/designer/services/dv.1/submit', {})).statusCode, 403)
  assert.equal((await call('POST', '/api/bundles/xyz/approve')).statusCode, 400)
  assert.equal((await call('POST', '/api/bundles/xyz/return', { reason: 'Không đủ căn cứ' })).statusCode, 400)
  assert.equal((await call('POST', `/api/bundles/${bundle}/approve`)).statusCode, 404)
  assert.equal((await call('POST', `/api/bundles/${bundle}/return`, { reason: 'ok' })).statusCode, 400)
  assert.equal((await call('POST', `/api/bundles/${bundle}/return`, { reason: 'Không đủ căn cứ' })).statusCode, 404)
})

test('the bundle routes pass the parts of a bundle on to approve and return', async (t) => {
  const bundle = randomUUID()
  const row = { id: randomUUID(), kind: 'quy-tac', ref: 'dv.1', body: RULES('x'), status: 'nhap', bundle, drafted_by: 'chuyenvien.an' }
  const { state, call } = await start(t, { drafts: [row], user: LD })
  assert.equal((await call('POST', `/api/bundles/${bundle}/approve`)).statusCode, 409, 'not waiting for approval')
  assert.equal((await call('POST', `/api/bundles/${bundle}/return`, { reason: 'Không đủ căn cứ' })).json().status, 'tra-ve')
  assert.equal(state.drafts[0].status, 'nhap', 'only a part waiting for approval is returned')
})

test('only the Lãnh đạo may return a bundle', async (t) => {
  const bundle = randomUUID()
  const { call } = await start(t, { drafts: [{ id: randomUUID(), kind: 'quy-tac', ref: 'dv.1', body: RULES('x'), status: 'cho-duyet', bundle, drafted_by: 'chuyenvien.an' }] })
  assert.equal((await call('POST', `/api/bundles/${bundle}/return`, { reason: 'Không đủ căn cứ', part: 'quy-tac' })).statusCode, 403)
})

test('only the Lãnh đạo may approve a bundle', async (t) => {
  const bundle = randomUUID()
  const { call } = await start(t, { drafts: [{ id: randomUUID(), kind: 'quy-tac', ref: 'dv.1', body: RULES('x'), status: 'cho-duyet', bundle, drafted_by: 'chuyenvien.an' }] })
  assert.equal((await call('POST', `/api/bundles/${bundle}/approve`)).statusCode, 403)
})

test('a draft that belongs to a bundle cannot be submitted, approved or returned on its own', async (t) => {
  const row = { id: randomUUID(), kind: 'quy-tac', ref: 'dv.1', body: RULES('x'), status: 'nhap', bundle: randomUUID(), drafted_by: 'chuyenvien.an' }
  const { state, call } = await start(t, { drafts: [row] })
  const MSG = 'Bản thảo thuộc một gói, hãy duyệt hoặc trả cả gói.'
  const refused = async (method, url, payload) => {
    const res = await call(method, url, payload)
    assert.equal(res.statusCode, 409, res.body)
    assert.equal(res.json().error ?? res.json().message, MSG)
  }
  await refused('POST', `/api/drafts/${row.id}/submit`)
  state.user = LD
  await refused('POST', `/api/drafts/${row.id}/approve`)
  await refused('POST', `/api/drafts/${row.id}/return`, { reason: 'Không đủ căn cứ' })
  assert.deepEqual(state.rpc, [])
  assert.equal(state.drafts[0].status, 'nhap')
})

const RESET = '/api/designer/services/2.000635/reset'

test('reset looks the procedure up and hands it to the definer function', async (t) => {
  const open = { id: randomUUID(), kind: 'quy-tac', ref: '2.000635', body: RULES('x'), status: 'tra-ve', drafted_by: 'chuyenvien.an' }
  const { state, call } = await start(t, { services: ['2.000635'], serviceDraft: { identifier: 'dv.1' }, drafts: [open] })
  const res = await call('POST', RESET)
  assert.equal(res.statusCode, 204, res.body)
  assert.deepEqual(state.calls.map((c) => [c.method, c.path, c.body]), [['GET', '/data/services?code=eq.2.000635&select=code', undefined], ['POST', '/data/rpc/reset_service_draft', { p_code: '2.000635' }]])
  assert.deepEqual(state.resets, ['2.000635'])
  assert.deepEqual(state.drafts, [])
})

test('reset refuses while a part waits for approval', async (t) => {
  const row = { id: randomUUID(), kind: 'quy-tac', ref: '2.000635', body: RULES('x'), status: 'cho-duyet', drafted_by: 'chuyenvien.an' }
  const { state, call } = await start(t, { services: ['2.000635'], drafts: [row] })
  const res = await call('POST', RESET)
  assert.equal(res.statusCode, 409, res.body)
  assert.equal(res.json().message, 'Bản này đang chờ Lãnh đạo Sở duyệt, chưa làm lại được.')
  assert.deepEqual(state.resets, [])
  assert.deepEqual(state.drafts, [row])
})

test('reset answers 404 for an unknown procedure and 403 for a lanh-dao-so', async (t) => {
  const { state, call } = await start(t, { services: [] })
  const res = await call('POST', RESET)
  assert.equal(res.statusCode, 404, res.body)
  assert.equal(res.json().message, 'Không tìm thấy thủ tục')
  assert.deepEqual(state.resets, [])
  assert.ok(!state.calls.some((c) => c.path === '/data/rpc/reset_service_draft'), 'an unknown code never reaches the function')
  state.user = LD
  const before = state.calls.length
  assert.equal((await call('POST', RESET)).statusCode, 403)
  assert.equal(state.calls.length, before, 'a lanh-dao-so never reaches the platform')
})

test('approving rules in force today asks for a re-check, future rules do not', async (t) => {
  const asked = []
  const body = RULES('Thời hạn đăng ký khai sinh là 60 ngày')
  // The option an answer added carries `from`; it must come out of the approval as it went in.
  body.facts[0].options.push({ value: 'khac-moi', label: 'Trường hợp mới', from: '3f2c1b8e-0000-4000-8000-000000000001' })
  const today = await start(t, { recheck: async (code) => { asked.push(code) } })
  const id = await draftSubmitted(today.call, today.state, { kind: 'quy-tac', ref: 'dv.1', body })
  assert.equal((await today.call('POST', `/api/drafts/${id}/approve`)).statusCode, 200)
  await new Promise((resolve) => setImmediate(resolve))
  assert.deepEqual(asked, ['dv.1'])
  assert.deepEqual(today.state.rules, [{ service_code: 'dv.1', body }])

  const later = await start(t, { recheck: async (code) => { asked.push(code) } })
  const future = await draftSubmitted(later.call, later.state, { kind: 'quy-tac', ref: 'dv.1', body: RULES('Thời hạn đăng ký khai sinh là 60 ngày'), effectiveFrom: TOMORROW })
  assert.equal((await later.call('POST', `/api/drafts/${future}/approve`)).statusCode, 200)
  await new Promise((resolve) => setImmediate(resolve))
  assert.deepEqual(asked, ['dv.1'], 'rules that are not in force yet leave the files alone')
})

test('a re-check that fails does not fail the approval', async (t) => {
  const { state, call } = await start(t, { recheck: async () => { throw new Error('down') } })
  const id = await draftSubmitted(call, state, { kind: 'quy-tac', ref: 'dv.1', body: RULES('Thời hạn đăng ký khai sinh là 60 ngày') })
  assert.equal((await call('POST', `/api/drafts/${id}/approve`)).statusCode, 200)
})
