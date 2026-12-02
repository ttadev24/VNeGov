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
import { citizenMessage } from './clarify.js'
import { migrateOpenQuestions } from './questionMigrate.js'

const NOW = new Date('2026-11-17T08:00:00Z')
const OLD = 'vong-tra-loi:1:old'
const LATEST = 'vong-tra-loi:2:new'
const ENV = { CLARIFY_REMIND_AFTER: 'PT5M', CLARIFY_WAIT_LIMIT: 'PT20M' }
const ASKED = '2026-11-10T03:00:00.000Z'

const question = (extra = {}) => ({ id: 'q-1', code: 'HD-4F9K-2M0A', question: 'Tôi cần giấy xác nhận tình trạng hôn nhân', context: { serviceCode: '1.001' }, status: 'moi',
  process_instance_id: 'pi-1', due_at: '2026-11-20T02:00:00.000Z', created_at: '2026-11-09T02:00:00.000Z', draft: null, drafted_by: null, merged_into: null,
  waiting_since: null, wait_no: 0, wait_expired: false, citizen_wrote_at: null, notify_email: 'dan@example.vn', mails: [], ...extra })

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
  if (op === 'not' && v === 'is.null') return row[k] != null
  if (op === 'in') return v.replace(/^\(|\)$/g, '').split(',').includes(String(row[k]))
  throw new Error(`filter ${k}=${cond} not understood`)
})

/**
 * The platform as the migration sees it: the questions and their messages, and Flowable with its process instances, the definition
 * each one follows and its open step, moving as the BPMN does. `on(call)` runs before each call and may throw to fail it.
 */
function platform({ rows = [question()], messages = [], instances = { 'pi-1': { def: OLD, task: 'phan-loai' } }, on } = {}) {
  const state = { rows, messages, instances: structuredClone(instances), started: [], completed: [], deleted: [], calls: [], nextPid: 100, nextId: 500 }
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
    if (base === '/workflow/repository/process-definitions' && method === 'GET') {
      const params = new URLSearchParams(query)
      return { data: params.get('key') === 'vong-tra-loi' && params.get('latest') === 'true' ? [{ id: LATEST }] : [] }
    }
    if (base === '/workflow/runtime/process-instances' && method === 'POST') {
      const id = `pi-${state.nextPid++}`
      const variables = Object.fromEntries(body.variables.map((v) => [v.name, v.value]))
      state.instances[id] = { def: LATEST, task: 'phan-loai' }
      state.started.push({ id, key: body.processDefinitionKey, businessKey: body.businessKey, variables })
      return { id }
    }
    if (base.startsWith('/workflow/runtime/process-instances/')) {
      const id = decodeURIComponent(base.split('/').pop())
      if (!state.instances[id]) throw new HttpError(404, 'Nền tảng từ chối yêu cầu')
      if (method === 'GET') return { id, processDefinitionId: state.instances[id].def }
      if (method === 'DELETE') { delete state.instances[id]; state.deleted.push(id); return null }
    }
    if (path === '/workflow/query/tasks') {
      const key = state.instances[body.processInstanceId]?.task
      if (!key || (body.taskDefinitionKey && body.taskDefinitionKey !== key)) return { data: [] }
      return { data: [{ id: `task-${body.processInstanceId}-${key}`, taskDefinitionKey: key }] }
    }
    if (path.startsWith('/workflow/runtime/tasks/') && method === 'POST') {
      const [, pid, key] = /^task-(pi-\d+)-(.+)$/.exec(path.split('/').pop())
      if (state.instances[pid]?.task !== key) throw Object.assign(new HttpError(502, 'Nền tảng từ chối yêu cầu'), { detail: 'POST -> 404' })
      const variables = Object.fromEntries(body.variables.map((v) => [v.name, v.value]))
      state.completed.push({ pid, key, variables })
      state.instances[pid].task = NEXT[key](variables)
      return null
    }
    throw new Error(`unexpected ${method} ${path}`)
  }
  return { gw, state }
}

const logger = () => {
  const lines = []
  const at = (level) => (obj, msg) => lines.push({ level, obj, msg })
  return { lines, log: { info: at('info'), warn: at('warn'), error: at('error') } }
}
const migrate = (gw, extra = {}) => migrateOpenQuestions({ gw, token: 't', env: ENV, now: () => NOW, ...extra })
const flowableWrites = (state) => state.calls.filter((c) => c.path.startsWith('/workflow') && c.method !== 'GET' && c.path !== '/workflow/query/tasks')
const dataWrites = (state) => state.calls.filter((c) => c.path.startsWith('/data') && c.method !== 'GET')

test('a new question gets a fresh instance at the classify step and its old instance goes', async () => {
  const { gw, state } = platform()
  assert.deepEqual(await migrate(gw), { moved: 1, skipped: 0 })
  assert.deepEqual(state.started, [{ id: 'pi-100', key: 'vong-tra-loi', businessKey: 'q-1', variables: { code: 'HD-4F9K-2M0A', serviceCode: '1.001' } }])
  assert.deepEqual(state.completed, [])
  assert.equal(state.rows[0].process_instance_id, 'pi-100')
  assert.equal(state.instances['pi-100'].task, 'phan-loai')
  assert.deepEqual(state.deleted, ['pi-1'])
})

test('a question being drafted is classified to draft and waits at soan with its draft as it was', async () => {
  const draft = { title: 'Nháp', text: 'Bản nháp đang có' }
  const row = question({ status: 'dang-soan', draft, drafted_by: 'chuyenvien.an' })
  const { gw, state } = platform({ rows: [structuredClone(row)], instances: { 'pi-1': { def: OLD, task: 'soan' } } })
  assert.deepEqual(await migrate(gw), { moved: 1, skipped: 0 })
  assert.deepEqual(state.completed, [{ pid: 'pi-100', key: 'phan-loai', variables: { action: 'draft' } }])
  assert.equal(state.instances['pi-100'].task, 'soan')
  assert.deepEqual(state.rows[0], { ...row, process_instance_id: 'pi-100' })
  assert.deepEqual(state.deleted, ['pi-1'])
})

test('a question waiting for approval is classified and submitted and waits at duyet', async () => {
  const row = question({ status: 'cho-duyet', draft: { title: 'Nháp', text: 'Đã trình' } })
  const { gw, state } = platform({ rows: [structuredClone(row)], instances: { 'pi-1': { def: OLD, task: 'duyet' } } })
  assert.deepEqual(await migrate(gw), { moved: 1, skipped: 0 })
  assert.deepEqual(state.completed, [
    { pid: 'pi-100', key: 'phan-loai', variables: { action: 'draft' } },
    { pid: 'pi-100', key: 'soan', variables: { next: 'submit' } },
  ])
  assert.equal(state.instances['pi-100'].task, 'duyet')
  assert.deepEqual(state.rows[0], { ...row, process_instance_id: 'pi-100' })
})

test('a question waiting for the citizen enters the wait with its clock, a start and a first wait number', async () => {
  const row = question({ status: 'cho-dan' })
  const { gw, state } = platform({ rows: [structuredClone(row)], instances: { 'pi-1': { def: OLD, task: 'soan' } } })
  assert.deepEqual(await migrate(gw), { moved: 1, skipped: 0 })
  assert.deepEqual(state.completed, [
    { pid: 'pi-100', key: 'phan-loai', variables: { action: 'clarify' } },
    { pid: 'pi-100', key: 'lam-ro', variables: { outcome: 'ask', remindAfter: 'PT5M', waitLimit: 'PT20M', remindDue: false, waitExpired: false } },
  ])
  assert.equal(state.instances['pi-100'].task, 'cho-nguoi-dan')
  assert.deepEqual(state.rows[0], { ...row, process_instance_id: 'pi-100', waiting_since: NOW.toISOString(), wait_no: 1 })
  assert.deepEqual(state.deleted, ['pi-1'])
})

test('a wait from before the stage starts at the last message of the department, as the old reply counted the wait', async () => {
  const messages = [
    { id: 7, question_id: 'q-1', sender: 'so', body: 'Bạn kết hôn lần nào chưa?', at: '2026-11-08T03:00:00.000Z' },
    { id: 8, question_id: 'q-1', sender: 'dan', body: 'Tôi chưa rõ câu hỏi', at: '2026-11-09T03:00:00.000Z' },
    { id: 9, question_id: 'q-1', sender: 'so', body: 'Trước đây bạn đã từng kết hôn chưa?', at: ASKED },
    { id: 10, question_id: 'q-2', sender: 'so', body: 'Câu của người khác', at: '2026-11-16T03:00:00.000Z' },
  ]
  const { gw, state } = platform({ rows: [question({ status: 'cho-dan' })], messages, instances: { 'pi-1': { def: OLD, task: 'soan' } } })
  assert.deepEqual(await migrate(gw), { moved: 1, skipped: 0 })
  assert.equal(state.rows[0].waiting_since, ASKED)
  assert.equal(state.rows[0].wait_no, 1)
})

test('a wait that already has a start and a number keeps both', async () => {
  const row = question({ status: 'cho-dan', waiting_since: ASKED, wait_no: 2 })
  const { gw, state } = platform({ rows: [structuredClone(row)], instances: { 'pi-1': { def: OLD, task: 'cho-nguoi-dan' } } })
  assert.deepEqual(await migrate(gw), { moved: 1, skipped: 0 })
  assert.deepEqual(state.rows[0], { ...row, process_instance_id: 'pi-100' })
})

test('a waiting question keeps the unanswered message of the department and takes the citizen answer on the new stage', async () => {
  const asked = { id: 7, question_id: 'q-1', sender: 'so', body: 'Trước đây bạn đã từng kết hôn chưa?', at: ASKED, options: null, fact_id: null }
  const { gw, state } = platform({ rows: [question({ status: 'cho-dan' })], messages: [structuredClone(asked)], instances: { 'pi-1': { def: OLD, task: 'soan' } } })
  await migrate(gw)
  assert.deepEqual(state.messages, [asked])
  assert.deepEqual(state.calls.filter((c) => c.path.startsWith('/data/question_messages') && c.method !== 'GET'), [])
  const later = new Date(NOW.getTime() + 3_600_000)
  await citizenMessage({ gw, token: 't', code: 'HD-4F9K-2M0A', text: 'Tôi đã ly hôn năm 2020', now: () => later })
  assert.equal(state.rows[0].status, 'lam-ro')
  assert.equal(state.instances['pi-100'].task, 'lam-ro')
  assert.equal(state.messages.length, 2)
})

test('a question taken into Làm rõ on the old definition, while the app was starting, waits at lam-ro with its row as it was', async () => {
  // The old definition has no clarify branch: the officer's step took its process to soan.
  const row = question({ status: 'lam-ro', drafted_by: 'chuyenvien.an' })
  const { gw, state } = platform({ rows: [structuredClone(row)], instances: { 'pi-1': { def: OLD, task: 'soan' } } })
  assert.deepEqual(await migrate(gw), { moved: 1, skipped: 0 })
  assert.deepEqual(state.completed, [{ pid: 'pi-100', key: 'phan-loai', variables: { action: 'clarify' } }])
  assert.equal(state.instances['pi-100'].task, 'lam-ro')
  assert.deepEqual(state.rows[0], { ...row, process_instance_id: 'pi-100' })
  assert.deepEqual(state.deleted, ['pi-1'])
})

test('a question already on the latest definition is left alone', async () => {
  const row = question({ status: 'dang-soan' })
  const { gw, state } = platform({ rows: [structuredClone(row)], instances: { 'pi-1': { def: LATEST, task: 'soan' } } })
  assert.deepEqual(await migrate(gw), { moved: 0, skipped: 0 })
  assert.deepEqual(flowableWrites(state), [])
  assert.deepEqual(dataWrites(state), [])
  assert.deepEqual(state.rows[0], row)
})

test('a second run moves nothing and writes nothing', async () => {
  const rows = [question(), question({ id: 'q-2', code: 'HD-AAAA-BBBB', status: 'cho-dan', process_instance_id: 'pi-2' })]
  const { gw, state } = platform({ rows, instances: { 'pi-1': { def: OLD, task: 'phan-loai' }, 'pi-2': { def: OLD, task: 'soan' } } })
  assert.deepEqual(await migrate(gw), { moved: 2, skipped: 0 })
  const after = structuredClone(state.rows)
  const calls = state.calls.length
  assert.deepEqual(await migrate(gw), { moved: 0, skipped: 0 })
  assert.deepEqual(state.rows, after)
  assert.deepEqual(flowableWrites({ calls: state.calls.slice(calls) }), [])
  assert.deepEqual(dataWrites({ calls: state.calls.slice(calls) }), [])
})

test('answered, closed and unlinked questions are not read for a move', async () => {
  const rows = [question({ status: 'da-tra-loi' }), question({ id: 'q-2', status: 'da-dong', process_instance_id: 'pi-2' }), question({ id: 'q-3', process_instance_id: null })]
  const { gw, state } = platform({ rows, instances: { 'pi-1': { def: OLD, task: 'duyet' }, 'pi-2': { def: OLD, task: 'soan' } } })
  assert.deepEqual(await migrate(gw), { moved: 0, skipped: 0 })
  assert.deepEqual(flowableWrites(state), [])
  assert.deepEqual(dataWrites(state), [])
})

test('a new instance that cannot start leaves the old one and the row as they were, and the other questions still move', async () => {
  const rows = [question(), question({ id: 'q-2', code: 'HD-AAAA-BBBB', status: 'dang-soan', process_instance_id: 'pi-2' })]
  const before = structuredClone(rows)
  let failed = false
  const on = ({ method, path }) => {
    if (method === 'POST' && path === '/workflow/runtime/process-instances' && !failed) { failed = true; throw new HttpError(502, 'Nền tảng từ chối yêu cầu') }
  }
  const { gw, state } = platform({ rows, instances: { 'pi-1': { def: OLD, task: 'phan-loai' }, 'pi-2': { def: OLD, task: 'soan' } }, on })
  const { lines, log } = logger()
  assert.deepEqual(await migrate(gw, { log }), { moved: 1, skipped: 1 })
  assert.deepEqual(state.rows[0], before[0])
  assert.deepEqual(state.instances['pi-1'], { def: OLD, task: 'phan-loai' })
  assert.equal(state.rows[1].process_instance_id, 'pi-100')
  assert.deepEqual(state.deleted, ['pi-2'])
  assert.ok(lines.some((l) => l.level === 'error' && l.obj.code === 'HD-4F9K-2M0A'))
})

test('a step that fails on the new instance deletes the new instance and leaves the old one and the row', async () => {
  const row = question({ status: 'cho-duyet' })
  const on = ({ method, path }) => {
    if (method === 'POST' && path.endsWith('-soan')) throw new HttpError(502, 'Nền tảng từ chối yêu cầu')
  }
  const { gw, state } = platform({ rows: [structuredClone(row)], instances: { 'pi-1': { def: OLD, task: 'duyet' } }, on })
  const { log } = logger()
  assert.deepEqual(await migrate(gw, { log }), { moved: 0, skipped: 1 })
  assert.deepEqual(state.deleted, ['pi-100'])
  assert.deepEqual(state.instances['pi-1'], { def: OLD, task: 'duyet' })
  assert.deepEqual(state.rows[0], row)
})

test('a question that an officer moved while it was migrating keeps its old instance and the new one goes', async () => {
  const row = question()
  const on = ({ method, path, state }) => {
    // The officer classifies the question on the old instance between the read and the write.
    if (method === 'POST' && path === '/workflow/runtime/process-instances') Object.assign(state.rows[0], { status: 'dang-soan' })
  }
  const { gw, state } = platform({ rows: [structuredClone(row)], on })
  const { log } = logger()
  assert.deepEqual(await migrate(gw, { log }), { moved: 0, skipped: 1 })
  assert.equal(state.rows[0].process_instance_id, 'pi-1')
  assert.deepEqual(state.deleted, ['pi-100'])
  assert.ok(state.instances['pi-1'])
})

test('an old instance that cannot be deleted after the move is logged and the question counts as moved', async () => {
  const on = ({ method, path }) => {
    if (method === 'DELETE' && path.endsWith('/pi-1')) throw new HttpError(502, 'Nền tảng từ chối yêu cầu')
  }
  const { gw, state } = platform({ on })
  const { lines, log } = logger()
  assert.deepEqual(await migrate(gw, { log }), { moved: 1, skipped: 0 })
  assert.equal(state.rows[0].process_instance_id, 'pi-100')
  assert.ok(state.instances['pi-100'])
  assert.ok(lines.some((l) => l.level === 'error' && l.obj.code === 'HD-4F9K-2M0A'))
})

test('the logs name the question by its code and never carry its address or its text', async () => {
  const on = ({ method, path }) => {
    if (method === 'POST' && path === '/workflow/runtime/process-instances') throw Object.assign(new HttpError(502, 'Nền tảng từ chối yêu cầu'), { detail: 'POST -> 400 dan@example.vn' })
  }
  const { gw } = platform({ on })
  const { lines, log } = logger()
  await migrate(gw, { log })
  assert.ok(lines.length > 0)
  const text = JSON.stringify(lines)
  assert.ok(!text.includes('dan@example.vn'))
  assert.ok(!text.includes('Tôi cần giấy'))
})

test('a row write that went through but whose answer was lost keeps the new instance', async () => {
  const on = ({ method, path, body, state }) => {
    if (method === 'PATCH' && path.startsWith('/data/questions')) {
      Object.assign(state.rows[0], body)
      throw new HttpError(502, 'Nền tảng từ chối yêu cầu')
    }
  }
  const { gw, state } = platform({ on })
  assert.deepEqual(await migrate(gw, { log: logger().log }), { moved: 1, skipped: 0 })
  assert.equal(state.rows[0].process_instance_id, 'pi-100')
  assert.ok(state.instances['pi-100'])
  assert.deepEqual(state.deleted, ['pi-1'])
})

test('a row write whose outcome cannot be read keeps the new instance, so the row never points at a deleted one', async () => {
  const on = ({ method, path }) => {
    if (path.startsWith('/data/questions') && (method === 'PATCH' || path.includes('select=process_instance_id'))) throw new HttpError(502, 'Nền tảng từ chối yêu cầu')
  }
  const { gw, state } = platform({ on })
  const { lines, log } = logger()
  assert.deepEqual(await migrate(gw, { log }), { moved: 0, skipped: 1 })
  assert.ok(state.instances['pi-100'])
  assert.ok(state.instances['pi-1'])
  assert.deepEqual(state.deleted, [])
  assert.ok(lines.some((l) => l.level === 'error' && l.obj.code === 'HD-4F9K-2M0A'))
})
