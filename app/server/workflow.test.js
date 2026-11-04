// SPDX-License-Identifier: Apache-2.0
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildApp } from './index.js'
import { HttpError } from './forms.js'

const DEF = { id: 'dich-vu:1:1', key: 'dich-vu', name: 'Dịch vụ thử' }
const SERVICE = { code: '1.001193', name: 'Đăng ký khai sinh', jurisdiction: 'noi-cu-tru', process_key: 'svc-1-001193',
  jsonld: { documentsRequired: [{ name: 'Tờ khai', required: true }], offers: { price: 0 }, processingTime: 'P1D' } }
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
      if (path.startsWith('/data/services?')) return [SERVICE]
      if (path.startsWith('/data/areas?')) return path.endsWith('code=eq.26740') ? [{ code: '26740' }] : []
      if (path === '/data/requests') return [{ id: 1, ...opts.body }]
      if (path.startsWith('/data/requests?')) return state.requests ?? []
      if (path.startsWith('/workflow/history/historic-process-instances/')) return { processDefinitionName: DEF.name, ...state.hist }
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

const filing = { serviceCode: SERVICE.code, wardCode: '26740', values: { kind: 'a', title: 'Hồ sơ thử' } }

test('services list carries the form and the public list does not', async (t) => {
  const { app, call } = await fixture(t)
  const [svc] = (await call('/api/services', undefined, 'GET')).json()
  assert.deepEqual([svc.code, svc.price, svc.processingTime, svc.processKey, svc.form.length], ['1.001193', 0, 'P1D', 'svc-1-001193', fields.length])
  const [pub] = (await app.inject({ method: 'GET', url: '/public/services' })).json()
  assert.equal(pub.code, '1.001193')
  assert.equal('form' in pub, false)
})

test('start requires a known wardCode', async (t) => {
  const { state, call } = await fixture(t)
  for (const wardCode of [undefined, '00000', 'abc', 26740]) {
    const res = await call('/api/requests', { ...filing, wardCode })
    assert.equal(res.statusCode, 400, res.body)
    assert.equal(res.json().message, 'Phường/xã không hợp lệ')
  }
  assert.equal(state.writes.length, 0)
})

test('start variables include wardCode and serviceCode, and the initiator cannot be forged', async (t) => {
  const { state, call } = await fixture(t)
  const res = await call('/api/requests', { ...filing, values: { ...filing.values, initiator: 'dan.binh', wardCode: '99999' } })
  assert.equal(res.statusCode, 200, res.body)
  assert.deepEqual(res.json(), { id: 1, processInstanceId: 'p1' })
  const variables = Object.fromEntries(state.writes.find((w) => w.path === '/workflow/runtime/process-instances').body.variables.map((v) => [v.name, v.value]))
  assert.deepEqual([variables.wardCode, variables.serviceCode, variables.initiator], ['26740', '1.001193', 'dan.an'])
  assert.deepEqual(state.writes.find((w) => w.path === '/data/requests').body,
    { process_instance_id: 'p1', process_key: 'svc-1-001193', service_code: '1.001193', ward_code: '26740', title: 'Đăng ký khai sinh' })
  assert.equal((await call('/api/requests', { ...filing, values: { kind: 'a' } })).statusCode, 400)
  assert.equal((await call('/api/requests', { ...filing, values: { kind: 'khac', title: 'x' } })).statusCode, 400)
})

test('draft returns values but writes nothing', async (t) => {
  const { state, call } = await fixture(t)
  const draft = await call('/api/requests/draft', { serviceCode: SERVICE.code, conversation: 'Em cần làm khai sinh' })
  assert.deepEqual(draft.json(), { values: { kind: 'a', title: 'Hồ sơ thử' } })
  assert.equal((await call('/api/requests/draft', { serviceCode: SERVICE.code, conversation: '' })).statusCode, 400)
  assert.equal(state.writes.length, 0)
  state.user = { username: 'canbo.saigon', roles: ['officer'], wardCode: '26740', token: 'user' }
  assert.equal((await call('/api/requests/draft', { serviceCode: SERVICE.code, conversation: 'x' })).statusCode, 403)
})

test('citizen sees only own requests, with status and officer comment', async (t) => {
  const { state, call } = await fixture(t, {
    requests: [{ id: 1, process_instance_id: 'p1', title: 'Đăng ký khai sinh' }, { id: 2, process_instance_id: 'p2', title: 'Giả mạo' }],
    variablesByProcess: { p1: { initiator: 'dan.an' }, p2: { initiator: 'dan.binh', comment: 'Bí mật' } },
  })
  const res = await call('/api/requests', undefined, 'GET')
  assert.equal(res.statusCode, 200, res.body)
  assert.deepEqual(res.json().map((r) => [r.id, r.status]), [[1, 'dang-xu-ly']])
  assert.equal(res.body.includes('Bí mật'), false)

  state.task = { ...state.task, taskDefinitionKey: 'supplement' }
  state.variablesByProcess.p1 = { initiator: 'dan.an', comment: 'Thiếu tờ khai' }
  assert.deepEqual((await call('/api/requests', undefined, 'GET')).json().map((r) => [r.status, r.comment]), [['can-bo-sung', 'Thiếu tờ khai']])

  state.hist = { endTime: '2026-11-04T00:00:00Z' }
  state.variablesByProcess.p1 = { initiator: 'dan.an', decision: 'duyet' }
  assert.equal((await call('/api/requests', undefined, 'GET')).json()[0].status, 'da-duyet')
  state.variablesByProcess.p1 = { initiator: 'dan.an', decision: 'tu-choi' }
  assert.equal((await call('/api/requests', undefined, 'GET')).json()[0].status, 'tu-choi')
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
