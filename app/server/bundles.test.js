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
import { HttpError } from './forms.js'
import { checkBundle, submitBundle, approveBundle, returnBundle } from './bundles.js'

const NOW = new Date('2026-11-20T05:00:00Z')
const ARTICLE = 'luat-ho-tich-2014/dieu-16'
const ARTICLE_TEXT = 'Điều 16. Thời hạn đăng ký khai sinh là 60 ngày. Người đi đăng ký khai sinh phải nộp tờ khai.'
const QUOTE = 'Thời hạn đăng ký khai sinh là 60 ngày'
const user = (username) => ({ username, name: username, roles: [], token: 'user' })
const CV = user('chuyenvien.an')
const LD = user('lanhdao.so')
const DOC = (key) => ({ key, name: key, required: true })
const SERVICE = {
  identifier: 'dv.1', name: 'Đăng ký khai sinh', documentsRequired: [DOC('to-khai')],
  legislation: [ARTICLE], 'x:fields': [], 'x:steps': [{ title: 'Nộp hồ sơ' }], 'x:jurisdiction': 'bat-ky',
  processingTime: 'P3D', offers: { price: 0, description: 'Miễn lệ phí' },
}
const withDocs = (...keys) => ({ ...SERVICE, documentsRequired: keys.map(DOC) })
const RULES = (key) => ({
  service: 'dv.1',
  facts: [{ id: 'cu-tru', question: 'Nơi cư trú?', options: [{ value: 'ngoai', label: 'Ngoài tỉnh' }] }],
  rules: [{ id: 'r1', when: { any: [{ fact: 'cu-tru', in: ['ngoai'] }] }, then: [{ op: 'require-doc', key }], basis: { article: ARTICLE, quote: QUOTE } }],
})
const row = (kind, body, extra = {}) => ({ id: randomUUID(), kind, ref: 'dv.1', body, effective_from: null, status: 'nhap', drafted_by: CV.username, approved_by: null, return_reason: null, return_part: null, process_instance_id: null, bundle: null, created_at: NOW.toISOString(), updated_at: NOW.toISOString(), ...extra })

const param = (path, name) => new RegExp(`[?&]${name}=(?:eq\\.|in\\.\\()([^&)]+)`).exec(path)?.[1]

// A stand-in for the platform: the procedure's live and draft bodies, the rule set in force, the drafts and the Flowable tasks.
function start({ draft = null, rules = null, workflow = null, drafts = [], runs = [], status } = {}) {
  const state = { workflow, drafts: structuredClone(drafts), service: { code: 'dv.1', jsonld: SERVICE, draft, status }, rules, runs, runCalls: [], rpc: [], publishes: [], tasks: {}, completed: [] }
  const gw = async (_t, path, { method = 'GET', body } = {}) => {
    const byId = (id) => state.drafts.find((d) => d.id === id)
    if (path === '/data/drafts' && method === 'POST') { const r = row(body.kind, body.body, structuredClone(body)); state.drafts.push(r); return [structuredClone(r)] }
    if (path.startsWith('/data/drafts?id=eq.') && method === 'PATCH') {
      const found = byId(param(path, 'id'))
      const status = param(path, 'status')
      if (!found || (status && found.status !== status)) return []
      Object.assign(found, body)
      return [structuredClone(found)]
    }
    if (path.startsWith('/data/drafts?') && method === 'GET') {
      const [ref, bundle, kinds, statuses] = ['ref', 'bundle', 'kind', 'status'].map((n) => param(path, n)?.split(','))
      return structuredClone(state.drafts.filter((d) => (!ref || ref[0] === d.ref) && (!bundle || bundle[0] === d.bundle) && (!kinds || kinds.includes(d.kind)) && (!statuses || statuses.includes(d.status))))
    }
    if (path.startsWith('/data/services?code=eq.')) return [structuredClone(state.service)]
    if (path === '/data/services?select=code') return [{ code: 'dv.1' }]
    if (path === '/data/services' && method === 'POST') { state.publishes.push(body[0]); state.service.jsonld = body[0].jsonld; return null }
    if (path.startsWith('/data/service_readings?') || path.startsWith('/data/rule_suggestions?')) return []
    if (path.startsWith('/data/agent_runs?')) {
      state.runCalls.push({ method, path, body })
      const [id, code, by] = ['id', 'service_code', 'created_by'].map((n) => param(path, n))
      const untagged = path.includes('&bundle=is.null')
      const found = state.runs.filter((r) => (!id || r.id === id) && (!code || r.service_code === code) && (!by || r.created_by === by) && (!untagged || r.bundle === null))
      if (method === 'PATCH') { for (const r of found) Object.assign(r, body); return null }
      if (path.includes('&order=started_at.desc')) found.sort((a, b) => b.started_at.localeCompare(a.started_at))
      const columns = /[?&]select=([^&]+)/.exec(path)[1].split(',')
      return found.slice(0, Number(/[?&]limit=(\d+)/.exec(path)?.[1] ?? found.length)).map((r) => Object.fromEntries(columns.map((c) => [c, r[c]])))
    }
    if (path.startsWith('/data/service_rules?')) return state.rules ? [{ body: structuredClone(state.rules) }] : []
    if (path.startsWith('/data/service_workflows?')) return state.workflow ? [{ body: structuredClone(state.workflow) }] : []
    if (path === '/data/law_articles?select=id') return [{ id: ARTICLE }]
    if (path.startsWith('/data/law_articles?id=in.')) return [{ id: ARTICLE, text: ARTICLE_TEXT }]
    if (path.startsWith('/data/service_versions?')) return []
    if (path === '/data/rpc/approve_draft') {
      state.rpc.push(body.p)
      const d = byId(body.p.draft_id)
      Object.assign(d, { status: 'da-duyet', approved_by: body.p.approved_by })
      return { ref: d.ref, seq: state.rpc.length, effective_from: d.effective_from ?? body.p.today }
    }
    if (path === '/workflow/runtime/process-instances') { const id = `pi-${Object.keys(state.tasks).length + 1}`; state.tasks[id] = 'duyet'; return { id } }
    if (path === '/workflow/query/tasks') return { data: state.tasks[body.processInstanceId] === body.taskDefinitionKey ? [{ id: `task-${body.processInstanceId}-${body.taskDefinitionKey}` }] : [] }
    if (path.startsWith('/workflow/runtime/tasks/')) {
      const id = decodeURIComponent(path.split('/').pop())
      const pi = /^task-(pi-\d+)-/.exec(id)[1]
      const decision = body.variables.find((v) => v.name === 'decision')?.value
      state.completed.push({ id, decision })
      state.tasks[pi] = state.tasks[pi] === 'sua' ? 'duyet' : decision === 'return' ? 'sua' : null
      return null
    }
    throw new Error(`Unexpected gateway request: ${method} ${path}`)
  }
  return { state, gw, args: { gw, token: 't', code: 'dv.1', now: NOW } }
}

const rejects = (promise, status, message) => assert.rejects(promise, (err) => err instanceof HttpError && err.status === status && (!message || err.message === message))

test('submitBundle refuses with 409 naming the part when a rule set of the code already waits for approval', async () => {
  const { args } = start({ draft: withDocs('to-khai', 'giay-moi'), drafts: [row('quy-tac', RULES('to-khai'), { status: 'cho-duyet', process_instance_id: 'pi-9' })] })
  await rejects(submitBundle({ ...args, user: CV }), 409, 'Phần «Quy tắc» của thủ tục dv.1 đang chờ duyệt. Hãy chờ Lãnh đạo Sở duyệt hoặc trả về.')
})

test('submit refuses while the submitter has open suggestions', async () => {
  const { args, state } = start({ draft: withDocs('to-khai', 'giay-moi') })
  const gw = (t, path, opts) => path.startsWith('/data/service_readings?') ? [{ file_name: 'to-khai.docx', items: [{}, {}, {}] }] : path.startsWith('/data/rule_suggestions?') ? [] : args.gw(t, path, opts)
  await assert.rejects(submitBundle({ ...args, gw, user: CV }), (err) => err instanceof HttpError && err.status === 422 && err.errors.includes('«Tờ khai»: Còn 3 trường AI đọc từ «to-khai.docx» chưa rà. Hãy rà xong hoặc bỏ lần đọc đó.'))
  assert.deepEqual(state.drafts, [])
})

test('submitBundle refuses with 422 when nothing differs from what is in force', async () => {
  const { args, state } = start({ draft: SERVICE, rules: RULES('to-khai'), drafts: [row('quy-tac', RULES('to-khai'))] })
  await rejects(submitBundle({ ...args, user: CV }), 422, 'Chưa có thay đổi nào để trình.')
  assert.deepEqual(state.drafts.map((d) => d.status), ['nhap'])
})

test('submitBundle sends the procedure of a code never published, even when its draft equals the row it was created with', async () => {
  const { args, state } = start({ draft: SERVICE, status: 'nhap' })
  const res = await submitBundle({ ...args, user: CV })
  assert.deepEqual(res.submitted, ['thu-tuc'])
  assert.deepEqual(state.drafts.filter((d) => d.status === 'cho-duyet').map((d) => d.kind), ['thu-tuc'])
})

test('checkBundle of a published procedure whose draft equals it still reports nothing changed', async () => {
  const { args } = start({ draft: SERVICE, status: 'xuat-ban' })
  const { parts } = await checkBundle(args)
  assert.deepEqual(parts, [{ kind: 'thu-tuc', changed: false }])
})

test('check carries the reason of a returned part', async () => {
  const returned = start({ draft: SERVICE, status: 'xuat-ban', drafts: [row('thu-tuc', SERVICE, { status: 'tra-ve', return_reason: 'Lệ phí chưa có căn cứ.' })] })
  assert.equal((await checkBundle(returned.args)).returnReason, 'Lệ phí chưa có căn cứ.')
  const open = start({ draft: SERVICE, status: 'xuat-ban', drafts: [row('quy-tac', RULES('to-khai'))] })
  assert.equal((await checkBundle(open.args)).returnReason, null)
})

test('submitBundle submits only the changed parts, in KIND_ORDER, under one bundle id and one effective day', async () => {
  const rules = row('quy-tac', RULES('giay-moi'))
  const same = row('quy-trinh', { steps: [], lanes: [] })
  const { args, state } = start({ draft: withDocs('to-khai', 'giay-moi'), workflow: same.body, drafts: [rules, same] })
  const res = await submitBundle({ ...args, effectiveFrom: '2026-12-01', user: CV })
  assert.deepEqual(res.submitted, ['thu-tuc', 'quy-tac'])
  assert.deepEqual(state.drafts.map((d) => d.kind), ['quy-tac', 'quy-trinh', 'thu-tuc'])
  const sent = state.drafts.filter((d) => d.status === 'cho-duyet')
  assert.deepEqual(sent.map((d) => d.kind).sort(), ['quy-tac', 'thu-tuc'])
  assert.deepEqual([...new Set(sent.map((d) => d.bundle))], [res.bundle])
  assert.deepEqual([...new Set(sent.map((d) => d.effective_from))], ['2026-12-01'])
  assert.equal(state.drafts.find((d) => d.kind === 'quy-trinh').bundle, null)
  assert.deepEqual(state.tasks, { 'pi-1': 'duyet', 'pi-2': 'duyet' })
})

test('submitBundle resumes a bundle whose first submit stopped half way', async () => {
  const B = randomUUID()
  const parts = [row('thu-tuc', withDocs('to-khai', 'giay-moi'), { status: 'cho-duyet', process_instance_id: 'pi-1', bundle: B }), row('quy-tac', RULES('giay-moi'), { bundle: B })]
  const { args, state } = start({ draft: withDocs('to-khai', 'giay-moi'), drafts: parts })
  const res = await submitBundle({ ...args, user: CV })
  assert.deepEqual(res, { bundle: B, submitted: ['quy-tac'] })
  assert.deepEqual(state.drafts.map((d) => d.status), ['cho-duyet', 'cho-duyet'])
  // A waiting draft outside any bundle still refuses.
  const other = start({ draft: withDocs('to-khai', 'giay-moi'), drafts: [row('quy-tac', RULES('giay-moi'), { status: 'cho-duyet', process_instance_id: 'pi-9' })] })
  await rejects(submitBundle({ ...other.args, user: CV }), 409)
})

test('checkBundle passes a rule that needs a document added in the same bundle and blocks one whose document the bundle removes', async () => {
  const added = start({ draft: withDocs('to-khai', 'giay-moi'), drafts: [row('quy-tac', RULES('giay-moi'))] })
  assert.deepEqual((await checkBundle(added.args)).blockers, [])
  const removed = start({ draft: withDocs('giay-moi'), drafts: [row('quy-tac', RULES('to-khai'))] })
  const { blockers } = await checkBundle(removed.args)
  assert.equal(blockers.length, 1)
  assert.equal(blockers[0].kind, 'quy-tac')
  assert.equal(blockers[0].part, 'quy-tac')
  assert.match(blockers[0].message, /^«Quy tắc»: .*to-khai/)
})

test('checkBundle blocks a procedure-only bundle that removes a document the live rules use', async () => {
  const { args } = start({ draft: withDocs('giay-moi'), rules: RULES('to-khai') })
  const { blockers } = await checkBundle(args)
  assert.equal(blockers.length, 1)
  assert.match(blockers[0].message, /^«Quy tắc»: .*to-khai/)
})

// A bundle already submitted: the procedure adds 'giay-moi'; the rule set asks for it (or for a document that is not there).
function submitted(ruleKey, { first = {} } = {}) {
  const B = randomUUID()
  const ctx = start({
    draft: withDocs('to-khai', 'giay-moi'),
    drafts: [row('thu-tuc', withDocs('to-khai', 'giay-moi'), { status: 'cho-duyet', process_instance_id: 'pi-1', bundle: B, ...first }), row('quy-tac', RULES(ruleKey), { status: 'cho-duyet', process_instance_id: 'pi-2', bundle: B })],
  })
  ctx.state.tasks = { 'pi-1': 'duyet', 'pi-2': 'duyet' }
  return { ...ctx, B }
}

test('approveBundle approves nothing when one part fails its checks', async () => {
  const { args, state, B } = submitted('khong-co')
  await rejects(approveBundle({ gw: args.gw, token: 't', bundle: B, user: LD, now: NOW }), 422)
  assert.deepEqual(state.rpc, [])
  assert.deepEqual(state.drafts.map((d) => d.status), ['cho-duyet', 'cho-duyet'])
})

test('approveBundle after a partial first run approves the rest and publishes the procedure once', async () => {
  const { args, state, B } = submitted('giay-moi', { first: { status: 'da-duyet', approved_by: LD.username } })
  state.tasks['pi-1'] = null
  const res = await approveBundle({ gw: args.gw, token: 't', bundle: B, user: LD, now: NOW })
  assert.equal(res.status, 'da-duyet')
  assert.deepEqual(res.parts.map((p) => p.kind), ['thu-tuc', 'quy-tac'])
  assert.equal(state.rpc.length, 1)
  assert.equal(state.drafts[1].status, 'da-duyet')
  assert.equal(state.publishes.length, 0, 'the procedure approved on the first run is not published again')
})

test('approveBundle refuses a part drafted through the MCP account of the approver email', async () => {
  const { args, state, B } = submitted('giay-moi')
  state.drafts[1].drafted_by = 'mcp.LanhDao.So@vnegov.local'
  await rejects(approveBundle({ gw: args.gw, token: 't', bundle: B, user: { ...LD, email: 'lanhdao.so@vnegov.local' }, now: NOW }), 409, 'Người duyệt phải khác người soạn')
  assert.deepEqual(state.rpc, [])
  state.drafts[1].drafted_by = 'mcp.khac@vnegov.local'
  await approveBundle({ gw: args.gw, token: 't', bundle: B, user: { ...LD, email: 'lanhdao.so@vnegov.local' }, now: NOW })
  assert.ok(state.rpc.length > 0)
})

test('approveBundle refuses the drafter of any part', async () => {
  const { args, state, B } = submitted('giay-moi')
  state.drafts[1].drafted_by = LD.username
  await rejects(approveBundle({ gw: args.gw, token: 't', bundle: B, user: LD, now: NOW }), 409, 'Người duyệt phải khác người soạn')
  assert.deepEqual(state.rpc, [])
  await rejects(approveBundle({ gw: args.gw, token: 't', bundle: randomUUID(), user: LD, now: NOW }), 404, 'Không tìm thấy gói')
})

test('returnBundle returns every waiting part with the same reason', async () => {
  const { args, state, B } = submitted('giay-moi')
  await rejects(returnBundle({ gw: args.gw, token: 't', bundle: B, reason: 'no' }), 400)
  assert.deepEqual(await returnBundle({ gw: args.gw, token: 't', bundle: B, reason: 'Thiếu căn cứ cho giấy tờ mới' }), { status: 'tra-ve' })
  assert.deepEqual(state.drafts.map((d) => [d.status, d.return_reason]), [['tra-ve', 'Thiếu căn cứ cho giấy tờ mới'], ['tra-ve', 'Thiếu căn cứ cho giấy tờ mới']])
})

test('a bundle returned with a part records it on every waiting draft and the check reports it', async () => {
  const { args, state, B } = submitted('giay-moi')
  await returnBundle({ gw: args.gw, token: 't', bundle: B, reason: 'Thiếu căn cứ cho giấy tờ mới', part: 'giay-to' })
  assert.deepEqual(state.drafts.map((d) => d.return_part), ['giay-to', 'giay-to'])
  const checked = await checkBundle(args)
  assert.deepEqual([checked.returnReason, checked.returnPart], ['Thiếu căn cứ cho giấy tờ mới', 'giay-to'])
})

test('a return with an unknown part is refused and changes nothing', async () => {
  const { args, state, B } = submitted('giay-moi')
  await rejects(returnBundle({ gw: args.gw, token: 't', bundle: B, reason: 'Thiếu căn cứ cho giấy tờ mới', part: 'khac' }), 400, 'Phần cần sửa không hợp lệ')
  assert.deepEqual(state.drafts.map((d) => [d.status, d.return_part]), [['cho-duyet', null], ['cho-duyet', null]])
  assert.deepEqual(state.completed, [])
})

test('an unknown part is refused even when no part is waiting', async () => {
  const { args } = start({ drafts: [row('quy-tac', RULES('x'), { bundle: 'b1' })] })
  await rejects(returnBundle({ gw: args.gw, token: 't', bundle: 'b1', reason: 'Thiếu căn cứ cho giấy tờ mới', part: 'khac' }), 400, 'Phần cần sửa không hợp lệ')
})

test('a second return without a part clears the part of the first', async () => {
  const { args, state, B } = submitted('giay-moi')
  await returnBundle({ gw: args.gw, token: 't', bundle: B, reason: 'Thiếu căn cứ cho giấy tờ mới', part: 'quy-tac' })
  for (const d of state.drafts) d.status = 'cho-duyet'
  state.tasks = { 'pi-1': 'duyet', 'pi-2': 'duyet' }
  await returnBundle({ gw: args.gw, token: 't', bundle: B, reason: 'Vẫn còn thiếu căn cứ' })
  assert.deepEqual(state.drafts.map((d) => d.return_part), [null, null])
  assert.equal((await checkBundle(args)).returnPart, null)
})

test('a resubmitted bundle reports no return reason and no part', async () => {
  const { args, state, B } = submitted('giay-moi')
  await returnBundle({ gw: args.gw, token: 't', bundle: B, reason: 'Thiếu căn cứ cho giấy tờ mới', part: 'giay-to' })
  for (const d of state.drafts) d.status = 'cho-duyet'
  const checked = await checkBundle(args)
  assert.deepEqual([checked.returnReason, checked.returnPart], [null, null])
})

// A bundle of the procedure and the rule set, sent back to a tab; the officer then puts the rules back to the ones in force.
// The rule draft stands first in the table, so its note is the one a check reads first.
async function returnedThenRulesReverted() {
  const ctx = start({ draft: withDocs('to-khai', 'giay-moi'), rules: RULES('to-khai'), drafts: [row('quy-tac', RULES('giay-moi'))] })
  const { bundle } = await submitBundle({ ...ctx.args, user: CV })
  await returnBundle({ gw: ctx.args.gw, token: 't', bundle, reason: 'Bỏ thay đổi quy tắc đi', part: 'quy-tac' })
  ctx.state.drafts[0].body = structuredClone(ctx.state.rules)
  return ctx
}
const noteOf = (d) => [d.status, d.return_reason, d.return_part]
const reported = async (args) => { const { returnReason, returnPart } = await checkBundle(args); return [returnReason, returnPart] }

test('resubmitting takes away the note of a returned part put back to the version in use', async () => {
  const { args, state } = await returnedThenRulesReverted()
  const done = state.completed.length
  assert.deepEqual((await submitBundle({ ...args, user: CV })).submitted, ['thu-tuc'])
  assert.deepEqual(noteOf(state.drafts.find((d) => d.kind === 'quy-tac')), ['tra-ve', null, null])
  assert.deepEqual(await reported(args), [null, null])
  // Only the part being sent moves in Flowable; the part left out keeps its open «sua» task.
  assert.equal(state.completed.length, done + 1)
  assert.equal(state.tasks['pi-2'], 'sua')
})

test('a later return without a tab reports the new reason, not the one of a part left out', async () => {
  const { args } = await returnedThenRulesReverted()
  const { bundle } = await submitBundle({ ...args, user: CV })
  await returnBundle({ gw: args.gw, token: 't', bundle, reason: 'Lệ phí chưa có căn cứ.' })
  assert.deepEqual(await reported(args), ['Lệ phí chưa có căn cứ.', null])
})

test('resubmitting takes away the note of the procedure draft when the procedure was put back', async () => {
  const { args, state } = start({ draft: withDocs('to-khai', 'giay-moi'), drafts: [row('quy-tac', RULES('to-khai'))] })
  const { bundle } = await submitBundle({ ...args, user: CV })
  await returnBundle({ gw: args.gw, token: 't', bundle, reason: 'Bỏ giấy tờ mới đi', part: 'giay-to' })
  state.service.draft = structuredClone(SERVICE)
  assert.deepEqual((await submitBundle({ ...args, user: CV })).submitted, ['quy-tac'])
  assert.deepEqual(noteOf(state.drafts.find((d) => d.kind === 'thu-tuc')), ['tra-ve', null, null])
  assert.deepEqual(await reported(args), [null, null])
})

test('finishing a half-sent bundle also takes away the note of a part left out of it', async () => {
  const [OLD, B] = [randomUUID(), randomUUID()]
  const drafts = [
    row('quy-trinh', { steps: [], lanes: [] }, { status: 'tra-ve', bundle: OLD, return_reason: 'Ghi chú của lần trước', return_part: 'quy-trinh', process_instance_id: 'pi-9' }),
    row('thu-tuc', withDocs('to-khai', 'giay-moi'), { status: 'cho-duyet', process_instance_id: 'pi-1', bundle: B }),
    row('quy-tac', RULES('giay-moi'), { bundle: B }),
  ]
  const { args, state } = start({ draft: withDocs('to-khai', 'giay-moi'), drafts })
  assert.deepEqual((await submitBundle({ ...args, user: CV })).submitted, ['quy-tac'])
  assert.deepEqual(noteOf(state.drafts[0]), ['tra-ve', null, null])
  assert.deepEqual(await reported(args), [null, null])
})

test('approveBundle approves nothing when the procedure removes a document the live rules use', async () => {
  const B = randomUUID()
  const { args, state } = start({ rules: RULES('to-khai'), drafts: [row('thu-tuc', withDocs('giay-moi'), { status: 'cho-duyet', process_instance_id: 'pi-1', bundle: B })] })
  state.tasks = { 'pi-1': 'duyet' }
  await rejects(approveBundle({ gw: args.gw, token: 't', bundle: B, user: LD, now: NOW }), 422)
  assert.deepEqual(state.rpc, [])
}
)

test('returnBundle refuses a bundle with a part already approved', async () => {
  const { args, state, B } = submitted('giay-moi', { first: { status: 'da-duyet', approved_by: LD.username } })
  await rejects(returnBundle({ gw: args.gw, token: 't', bundle: B, reason: 'Thiếu căn cứ cho giấy tờ mới' }), 409, 'Gói đã duyệt một phần, hãy bấm Duyệt để hoàn tất.')
  assert.equal(state.drafts[1].status, 'cho-duyet')
})

test('approveBundle approves nothing while a waiting part has no recorded process', async () => {
  const { args, state, B } = submitted('giay-moi')
  state.drafts[1].process_instance_id = null
  await rejects(approveBundle({ gw: args.gw, token: 't', bundle: B, user: LD, now: NOW }), 409, 'Gói chưa sẵn sàng để duyệt, thử lại sau ít giây')
  assert.deepEqual(state.rpc, [])
})

const RUN = (id, started_at, extra = {}) => ({ id, service_code: 'dv.1', created_by: CV.username, status: 'xong', bundle: null, started_at, ...extra })
const patches = (state) => state.runCalls.filter((c) => c.method === 'PATCH').map(({ path, body }) => ({ path, body }))

test('submitBundle ties the newest run of the submitter for that procedure to the bundle', async () => {
  const runs = [
    RUN('run-old', '2026-11-18T00:00:00Z'),
    RUN('run-new', '2026-11-19T00:00:00Z'),
    RUN('run-of-another', '2026-11-20T00:00:00Z', { created_by: LD.username }),
    RUN('run-elsewhere', '2026-11-20T00:00:00Z', { service_code: 'dv.2' }),
  ]
  const { args, state } = start({ draft: withDocs('to-khai', 'giay-moi'), runs })
  const { bundle } = await submitBundle({ ...args, user: CV })
  assert.deepEqual(patches(state), [{ path: '/data/agent_runs?id=eq.run-new&bundle=is.null', body: { bundle } }])
})

test('submitBundle ties no run when the newest one already belongs to an earlier bundle', async () => {
  const earlier = randomUUID()
  const runs = [RUN('run-old', '2026-11-18T00:00:00Z'), RUN('run-new', '2026-11-19T00:00:00Z', { bundle: earlier })]
  const { args, state } = start({ draft: withDocs('to-khai', 'giay-moi'), runs })
  await submitBundle({ ...args, user: CV })
  assert.equal(state.runCalls.length, 1, 'the run is looked up')
  assert.deepEqual(patches(state), [])
  assert.deepEqual(state.runs.map((r) => r.bundle), [null, earlier])
})

test('submitBundle patches no run when the submitter has none', async () => {
  const { args, state } = start({ draft: withDocs('to-khai', 'giay-moi'), runs: [RUN('run-of-another', '2026-11-20T00:00:00Z', { created_by: LD.username })] })
  await submitBundle({ ...args, user: CV })
  assert.equal(state.runCalls.length, 1, 'the run is looked up')
  assert.deepEqual(patches(state), [])
})

test('submitBundle ties the run when it finishes a bundle that stopped half way', async () => {
  const B = randomUUID()
  const parts = [row('thu-tuc', withDocs('to-khai', 'giay-moi'), { status: 'cho-duyet', process_instance_id: 'pi-1', bundle: B }), row('quy-tac', RULES('giay-moi'), { bundle: B })]
  const { args, state } = start({ draft: withDocs('to-khai', 'giay-moi'), drafts: parts, runs: [RUN('run-1', '2026-11-19T00:00:00Z')] })
  await submitBundle({ ...args, user: CV })
  assert.deepEqual(patches(state), [{ path: '/data/agent_runs?id=eq.run-1&bundle=is.null', body: { bundle: B } }])
})

test('submitBundle ties no run when the submit fails', async () => {
  const { args, state } = start({ draft: withDocs(), runs: [RUN('run-1', '2026-11-19T00:00:00Z')] })
  await rejects(submitBundle({ ...args, user: CV }), 422)
  assert.deepEqual(state.runCalls, [])
})

for (const failing of ['GET', 'PATCH']) {
  test(`submitBundle still sends the bundle when the ${failing} of the run fails, and logs it`, async () => {
    const { args, state } = start({ draft: withDocs('to-khai', 'giay-moi'), runs: [RUN('run-1', '2026-11-19T00:00:00Z')] })
    const gw = (t, path, opts) => {
      if (path.startsWith('/data/agent_runs?') && (opts?.method ?? 'GET') === failing) return Promise.reject(Object.assign(new HttpError(502, 'Nền tảng lỗi'), { detail: 'nội dung hồ sơ' }))
      return args.gw(t, path, opts)
    }
    const logged = []
    const res = await submitBundle({ ...args, gw, user: CV, log: { error: (...a) => logged.push(a) } })
    assert.deepEqual(res.submitted, ['thu-tuc'])
    assert.deepEqual(state.drafts.map((d) => d.status), ['cho-duyet'])
    assert.equal(logged.length, 1)
    assert.deepEqual(logged[0][0], { code: 'dv.1', bundle: res.bundle, errName: 'Error', status: 502 })
  })
}

test('checkBundle says which part of the procedure each blocker belongs to', async () => {
  const parts = async (opts, user) => {
    const { args } = start(opts)
    const gw = (t, path, o) => path.startsWith('/data/service_readings?') && user ? [{ file_name: 'tk.docx', items: [{}] }]
      : path.startsWith('/data/rule_suggestions?') && user ? [{ rules: [{}] }] : args.gw(t, path, o)
    return (await checkBundle({ ...args, gw, user })).blockers.map((b) => [b.kind, b.part])
  }
  assert.deepEqual(await parts({ draft: withDocs() }), [['thu-tuc', 'giay-to']])
  assert.deepEqual(await parts({ draft: { ...withDocs('a'), 'x:fields': undefined } }), [['thu-tuc', 'to-khai']])
  assert.deepEqual(await parts({ draft: { ...SERVICE, 'x:steps': [] } }), [['thu-tuc', 'quy-trinh']])
  assert.deepEqual(await parts({ draft: { ...SERVICE, 'x:steps': Array.from({ length: 11 }, (_, i) => ({ title: `B${i}` })) } }), [['thu-tuc', 'quy-trinh']])
  assert.deepEqual(await parts({ draft: { ...SERVICE, processingTime: 'ba ngày' } }), [['thu-tuc', 'thong-tin']])
  // A sentence the checks add on top of validateService stays with the procedure's own facts.
  assert.deepEqual(await parts({ draft: { ...SERVICE, identifier: 'dv.2' } }), [['thu-tuc', 'thong-tin']])
  const workflow = await parts({ drafts: [row('quy-trinh', { steps: [], lanes: [] })] })
  assert.ok(workflow.length > 0)
  assert.deepEqual([...new Set(workflow.map(String))], ['quy-trinh,quy-trinh'])
  assert.deepEqual(await parts({}, CV), [['thu-tuc', 'to-khai'], ['quy-tac', 'quy-tac']])
})
