// SPDX-License-Identifier: Apache-2.0
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildApp } from './index.js'
import { HttpError } from './forms.js'

const DEF = { id: 'dich-vu:1:1', key: 'dich-vu', name: 'Dịch vụ thử' }
const fields = [
  { id: 'kind', name: 'Loại', writable: true, required: true, type: 'enum', enumValues: [{ id: 'a', name: 'A' }] },
  { id: 'title', name: 'Nội dung', writable: true, required: true, type: 'string' },
  { id: 'note', name: 'Ghi chú', writable: true, type: 'string' },
]

async function fixture(t, options = {}) {
  const state = {
    writes: [], user: { username: 'dan.an', roles: ['citizen'], wardCode: null, token: 'user' },
    task: { id: 't1', taskDefinitionKey: 'review', processInstanceId: 'p1', assignee: null, name: 'Cán bộ duyệt' },
    vars: { initiator: 'dan.an', kind: 'a', title: 'Hồ sơ thử' },
    ...options,
  }
  const app = await buildApp({ logger: false,
    verifyUser: async (header) => { if (!header) throw new HttpError(401, 'Chưa đăng nhập'); return state.user },
    bffToken: async () => 'service',
    draftForm: async () => ({ kind: 'a', title: 'Hồ sơ thử' }),
    putFile: async () => {},
    getFile: async () => new Response('%PDF-test', { headers: { 'Content-Type': 'application/pdf' } }),
    gw: async (_token, path, opts = {}) => {
      if (opts.method && opts.method !== 'GET') state.writes.push({ path, ...opts })
      if (path.includes('/identitylinks')) return [{ type: 'candidate', group: path.includes('process-definitions') ? 'citizen' : 'officer' }]
      if (path.startsWith('/workflow/repository/process-definitions?')) return { total: 1, data: [DEF] }
      if (path.startsWith('/workflow/repository/process-definitions/')) return DEF
      if (path.startsWith('/workflow/form/form-data?processDefinitionId')) return { formProperties: fields }
      if (path.startsWith('/workflow/form/form-data?taskId')) return { formProperties: [
        { id: 'decision', name: 'Quyết định', type: 'enum', writable: true, required: true, enumValues: [{ id: 'duyet' }, { id: 'tu-choi' }] },
        { id: 'comment', name: 'Ý kiến', type: 'string', writable: true },
      ] }
      if (path.endsWith('/variables')) return Object.entries(state.vars).map(([name, value]) => ({ name, value }))
      if (path === '/workflow/runtime/tasks/t1') return opts.method ? null : state.task
      if (path === '/workflow/runtime/process-instances/p1') return { processDefinitionId: DEF.id, processDefinitionName: DEF.name }
      if (path === '/workflow/runtime/process-instances' && opts.method === 'POST') return { id: 'p1', processDefinitionKey: DEF.key }
      if (path === '/data/requests') return [{ id: 1, ...opts.body }]
      if (path.startsWith('/data/requests?')) return state.requests ?? []
      if (path.startsWith('/workflow/history/historic-process-instances/')) return { processDefinitionName: DEF.name }
      if (path.startsWith('/workflow/history/historic-variable-instances?')) {
        const id = new URLSearchParams(path.split('?')[1]).get('processInstanceId')
        return { data: Object.entries(state.variablesByProcess?.[id] ?? state.vars).map(([name, value]) => ({ variable: { name, value } })) }
      }
      if (path.startsWith('/workflow/runtime/tasks?')) return { data: [state.task] }
      if (path === '/workflow/query/tasks') return { data: state.queryTasks ?? [] }
      if (path.startsWith('/data/document_list')) return state.documents ?? []
      if (path === '/data/rpc/verify_document') return { status: 'khong-ton-tai' }
      if (path === '/data/rpc/revoke_document') return null
      throw new Error(`Unexpected gateway request: ${path}`)
    },
  })
  t.after(() => app.close())
  const call = (url, payload, method = 'POST') => app.inject({ method, url, headers: { authorization: 'Bearer test' }, ...(payload === undefined ? {} : { payload }) })
  return { app, state, call }
}

test('/api/me returns the roles and the ward of the officer, and needs a login', async (t) => {
  const { app, state, call } = await fixture(t)
  assert.equal((await app.inject({ method: 'GET', url: '/api/me' })).statusCode, 401)
  state.user = { username: 'canbo.saigon', roles: ['officer'], wardCode: '26740', token: 'user' }
  assert.deepEqual((await call('/api/me', undefined, 'GET')).json(), { username: 'canbo.saigon', roles: ['officer'], wardCode: '26740' })
})

test('catalog hides disallowed processes and draft keeps its response contract', async (t) => {
  const { state, call } = await fixture(t)
  assert.equal((await call('/api/processes', undefined, 'GET')).json().length, 1)
  const draft = await call('/api/agent/draft', { processId: DEF.id, text: 'Em cần làm thủ tục' })
  assert.deepEqual(draft.json(), { kind: 'a', title: 'Hồ sơ thử' })
  assert.equal((await call('/api/agent/draft', { processId: DEF.id, text: '' })).statusCode, 400)
  state.user = { username: 'canbo.saigon', roles: ['officer'], wardCode: '26740', token: 'user' }
  assert.deepEqual((await call('/api/processes', undefined, 'GET')).json(), [])
  assert.equal((await call('/api/agent/draft', { processId: DEF.id, text: 'x' })).statusCode, 403)
})

test('request creation ignores injected initiator and rejects an incomplete form', async (t) => {
  const { state, call } = await fixture(t)
  const created = await call('/api/requests', { processId: DEF.id, values: { kind: 'a', title: 'Hồ sơ thử', initiator: 'dan.binh' } })
  assert.equal(created.statusCode, 200, created.body)
  const variables = state.writes.find((w) => w.path === '/workflow/runtime/process-instances').body.variables
  assert.equal(variables.find((v) => v.name === 'initiator').value, 'dan.an')
  assert.equal((await call('/api/requests', { processId: DEF.id, values: { kind: 'a' } })).statusCode, 400)
  assert.equal((await call('/api/requests', { processId: DEF.id, values: { kind: 'khac', title: 'x' } })).statusCode, 400)
})

test('request list drops a forged process link', async (t) => {
  const { call } = await fixture(t, {
    requests: [{ id: 1, process_instance_id: 'p1', title: 'Cũ' }, { id: 2, process_instance_id: 'p2', title: 'Giả mạo' }],
    variablesByProcess: { p1: { initiator: 'dan.an', title: 'Mới' }, p2: { initiator: 'dan.binh', title: 'Bí mật' } },
  })
  const res = await call('/api/requests', undefined, 'GET')
  assert.equal(res.statusCode, 200, res.body)
  assert.equal(res.json().length, 1)
  assert.equal(res.json()[0].title, 'Mới')
  assert.equal(res.body.includes('Bí mật'), false)
})

test('only candidate officers complete a task, and the completion records who did it', async (t) => {
  const { state, call } = await fixture(t)
  assert.equal((await call('/api/tasks/t1', { values: { decision: 'duyet' } })).statusCode, 403)
  state.user = { username: 'canbo.saigon', roles: ['officer'], wardCode: '26740', token: 'user' }
  assert.equal((await call('/api/tasks/t1', { values: { decision: 'ok' } })).statusCode, 400)
  assert.equal((await call('/api/tasks/t1', { values: { decision: 'duyet' } })).statusCode, 200)
  const done = state.writes.find((w) => w.path === '/workflow/runtime/tasks/t1').body.variables
  assert.deepEqual(done.map((v) => [v.name, v.value]), [['decision', 'duyet'], ['review_by', 'canbo.saigon']])
})

test('task lists return distinct tasks with the filer', async (t) => {
  const { call } = await fixture(t, {
    user: { username: 'canbo.saigon', roles: ['officer'], wardCode: '26740', token: 'user' },
    queryTasks: [{ id: 't1', taskDefinitionKey: 'review', name: 'Duyệt', variables: [{ name: 'title', value: 'Hồ sơ thử' }, { name: 'initiator', value: 'dan.an' }] }],
  })
  const tasks = await call('/api/tasks', undefined, 'GET')
  assert.equal(tasks.statusCode, 200, tasks.body)
  assert.equal(tasks.json().length, 1)
  assert.equal(tasks.json()[0].initiator, 'dan.an')
  const detail = await call('/api/tasks/t1', undefined, 'GET')
  assert.equal(detail.statusCode, 200, detail.body)
  assert.equal(detail.json().initiator, 'dan.an')
})

test('only officers revoke a document; the verify route is public and rejects malformed ids', async (t) => {
  const { app, state, call } = await fixture(t, { documents: [{ id: 'b6a1c0de-0000-4000-8000-000000000001', status: 'hop-le' }] })
  const id = 'b6a1c0de-0000-4000-8000-000000000001'
  assert.equal((await call(`/api/documents/${id}/revoke`, { reason: 'x' })).statusCode, 403)
  state.user = { username: 'canbo.saigon', roles: ['officer'], wardCode: '26740', token: 'user' }
  assert.equal((await call(`/api/documents/${id}/revoke`, {})).statusCode, 400)
  assert.equal((await call(`/api/documents/${id}/revoke`, { reason: 'Nhập sai' })).statusCode, 200)
  assert.deepEqual(state.writes.at(-1).body.p, { id, reason: 'Nhập sai', actor: 'canbo.saigon' })
  assert.equal((await app.inject({ method: 'GET', url: `/public/verify/${id}` })).json().status, 'khong-ton-tai')
  assert.equal((await app.inject({ method: 'GET', url: '/public/verify/not-a-uuid' })).json().status, 'khong-ton-tai')
})
