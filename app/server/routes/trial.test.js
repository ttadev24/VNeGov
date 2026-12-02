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
import { HttpError } from '../forms.js'
import { contentHash } from '../knowledge.js'
import { AI_LANE } from '../luong.js'
import { buildApp } from '../index.js'
import { trialFiles } from '../trialRun.js'

const CODE = '1.004873'
const LANES = [{ id: 'mot-cua', name: 'Chuyên viên một cửa', color: 0 }, { ...AI_LANE }, { id: 'lanh-dao', name: 'Lãnh đạo phòng', color: 1 }]
const step = (id, kind, next = [], extra = {}) => ({ id, kind, title: `Bước ${id}`, lane: kind === 'gate' ? 'lanh-dao' : 'mot-cua', next, ...extra })
// start -> task -> gate (Đạt: end, Chưa đạt: back) -> end: no AI step, so the routes run without a model.
const LUONG = {
  lanes: LANES,
  steps: [
    step('s', 'start', [{ to: 'b1' }]),
    step('b1', 'task', [{ to: 'g1' }], { time: { hours: 4 } }),
    step('g1', 'gate', [{ to: 'end', label: 'Đạt' }, { to: 'b1', label: 'Chưa đạt' }]),
    step('end', 'end'),
  ],
}
const SERVICE = { identifier: CODE, name: 'Đăng ký khai sinh', processingTime: 'P5D', legislation: [] }
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47])

const matches = (row, query) => [...new URLSearchParams(query)].filter(([k]) => !['select', 'order', 'limit'].includes(k)).every(([k, cond]) => {
  const [op, ...rest] = cond.split('.')
  const have = k.split(/->>?/).reduce((v, p) => (v == null ? undefined : v[p]), row)
  if (op === 'eq') return String(have ?? '') === rest.join('.')
  if (op === 'in') return rest.join('.').slice(1, -1).split(',').includes(String(have))
  if (op === 'lt') return have != null && String(have) < rest.join('.')
  throw new Error(`filter ${k}=${cond} not understood`)
})

// PostgREST and Flowable in miniature: the deployed XML decides which task is open.
function platform() {
  const tables = { services: [{ code: CODE, jsonld: SERVICE, draft: null }], service_workflows: [{ service_code: CODE, body: LUONG }], service_rules: [], drafts: [], trial_runs: [], law_articles: [] }
  const instances = {}
  const processes = {}
  let n = 0
  const move = (pi, node, branch) => {
    const bpmn = processes[pi.def]
    for (;;) {
      if (bpmn.tasks.has(node)) { pi.task = node; return }
      if (bpmn.ends.has(node)) { pi.task = null; return }
      const out = bpmn.flows.filter((f) => f.from === node)
      node = (out.length > 1 || out[0]?.cond ? out.find((f) => f.cond === branch) : out[0]).to
    }
  }
  const gw = async (_t, path, { method = 'GET', body, form } = {}) => {
    const [base, query = ''] = path.split('?')
    if (base.startsWith('/data/')) {
      const table = tables[base.slice(6)]
      const found = table.filter((r) => matches(r, query))
      if (method === 'GET') {
        const limit = new URLSearchParams(query).get('limit')
        return structuredClone(limit ? found.slice(0, Number(limit)) : found)
      }
      if (method === 'POST') { const row = { status: 'dang-chay', result: null, finished_at: null, sample: null, own_files: false, ...structuredClone(body) }; table.push(row); return [structuredClone(row)] }
      for (const r of found) Object.assign(r, structuredClone(body))
      return structuredClone(found)
    }
    if (path.startsWith('/workflow/repository/deployments?name=')) return { data: [] }
    if (path.startsWith('/workflow/repository/deployments?deploymentName=')) {
      const xml = await form.get('file').text()
      const ids = (tag) => [...xml.matchAll(new RegExp(`<${tag} id="([^"]+)"`, 'g'))].map((m) => m[1])
      const flows = [...xml.matchAll(/<sequenceFlow id="[^"]+" sourceRef="([^"]+)" targetRef="([^"]+)"(?:\/>|>\s*<conditionExpression[^>]*>\$\{branch == '([^']+)'\}<\/conditionExpression>)/g)].map(([, from, to, cond]) => ({ from, to, cond }))
      const deploymentId = `dep-${Object.keys(processes).length + 1}`
      processes[deploymentId] = { start: ids('startEvent')[0], tasks: new Set(ids('userTask')), ends: new Set(ids('endEvent')), flows }
      return { id: deploymentId }
    }
    // One definition per deployment, named after it here.
    if (path.startsWith('/workflow/repository/process-definitions?deploymentId=')) return { data: [{ id: decodeURIComponent(path.split('=')[1]) }] }
    if (path === '/workflow/runtime/process-instances' && method === 'POST') {
      const id = `pi-${++n}`
      instances[id] = { def: body.processDefinitionId, task: null }
      move(instances[id], processes[body.processDefinitionId].start)
      return { id }
    }
    if (path === '/workflow/query/tasks') {
      const key = instances[body.processInstanceId]?.task
      return { data: key ? [{ id: `task:${body.processInstanceId}:${key}`, taskDefinitionKey: key }] : [] }
    }
    if (path.startsWith('/workflow/runtime/tasks/')) {
      const [, pid, key] = decodeURIComponent(path.split('/').pop()).split(':')
      const branch = body.variables.find((v) => v.name === 'branch')?.value
      move(instances[pid], processes[instances[pid].def].flows.find((f) => f.from === key).to, branch)
      return null
    }
    if (path.startsWith('/workflow/runtime/process-instances/') && method === 'DELETE') { delete instances[decodeURIComponent(path.split('/').pop())]; return null }
    throw new Error(`unexpected ${method} ${path}`)
  }
  return { gw, tables }
}

async function setup(t, { files } = {}) {
  const p = platform()
  const app = await buildApp({
    logger: false,
    verifyUser: async (header) => {
      const username = header.replace('Bearer ', '')
      return { username, roles: username === 'dan' ? [] : username === 'lanhdao' ? ['lanh-dao-so'] : ['chuyen-vien-so'], token: 'user' }
    },
    bffToken: async () => 'service',
    gw: p.gw,
    trialFiles: files,
  })
  t.after(() => app.close())
  const call = (method, url, { user = 'an', body, type = 'application/json', headers = {} } = {}) => app.inject({
    method, url, headers: { authorization: `Bearer ${user}`, ...(body === undefined ? {} : { 'content-type': type }), ...headers },
    payload: body === undefined || type !== 'application/json' ? body : JSON.stringify(body),
  })
  const drop = (user = 'an', type = 'image/png', name = 'Giấy của dân.png') => call('POST', '/api/designer/trial-files', { user, body: PNG, type, headers: { 'x-file-name': encodeURIComponent(name) } })
  const start = (body = { sample: 'ba-giay' }, user = 'an') => call('POST', `/api/designer/services/${CODE}/trials`, { user, body })
  // The run stops at the gate in the background; wait until the page would see it.
  const waitFor = async (id, status, user = 'an') => {
    for (let i = 0; i < 100; i++) {
      const res = await call('GET', `/api/designer/trials/${id}`, { user })
      const run = res.json()
      if (run.status === status && !run.state?.busy) return run
      await new Promise((r) => setTimeout(r, 10))
    }
    assert.fail(`run ${id} never reached ${status}`)
  }
  return { call, drop, start, waitFor, tables: p.tables }
}

test('the sample sets are listed with their file names', async (t) => {
  const { call } = await setup(t)
  const res = await call('GET', '/api/designer/trial-samples')
  assert.equal(res.statusCode, 200)
  const first = res.json()[0]
  assert.deepEqual(Object.keys(first).sort(), ['facts', 'id', 'name', 'papers'])
  assert.ok(first.papers.length > 0 && first.papers.every((p) => typeof p === 'string'))
  assert.equal(typeof first.facts, 'object')
})

test('the source of a run is the workflow and rule questions it would run, with the hash it would record', async (t) => {
  const { call, tables } = await setup(t)
  const url = `/api/designer/services/${CODE}/trials/source`
  const FACT = { id: 'so-goc', question: 'Đã có sổ gốc?', options: [{ value: 'co', label: 'Có' }, { value: 'khong', label: 'Không' }] }
  tables.service_rules = [{ service_code: CODE, body: { service: CODE, facts: [FACT], rules: [] } }]
  const approved = (await call('GET', url)).json()
  assert.deepEqual(approved, { luong: LUONG, luongHash: contentHash(LUONG), facts: [FACT] })
  // A submitted draft is what a run plays when nothing is open (the leader runs what waits for them); an open one wins over it.
  const waiting = { ...LUONG, prompt: 'đang chờ duyệt' }
  const open = { ...LUONG, prompt: 'đang soạn' }
  tables.drafts = [{ ref: CODE, kind: 'quy-trinh', status: 'cho-duyet', body: waiting }]
  assert.equal((await call('GET', url)).json().luongHash, contentHash(waiting))
  tables.drafts = [{ ref: CODE, kind: 'quy-trinh', status: 'cho-duyet', body: waiting }, { ref: CODE, kind: 'quy-trinh', status: 'nhap', body: open }]
  const drafted = (await call('GET', url, { user: 'lanhdao' })).json()
  assert.deepEqual(drafted.luong, open)
  assert.equal(drafted.luongHash, contentHash(open))
  tables.drafts = []
  tables.service_workflows = []
  assert.equal((await call('GET', url)).statusCode, 204)
  assert.equal((await call('GET', `/api/designer/services/khong%20hop%20le/trials/source`)).statusCode, 404)
})

test('a citizen without a department role is refused', async (t) => {
  const { call } = await setup(t)
  assert.equal((await call('GET', '/api/designer/trial-samples', { user: 'dan' })).statusCode, 403)
})

test('a missing sample is 400, a sample that does not exist is 400', async (t) => {
  const { start } = await setup(t)
  assert.equal((await start({ sample: 'khong-co' })).json().message, 'Không có bộ hồ sơ mẫu này')
  assert.equal((await start({})).statusCode, 400)
})

test('a plain text file is 415, an empty one 400, a good one gives an id', async (t) => {
  const { drop, call } = await setup(t)
  assert.equal((await drop('an', 'text/plain')).statusCode, 415)
  assert.equal((await call('POST', '/api/designer/trial-files', { body: Buffer.alloc(0), type: 'image/png' })).statusCode, 400)
  const ok = await drop()
  assert.equal(ok.statusCode, 200)
  assert.match(ok.json().id, /^[0-9a-f-]{36}$/)
})

test('the sixth waiting file of one person is 409, another person is not affected', async (t) => {
  const { drop } = await setup(t)
  for (let i = 0; i < 5; i++) assert.equal((await drop()).statusCode, 200)
  const sixth = await drop()
  assert.equal(sixth.statusCode, 409)
  assert.equal(sixth.json().message, 'Tối đa 5 tệp cho một lượt')
  assert.equal((await drop('binh')).statusCode, 200)
})

test('a run starts with 202, waits at the gate, and only its starter may choose', async (t) => {
  const { start, call, waitFor } = await setup(t)
  const res = await start()
  assert.equal(res.statusCode, 202)
  const { id } = res.json()
  const run = await waitFor(id, 'dang-chay')
  assert.equal(run.state.waiting.stepId, 'g1')
  assert.deepEqual(run.state.waiting.branches.map((b) => b.to), ['end', 'b1'])

  const other = await call('POST', `/api/designer/trials/${id}/choose`, { user: 'lanhdao', body: { branch: 'end' } })
  assert.equal(other.statusCode, 403)
  assert.equal(other.json().message, 'Lượt chạy thử này của người khác')

  const mine = await call('POST', `/api/designer/trials/${id}/choose`, { body: { branch: 'end' } })
  assert.equal(mine.statusCode, 200)
  assert.equal(mine.json().waiting, null)
  const done = await waitFor(id, 'xong')
  assert.equal(done.result.gates, 1)
})

test('a second click on the same gate is 409', async (t) => {
  const { start, call, waitFor } = await setup(t)
  const { id } = (await start()).json()
  await waitFor(id, 'dang-chay')
  const url = `/api/designer/trials/${id}/choose`
  const [a, b] = await Promise.all([call('POST', url, { body: { branch: 'end' } }), call('POST', url, { body: { branch: 'end' } })])
  assert.deepEqual([a.statusCode, b.statusCode].sort(), [200, 409])
})

test('a branch that is not offered is 400, a missing one too', async (t) => {
  const { start, call, waitFor } = await setup(t)
  const { id } = (await start()).json()
  await waitFor(id, 'dang-chay')
  assert.equal((await call('POST', `/api/designer/trials/${id}/choose`, { body: { branch: 'khac' } })).statusCode, 400)
  assert.equal((await call('POST', `/api/designer/trials/${id}/choose`, { body: {} })).statusCode, 400)
})

test('an unknown run is 404 on every read and write', async (t) => {
  const { call } = await setup(t)
  const id = '00000000-0000-4000-8000-000000000000'
  assert.equal((await call('GET', `/api/designer/trials/${id}`)).statusCode, 404)
  assert.equal((await call('POST', `/api/designer/trials/${id}/choose`, { body: { branch: 'end' } })).statusCode, 404)
  assert.equal((await call('DELETE', `/api/designer/trials/${id}`)).statusCode, 404)
  assert.equal((await call('GET', '/api/designer/trials/khong-phai-uuid')).statusCode, 404)
})

test('abandoning a run is 204, the run reads as bo, and another person cannot abandon it', async (t) => {
  const { start, call, waitFor } = await setup(t)
  const { id } = (await start()).json()
  await waitFor(id, 'dang-chay')
  assert.equal((await call('DELETE', `/api/designer/trials/${id}`, { user: 'lanhdao' })).statusCode, 403)
  assert.equal((await call('DELETE', `/api/designer/trials/${id}`)).statusCode, 204)
  assert.equal((await call('GET', `/api/designer/trials/${id}`)).json().status, 'bo')
})

test('latest is 204 without a finished run, then returns the run that matches the workflow hash', async (t) => {
  const { start, call, waitFor } = await setup(t)
  const hash = contentHash(LUONG)
  const url = `/api/designer/services/${CODE}/trials/latest`
  assert.equal((await call('GET', `${url}?hash=${hash}`)).statusCode, 204)
  const { id } = (await start()).json()
  await waitFor(id, 'dang-chay')
  assert.equal((await call('GET', `${url}?hash=${hash}`)).statusCode, 204)
  await call('POST', `/api/designer/trials/${id}/choose`, { body: { branch: 'end' } })
  await waitFor(id, 'xong')
  const same = (await call('GET', `${url}?hash=${hash}`)).json()
  assert.equal(same.matches, true)
  assert.equal(same.run.id, id)
  assert.equal(same.run.runBy, 'an')
  assert.equal((await call('GET', `${url}?hash=${'0'.repeat(64)}`)).json().matches, false)
})

test('a run with dropped files whose files are gone after a restart reads as bo', async (t) => {
  const files = trialFiles()
  const { drop, start, call, waitFor } = await setup(t, { files })
  const fileId = (await drop()).json().id
  const { id } = (await start({ fileIds: [fileId] })).json()
  await waitFor(id, 'dang-chay')
  files.drop(id)
  const run = (await call('GET', `/api/designer/trials/${id}`)).json()
  assert.equal(run.status, 'bo')
})

test('dropped files are used once: a second run with the same ids is 400', async (t) => {
  const { drop, start } = await setup(t)
  const fileId = (await drop()).json().id
  assert.equal((await start({ fileIds: [fileId] })).statusCode, 202)
  const again = await start({ fileIds: [fileId] })
  assert.equal(again.statusCode, 400)
  assert.equal(again.json().message, 'Tệp không còn, thả lại')
})

test('facts that are not an object are 400', async (t) => {
  const { drop, start } = await setup(t)
  const fileId = (await drop()).json().id
  assert.equal((await start({ fileIds: [fileId], facts: 'x' })).statusCode, 400)
})
