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
import { buildApp } from '../index.js'
import { HttpError } from '../forms.js'
import { createSigner } from '../speechToken.js'
import { spokenSentences } from '../speech.js'

const NOW = new Date('2026-11-06T09:00:00Z') // Friday 16:00 in Asia/Ho_Chi_Minh
const DEF = { id: 'dich-vu:1:1', key: 'dich-vu', name: 'Dịch vụ thử' }
const SERVICE = { code: '1.001193', name: 'Đăng ký khai sinh', jurisdiction: 'noi-cu-tru', process_key: 'svc-1-001193',
  jsonld: { 'x:fields': [{ id: 'title', type: 'text' }, { id: 'proof', type: 'file' }, { id: 'proof2', type: 'file' }], documentsRequired: [{ name: 'Tờ khai', required: true }], offers: { price: 0 }, processingTime: 'P1D' } }
const fields = [
  { id: 'kind', name: 'Loại', writable: true, required: true, type: 'enum', enumValues: [{ id: 'a', name: 'A' }] },
  { id: 'title', name: 'Nội dung', writable: true, required: true, type: 'string' },
  { id: 'note', name: 'Ghi chú', writable: true, type: 'string' },
]

// Staff users of ward 26740, one per role.
const ward = { wardCode: '26740', token: 'user' }
const motcua = { username: 'motcua.saigon', roles: ['mot-cua'], ...ward }
const congchuc = { username: 'congchuc.saigon', roles: ['cong-chuc'], ...ward }
const lanhdao = { username: 'lanhdao.saigon', roles: ['lanh-dao'], ...ward }
// The candidate group of each generated step; anything else is a pre-M04 task with the retired officer group.
const ROLE_OF = { 'tiep-nhan': 'mot-cua', 'tham-dinh': 'cong-chuc', 'tham-tra': 'cong-chuc', 'xac-minh': 'cong-chuc', 'xem-xet': 'lanh-dao', 'ky-duyet': 'lanh-dao', ky: 'lanh-dao', 'tra-ket-qua': 'mot-cua' }
// Every decision of every step, so that only the BFF can reject a decision of another step.
const ALL_DECISIONS = ['chuyen-tiep', 'tra-lai', 'xac-minh', 'tu-choi', 'xong', 'duyet', 'tra-ve', 'da-tra']
const flowVar = (xacMinh = null) => JSON.stringify({ buoc: [{ ma: 'tiep-nhan', vai: 'mot-cua', so_gio: 2 }, { ma: 'tham-dinh', vai: 'cong-chuc', so_gio: 3.5 },
  { ma: 'ky', vai: 'lanh-dao', so_gio: 2 }], xacMinh })
// Two clerks and two leaders, so the rules cannot lean on the step names of the default flow; the hand-over step is added.
const fiveSteps = (xacMinh = null) => JSON.stringify({ buoc: [{ ma: 'tiep-nhan', vai: 'mot-cua', so_gio: 1 }, { ma: 'tham-dinh', vai: 'cong-chuc', so_gio: 2 },
  { ma: 'tham-tra', vai: 'cong-chuc', so_gio: 1.5 }, { ma: 'xem-xet', vai: 'lanh-dao', so_gio: 1 }, { ma: 'ky-duyet', vai: 'lanh-dao', so_gio: 2 }], xacMinh })

async function fixture(t, options = {}) {
  const state = {
    writes: [], fileKeys: [], putKeys: [], areaPaths: [], user: { username: 'dan.an', roles: ['citizen'], wardCode: null, token: 'user' },
    // Opened Friday 09:00 local time; the case is due Monday 09:00.
    task: { id: 't1', taskDefinitionKey: 'tham-dinh', processInstanceId: 'p1', assignee: null, name: 'Thẩm định', createTime: '2026-11-06T02:00:00.000Z' },
    vars: { initiator: 'dan.an', kind: 'a', title: 'Hồ sơ thử', wardCode: '26740', flow: flowVar(), deadlineAt: '2026-11-09T02:00:00.000Z', xac_minh_da_cong: false },
    ...options,
  }
  const app = await buildApp({ logger: options.logger ?? false, now: () => NOW,
    verifyUser: async (header) => { if (!header) throw new HttpError(401, 'Chưa đăng nhập'); return state.user },
    bffToken: async () => 'service',
    signer: options.signer,
    status: options.status,
    draftForm: async () => ({ kind: 'a', title: 'Hồ sơ thử' }),
    putFile: async (key) => { state.putKeys.push(key) },
    getFile: async (key) => { state.fileKeys.push(key); return new Response('%PDF-test', { headers: { 'Content-Type': 'application/pdf' } }) },
    gw: async (_token, path, opts = {}) => {
      if (opts.method && opts.method !== 'GET') state.writes.push({ path, ...opts })
      if (path.includes('/identitylinks')) return [{ type: 'candidate', group: path.includes('process-definitions') ? 'citizen' : ROLE_OF[state.task.taskDefinitionKey] ?? 'officer' }]
      if (path.startsWith('/workflow/repository/process-definitions?')) return { total: 1, data: [DEF] }
      if (path.startsWith('/workflow/repository/process-definitions/')) return DEF
      if (path.startsWith('/workflow/form/form-data?processDefinitionId')) return { formProperties: fields }
      if (path.startsWith('/workflow/form/form-data?taskId')) return { formProperties: state.task.taskDefinitionKey === 'supplement' ? fields : [
        { id: 'decision', name: 'Quyết định', type: 'enum', writable: true, required: true, enumValues: ALL_DECISIONS.map((id) => ({ id })) },
        { id: 'comment', name: 'Ý kiến', type: 'string', writable: true },
      ] }
      if (path.endsWith('/variables')) return Object.entries(state.vars).map(([name, value]) => (value?.type ? { name, ...value } : { name, value }))
      if (path === '/workflow/runtime/tasks/t1') return opts.method ? null : state.task
      if (path === '/workflow/runtime/process-instances/p1') return { processDefinitionId: DEF.id, processDefinitionName: DEF.name }
      if (path === '/workflow/runtime/process-instances' && opts.method === 'POST') return { id: 'p1', processDefinitionKey: DEF.key }
      if (path.startsWith('/data/services?')) return [SERVICE]
      if (path.startsWith('/data/areas?select=code,name')) { state.areaPaths.push(path); return state.areas ?? [] }
      if (path.startsWith('/data/areas?')) return path.endsWith('code=eq.26740') ? [{ code: '26740' }] : []
      if (path === '/data/requests') return [{ id: 1, ...opts.body }]
      if (path.startsWith('/data/requests?')) return state.requests ?? []
      if (path.startsWith('/workflow/history/historic-task-instances?')) return { data: state.finishedTasks ?? [] }
      if (path.startsWith('/workflow/history/historic-process-instances/')) return { processDefinitionName: DEF.name, ...state.hist }
      if (path.startsWith('/workflow/history/historic-variable-instances?')) {
        const id = new URLSearchParams(path.split('?')[1]).get('processInstanceId')
        return { data: Object.entries(state.variablesByProcess?.[id] ?? state.vars).map(([name, value]) => ({ variable: { name, value } })) }
      }
      if (path.startsWith('/workflow/runtime/tasks?')) return { data: state.runtimeTasks ?? [state.task] }
      if (path === '/workflow/query/tasks') return { data: state.queryTasks ?? [] }
      if (path.startsWith('/data/document_list')) return state.documents ?? []
      if (path === '/data/rpc/verify_document') return { status: 'khong-ton-tai' }
      if (path === '/data/rpc/revoke_document') return null
      if (path.startsWith('/data/referred_questions?id=eq.')) return state.referred.filter((q) => path.includes(`id=eq.${q.id}&`))
      if (path.startsWith('/data/referred_questions?')) return state.referred
      throw new Error(`Unexpected gateway request: ${path}`)
    },
  })
  t.after(() => app.close())
  const call = (url, payload, method = 'POST') => app.inject({ method, url, headers: { authorization: 'Bearer test' }, ...(payload === undefined ? {} : { payload }) })
  return { app, state, call }
}

test('/api/me returns the roles and the ward of the staff member, and needs a login', async (t) => {
  const { app, state, call } = await fixture(t)
  assert.equal((await app.inject({ method: 'GET', url: '/api/me' })).statusCode, 401)
  state.user = congchuc
  assert.deepEqual((await call('/api/me', undefined, 'GET')).json(), { username: 'congchuc.saigon', roles: ['cong-chuc'], wardCode: '26740' })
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

test('services list names the file fields of the service', async (t) => {
  const { call } = await fixture(t)
  assert.deepEqual((await call('/api/services', undefined, 'GET')).json()[0].fileFields, ['proof', 'proof2'])
})

test('public instance names the province and its short code, and needs no login', async (t) => {
  const { app } = await fixture(t)
  const res = await app.inject({ method: 'GET', url: '/public/instance' })
  assert.equal(res.statusCode, 200)
  assert.deepEqual(res.json(), { id: 'hcm', code: 'HCM', place: 'TP. Hồ Chí Minh' })
})

test('an old QR at / is sent to /hoi-dap with its parameters', async (t) => {
  const { app } = await fixture(t)
  const res = await app.inject({ method: 'GET', url: '/?cao-tuoi=1' })
  assert.equal(res.statusCode, 302)
  assert.equal(res.headers.location, '/hoi-dap?cao-tuoi=1')
})

test('the short code comes from INSTANCE_SHORT_CODE when set', async (t) => {
  t.after(() => { delete process.env.INSTANCE_SHORT_CODE; delete process.env.INSTANCE_ID })
  process.env.INSTANCE_ID = 'dong-nai'
  process.env.INSTANCE_SHORT_CODE = 'ĐN'
  const { app } = await fixture(t)
  assert.equal((await app.inject({ method: 'GET', url: '/public/instance' })).json().code, 'ĐN')
})

test('public status answers without login and passes the checked states through', async (t) => {
  const body = { checkedAt: '2026-11-10T13:00:00.000Z', services: [{ id: 'database', name: 'Cơ sở dữ liệu', state: 'up' }], sources: [] }
  const { app } = await fixture(t, { status: { read: async () => body } })
  const res = await app.inject({ method: 'GET', url: '/public/status' })
  assert.equal(res.statusCode, 200)
  assert.equal(res.headers['cache-control'], 'no-store')
  assert.deepEqual(res.json(), body)
})

test('public areas are sorted by name, carry their centre, need no login, and are cached once non-empty', async (t) => {
  const { app, state } = await fixture(t, { areas: [{ code: '2', name: 'Phường 10', lat: 10.5, lon: 106.7, extra: 1 }, { code: '1', name: 'Phường 2', lat: null, lon: '106' },
    { code: '3', name: 'Phường Bến Nghé', lat: 10.77, lon: 106.70 }] })
  const res = await app.inject({ method: 'GET', url: '/public/areas' })
  assert.deepEqual(res.json(), [{ code: '1', name: 'Phường 2', lat: null, lon: null }, { code: '2', name: 'Phường 10', lat: 10.5, lon: 106.7 },
    { code: '3', name: 'Phường Bến Nghé', lat: 10.77, lon: 106.70 }])
  assert.deepEqual(state.areaPaths, ['/data/areas?select=code,name,lat,lon'])
  state.areas = []
  assert.equal((await app.inject({ method: 'GET', url: '/public/areas' })).json().length, 3)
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

test('filing records the flow, the case deadline and the verification flag, and the citizen cannot forge them', async (t) => {
  const { state, call } = await fixture(t)
  const forged = { flow: '[]', deadlineAt: '2000-01-01T00:00:00.000Z', xac_minh_da_cong: 'true', result: 'duyet' }
  assert.equal((await call('/api/requests', { ...filing, values: { ...filing.values, ...forged } })).statusCode, 200)
  const vars = state.writes.find((w) => w.path === '/workflow/runtime/process-instances').body.variables
  const byName = Object.fromEntries(vars.map((v) => [v.name, v]))
  assert.deepEqual(vars.filter((v) => ['flow', 'deadlineAt', 'xac_minh_da_cong', 'result'].includes(v.name)).map((v) => v.name).sort(), ['deadlineAt', 'flow', 'xac_minh_da_cong'])
  assert.equal(byName.flow.type, 'string')
  const flow = JSON.parse(byName.flow.value)
  assert.deepEqual(flow.buoc.map((s) => [s.ma, s.so_gio]), [['tiep-nhan', 2], ['tham-dinh', 3.5], ['ky', 2]])
  assert.equal(flow.xacMinh, null)
  assert.deepEqual(byName.deadlineAt, { name: 'deadlineAt', type: 'string', value: '2026-11-09T09:00:00.000Z' }) // Monday 16:00
  assert.deepEqual(byName.xac_minh_da_cong, { name: 'xac_minh_da_cong', type: 'boolean', value: false })
})

test('draft returns values but writes nothing', async (t) => {
  const { state, call } = await fixture(t)
  const draft = await call('/api/requests/draft', { serviceCode: SERVICE.code, conversation: 'Em cần làm khai sinh' })
  assert.deepEqual(draft.json(), { values: { kind: 'a', title: 'Hồ sơ thử' } })
  assert.equal((await call('/api/requests/draft', { serviceCode: SERVICE.code, conversation: '' })).statusCode, 400)
  assert.equal(state.writes.length, 0)
  state.user = motcua
  assert.equal((await call('/api/requests/draft', { serviceCode: SERVICE.code, conversation: 'x' })).statusCode, 403)
})

test('citizen sees only own requests, with status and staff comment', async (t) => {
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
  state.variablesByProcess.p1 = { initiator: 'dan.an', result: 'duyet' }
  assert.equal((await call('/api/requests', undefined, 'GET')).json()[0].status, 'da-duyet')
  state.variablesByProcess.p1 = { initiator: 'dan.an', result: 'tu-choi' }
  assert.equal((await call('/api/requests', undefined, 'GET')).json()[0].status, 'tu-choi')
  state.hist = {}
  // Approved by the leader but not yet handed over: the process is still open.
  state.variablesByProcess.p1 = { initiator: 'dan.an', result: 'duyet' }
  assert.equal((await call('/api/requests', undefined, 'GET')).json()[0].status, 'da-duyet')
  state.variablesByProcess.p1 = { initiator: 'dan.an', result: 'tu-choi' }
  assert.equal((await call('/api/requests', undefined, 'GET')).json()[0].status, 'tu-choi')
  state.variablesByProcess.p1 = { initiator: 'dan.an' }
  assert.equal((await call('/api/requests', undefined, 'GET')).json()[0].status, 'can-bo-sung')
  // A failed issue takes the approval back (issuing.js notIssued) and the case waits at ky again.
  state.task = { ...state.task, taskDefinitionKey: 'ky' }
  state.variablesByProcess.p1 = { initiator: 'dan.an', result: '', issueError: 'Lỗi hệ thống khi cấp giấy, vui lòng duyệt lại' }
  assert.equal((await call('/api/requests', undefined, 'GET')).json()[0].status, 'dang-xu-ly')
  state.hist = { endTime: '2026-11-04T00:00:00Z' }
  state.variablesByProcess.p1 = { initiator: 'dan.an' }
  assert.equal((await call('/api/requests', undefined, 'GET')).json()[0].status, 'tu-choi')
})


const mine = (extra = {}, over = {}) => ({
  requests: [{ id: 1, process_instance_id: 'p1', title: 'Đăng ký khai sinh' }],
  variablesByProcess: { p1: { initiator: 'dan.an', flow: flowVar(), deadlineAt: '2026-11-09T02:00:00.000Z', ...extra } },
  signer: createSigner(),
  ...over,
})
const pathOf = (row) => row.progress.steps.map((x) => [x.ma, x.state])

test('request rows carry the progress path of their own flow, and a spoken sentence about it', async (t) => {
  const { call } = await fixture(t, mine())
  const [row] = (await call('/api/requests', undefined, 'GET')).json()
  assert.deepEqual(pathOf(row), [['tiep-nhan', 'done'], ['tham-dinh', 'now'], ['ky', 'todo'], ['tra-ket-qua', 'todo']])
  assert.ok(row.progressSpeech.length > 0 && row.progressSpeech.every((x) => typeof x.token === 'string'))
})

test('a case resubmitted after a supplement is back at the first clerk step while the AI notes run', async (t) => {
  const { state, call } = await fixture(t, mine({}, { finishedTasks: [{ taskDefinitionKey: 'supplement' }, { taskDefinitionKey: 'tham-dinh' }, { taskDefinitionKey: 'tiep-nhan' }] }))
  state.runtimeTasks = [] // the AI notes are a worker job, never a task
  const [row] = (await call('/api/requests', undefined, 'GET')).json()
  assert.equal(row.status, 'dang-xu-ly')
  assert.equal(row.progress.steps.some((x) => x.ma === 'ai-notes'), false)
  assert.deepEqual(pathOf(row), [['tiep-nhan', 'done'], ['tham-dinh', 'now'], ['ky', 'todo'], ['tra-ket-qua', 'todo']])
})

test('a case waiting for the citizen has no clock and stands at the step it stopped at', async (t) => {
  const { state, call } = await fixture(t, mine({}, { finishedTasks: [{ taskDefinitionKey: 'ai-notes' }, { taskDefinitionKey: 'tham-dinh' }] }))
  state.task = { ...state.task, taskDefinitionKey: 'supplement' }
  const [row] = (await call('/api/requests', undefined, 'GET')).json()
  assert.equal(row.status, 'can-bo-sung')
  assert.deepEqual([row.progress.note, row.progress.clock], ['cho-bo-sung', null])
  assert.equal(row.progress.steps.find((x) => x.state === 'now').ma, 'tham-dinh')
})

test('a rejected case stops at the step that refused it', async (t) => {
  const { call } = await fixture(t, mine({ result: 'tu-choi' }, { hist: { endTime: '2026-11-06T03:00:00Z' }, finishedTasks: [{ taskDefinitionKey: 'tham-dinh' }, { taskDefinitionKey: 'tiep-nhan' }] }))
  const [row] = (await call('/api/requests', undefined, 'GET')).json()
  assert.deepEqual(pathOf(row), [['tiep-nhan', 'done'], ['tham-dinh', 'stop'], ['ky', 'todo'], ['tra-ket-qua', 'todo']])
})

test('an approved case has every step done and no deadline', async (t) => {
  const { call } = await fixture(t, mine({ result: 'duyet' }))
  const [row] = (await call('/api/requests', undefined, 'GET')).json()
  assert.ok(row.progress.steps.every((x) => x.state === 'done'))
  assert.equal(row.progress.text, null)
})

test('a case between two steps, while a worker runs, is already at the next step', async (t) => {
  const { state, call } = await fixture(t, mine({}, { finishedTasks: [{ taskDefinitionKey: 'tiep-nhan' }] }))
  state.runtimeTasks = []
  const [row] = (await call('/api/requests', undefined, 'GET')).json()
  assert.equal(row.status, 'dang-xu-ly')
  assert.equal(row.progress.steps.find((x) => x.state === 'now').ma, 'tham-dinh')
})

test('a case that went through verification shows that step', async (t) => {
  const xacMinh = { so_gio: 4 }
  const { call } = await fixture(t, mine({ flow: flowVar(xacMinh), xac_minh_da_cong: true }))
  const [row] = (await call('/api/requests', undefined, 'GET')).json()
  assert.deepEqual(row.progress.steps.map((x) => x.ma), ['tiep-nhan', 'tham-dinh', 'xac-minh', 'ky', 'tra-ket-qua'])
})

test('a case with a broken flow has no progress and does not spoil the list', async (t) => {
  const { call } = await fixture(t, mine({}, {
    requests: [{ id: 1, process_instance_id: 'p1', title: 'Hỏng' }, { id: 2, process_instance_id: 'p2', title: 'Tốt' }],
    variablesByProcess: {
      p1: { initiator: 'dan.an', flow: 'khong-phai-json', deadlineAt: '2026-11-09T02:00:00.000Z' },
      p2: { initiator: 'dan.an', flow: flowVar(), deadlineAt: '2026-11-09T02:00:00.000Z' },
    },
  }))
  const rows = (await call('/api/requests', undefined, 'GET')).json()
  assert.deepEqual(rows.map((r) => [r.id, r.progress === null, r.progressSpeech.length === 0]), [[1, true, true], [2, false, false]])
})

test('the progress names no officer', async (t) => {
  const { call } = await fixture(t, mine())
  const [row] = (await call('/api/requests', undefined, 'GET')).json()
  assert.doesNotMatch(JSON.stringify(row.progress), /cong-chuc|lanh-dao|mot-cua|assignee|congchuc/)
})

test('only the candidate role completes a task, and the completion records who did it', async (t) => {
  const { state, call } = await fixture(t)
  assert.equal((await call('/api/tasks/t1', { values: { decision: 'chuyen-tiep' } })).statusCode, 403)
  state.user = congchuc
  assert.equal((await call('/api/tasks/t1', { values: { decision: 'ok' } })).statusCode, 400)
  assert.equal((await call('/api/tasks/t1', { values: { decision: 'chuyen-tiep' } })).statusCode, 200)
  const done = state.writes.find((w) => w.path === '/workflow/runtime/tasks/t1').body.variables
  // Moving on clears the comment of an earlier return, so the citizen does not see it on the approved request.
  assert.deepEqual(done.map((v) => [v.name, v.value]), [['decision', 'chuyen-tiep'], ['comment', ''], ['tham-dinh_by', 'congchuc.saigon']])
})

test('task lists return distinct tasks with the filer', async (t) => {
  const vars = [{ name: 'title', value: 'Hồ sơ thử' }, { name: 'initiator', value: 'dan.an' }, { name: 'wardCode', value: '26740' },
    { name: 'flow', value: flowVar() }, { name: 'deadlineAt', value: '2026-11-09T02:00:00.000Z' }]
  const { call } = await fixture(t, {
    user: congchuc,
    queryTasks: [{ id: 't1', taskDefinitionKey: 'tham-dinh', name: 'Thẩm định', createTime: '2026-11-06T02:00:00.000Z', variables: vars }],
  })
  const tasks = await call('/api/tasks', undefined, 'GET')
  assert.equal(tasks.statusCode, 200, tasks.body)
  assert.equal(tasks.json().length, 1)
  assert.equal(tasks.json()[0].initiator, 'dan.an')
  const detail = await call('/api/tasks/t1', undefined, 'GET')
  assert.equal(detail.statusCode, 200, detail.body)
  assert.equal(detail.json().initiator, 'dan.an')
})

test('only the leader of the ward revokes a document; the verify route is public and rejects malformed ids', async (t) => {
  const { app, state, call } = await fixture(t, { documents: [{ id: 'b6a1c0de-0000-4000-8000-000000000001', status: 'hop-le' }] })
  const id = 'b6a1c0de-0000-4000-8000-000000000001'
  assert.equal((await call(`/api/documents/${id}/revoke`, { reason: 'x' })).statusCode, 403)
  for (const user of [motcua, congchuc, { ...lanhdao, roles: ['officer'] }]) {
    state.user = user
    const res = await call(`/api/documents/${id}/revoke`, { reason: 'Nhập sai' })
    assert.equal(res.statusCode, 403, user.username)
    assert.match(res.body, /Chỉ lãnh đạo được thu hồi giấy/)
  }
  assert.equal(state.writes.length, 0)
  // The view hides another ward's documents, so the leader of that ward finds nothing to revoke.
  state.user = { ...lanhdao, wardCode: '25747' }
  state.documents = []
  assert.equal((await call(`/api/documents/${id}/revoke`, { reason: 'Nhập sai' })).statusCode, 404)
  assert.equal(state.writes.length, 0)
  state.user = lanhdao
  state.documents = [{ id, status: 'hop-le' }]
  assert.equal((await call(`/api/documents/${id}/revoke`, {})).statusCode, 400)
  assert.equal((await call(`/api/documents/${id}/revoke`, { reason: 'Nhập sai' })).statusCode, 200)
  assert.deepEqual(state.writes.at(-1).body.p, { id, reason: 'Nhập sai', actor: 'lanhdao.saigon' })
  assert.equal((await app.inject({ method: 'GET', url: `/public/verify/${id}` })).json().status, 'khong-ton-tai')
  assert.equal((await app.inject({ method: 'GET', url: '/public/verify/not-a-uuid' })).json().status, 'khong-ton-tai')
})

const decisionOf = { 'tiep-nhan': 'chuyen-tiep', 'tham-dinh': 'chuyen-tiep', 'tham-tra': 'chuyen-tiep', 'xac-minh': 'xong', 'xem-xet': 'chuyen-tiep', 'ky-duyet': 'duyet', ky: 'duyet', 'tra-ket-qua': 'da-tra' }
const wrongRole = { 'tiep-nhan': congchuc, 'tham-dinh': motcua, 'xac-minh': lanhdao, ky: congchuc, 'tra-ket-qua': lanhdao }
const userOf = { 'mot-cua': motcua, 'cong-chuc': congchuc, 'lanh-dao': lanhdao }

test('each step is handled only by its role in its ward', async (t) => {
  const { state, call } = await fixture(t)
  state.vars = { ...state.vars, flow: flowVar({ vai: 'cong-chuc', so_gio: 4 }) }
  for (const key of Object.keys(wrongRole)) {
    state.task = { ...state.task, taskDefinitionKey: key }
    const own = userOf[ROLE_OF[key]]
    const body = { decision: decisionOf[key], comment: 'Đã xem' }
    for (const user of [wrongRole[key], { ...own, username: `${own.username}.pc`, wardCode: '25747' }, { ...own, wardCode: null }]) {
      state.user = user
      assert.equal((await call('/api/tasks/t1', undefined, 'GET')).statusCode, 403, `${key} ${user.username}`)
      assert.equal((await call('/api/tasks/t1', body)).statusCode, 403, `${key} ${user.username}`)
    }
    assert.equal(state.writes.length, 0)
    state.user = own
    assert.equal((await call('/api/tasks/t1', undefined, 'GET')).statusCode, 200, key)
  }
  // The citizen's request row is not trusted: only the process variable counts.
  state.task = { ...state.task, taskDefinitionKey: 'tham-dinh' }
  state.user = congchuc
  state.vars = { ...state.vars, wardCode: '25747' }
  assert.equal((await call('/api/tasks/t1', undefined, 'GET')).statusCode, 403)
})

test('a pre-M04 review task is handled by nobody', async (t) => {
  const { state, call } = await fixture(t, { task: { id: 't1', taskDefinitionKey: 'review', processInstanceId: 'p1', assignee: null, name: 'Cán bộ duyệt' } })
  for (const user of [motcua, congchuc, lanhdao, { ...congchuc, roles: ['officer'] }]) {
    state.user = user
    assert.equal((await call('/api/tasks/t1', undefined, 'GET')).statusCode, 403)
    assert.equal((await call('/api/tasks/t1', { decision: 'duyet' })).statusCode, 403)
  }
  assert.equal(state.writes.length, 0)
})

test('citizen handles only the supplement task assigned to them', async (t) => {
  const { state, call } = await fixture(t)
  state.task = { ...state.task, assignee: 'dan.an' }
  assert.equal((await call('/api/tasks/t1', undefined, 'GET')).statusCode, 403)
  state.task = { ...state.task, taskDefinitionKey: 'supplement', name: 'Bổ sung hồ sơ' }
  assert.equal((await call('/api/tasks/t1', undefined, 'GET')).statusCode, 200)
  state.user = { ...state.user, username: 'dan.binh' }
  assert.equal((await call('/api/tasks/t1', undefined, 'GET')).statusCode, 403)
  for (const user of [motcua, congchuc, lanhdao]) {
    state.user = user
    assert.equal((await call('/api/tasks/t1', undefined, 'GET')).statusCode, 403)
  }
})

test('/api/tasks lists the tasks of the user\'s roles in their ward, with clocks, and skips pre-M04 tasks', async (t) => {
  const row = (id, key, wardCode, vars = {}, task = {}) => ({ id, taskDefinitionKey: key, assignee: null, name: key, createTime: '2026-11-06T02:00:00.000Z',
    variables: Object.entries({ wardCode, initiator: 'dan.an', flow: flowVar({ vai: 'cong-chuc', so_gio: 4 }), deadlineAt: '2026-11-09T02:00:00.000Z', ...vars })
      .map(([name, value]) => ({ name, value })), ...task })
  const { state, call } = await fixture(t, {
    user: congchuc,
    queryTasks: [
      row('t1', 'tham-dinh', '26740'),
      row('t2', 'tham-dinh', '25747'),
      row('t3', 'tiep-nhan', '26740'),
      // Opened Friday 15:00 with a later case deadline: due after the 4 hours of the branch.
      row('t4', 'xac-minh', '26740', { deadlineAt: '2026-11-10T02:00:00.000Z' }, { createTime: '2026-11-06T08:00:00.000Z' }),
      // A process started from the one-step definition before M04: no flow, no deadline, the officer group.
      { id: 't5', taskDefinitionKey: 'review', assignee: null, name: 'Duyệt', variables: [{ name: 'wardCode', value: '26740' }] },
      { ...row('t6', 'supplement', '26740'), assignee: 'dan.an' },
    ],
  })
  const list = await call('/api/tasks', undefined, 'GET')
  assert.equal(list.statusCode, 200, list.body)
  assert.deepEqual(list.json().map((x) => [x.id, x.due, x.remainingHours, x.clock]), [
    // 3.5 hours from Friday 09:00 is Friday 14:30; at Friday 16:00 it is 1.5 working hours late.
    ['t1', '2026-11-06T07:30:00.000Z', -1.5, 'qua-han'],
    // 4 hours from Friday 15:00 is Monday 09:30.
    ['t4', '2026-11-09T02:30:00.000Z', 3, 'ok'],
  ])
  const sent = state.writes.find((w) => w.path === '/workflow/query/tasks' && !w.body.assignee).body
  assert.deepEqual(sent.candidateGroupIn, ['cong-chuc'])
  assert.deepEqual(sent.processInstanceVariables, [{ name: 'wardCode', value: '26740', operation: 'equals', type: 'string' }])

  state.user = motcua
  assert.deepEqual((await call('/api/tasks', undefined, 'GET')).json().map((x) => x.id), ['t3'])
  state.queryTasks = [row('t7', 'tra-ket-qua', '26740')]
  // The added hand-over step has no hours of its own: it is due with the case.
  assert.deepEqual((await call('/api/tasks', undefined, 'GET')).json().map((x) => [x.id, x.due]), [['t7', '2026-11-09T02:00:00.000Z']])
  state.queryTasks = [row('t1', 'tham-dinh', '26740'), { id: 't5', taskDefinitionKey: 'review', assignee: null, name: 'Duyệt', variables: [{ name: 'wardCode', value: '26740' }] },
    { ...row('t6', 'supplement', '26740'), assignee: 'dan.an' }]
  for (const user of [{ ...congchuc, wardCode: null }, { ...congchuc, roles: ['officer'] }]) {
    state.user = user
    const res = await call('/api/tasks', undefined, 'GET')
    assert.equal(res.statusCode, 200, res.body)
    assert.deepEqual(res.json(), [])
  }
  state.user = { username: 'dan.an', roles: ['citizen'], wardCode: null, token: 'user' }
  assert.deepEqual((await call('/api/tasks', undefined, 'GET')).json().map((x) => [x.id, x.clock]), [['t6', null]])
})

test('task detail carries the AI notes and plain dates at the appraisal only', async (t) => {
  const notes = [{ message: 'Thiếu: Giấy chứng sinh', citation: { id: 'article:a/dieu-1', uri: 'u', label: 'l' } }]
  const { state, call } = await fixture(t, { user: congchuc })
  state.vars = { ...state.vars, aiNotes: JSON.stringify(notes), issueError: 'lỗi cấp giấy', title: { type: 'date', value: '2026-01-15T00:00:00.000+0000' } }
  const detail = (await call('/api/tasks/t1', undefined, 'GET')).json()
  assert.deepEqual([detail.aiNotes, detail.issueError], [notes, null])
  assert.equal(detail.details.find((d) => d.id === 'title').value, '2026-01-15')
  state.user = lanhdao
  state.task = { ...state.task, taskDefinitionKey: 'ky' }
  const signing = (await call('/api/tasks/t1', undefined, 'GET')).json()
  assert.deepEqual([signing.aiNotes, signing.issueError], [[], 'lỗi cấp giấy'])
})

test('the step a case was returned to sees the reason, and a citizen never does', async (t) => {
  const { state, call } = await fixture(t, { user: congchuc })
  state.vars = { ...state.vars, decision: 'tra-ve', comment: 'Thiếu chữ ký' }
  assert.equal((await call('/api/tasks/t1', undefined, 'GET')).json().returnReason, 'Thiếu chữ ký')
  // A reason from another step (here the return for supplement) is not a return.
  state.vars = { ...state.vars, decision: 'tra-lai', comment: 'Thiếu tờ khai' }
  assert.equal((await call('/api/tasks/t1', undefined, 'GET')).json().returnReason, null)
  state.user = { username: 'dan.an', roles: ['citizen'], wardCode: null, token: 'user' }
  state.task = { ...state.task, taskDefinitionKey: 'supplement', assignee: 'dan.an' }
  state.vars = { ...state.vars, decision: 'tra-ve', comment: 'Thiếu chữ ký' }
  assert.equal((await call('/api/tasks/t1', undefined, 'GET')).json().returnReason, null)
})

test('a decision of another step, or the branch of a flow without one, is 400', async (t) => {
  const { state, call } = await fixture(t, { user: congchuc })
  for (const decision of ['duyet', 'khong-co', 'da-tra', 'xac-minh']) {
    const res = await call('/api/tasks/t1', { decision })
    assert.equal(res.statusCode, 400, decision)
    assert.equal(res.json().message, 'Quyết định không hợp lệ', decision)
  }
  state.user = lanhdao
  state.task = { ...state.task, taskDefinitionKey: 'ky' }
  assert.equal((await call('/api/tasks/t1', { decision: 'chuyen-tiep' })).json().message, 'Quyết định không hợp lệ')
  assert.equal(state.writes.length, 0)
})

test('a return, a refusal, a send-back and a verification need a reason of 1 to 500 characters', async (t) => {
  const { state, call } = await fixture(t)
  const cases = [['tham-dinh', congchuc, 'tra-lai'], ['tham-dinh', congchuc, 'tu-choi'],
    ['xac-minh', congchuc, 'xong'], ['ky', lanhdao, 'tra-ve']]
  state.vars = { ...state.vars, flow: flowVar({ vai: 'cong-chuc', so_gio: 4 }) }
  for (const [key, user, decision] of cases) {
    state.task = { ...state.task, taskDefinitionKey: key }
    state.user = user
    for (const comment of [undefined, '', '   ', 'x'.repeat(501), ` ${'x'.repeat(501)} `]) {
      const res = await call('/api/tasks/t1', { decision, comment })
      assert.equal(res.statusCode, 400, `${key} ${decision} ${comment?.length}`)
    }
    assert.equal(state.writes.length, 0)
    assert.equal((await call('/api/tasks/t1', { decision, comment: ` ${'x'.repeat(500)} ` })).statusCode, 200, `${key} ${decision}`)
    assert.equal(state.writes.pop().body.variables.find((v) => v.name === 'comment').value, 'x'.repeat(500))
  }
  state.task = { ...state.task, taskDefinitionKey: 'tham-dinh' }
  state.user = congchuc
  assert.equal((await call('/api/tasks/t1', { decision: 'tu-choi', comment: '  ' })).json().message, 'Cần ghi lý do')
})

test('a return for supplement comes only from a clerk step, names that step, and the outcome is recorded', async (t) => {
  const { state, call } = await fixture(t)
  const sent = () => Object.fromEntries(state.writes.pop().body.variables.map((v) => [v.name, v.value]))
  state.task = { ...state.task, taskDefinitionKey: 'tiep-nhan' }
  state.user = motcua
  assert.equal((await call('/api/tasks/t1', { decision: 'tra-lai', comment: 'Thiếu tờ khai' })).statusCode, 400)
  state.task = { ...state.task, taskDefinitionKey: 'tham-dinh' }
  state.user = congchuc
  assert.equal((await call('/api/tasks/t1', { decision: 'tra-lai', comment: 'Thiếu tờ khai' })).statusCode, 200)
  const v = sent()
  assert.deepEqual([v.supplementFrom, v.result, v['tham-dinh_by']], ['tham-dinh', undefined, congchuc.username])
  assert.equal((await call('/api/tasks/t1', { decision: 'tu-choi', comment: 'Không đủ điều kiện' })).statusCode, 200)
  assert.deepEqual(state.writes.pop().body.variables.map((v) => [v.name, v.value]),
    [['decision', 'tu-choi'], ['comment', 'Không đủ điều kiện'], ['tham-dinh_by', 'congchuc.saigon'], ['result', 'tu-choi']])
  assert.equal((await call('/api/tasks/t1', { decision: 'chuyen-tiep' })).statusCode, 200)
  assert.equal(sent().result, undefined)
  state.task = { ...state.task, taskDefinitionKey: 'ky' }
  state.user = lanhdao
  assert.equal((await call('/api/tasks/t1', { decision: 'tra-ve', comment: 'Thiếu chữ ký' })).statusCode, 200)
  assert.equal(sent().result, '')
  assert.equal((await call('/api/tasks/t1', { decision: 'duyet' })).statusCode, 200)
  assert.deepEqual(state.writes.pop().body.variables.map((v) => [v.name, v.value]),
    [['decision', 'duyet'], ['comment', ''], ['ky_by', 'lanhdao.saigon'], ['result', 'duyet'], ['signed_by', 'lanhdao.saigon'],
      ['signed_by_name', 'lanhdao.saigon'], ['signed_by_title', '']])
})

test('a send-back from the signing step clears the issue error, so a later visit does not show it', async (t) => {
  const { state, call } = await fixture(t, { user: lanhdao })
  state.task = { ...state.task, taskDefinitionKey: 'ky' }
  state.vars = { ...state.vars, issueError: 'lỗi cấp giấy' }
  assert.equal((await call('/api/tasks/t1', { decision: 'tra-ve', comment: 'Cấp giấy lỗi, xem lại' })).statusCode, 200)
  assert.deepEqual(state.writes.pop().body.variables.find((v) => v.name === 'issueError'), { name: 'issueError', type: 'string', value: '' })
  state.vars = { ...state.vars, issueError: '' }
  assert.equal((await call('/api/tasks/t1', undefined, 'GET')).json().issueError, null)
  state.vars = { ...state.vars, issueError: 'lỗi cấp giấy' }
  assert.equal((await call('/api/tasks/t1', { decision: 'duyet' })).statusCode, 200)
  assert.equal(lastSent(state).issueError, undefined)
  state.task = { ...state.task, taskDefinitionKey: 'tham-dinh' }
  state.user = congchuc
  assert.equal((await call('/api/tasks/t1', { decision: 'tra-ve', comment: 'Xem lại' })).statusCode, 200)
  assert.equal(lastSent(state).issueError, undefined)
})

test('a send-back after a failed issue clears the earlier approval, so the citizen sees the case as open again', async (t) => {
  const { state, call } = await fixture(t, { user: lanhdao, requests: [{ id: 1, process_instance_id: 'p1', title: 'Đăng ký khai sinh' }] })
  // ky approved, the issue step failed and BPMN returned the case to ky with result still 'duyet'.
  state.task = { ...state.task, taskDefinitionKey: 'ky' }
  state.vars = { ...state.vars, result: 'duyet' }
  assert.equal((await call('/api/tasks/t1', { decision: 'tra-ve', comment: 'Cấp giấy lỗi, xem lại' })).statusCode, 200)
  const result = state.writes.pop().body.variables.find((v) => v.name === 'result')
  assert.deepEqual(result, { name: 'result', type: 'string', value: '' })
  state.user = { username: 'dan.an', roles: ['citizen'], wardCode: null, token: 'user' }
  state.variablesByProcess = { p1: { initiator: 'dan.an', result: '' } }
  state.task = { ...state.task, taskDefinitionKey: 'tham-dinh' }
  assert.equal((await call('/api/requests', undefined, 'GET')).json()[0].status, 'dang-xu-ly')
  state.task = { ...state.task, taskDefinitionKey: 'supplement', assignee: 'dan.an' }
  assert.equal((await call('/api/requests', undefined, 'GET')).json()[0].status, 'can-bo-sung')
})

test('choosing verification adds the branch hours to the case deadline once', async (t) => {
  const { state, call } = await fixture(t, { user: congchuc })
  state.vars = { ...state.vars, flow: flowVar({ vai: 'cong-chuc', so_gio: 4 }) }
  assert.equal((await call('/api/tasks/t1', { decision: 'xac-minh' })).statusCode, 200)
  const first = Object.fromEntries(state.writes.pop().body.variables.map((v) => [v.name, v]))
  // Monday 09:00 plus 4 working hours is Monday 15:00.
  assert.deepEqual(first.deadlineAt, { name: 'deadlineAt', type: 'string', value: '2026-11-09T08:00:00.000Z' })
  assert.deepEqual(first.xac_minh_da_cong, { name: 'xac_minh_da_cong', type: 'boolean', value: true })
  state.vars = { ...state.vars, deadlineAt: first.deadlineAt.value, xac_minh_da_cong: true }
  assert.equal((await call('/api/tasks/t1', { decision: 'xac-minh' })).statusCode, 200)
  const names = state.writes.pop().body.variables.map((v) => v.name)
  assert.equal(names.includes('deadlineAt') || names.includes('xac_minh_da_cong'), false)
})

test('the citizen\'s supplement moves the case deadline by the working hours waited', async (t) => {
  const { state, call } = await fixture(t)
  // Opened Friday 15:00, resubmitted Friday 16:00: one working hour.
  state.task = { ...state.task, taskDefinitionKey: 'supplement', assignee: 'dan.an', name: 'Bổ sung hồ sơ', createTime: '2026-11-06T08:00:00.000Z' }
  assert.equal((await call('/api/tasks/t1', { values: { kind: 'a', title: 'Hồ sơ thử' } })).statusCode, 200)
  const v = Object.fromEntries(state.writes.pop().body.variables.map((x) => [x.name, x.value]))
  assert.deepEqual([v.deadlineAt, v.supplement_by, 'comment' in v], ['2026-11-09T03:00:00.000Z', 'dan.an', false])
  // A supplement of a process started before M04 has no deadline to move.
  state.vars = { initiator: 'dan.an', kind: 'a', title: 'Hồ sơ thử', wardCode: '26740' }
  assert.equal((await call('/api/tasks/t1', { values: { kind: 'a', title: 'Hồ sơ thử' } })).statusCode, 200)
  assert.equal(state.writes.pop().body.variables.some((x) => x.name === 'deadlineAt'), false)
})

test('the leader cannot sign a case they appraised', async (t) => {
  const both = { username: 'kiemnhiem.saigon', roles: ['cong-chuc', 'lanh-dao'], ...ward }
  const { state, call } = await fixture(t, { user: both })
  state.task = { ...state.task, taskDefinitionKey: 'ky' }
  state.vars = { ...state.vars, 'tham-dinh_by': 'kiemnhiem.saigon' }
  const res = await call('/api/tasks/t1', { decision: 'duyet' })
  assert.equal(res.statusCode, 403)
  assert.equal(res.json().message, 'Không được ký hồ sơ do chính mình xử lý ở bước trước')
  assert.equal(state.writes.length, 0)
  state.vars = { ...state.vars, 'tham-dinh_by': 'congchuc.saigon' }
  assert.equal((await call('/api/tasks/t1', { decision: 'duyet' })).statusCode, 200)
})

const taskRow = (id, key, flow, vars = {}, task = {}) => ({ id, taskDefinitionKey: key, assignee: null, name: key, createTime: '2026-11-06T02:00:00.000Z',
  variables: Object.entries({ wardCode: '26740', initiator: 'dan.an', flow, deadlineAt: '2026-11-09T02:00:00.000Z', ...vars }).map(([name, value]) => ({ name, value })), ...task })
const atStep = (state, key, user, vars = {}) => {
  state.task = { ...state.task, taskDefinitionKey: key }
  state.user = user
  state.vars = { ...state.vars, ...vars }
}
const lastSent = (state) => Object.fromEntries(state.writes.pop().body.variables.map((v) => [v.name, v.value]))

test('in a five-step flow each step is listed for and completed by its own role in its ward only', async (t) => {
  const flow = fiveSteps({ vai: 'cong-chuc', so_gio: 4 })
  const keys = ['tiep-nhan', 'tham-dinh', 'tham-tra', 'xac-minh', 'xem-xet', 'ky-duyet', 'tra-ket-qua']
  const { state, call } = await fixture(t, { queryTasks: keys.map((key) => taskRow(key, key, flow)) })
  state.vars = { ...state.vars, flow }
  const listed = async (user) => { state.user = user; return (await call('/api/tasks', undefined, 'GET')).json().map((x) => x.id) }
  assert.deepEqual(await listed(motcua), ['tiep-nhan', 'tra-ket-qua'])
  assert.deepEqual(await listed(congchuc), ['tham-dinh', 'tham-tra', 'xac-minh'])
  assert.deepEqual(await listed(lanhdao), ['xem-xet', 'ky-duyet'])
  assert.deepEqual(await listed({ ...lanhdao, wardCode: '25747' }), [])
  for (const key of keys) {
    const own = userOf[ROLE_OF[key]]
    const body = { decision: decisionOf[key], comment: 'Đã xem' }
    for (const user of [own === congchuc ? motcua : congchuc, { ...own, username: `${own.username}.pc`, wardCode: '25747' }]) {
      atStep(state, key, user)
      assert.equal((await call('/api/tasks/t1', undefined, 'GET')).statusCode, 403, `${key} ${user.username}`)
      assert.equal((await call('/api/tasks/t1', body)).statusCode, 403, `${key} ${user.username}`)
    }
    atStep(state, key, own)
    assert.equal((await call('/api/tasks/t1', body)).statusCode, 200, key)
    assert.equal(lastSent(state)[`${key}_by`], own.username)
  }
})

test('a decision outside the set of the step is 400, before anything reaches the process', async (t) => {
  const { state, call } = await fixture(t)
  state.vars = { ...state.vars, flow: fiveSteps({ vai: 'cong-chuc', so_gio: 4 }) }
  const cases = [['xem-xet', lanhdao, 'tu-choi'], ['xem-xet', lanhdao, 'tra-lai'], ['xem-xet', lanhdao, 'duyet'], ['tiep-nhan', motcua, 'tra-ve'], ['tiep-nhan', motcua, 'tu-choi'],
    ['tra-ket-qua', motcua, 'tra-ve'], ['tham-tra', congchuc, 'xac-minh'], ['xac-minh', congchuc, 'chuyen-tiep'], ['ky-duyet', lanhdao, 'chuyen-tiep'], ['ky-duyet', lanhdao, 'tu-choi']]
  for (const [key, user, decision] of cases) {
    atStep(state, key, user)
    const res = await call('/api/tasks/t1', { decision, comment: 'Lý do' })
    assert.equal(res.statusCode, 400, `${key} ${decision}`)
    assert.equal(res.json().message, 'Quyết định không hợp lệ', `${key} ${decision}`)
  }
  assert.equal(state.writes.length, 0)
})

test('the verification branch opens only at the step the flow names', async (t) => {
  const { state, call } = await fixture(t)
  atStep(state, 'tham-dinh', congchuc, { flow: fiveSteps({ vai: 'cong-chuc', so_gio: 4, buoc: 'tham-tra' }) })
  assert.equal((await call('/api/tasks/t1', { decision: 'xac-minh' })).statusCode, 400)
  atStep(state, 'tham-tra', congchuc)
  assert.equal((await call('/api/tasks/t1', { decision: 'xac-minh' })).statusCode, 200)
})

test('a return for supplement from a middle step names that step', async (t) => {
  const { state, call } = await fixture(t)
  atStep(state, 'tham-tra', congchuc, { flow: fiveSteps() })
  assert.equal((await call('/api/tasks/t1', { decision: 'tra-lai', comment: 'Thiếu tờ khai' })).statusCode, 200)
  const v = lastSent(state)
  assert.deepEqual([v.supplementFrom, 'result' in v, 'signed_by' in v], ['tham-tra', false, false])
})

test('only the person who finished the step before the signing step is barred, and only from approving', async (t) => {
  const { state, call } = await fixture(t)
  atStep(state, 'ky-duyet', lanhdao, { flow: fiveSteps(), 'xem-xet_by': 'lanhdao.saigon', 'tham-tra_by': 'congchuc.saigon' })
  const res = await call('/api/tasks/t1', { decision: 'duyet' })
  assert.equal(res.statusCode, 403)
  assert.equal(res.json().message, 'Không được ký hồ sơ do chính mình xử lý ở bước trước')
  assert.equal(state.writes.length, 0)
  assert.equal((await call('/api/tasks/t1', { decision: 'tra-ve', comment: 'Xem lại' })).statusCode, 200)
  // An earlier step does not bar the signer.
  atStep(state, 'ky-duyet', lanhdao, { 'xem-xet_by': 'lanhdao2.saigon', 'tham-tra_by': 'lanhdao.saigon' })
  assert.equal((await call('/api/tasks/t1', { decision: 'duyet' })).statusCode, 200)
})

test('only signing writes signed_by, and only the signing step and a refusal touch the result', async (t) => {
  const { state, call } = await fixture(t)
  const done = async (key, user, decision) => {
    atStep(state, key, user)
    assert.equal((await call('/api/tasks/t1', { decision, comment: 'Lý do' })).statusCode, 200, `${key} ${decision}`)
    const v = lastSent(state)
    return [v.result, v.signed_by]
  }
  state.vars = { ...state.vars, flow: fiveSteps() }
  assert.deepEqual(await done('ky-duyet', lanhdao, 'duyet'), ['duyet', 'lanhdao.saigon'])
  assert.deepEqual(await done('ky-duyet', lanhdao, 'tra-ve'), ['', undefined])
  assert.deepEqual(await done('tham-tra', congchuc, 'tu-choi'), ['tu-choi', undefined])
  for (const [key, user, decision] of [['xem-xet', lanhdao, 'chuyen-tiep'], ['xem-xet', lanhdao, 'tra-ve'], ['tham-tra', congchuc, 'tra-ve'], ['tra-ket-qua', motcua, 'da-tra']]) {
    assert.deepEqual(await done(key, user, decision), [undefined, undefined], `${key} ${decision}`)
  }
})

test('approving writes the signer name and title from the token, the username when the token has no name, over any earlier value', async (t) => {
  const { state, call } = await fixture(t)
  const leftover = { signed_by_name: 'Người khác', signed_by_title: 'Chức vụ cũ' }
  atStep(state, 'ky-duyet', { ...lanhdao, name: 'Phạm Hoa', title: 'Chủ tịch' }, { flow: fiveSteps(), ...leftover })
  assert.equal((await call('/api/tasks/t1', { decision: 'duyet' })).statusCode, 200)
  let v = lastSent(state)
  assert.deepEqual([v.signed_by, v.signed_by_name, v.signed_by_title], ['lanhdao.saigon', 'Phạm Hoa', 'Chủ tịch'])
  atStep(state, 'ky-duyet', lanhdao, leftover)
  assert.equal((await call('/api/tasks/t1', { decision: 'duyet' })).statusCode, 200)
  v = lastSent(state)
  assert.deepEqual([v.signed_by, v.signed_by_name, v.signed_by_title], ['lanhdao.saigon', 'lanhdao.saigon', ''])
  // Only approving names the signer; no other step writes a name or a title.
  atStep(state, 'tham-tra', congchuc)
  assert.equal((await call('/api/tasks/t1', { decision: 'chuyen-tiep' })).statusCode, 200)
  assert.equal(Object.keys(lastSent(state)).some((k) => k.endsWith('_name') || k.endsWith('_title')), false)
})

test('a task detail places the notes at the first clerk step, the issue error at the signing step and a return reason at any staff step', async (t) => {
  const notes = [{ message: 'Thiếu: Giấy chứng sinh' }]
  const { state, call } = await fixture(t)
  const detail = async (key, user) => { atStep(state, key, user); return (await call('/api/tasks/t1', undefined, 'GET')).json() }
  state.vars = { ...state.vars, flow: fiveSteps(), aiNotes: JSON.stringify(notes), issueError: 'lỗi cấp giấy' }
  const first = await detail('tham-dinh', congchuc)
  assert.deepEqual([first.notesStep, first.aiNotes, first.issueError], [true, notes, null])
  const second = await detail('tham-tra', congchuc)
  assert.deepEqual([second.notesStep, second.aiNotes, second.issueError], [false, [], null])
  const signing = await detail('ky-duyet', lanhdao)
  assert.deepEqual([signing.notesStep, signing.aiNotes, signing.issueError], [false, [], 'lỗi cấp giấy'])
  state.vars = { ...state.vars, decision: 'tra-ve', comment: 'Thiếu chữ ký' }
  assert.equal((await detail('xem-xet', lanhdao)).returnReason, 'Thiếu chữ ký')
  assert.equal((await detail('tham-tra', congchuc)).returnReason, 'Thiếu chữ ký')
  state.vars = { ...state.vars, decision: 'tra-lai' }
  assert.equal((await detail('xem-xet', lanhdao)).returnReason, null)
})

test('step clocks read the case\'s own flow, and the added hand-over step is due with the case', async (t) => {
  const flow = fiveSteps({ vai: 'cong-chuc', so_gio: 4 })
  const { state, call } = await fixture(t, { user: congchuc, queryTasks: [taskRow('t1', 'tham-tra', flow), taskRow('t2', 'xac-minh', flow, { deadlineAt: '2026-11-10T02:00:00.000Z' }, { createTime: '2026-11-06T08:00:00.000Z' })] })
  // 1.5 hours from Friday 09:00 is 10:30; 4 hours from Friday 15:00 is Monday 09:30.
  assert.deepEqual((await call('/api/tasks', undefined, 'GET')).json().map((x) => [x.id, x.due]), [['t1', '2026-11-06T03:30:00.000Z'], ['t2', '2026-11-09T02:30:00.000Z']])
  state.user = motcua
  state.queryTasks = [taskRow('t3', 'tra-ket-qua', flow)]
  assert.deepEqual((await call('/api/tasks', undefined, 'GET')).json().map((x) => [x.id, x.due]), [['t3', '2026-11-09T02:00:00.000Z']])
})

test('a case with an unusable flow is left out of the list, logged, and refused, and the rest of the list stands', async (t) => {
  const lines = []
  const logger = { level: 'warn', stream: { write: (line) => lines.push(JSON.parse(line)) } }
  const leaderless = JSON.stringify({ buoc: [{ ma: 'tham-dinh', vai: 'cong-chuc', so_gio: 1 }, { ma: 'b', vai: 'mot-cua', so_gio: 1 }], xacMinh: null })
  const hoursOfStep = (so_gio) => JSON.stringify({ buoc: [{ ma: 'tiep-nhan', vai: 'mot-cua', so_gio: 1 }, { ma: 'tham-dinh', vai: 'cong-chuc', so_gio }, { ma: 'ky', vai: 'lanh-dao', so_gio: 1 }], xacMinh: null })
  const bad = [
    ...[undefined, 'không phải JSON', 'null', '[]', '{"buoc":"tham-dinh"}', '{"buoc":[]}', '{"buoc":[null]}', leaderless, hoursOfStep(undefined), hoursOfStep('2'), hoursOfStep(-1)].map((flow) => ({ flow })),
    { flow: flowVar(), deadlineAt: undefined },
    { flow: flowVar(), deadlineAt: 'không phải ngày' },
    { flow: flowVar({ vai: 'cong-chuc' }), key: 'xac-minh' },
  ]
  const deadlineAt = '2026-11-09T02:00:00.000Z'
  const { state, call } = await fixture(t, { logger, user: congchuc,
    queryTasks: [...bad.map(({ key = 'tham-dinh', flow, ...vars }, i) => taskRow(`bad${i}`, key, flow, vars)), taskRow('good', 'tham-dinh', flowVar())] })
  const list = await call('/api/tasks', undefined, 'GET')
  assert.equal(list.statusCode, 200, list.body)
  assert.deepEqual(list.json().map((x) => x.id), ['good'])
  // Other warnings land here too: the image runs these tests before web/out is built, and @fastify/static warns about that.
  assert.deepEqual(lines.filter((l) => l.task).map((l) => l.task), bad.map((_, i) => `bad${i}`))
  for (const { key = 'tham-dinh', ...vars } of bad) {
    atStep(state, key, congchuc, { deadlineAt, ...vars })
    assert.equal((await call('/api/tasks/t1', undefined, 'GET')).statusCode, 403, JSON.stringify(vars))
    assert.equal((await call('/api/tasks/t1', { decision: 'chuyen-tiep' })).statusCode, 403, JSON.stringify(vars))
  }
  assert.equal(state.writes.filter((w) => w.path === '/workflow/runtime/tasks/t1').length, 0)
})

test('a step the flow does not hold is not a task we know', async (t) => {
  const { state, call } = await fixture(t, { user: congchuc, queryTasks: [taskRow('t1', 'tham-tra', flowVar()), taskRow('t2', 'xac-minh', flowVar())] })
  assert.deepEqual((await call('/api/tasks', undefined, 'GET')).json(), [])
  for (const key of ['tham-tra', 'xac-minh']) {
    atStep(state, key, congchuc)
    assert.equal((await call('/api/tasks/t1', undefined, 'GET')).statusCode, 403, key)
  }
})

test('only the one-stop desk reads referred questions and marks them answered', async (t) => {
  const { state, call } = await fixture(t, { referred: [{ id: 7, question: 'Lệ phí?', asked_at: '2026-11-04T00:00:00Z', answered: false }] })
  for (const user of [state.user, congchuc, lanhdao, { ...motcua, roles: ['officer'] }]) {
    state.user = user
    assert.equal((await call('/api/referred-questions', undefined, 'GET')).statusCode, 403)
    assert.equal((await call('/api/referred-questions/7/answered')).statusCode, 403)
  }
  state.user = motcua
  assert.deepEqual((await call('/api/referred-questions', undefined, 'GET')).json().map((q) => q.question), ['Lệ phí?'])
  assert.equal((await call('/api/referred-questions/7/answered')).statusCode, 200)
  assert.deepEqual(state.writes.at(-1).body, { answered: true })
  assert.equal((await call('/api/referred-questions/8/answered')).statusCode, 404)
  assert.equal((await call('/api/referred-questions/x/answered')).statusCode, 404)
})

test('file downloads reject traversal and issued documents, and are served as nosniff attachments', async (t) => {
  const { state, call } = await fixture(t)
  const doc = 'b6a1c0de-0000-4000-8000-000000000001'
  for (const url of ['/api/files/x/..', `/api/files/./documents%2F${doc}.pdf`, `/api/files/%2E/documents%2F${doc}.pdf`,
    `/api/files/x/..%2Fdocuments%2F${doc}.pdf`, `/api/files/documents/${doc}.pdf`, `/api/files/${doc}/..`, `/api/files/${doc}/.hidden`]) {
    assert.equal((await call(url, undefined, 'GET')).statusCode, 404, url)
  }
  assert.deepEqual(state.fileKeys, [])
  const res = await call(`/api/files/${doc}/gi%E1%BA%A5y-t%E1%BB%9D_1.pdf`, undefined, 'GET')
  assert.equal(res.statusCode, 200, res.body)
  assert.equal(res.headers['x-content-type-options'], 'nosniff')
  assert.equal(res.headers['content-disposition'], 'attachment')
  assert.equal(state.fileKeys.length, 1)
})

test('uploaded file names never start with a dot', async (t) => {
  const { app, state } = await fixture(t)
  for (const [name, want] of [['..', '_..'], ['.env', '_.env'], ['a/../b.pdf', 'a_.._b.pdf'], ['giấy.pdf', 'giấy.pdf']]) {
    const res = await app.inject({ method: 'POST', url: '/api/files', payload: 'x',
      headers: { authorization: 'Bearer test', 'content-type': 'text/plain', 'x-file-name': encodeURI(name) } })
    assert.equal(res.statusCode, 200, res.body)
    assert.equal(res.json().key.split('/')[1], want)
    assert.equal(state.putKeys.at(-1), res.json().key)
  }
})

test('citizen supplement detail carries no staff-only notes', async (t) => {
  const { state, call } = await fixture(t, { vars: { initiator: 'dan.an', wardCode: '26740', kind: 'a', title: 'x',
    aiNotes: JSON.stringify([{ message: 'Thiếu giấy' }]), issueError: 'lỗi cấp giấy' } })
  state.task = { ...state.task, taskDefinitionKey: 'supplement', assignee: 'dan.an', name: 'Bổ sung hồ sơ' }
  const detail = (await call('/api/tasks/t1', undefined, 'GET')).json()
  assert.deepEqual([detail.aiNotes, detail.issueError], [[], null])
})

// The words of a signed sentence, as the speech route would say them: nothing here turns the browser's text into speech.
const said = (signer, speech) => speech.map((p) => signer.verify(p.token))

test('every field label of a service carries signed speech, and a label with no words carries none', async (t) => {
  const signer = createSigner()
  const { call } = await fixture(t, { signer })
  const [svc] = (await call('/api/services', undefined, 'GET')).json()
  for (const f of svc.form) {
    assert.ok(Array.isArray(f.speech), `${f.id} has a speech list`)
    assert.deepEqual(said(signer, f.speech), spokenSentences(f.name ?? '').map((x) => x.spoken), f.id)
  }
  assert.ok(svc.form.find((f) => f.id === 'title').speech.length > 0)
})

test('the staff comment on a request carries signed speech; a request without one carries none', async (t) => {
  const signer = createSigner()
  const { state, call } = await fixture(t, { signer, requests: [{ id: 1, process_instance_id: 'p1', title: 'Đăng ký khai sinh' }], variablesByProcess: { p1: { initiator: 'dan.an' } } })
  assert.deepEqual((await call('/api/requests', undefined, 'GET')).json()[0].commentSpeech, [])
  state.variablesByProcess.p1 = { initiator: 'dan.an', comment: 'Thiếu tờ khai. Xin bổ sung giấy chứng sinh.' }
  const [r] = (await call('/api/requests', undefined, 'GET')).json()
  assert.deepEqual(said(signer, r.commentSpeech), spokenSentences('Thiếu tờ khai. Xin bổ sung giấy chứng sinh.').map((x) => x.spoken))
  assert.ok(r.commentSpeech.length >= 1)
})

test('a supplement task carries signed speech for its field labels and for the officer\'s comment', async (t) => {
  const signer = createSigner()
  const { state, call } = await fixture(t, { signer })
  state.task = { ...state.task, taskDefinitionKey: 'supplement', name: 'Bổ sung hồ sơ', assignee: 'dan.an' }
  state.vars = { ...state.vars, comment: 'Thiếu bản sao giấy tờ' }
  const task = (await call('/api/tasks/t1', undefined, 'GET')).json()
  assert.deepEqual(said(signer, task.lastCommentSpeech), spokenSentences('Thiếu bản sao giấy tờ').map((x) => x.spoken))
  assert.deepEqual(said(signer, task.form.find((f) => f.id === 'title').speech), spokenSentences('Nội dung').map((x) => x.spoken))
  state.vars = { ...state.vars, comment: '' }
  assert.deepEqual((await call('/api/tasks/t1', undefined, 'GET')).json().lastCommentSpeech, [])
})

test('there is still no way to have text of one\'s own spoken', async (t) => {
  const { app } = await fixture(t, { signer: createSigner() })
  for (const url of ['/public/speech/Xin%20chao', '/public/speech/abc.def']) assert.equal((await app.inject({ method: 'GET', url })).statusCode, 404, url)
})
