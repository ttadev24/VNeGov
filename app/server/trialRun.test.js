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
import { contentHash } from './knowledge.js'
import { AI_LANE } from './luong.js'
import { runAiStep } from './trialJobs.js'
import { trialSources, startTrial, advance, choose, cancel, readTrial, latestTrial, sweepTrials, trialFiles } from './trialRun.js'

const CODE = '1.004873'
const NOW = Date.parse('2026-11-23T03:00:00Z')
const AN = { username: 'chuyenvien.an' }
const BINH = { username: 'lanhdao.binh' }
const LANES = [{ id: 'mot-cua', name: 'Chuyên viên một cửa', color: 0 }, { ...AI_LANE }, { id: 'lanh-dao', name: 'Lãnh đạo phòng', color: 1 }]

const step = (id, kind, next = [], extra = {}) => ({ id, kind, title: `Bước ${id}`, lane: kind === 'ai' ? AI_LANE.id : kind === 'gate' ? 'lanh-dao' : 'mot-cua', next, ...extra })
const gate = (id, ...branches) => step(id, 'gate', branches.map(([to, label]) => ({ to, label })))
// start -> task -> ai(doc-giay) -> gate (Đạt: end, Chưa đạt: back to the task) -> end
const LUONG = {
  lanes: LANES,
  steps: [
    step('s', 'start', [{ to: 'b1' }]),
    step('b1', 'task', [{ to: 'a1' }], { time: { hours: 4 } }),
    step('a1', 'ai', [{ to: 'g1' }], { does: 'doc-giay' }),
    gate('g1', ['end', 'Đạt'], ['b1', 'Chưa đạt: trả bổ sung']),
    step('end', 'end'),
  ],
}
const SERVICE = { identifier: CODE, name: 'Đăng ký khai sinh', processingTime: 'P5D', legislation: ['luat-ho-tich/dieu-16'] }
const RULES = { facts: [], rules: [{ id: 'r1', basis: { article: 'luat-ho-tich/dieu-17' } }] }

const pathOf = (key) => key.split(/->>?/)
const valueAt = (row, key) => pathOf(key).reduce((v, k) => (v == null ? undefined : v[k]), row)
const filtersOf = (query) => [...new URLSearchParams(query)].filter(([k]) => !['select', 'order', 'limit'].includes(k))
const matches = (row, filters) => filters.every(([k, cond]) => {
  const [op, ...rest] = cond.split('.')
  const v = rest.join('.')
  const have = valueAt(row, k)
  if (op === 'eq') return String(have ?? '') === v
  if (op === 'in') return v.slice(1, -1).split(',').includes(String(have))
  if (op === 'lt') return have != null && String(have) < v
  if (op === 'is') return v === 'null' ? have == null : String(have) === v
  throw new Error(`filter ${k}=${cond} not understood`)
})

/** Flowable as a trial run sees it: the deployed XML decides the open task, so the branch variable really routes. */
function parseBpmn(xml) {
  const ids = (tag) => [...xml.matchAll(new RegExp(`<${tag} id="([^"]+)"`, 'g'))].map((m) => m[1])
  const flows = [...xml.matchAll(/<sequenceFlow id="[^"]+" sourceRef="([^"]+)" targetRef="([^"]+)"(?:\/>|>\s*<conditionExpression[^>]*>\$\{branch == '([^']+)'\}<\/conditionExpression>)/g)]
    .map(([, from, to, cond]) => ({ from, to, cond }))
  return { start: ids('startEvent')[0], tasks: new Set(ids('userTask')), ends: new Set(ids('endEvent')), flows }
}

function platform({ services = [{ code: CODE, jsonld: SERVICE, draft: null }], workflows = [{ service_code: CODE, body: LUONG }],
  rules = [{ service_code: CODE, body: RULES }], drafts = [], runs = [], instances = {}, on } = {}) {
  const tables = {
    services, service_workflows: workflows, service_rules: rules, drafts, trial_runs: runs,
    law_articles: [{ id: 'luat-ho-tich/dieu-16', text: 'Điều 16. Thủ tục đăng ký khai sinh' }, { id: 'luat-ho-tich/dieu-17', text: 'Điều 17. Thẩm quyền' }],
  }
  const state = { tables, deployments: [], processes: {}, latest: {}, startedOn: {}, instances: { ...instances }, completed: [], deleted: [], calls: [], nextPi: 1 }
  const move = (pi, node, vars) => {
    const bpmn = state.processes[pi.def]
    for (;;) {
      if (bpmn.tasks.has(node)) { pi.task = node; return }
      if (bpmn.ends.has(node)) { pi.task = null; return }
      const out = bpmn.flows.filter((f) => f.from === node)
      const taken = out.length > 1 || out[0]?.cond ? out.find((f) => f.cond === vars.branch) : out[0]
      if (!taken) throw Object.assign(new HttpError(502, 'Nền tảng từ chối yêu cầu'), { detail: `no flow out of ${node} for ${vars.branch}` })
      node = taken.to
    }
  }
  const gw = async (_t, path, { method = 'GET', body, form } = {}) => {
    state.calls.push({ method, path, body })
    await on?.({ method, path, body, state })
    const [base, query = ''] = path.split('?')
    if (base.startsWith('/data/')) {
      const table = tables[base.slice('/data/'.length)]
      if (!table) throw new Error(`unexpected table ${base}`)
      const found = table.filter((r) => matches(r, filtersOf(query)))
      if (method === 'GET') {
        const params = new URLSearchParams(query)
        const [col, dir] = (params.get('order') ?? '').split('.')
        const sorted = col ? [...found].sort((a, b) => String(a[col]).localeCompare(String(b[col])) * (dir === 'desc' ? -1 : 1)) : found
        return structuredClone(params.get('limit') ? sorted.slice(0, Number(params.get('limit'))) : sorted)
      }
      if (method === 'POST') {
        const row = { status: 'dang-chay', result: null, finished_at: null, sample: null, own_files: false, ...structuredClone(body) }
        table.push(row)
        return [structuredClone(row)]
      }
      if (method === 'PATCH') { for (const r of found) Object.assign(r, structuredClone(body)); return structuredClone(found) }
    }
    if (path.startsWith('/workflow/repository/deployments?name=')) {
      return { data: state.deployments.filter((d) => d.name === decodeURIComponent(path.split('=')[1])).map(({ id, name }) => ({ id, name })) }
    }
    // Each deployment holds one definition `<key>:<n>`; a start by key runs the latest one, as Flowable does.
    if (path.startsWith('/workflow/repository/deployments?deploymentName=') && method === 'POST') {
      const file = form.get('file')
      const xml = await file.text()
      const key = file.name.replace('.bpmn20.xml', '')
      const n = state.deployments.length + 1
      const deployment = { id: `dep-${n}`, name: decodeURIComponent(path.split('=')[1]), file: file.name, definitionId: `${key}:${n}` }
      state.deployments.push(deployment)
      state.processes[deployment.definitionId] = parseBpmn(xml)
      state.latest[key] = deployment.definitionId
      return { id: deployment.id, name: deployment.name }
    }
    if (path.startsWith('/workflow/repository/process-definitions?deploymentId=')) {
      const id = decodeURIComponent(path.split('=')[1])
      return { data: state.deployments.filter((d) => d.id === id).map((d) => ({ id: d.definitionId })) }
    }
    if (path === '/workflow/runtime/process-instances' && method === 'POST') {
      const id = `pi-${state.nextPi++}`
      const pi = { def: body.processDefinitionId ?? state.latest[body.processDefinitionKey], task: null }
      state.instances[id] = pi
      state.startedOn[id] = pi.def
      move(pi, state.processes[pi.def].start, {})
      return { id }
    }
    if (path === '/workflow/query/tasks') {
      const key = state.instances[body.processInstanceId]?.task
      if (!key || (body.taskDefinitionKey && body.taskDefinitionKey !== key)) return { data: [] }
      return { data: [{ id: `task:${body.processInstanceId}:${key}`, taskDefinitionKey: key }] }
    }
    if (path.startsWith('/workflow/runtime/tasks/') && method === 'POST') {
      const [, pid, key] = decodeURIComponent(path.split('/').pop()).split(':')
      const pi = state.instances[pid]
      if (pi?.task !== key) throw Object.assign(new HttpError(404, 'Nền tảng từ chối yêu cầu'), { detail: 'POST -> 404' })
      const variables = Object.fromEntries(body.variables.map((v) => [v.name, v.value]))
      state.completed.push({ key, variables })
      const out = state.processes[pi.def].flows.find((f) => f.from === key)
      move(pi, out.to, variables)
      return null
    }
    if (path.startsWith('/workflow/runtime/process-instances/') && method === 'DELETE') {
      const id = decodeURIComponent(path.split('/').pop())
      state.deleted.push(id)
      if (!state.instances[id] || state.instances[id].task === null) throw new HttpError(404, 'Nền tảng từ chối yêu cầu')
      delete state.instances[id]
      return null
    }
    throw new Error(`unexpected ${method} ${path}`)
  }
  return { gw, state }
}

/** A runAiStep stand-in that records every ctx and moves the clock two minutes per job. */
function fakeJobs({ answer, clock } = {}) {
  const calls = []
  const runAiStep = async (does, ctx) => {
    calls.push({ does, ctx })
    if (clock) clock.t += 2 * 60_000
    return answer?.(does, ctx) ?? { ok: true, text: `Đọc giấy tờ: nhận ra ${ctx.papers.length} giấy`, data: { read: ctx.papers.map((p) => ({ file: p.name, docType: 'can-cuoc', name: 'Căn cước', ok: true })) } }
  }
  return { jobs: { runAiStep }, calls }
}

async function begin(opts = {}) {
  const p = opts.platform ?? platform(opts.data)
  const files = opts.files ?? trialFiles()
  const clock = { t: NOW }
  const { jobs, calls } = fakeJobs({ answer: opts.answer, clock })
  const now = () => new Date(clock.t)
  const ctx = { gw: p.gw, token: 'svc', files, jobs, now }
  const { id, done } = await startTrial({ ...ctx, code: CODE, user: AN, sample: 'ba-giay', ...opts.start })
  await done
  return { ...p, ...ctx, id, calls, clock }
}
const rowOf = (state, id) => state.tables.trial_runs.find((r) => r.id === id)
const rejectsWith = (status, message) => (e) => e instanceof HttpError && e.status === status && (message === undefined || e.message === message)
const chooseAndWait = async (ctx, id, branch, user = AN) => {
  const { state, done } = await choose({ ...ctx, id, user, branch })
  await done
  return state
}

test('a run stops at the first gate after the AI step', async () => {
  const { state, id, calls } = await begin()
  const row = rowOf(state, id)
  assert.equal(row.status, 'dang-chay')
  assert.equal(row.ref, CODE)
  assert.equal(row.luong_hash, contentHash(LUONG))
  assert.equal(row.run_by, AN.username)
  assert.equal(row.state.busy, false)
  assert.equal(row.state.at, 'g1')
  assert.deepEqual(row.state.waiting, {
    stepId: 'g1', kind: 'gate', role: 'Lãnh đạo phòng',
    branches: [{ to: 'end', label: 'Đạt' }, { to: 'b1', label: 'Chưa đạt: trả bổ sung' }],
  })
  assert.deepEqual(row.state.log.map((l) => [l.stepId, l.kind, l.hours, l.ok]), [['s', 'start', 0, true], ['b1', 'task', 4, true], ['a1', 'ai', 4, true]])
  assert.equal(row.state.log[0].text, 'Tiếp nhận hồ sơ thử')
  assert.equal(calls.length, 1)
  assert.equal(calls[0].does, 'doc-giay')
  assert.equal(calls[0].ctx.own, false)
  assert.equal(calls[0].ctx.papers.length, 3)
  assert.deepEqual(calls[0].ctx.service, SERVICE)
  assert.deepEqual(calls[0].ctx.articles.map((a) => a.id).sort(), ['luat-ho-tich/dieu-16', 'luat-ho-tich/dieu-17'])
  assert.equal(state.deployments[0].name.startsWith(`thu-${CODE}-`), true)
  assert.equal(state.deployments[0].file, `thu-${CODE}.bpmn20.xml`)
  const read = await readTrial({ gw: platform().gw, token: 'svc', id, files: trialFiles() }).catch((e) => e)
  assert.equal(read.status, 404)
})

test('readTrial shows the run without its inner working', async () => {
  const { gw, files, id } = await begin()
  const run = await readTrial({ gw, token: 'svc', id, files })
  assert.deepEqual(Object.keys(run).sort(), ['id', 'luongHash', 'ref', 'result', 'runBy', 'state', 'status'])
  assert.deepEqual(Object.keys(run.state).sort(), ['at', 'busy', 'hours', 'log', 'waiting'])
  assert.equal(run.luongHash, contentHash(LUONG))
  await assert.rejects(readTrial({ gw, token: 'svc', id: 'not-a-uuid', files }), rejectsWith(404, 'Không tìm thấy lượt chạy thử'))
})

test('choosing a branch moves on and ends the run', async () => {
  const ctx = await begin()
  const claimed = await chooseAndWait(ctx, ctx.id, 'end')
  assert.equal(claimed.busy, true)
  assert.equal(claimed.waiting, null)
  const row = rowOf(ctx.state, ctx.id)
  assert.equal(row.status, 'xong')
  const { state } = await readTrial({ ...ctx, id: ctx.id })
  assert.equal(state.busy, false)
  assert.equal(state.waiting, null)
  assert.equal(state.at, 'end')
  assert.ok(row.finished_at)
  assert.equal(row.result.gates, 1)
  assert.equal(row.result.hours, 4)
  assert.equal(row.result.aiSteps, 1)
  assert.equal(row.result.aiMinutes, 2)
  assert.deepEqual(row.result.slowest, { stepId: 'b1', hours: 4 })
  assert.equal(row.result.deadlineHours, 40)
  assert.equal(row.result.overdueFrom, null)
  assert.deepEqual(row.state.log.slice(-2).map((l) => [l.stepId, l.kind]), [['g1', 'gate'], ['end', 'end']])
  assert.ok(ctx.state.deleted.includes(row.process_instance_id))
  assert.equal(ctx.files.has(ctx.id), false)
})

test('a branch back loops and adds up the hours', async () => {
  const looped = { lanes: LANES, steps: [step('s', 'start', [{ to: 'b0' }]), step('b0', 'task', [{ to: 'b1' }], { time: { days: 1 } }), ...LUONG.steps.slice(1)] }
  const ctx = await begin({ data: { workflows: [{ service_code: CODE, body: looped }] } })
  await chooseAndWait(ctx, ctx.id, 'b1')
  await chooseAndWait(ctx, ctx.id, 'b1')
  await chooseAndWait(ctx, ctx.id, 'end')
  const row = rowOf(ctx.state, ctx.id)
  assert.equal(row.status, 'xong')
  assert.equal(row.state.log.filter((l) => l.stepId === 'b1').length, 3)
  assert.equal(ctx.calls.length, 3)
  assert.equal(row.result.hours, 8 + 3 * 4)
  assert.equal(row.result.gates, 3)
  assert.deepEqual(row.result.slowest, { stepId: 'b1', hours: 12 })
  assert.deepEqual(ctx.state.completed.filter((c) => c.key === 't-g1').map((c) => c.variables), [{ branch: 'b1' }, { branch: 'b1' }, { branch: 'end' }])
})

test('a branch that is not offered is refused', async () => {
  const ctx = await begin()
  await assert.rejects(choose({ ...ctx, id: ctx.id, user: AN, branch: 'x' }), rejectsWith(400, 'Nhánh không có ở bước này'))
  assert.equal(rowOf(ctx.state, ctx.id).state.waiting.stepId, 'g1')
})

test('choosing while the BFF is still busy is refused', async () => {
  const ctx = await begin()
  rowOf(ctx.state, ctx.id).state.busy = true
  await assert.rejects(choose({ ...ctx, id: ctx.id, user: AN, branch: 'end' }), rejectsWith(409, 'Lượt chạy đang bận'))
  assert.equal(ctx.state.completed.filter((c) => c.key === 't-g1').length, 0)
})

test('two clicks on a branch complete the gate once', async () => {
  const ctx = await begin()
  const [a, b] = await Promise.allSettled([choose({ ...ctx, id: ctx.id, user: AN, branch: 'end' }), choose({ ...ctx, id: ctx.id, user: AN, branch: 'end' })])
  await (a.value ?? b.value).done
  assert.deepEqual([a.status, b.status].sort(), ['fulfilled', 'rejected'])
  assert.ok(rejectsWith(409, 'Lượt chạy đang bận')((a.reason ?? b.reason)))
  assert.equal(ctx.state.completed.filter((c) => c.key === 't-g1').length, 1)
})

test('only the person who started may choose or cancel', async () => {
  const ctx = await begin()
  await assert.rejects(choose({ ...ctx, id: ctx.id, user: BINH, branch: 'end' }), rejectsWith(403, 'Lượt chạy thử này của người khác'))
  await assert.rejects(cancel({ ...ctx, id: ctx.id, user: BINH }), rejectsWith(403, 'Lượt chạy thử này của người khác'))
  assert.equal(rowOf(ctx.state, ctx.id).status, 'dang-chay')
})

test('cancelling ends the instance, drops the files and keeps the run as bo', async () => {
  const files = trialFiles()
  const fileId = files.put(AN.username, { name: 'to-khai.png', type: 'image/png', buf: Buffer.from('x') })
  const ctx = await begin({ files, start: { sample: undefined, fileIds: [fileId] } })
  assert.equal(files.has(ctx.id), true)
  await cancel({ ...ctx, id: ctx.id, user: AN })
  const row = rowOf(ctx.state, ctx.id)
  assert.equal(row.status, 'bo')
  assert.ok(row.finished_at)
  assert.equal(row.state.busy, false)
  assert.equal(row.state.waiting, null)
  assert.equal(row.state.log.at(-1).text, 'Đã bỏ lượt chạy thử')
  assert.ok(ctx.state.deleted.includes(row.process_instance_id))
  assert.equal(files.has(ctx.id), false)
  await cancel({ ...ctx, id: ctx.id, user: AN })
  await assert.rejects(choose({ ...ctx, id: ctx.id, user: AN, branch: 'end' }), rejectsWith(409, 'Lượt chạy thử đã kết thúc'))
})

test('a failing AI job still stops at the gate', async () => {
  const ctx = await begin({ answer: () => ({ ok: false, text: 'Đọc giấy tờ: không chạy được (OCR không trả lời)', data: {} }) })
  const row = rowOf(ctx.state, ctx.id)
  assert.equal(row.state.waiting.stepId, 'g1')
  assert.deepEqual(row.state.log.at(-1), { stepId: 'a1', kind: 'ai', hours: 4, text: 'Đọc giấy tờ: không chạy được (OCR không trả lời)', ok: false, minutes: 2 })
})

test('the AI steps hand their results on to the next one', async () => {
  const luong = { lanes: LANES, steps: [step('s', 'start', [{ to: 'a1' }]), step('a1', 'ai', [{ to: 'g1' }], { does: 'doc-giay' }), gate('g1', ['a2', 'Tiếp']),
    step('a2', 'ai', [{ to: 'g2' }], { does: 'doi-chieu' }), gate('g2', ['end', 'Xong']), step('end', 'end')] }
  const answer = (does) => (does === 'doc-giay'
    ? { ok: true, text: 'Đọc giấy tờ: nhận ra 1/1 giấy', data: { read: [{ file: 'can-cuoc.png', docType: 'can-cuoc', name: 'Căn cước', ok: true }] } }
    : { ok: true, text: 'Đối chiếu: đủ giấy bắt buộc', data: { check: { have: ['Căn cước'], missing: [], maybe: [] } } })
  const ctx = await begin({ data: { workflows: [{ service_code: CODE, body: luong }] }, answer, start: { facts: { 'tinh-trang': 'chua' } } })
  await chooseAndWait(ctx, ctx.id, 'a2')
  assert.deepEqual(ctx.calls[1].ctx.prior.read, [{ file: 'can-cuoc.png', docType: 'can-cuoc', name: 'Căn cước', ok: true }])
  assert.deepEqual(ctx.calls[1].ctx.facts, { 'tinh-trang': 'chua' })
  assert.deepEqual(ctx.calls[1].ctx.ruleSet, RULES)
  assert.equal(rowOf(ctx.state, ctx.id).state.waiting.stepId, 'g2')
})

test('an unsafe workflow is refused before anything is deployed', async () => {
  const broken = { lanes: LANES, steps: LUONG.steps.filter((s) => s.kind !== 'end') }
  const p = platform({ workflows: [{ service_code: CODE, body: broken }] })
  const args = { gw: p.gw, token: 'svc', code: CODE, user: AN, sample: 'ba-giay', files: trialFiles(), jobs: fakeJobs().jobs }
  await assert.rejects(startTrial(args), (e) => e.status === 409 && e.message.startsWith('Quy trình chưa chạy được: '))
  const odd = { lanes: LANES, steps: [step('s', 'start', [{ to: 'b 1' }]), step('b 1', 'task', [{ to: 'end' }]), step('end', 'end')] }
  const q = platform({ workflows: [{ service_code: CODE, body: odd }] })
  await assert.rejects(startTrial({ ...args, gw: q.gw }), (e) => e.status === 409 && e.message.startsWith('Quy trình chưa chạy được: '))
  const none = platform({ workflows: [] })
  await assert.rejects(startTrial({ ...args, gw: none.gw }), rejectsWith(409, 'Chưa có quy trình để chạy thử'))
  for (const s of [p, q, none]) {
    assert.equal(s.state.calls.some((c) => c.path.startsWith('/workflow')), false)
    assert.equal(s.state.tables.trial_runs.length, 0)
  }
})

test('a run needs a known sample or dropped files', async () => {
  const p = platform()
  const args = { gw: p.gw, token: 'svc', code: CODE, user: AN, files: trialFiles(), jobs: fakeJobs().jobs }
  await assert.rejects(startTrial({ ...args, sample: 'khong-co' }), rejectsWith(400, 'Không có bộ hồ sơ mẫu này'))
  await assert.rejects(startTrial(args), rejectsWith(400, 'Chọn bộ hồ sơ mẫu hoặc thả tệp để chạy thử'))
  await assert.rejects(startTrial({ ...args, fileIds: ['khong-co'] }), rejectsWith(400, 'Tệp không còn, thả lại'))
  await assert.rejects(startTrial({ ...args, sample: 'ba-giay', facts: 'x' }), rejectsWith(400, 'Dữ kiện không hợp lệ'))
  assert.equal(p.state.calls.some((c) => c.path.startsWith('/workflow')), false)
})

test('the latest run matches only the same workflow hash', async () => {
  const [h1, h2, h3] = ['1', '2', '3'].map((c) => c.repeat(64))
  const run = (id, hash, status, finished) => ({ id, ref: CODE, luong_hash: hash, run_by: AN.username, status, finished_at: finished, result: { hours: 1 }, state: {} })
  const p = platform({ runs: [run('r1', h1, 'xong', '2026-11-23T02:00:00.000Z'), run('r2', h2, 'xong', '2026-11-23T01:00:00.000Z'), run('r3', h3, 'dang-chay', null)] })
  const args = { gw: p.gw, token: 'svc', code: CODE }
  assert.deepEqual(await latestTrial({ ...args, luongHash: h2 }), { run: { id: 'r2', runBy: AN.username, finishedAt: '2026-11-23T01:00:00.000Z', result: { hours: 1 } }, matches: true })
  const other = await latestTrial({ ...args, luongHash: h3 })
  assert.equal(other.run.id, 'r1')
  assert.equal(other.matches, false)
  assert.equal((await latestTrial({ ...args, luongHash: 'nope' })).matches, false)
  assert.equal(await latestTrial({ gw: platform().gw, token: 'svc', code: CODE, luongHash: h1 }), null)
})

test('overdue starts at the step that passes the deadline', async () => {
  const luong = { lanes: LANES, steps: [step('s', 'start', [{ to: 't1' }]), step('t1', 'task', [{ to: 't2' }], { time: { hours: 4 } }), step('t2', 'task', [{ to: 'end' }], { time: { hours: 6 } }), step('end', 'end')] }
  const ctx = await begin({ data: { services: [{ code: CODE, jsonld: { ...SERVICE, processingTime: 'P1D' }, draft: null }], workflows: [{ service_code: CODE, body: luong }] } })
  const { result, status } = rowOf(ctx.state, ctx.id)
  assert.equal(status, 'xong')
  assert.equal(result.deadlineHours, 8)
  assert.equal(result.overdueFrom, 't2')
  assert.equal(result.hours, 10)
  assert.deepEqual(result.slowest, { stepId: 't2', hours: 6 })
  assert.equal(result.gates, 0)
  assert.equal(result.aiSteps, 0)
})

test('a deadline that is not whole days gives no deadline', async () => {
  const luong = { lanes: LANES, steps: [step('s', 'start', [{ to: 't1' }]), step('t1', 'task', [{ to: 'end' }], { time: { hours: 50 } }), step('end', 'end')] }
  const ctx = await begin({ data: { services: [{ code: CODE, jsonld: { ...SERVICE, processingTime: 'PT4H' }, draft: null }], workflows: [{ service_code: CODE, body: luong }] } })
  const { result } = rowOf(ctx.state, ctx.id)
  assert.equal(result.deadlineHours, null)
  assert.equal(result.overdueFrom, null)
})

test('old runs are swept', async () => {
  const run = (id, pi, minutesAgo) => ({ id, ref: CODE, luong_hash: '1'.repeat(64), run_by: AN.username, process_instance_id: pi, status: 'dang-chay',
    started_at: new Date(NOW - minutesAgo * 60_000).toISOString(), finished_at: null, state: { busy: false, at: 'g1', waiting: { stepId: 'g1' }, hours: 4, log: [] } })
  const p = platform({ runs: [run('old', 'pi-old', 180), run('new', 'pi-new', 10)], instances: { 'pi-old': { key: 'k', task: 't-g1' }, 'pi-new': { key: 'k', task: 't-g1' } } })
  const files = trialFiles({ now: () => NOW })
  files.hold('old', [{ name: 'a', type: 'image/png', buf: Buffer.from('x') }])
  const swept = await sweepTrials({ gw: p.gw, token: 'svc', files, now: () => new Date(NOW), maxAgeMinutes: 120 })
  assert.equal(swept, 1)
  assert.deepEqual(p.state.deleted, ['pi-old'])
  const [old, young] = p.state.tables.trial_runs
  assert.equal(old.status, 'bo')
  assert.equal(old.state.waiting, null)
  assert.ok(old.finished_at)
  assert.equal(young.status, 'dang-chay')
  assert.equal(files.has('old'), false)
})

test('nothing from the papers reaches Flowable variables', async () => {
  const files = trialFiles()
  const ids = ['ho-so-cua-toi.png', 'giay-khai-sinh-be-na.pdf'].map((name) => files.put(AN.username, { name, type: 'image/png', buf: Buffer.from(name) }))
  const ctx = await begin({ files, start: { sample: undefined, fileIds: ids, facts: { 'tinh-trang': 'chua' } } })
  assert.equal(ctx.calls[0].ctx.own, true)
  assert.deepEqual(ctx.calls[0].ctx.papers.map((p) => p.name), ['Tệp 1', 'Tệp 2'])
  assert.deepEqual(ctx.calls[0].ctx.facts, { 'tinh-trang': 'chua' })
  await chooseAndWait(ctx, ctx.id, 'end')
  const row = rowOf(ctx.state, ctx.id)
  assert.equal(row.own_files, true)
  assert.equal(row.sample, null)
  assert.equal(JSON.stringify(row).includes('ho-so-cua-toi'), false)
  assert.equal(JSON.stringify(row).includes('be-na'), false)
  for (const c of ctx.state.calls.filter((c) => c.path.startsWith('/workflow'))) {
    assert.equal(JSON.stringify(c.body ?? {}).includes('Tệp'), false)
    assert.equal(JSON.stringify(c.body ?? {}).includes('Căn cước'), false)
  }
  for (const { variables } of ctx.state.completed) assert.deepEqual(Object.keys(variables).filter((k) => k !== 'branch'), [])
  assert.equal(files.has(ctx.id), false)
})

test('a run whose dropped files were lost with a restart ends as bo', async () => {
  const files = trialFiles()
  const fileId = files.put(AN.username, { name: 'a.png', type: 'image/png', buf: Buffer.from('x') })
  const ctx = await begin({ files, start: { sample: undefined, fileIds: [fileId] } })
  const run = await readTrial({ gw: ctx.gw, token: 'svc', id: ctx.id, files: trialFiles() })
  assert.equal(run.status, 'bo')
  assert.equal(run.state.waiting, null)
  assert.ok(ctx.state.deleted.includes(rowOf(ctx.state, ctx.id).process_instance_id))
})

test('a workflow changed during the run stops it instead of running the new steps', async () => {
  const ctx = await begin()
  ctx.state.tables.service_workflows[0].body = { ...LUONG, steps: LUONG.steps.map((s) => (s.id === 'b1' ? { ...s, title: 'Sửa' } : s)) }
  await assert.rejects(choose({ ...ctx, id: ctx.id, user: AN, branch: 'end' }), rejectsWith(409, 'Quy trình đã đổi trong lúc chạy thử, hãy chạy lại'))
  const row = rowOf(ctx.state, ctx.id)
  assert.equal(row.status, 'bo')
  assert.ok(ctx.state.deleted.includes(row.process_instance_id))
  assert.equal(row.state.log.at(-1).text, 'Quy trình đã đổi trong lúc chạy thử, hãy chạy lại')
  assert.equal(ctx.state.completed.some((c) => c.key === 't-g1'), false)
})

test('a platform failure while advancing ends the run as bo and logs only the error kind', async () => {
  const p = platform({ on: ({ path, state }) => { if (path === '/workflow/query/tasks' && state.tables.trial_runs.length) throw Object.assign(new HttpError(502, 'Nền tảng từ chối yêu cầu'), { detail: 'secret detail' }) } })
  const errors = []
  const log = { error: (...args) => errors.push(args) }
  const { jobs } = fakeJobs()
  const { id, done } = await startTrial({ gw: p.gw, token: 'svc', code: CODE, user: AN, sample: 'ba-giay', files: trialFiles(), jobs, now: () => new Date(NOW), log })
  await done
  const row = rowOf(p.state, id)
  assert.equal(row.status, 'bo')
  assert.equal(row.state.busy, false)
  assert.equal(row.state.log.at(-1).text, 'Lượt chạy dừng vì lỗi hệ thống')
  assert.deepEqual(errors, [[{ errName: 'Error', status: 502 }, 'trial run stopped']])
  assert.ok(p.state.deleted.includes(row.process_instance_id))
})

test('advance on a finished run changes nothing', async () => {
  const ctx = await begin()
  await chooseAndWait(ctx, ctx.id, 'end')
  const before = structuredClone(rowOf(ctx.state, ctx.id))
  const state = await advance({ ...ctx, id: ctx.id })
  assert.deepEqual(rowOf(ctx.state, ctx.id), before)
  assert.equal(state.busy, false)
})

test('trialSources reads the open drafts before the ones in force', async () => {
  const drafted = { ...LUONG, steps: LUONG.steps.map((s) => (s.id === 'b1' ? { ...s, title: 'Bản nháp' } : s)) }
  const draftRules = { facts: [], rules: [] }
  const p = platform({
    services: [{ code: CODE, jsonld: SERVICE, draft: { ...SERVICE, name: 'Bản nháp thủ tục', legislation: [] } }],
    drafts: [{ id: 'd1', kind: 'quy-trinh', ref: CODE, status: 'nhap', body: drafted }, { id: 'd2', kind: 'quy-tac', ref: CODE, status: 'tra-ve', body: draftRules },
      { id: 'd3', kind: 'quy-trinh', ref: CODE, status: 'cho-duyet', body: LUONG }],
  })
  const got = await trialSources({ gw: p.gw, token: 'svc', code: CODE })
  assert.equal(got.service.name, 'Bản nháp thủ tục')
  assert.deepEqual(got.luong, drafted)
  assert.deepEqual(got.ruleSet, draftRules)
  assert.deepEqual(got.articles, [])
  await assert.rejects(trialSources({ gw: platform({ services: [] }).gw, token: 'svc', code: CODE }), rejectsWith(404, 'Không tìm thấy thủ tục'))
})

test('trialSources reads the workflow waiting for approval when no draft is open', async () => {
  const waiting = { ...LUONG, steps: LUONG.steps.map((s) => (s.id === 'b1' ? { ...s, title: 'Đang chờ duyệt' } : s)) }
  const p = platform({
    services: [{ code: CODE, jsonld: SERVICE, draft: null }],
    drafts: [{ id: 'd3', kind: 'quy-trinh', ref: CODE, status: 'cho-duyet', body: waiting }],
  })
  const got = await trialSources({ gw: p.gw, token: 'svc', code: CODE })
  assert.deepEqual(got.luong, waiting)
})

test('the file store hands files to their owner once and forgets them after the max age', () => {
  let t = NOW
  const files = trialFiles({ now: () => t, maxAgeMinutes: 120 })
  const file = { name: 'a.png', type: 'image/png', buf: Buffer.from('x') }
  const a = files.put(AN.username, file)
  assert.throws(() => files.take(BINH.username, [a]), rejectsWith(400, 'Tệp không còn, thả lại'))
  assert.deepEqual(files.take(AN.username, [a]), [file])
  assert.throws(() => files.take(AN.username, [a]), rejectsWith(400, 'Tệp không còn, thả lại'))
  for (let i = 0; i < 5; i++) files.put(AN.username, file)
  assert.throws(() => files.put(AN.username, file), rejectsWith(409, 'Tối đa 5 tệp cho một lượt'))
  files.hold('run-1', [file])
  assert.deepEqual(files.get('run-1'), [file])
  t += 121 * 60_000
  assert.equal(files.has('run-1'), false)
  assert.equal(files.get('run-1'), undefined)
  assert.doesNotThrow(() => files.put(AN.username, file))
})

test('an instance removed between two task steps leaves the run abandoned, never xong', async () => {
  const luong = { lanes: LANES, steps: [step('s', 'start', [{ to: 't1' }]), step('t1', 'task', [{ to: 't2' }], { time: { hours: 1 } }),
    step('t2', 'task', [{ to: 'end' }], { time: { hours: 1 } }), step('end', 'end')] }
  // A cancel or a sweep deletes the instance right after t1 completes, before it writes bo.
  const on = ({ path, state }) => {
    if (path === '/workflow/query/tasks' && state.completed.some((c) => c.key === 't-t1')) for (const id of Object.keys(state.instances)) delete state.instances[id]
  }
  const p = platform({ workflows: [{ service_code: CODE, body: luong }], on })
  const ctx = await begin({ platform: p })
  const row = rowOf(p.state, ctx.id)
  assert.equal(row.status, 'bo')
  assert.equal(row.result, null)
  assert.equal(await latestTrial({ gw: p.gw, token: 'svc', code: CODE, luongHash: contentHash(luong) }), null)
})

test('an AI job that hangs is cut off and the run still stops at the gate', { timeout: 2000 }, async () => {
  const hanging = (does, ctx) => runAiStep(does, { ...ctx, deps: {
    paperProvider: () => 'ollama',
    readPages: (_buf, _type, { signal }) => new Promise((_resolve, reject) => signal?.addEventListener('abort', () => reject(signal.reason))),
  } })
  const p = platform()
  const { id, done } = await startTrial({ gw: p.gw, token: 'svc', code: CODE, user: AN, sample: 'ba-giay', files: trialFiles(), jobs: { runAiStep: hanging, timeoutMs: 20 } })
  // The timer of AbortSignal.timeout does not hold the event loop, and on Node 22 the file would end before it fires; in the
  // server the hung request itself holds it.
  const hold = setTimeout(() => {}, 2000)
  await done
  clearTimeout(hold)
  const row = rowOf(p.state, id)
  assert.equal(row.state.waiting.stepId, 'g1')
  assert.equal(row.state.busy, false)
  assert.deepEqual([row.state.log.at(-1).stepId, row.state.log.at(-1).ok, row.state.log.at(-1).text], ['a1', false, 'Đọc giấy tờ: không chạy được (OCR không trả lời)'])
})

test('one stale run that cannot be stopped does not stop the sweep of the others', async () => {
  const run = (id, pi) => ({ id, ref: CODE, luong_hash: '1'.repeat(64), run_by: AN.username, process_instance_id: pi, status: 'dang-chay',
    started_at: new Date(NOW - 180 * 60_000).toISOString(), finished_at: null, state: { busy: false, at: 'g1', waiting: { stepId: 'g1' }, hours: 4, log: [] } })
  const on = ({ method, path }) => {
    if (method === 'DELETE' && path.endsWith('/pi-down')) throw Object.assign(new HttpError(502, 'Nền tảng từ chối yêu cầu'), { detail: 'secret detail' })
  }
  const p = platform({ runs: [run('down', 'pi-down'), run('up', 'pi-up')], instances: { 'pi-down': { key: 'k', task: 't-g1' }, 'pi-up': { key: 'k', task: 't-g1' } }, on })
  const errors = []
  const swept = await sweepTrials({ gw: p.gw, token: 'svc', files: trialFiles(), now: () => new Date(NOW), maxAgeMinutes: 120, log: { error: (...a) => errors.push(a) } })
  assert.equal(swept, 1)
  assert.deepEqual(p.state.tables.trial_runs.map((r) => r.status), ['dang-chay', 'bo'])
  assert.deepEqual(errors, [[{ errName: 'Error', status: 502 }, 'stale trial run not swept']])
})

test('a start refused after the files were taken leaves room for five new files', async () => {
  const file = { name: 'a.png', type: 'image/png', buf: Buffer.from('x') }
  const broken = { lanes: LANES, steps: LUONG.steps.filter((s) => s.kind !== 'end') }
  const p = platform({ workflows: [{ service_code: CODE, body: broken }] })
  const files = trialFiles()
  const args = { gw: p.gw, token: 'svc', code: CODE, user: AN, files, jobs: fakeJobs().jobs }
  const put = (n = 5) => Array.from({ length: n }, () => files.put(AN.username, file))
  await assert.rejects(startTrial({ ...args, fileIds: put() }), (e) => e.status === 409 && e.message.startsWith('Quy trình chưa chạy được: '))
  await assert.rejects(startTrial({ ...args, fileIds: put(), facts: 'x' }), rejectsWith(400, 'Dữ kiện không hợp lệ'))
  // One id gone (expired, another tab): the others are freed too, since the page forgets every id after a start.
  await assert.rejects(startTrial({ ...args, fileIds: [...put(4), 'khong-co'] }), rejectsWith(400, 'Tệp không còn, thả lại'))
  const again = put()
  assert.equal(again.length, 5)
  assert.throws(() => files.put(AN.username, file), rejectsWith(409, 'Tối đa 5 tệp cho một lượt'))
})

test('running an older workflow again starts the definition of its own XML, not the latest one', async () => {
  // B adds a step between the task and the AI step; A again must not walk B's BPMN.
  const B = { ...LUONG, steps: [LUONG.steps[0], step('b1', 'task', [{ to: 'b2' }], { time: { hours: 4 } }), step('b2', 'task', [{ to: 'a1' }]), ...LUONG.steps.slice(2)] }
  const p = platform()
  const runWith = async (luong) => {
    p.state.tables.service_workflows[0].body = luong
    return begin({ platform: p })
  }
  const a = await runWith(LUONG)
  const b = await runWith(B)
  const again = await runWith(LUONG)
  const defOf = (ctx) => p.state.startedOn[rowOf(p.state, ctx.id).process_instance_id]
  assert.equal(p.state.deployments.length, 2)
  assert.notEqual(defOf(a), defOf(b))
  assert.equal(defOf(again), defOf(a))
  const row = rowOf(p.state, again.id)
  assert.equal(row.status, 'dang-chay')
  assert.equal(row.state.waiting?.stepId, 'g1')
  assert.deepEqual(row.state.log.map((l) => l.stepId), ['s', 'b1', 'a1'])
})
