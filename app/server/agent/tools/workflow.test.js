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
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { extractText } from '../../docText.js'
import { LOCAL_MODEL, sketchConfig } from '../../agent.js'
import { readerConfig } from '../../readerLlm.js'
import { ReadError } from '../../readErrors.js'
import { insertedVars } from '../script.js'
import { sayFix } from '../say.js'
import { tools } from './workflow.js'

const BODY = readFileSync(new URL('../../../eval/docs/qt5-khai-sinh-o-gop.docx', import.meta.url))
const SHA = createHash('sha256').update(BODY).digest('hex')
const { extractTimeoutMs: timeoutMs, maxPages } = readerConfig()
const DOC = await extractText(BODY, 'docx', { timeoutMs, maxPages })
const LINE = DOC.lines.find((l) => l.text.includes('Trình ký'))
const FILE = { name: 'quy-trinh.docx', label: 'Quy trình nội bộ', body: BODY, docKind: 'docx' }
const tool = (name) => tools.find((t) => t.name === name)
const draw = (ctx, fileIds = ['f1']) => tool('phac_quy_trinh').run({ fileIds, prompt: 'Phác quy trình' }, ctx)
const change = (ctx) => tool('sua_quy_trinh').run({ prompt: 'Thêm bước trả kết quả' }, ctx)

const STEP = { id: 'b1', title: 'Trình ký', lane: 'Công chức', kind: 'start', next: [{ to: 'b2' }], source: 's1', quote: LINE.text }
const END = { id: 'b2', title: 'Xong', lane: 'Công chức', kind: 'end', next: [], source: 's1', quote: 'câu không có trong tài liệu' }
const SKETCHED = JSON.stringify({ steps: [STEP, END] })

const stored = (steps, more = {}) => ({
  id: '11111111-1111-4111-8111-111111111111', kind: 'quy-trinh', ref: '9.000001', status: 'nhap', effective_from: '2026-12-01', drafted_by: 'cv1',
  body: { prompt: 'cũ', sources: [{ id: 's3', name: 'quy-trinh.docx', sha256: SHA, lines: DOC.lines.length }], lanes: [{ id: 'cong-chuc', name: 'Công chức', color: 0 }], steps }, ...more,
})
const step = (id, kind, to = [], more = {}) => ({ id, kind, title: id, lane: 'cong-chuc', next: to.map((t) => ({ to: t })), status: 'ai', time: null, src: { source: null, from: null, to: null, quote: '' }, ...more })

function fakeCtx({ drafts = [], answer = SKETCHED, fail, duringModel = () => {}, files = { f1: FILE } } = {}) {
  const state = { drafts: structuredClone(drafts), sources: [], waiting: [] }
  const writes = []
  const progress = []
  const calls = []
  const gw = async (_token, path, { method = 'GET', body } = {}) => {
    if (method !== 'GET') writes.push({ method, path, body })
    if (path === '/data/workflow_sources') { state.sources.push(structuredClone(body)); return null }
    if (path.startsWith('/data/workflow_sources?')) return state.sources.filter((s) => path.includes(s.sha256))
    if (path === '/data/drafts' && method === 'POST') {
      const row = { id: '22222222-2222-4222-8222-222222222222', status: 'nhap', ...structuredClone(body) }
      state.drafts.push(row)
      return [row]
    }
    if (path.startsWith('/data/drafts?id=eq.') && method === 'PATCH') return [Object.assign(state.drafts[0], structuredClone(body))]
    if (path.includes('status=in.(cho-duyet)') || path.includes('status=eq.cho-duyet')) return state.waiting
    if (path.startsWith('/data/drafts?kind=eq.quy-trinh')) return structuredClone(state.drafts)
    throw new Error(`unexpected ${method} ${path}`)
  }
  const sketch = async (messages, { signal, onContent }) => {
    calls.push({ messages, signal })
    if (fail) throw fail
    onContent(answer)
    duringModel(state)
    return { model: 'fake-model', provider: 'ollama', seconds: 1 }
  }
  const ctx = {
    gw, bffToken: async () => 'svc', user: { username: 'cv1' }, code: '9.000001',
    files: { get: (id, username) => (username === 'cv1' ? files[id] ?? null : null) }, chat: { sketch }, progress: (t) => progress.push(t),
  }
  return { ctx, state, writes, progress, calls }
}
const draftWrites = (writes) => writes.filter((w) => w.path.startsWith('/data/drafts'))

test('phac_quy_trinh keeps the file lines, then creates the one draft with the steps and their source lines', async () => {
  const { ctx, state, writes, progress } = fakeCtx({ files: { f1: FILE, f2: { ...FILE, name: 'ban-sao.docx' } } })
  const r = await draw(ctx, ['f1', 'f2'])
  assert.deepEqual(writes.map((w) => [w.method, w.path]), [['POST', '/data/workflow_sources'], ['POST', '/data/drafts']])
  assert.deepEqual([state.sources[0].sha256, state.sources[0].name, state.sources[0].created_by, state.sources[0].lines], [SHA, 'quy-trinh.docx', 'cv1', DOC.lines])
  const posted = writes[1].body
  assert.deepEqual([posted.kind, posted.ref, posted.drafted_by], ['quy-trinh', '9.000001', 'cv1'])
  assert.deepEqual(posted.body.sources, [{ id: 's1', name: 'quy-trinh.docx', sha256: SHA, lines: DOC.lines.length }])
  assert.deepEqual(r.data, { draftId: '22222222-2222-4222-8222-222222222222', steps: posted.body.steps })
  assert.deepEqual(r.data.steps.map((s) => s.title), ['Trình ký', 'Xong'])
  // Only a step whose sentence was found points at a line.
  assert.deepEqual(r.sources, [{ sha256: SHA, line: r.data.steps[0].src.from }])
  assert.equal(r.summary, 'Đã phác 2 bước.')
  assert.deepEqual(progress.slice(-2), ['Đã phác 1 bước', 'Đã phác 2 bước'])
})

test('phac_quy_trinh replaces the open draft and keeps its day', async () => {
  const old = stored([step('a', 'start')])
  const { ctx, writes } = fakeCtx({ drafts: [old] })
  const r = await draw(ctx)
  assert.deepEqual(draftWrites(writes).map((w) => w.method), ['PATCH'])
  assert.deepEqual([draftWrites(writes)[0].body.effective_from, draftWrites(writes)[0].body.drafted_by], ['2026-12-01', 'cv1'])
  assert.equal(r.data.draftId, old.id)
  assert.deepEqual(r.data.steps.map((s) => s.id), ['b1', 'b2'])
})

test('both workflow tools refuse a procedure waiting for the leader and write nothing', async () => {
  for (const act of [draw, change]) {
    const { ctx, state, writes, calls } = fakeCtx({ drafts: [stored([step('a', 'start')])] })
    state.waiting.push({ id: 'w' })
    await assert.rejects(act(ctx), { name: 'ToolError', code: 'in-review' })
    assert.deepEqual([writes, calls], [[], []])
  }
})

test('a procedure sent for approval while the model works gets no draft written', async () => {
  const { ctx, writes } = fakeCtx({ duringModel: (state) => state.waiting.push({ id: 'w' }) })
  await assert.rejects(draw(ctx), { code: 'in-review' })
  assert.deepEqual(draftWrites(writes), [])
})

// What «Giữ» does while the model is still working: the same draft, saved again.
const keepStep = (state) => {
  const [row] = state.drafts
  row.body.steps[0].status = 'kept'
  row.updated_at = '2026-11-25T08:05:00Z'
}

test('neither workflow tool writes over a draft the officer changed while the model worked', async () => {
  for (const act of [draw, change]) {
    const old = stored([step('a', 'start', ['b']), step('b', 'end')], { updated_at: '2026-11-25T08:00:00Z' })
    const { ctx, state, writes } = fakeCtx({ drafts: [old], answer: act === draw ? SKETCHED : OPS, duringModel: keepStep })
    state.sources.push({ sha256: SHA, name: 'quy-trinh.docx', lines: DOC.lines })
    await assert.rejects(act(ctx), {
      name: 'ToolError', code: 'draft-changed',
      message: 'Quy trình đã được sửa trong lúc trợ lý đang làm, nên trợ lý không ghi đè. Bạn gửi lại yêu cầu nhé.',
    })
    assert.deepEqual(draftWrites(writes), [])
    assert.equal(state.drafts[0].body.steps[0].status, 'kept')
  }
})

test('a draft that is gone, or one made meanwhile, is a change too', async () => {
  const gone = fakeCtx({ drafts: [stored([step('a', 'start', ['b']), step('b', 'end')])], answer: OPS, duringModel: (state) => { state.drafts = [] } })
  gone.state.sources.push({ sha256: SHA, name: 'quy-trinh.docx', lines: DOC.lines })
  await assert.rejects(change(gone.ctx), { code: 'draft-changed' })
  const made = fakeCtx({ duringModel: (state) => state.drafts.push(stored([step('a', 'start')])) })
  await assert.rejects(draw(made.ctx), { code: 'draft-changed' })
  assert.deepEqual([draftWrites(gone.writes), draftWrites(made.writes)], [[], []])
})

test('phac_quy_trinh asks for a lost file before it keeps any other', async () => {
  const { ctx, writes } = fakeCtx()
  await assert.rejects(draw(ctx, ['f1', 'f9']), { code: 'file-expired' })
  assert.deepEqual(writes, [])
})

test('a cancelled run keeps no draft', async () => {
  const stop = new AbortController()
  const { ctx, writes } = fakeCtx({ duringModel: () => stop.abort() })
  await assert.rejects(draw({ ...ctx, signal: stop.signal }), { name: 'AbortError' })
  assert.deepEqual(draftWrites(writes), [])
})

const limited = async (t, limit, run) => {
  const before = { ...process.env }
  Object.assign(process.env, { LLM_PROVIDER: 'ollama', READER_MAX_CHARS: String(limit) })
  t.after(() => { for (const k of ['LLM_PROVIDER', 'READER_MAX_CHARS']) if (k in before) process.env[k] = before[k]; else delete process.env[k] })
  assert.equal(sketchConfig().maxChars, limit)
  await run()
}
const CHARS = DOC.lines.map((l) => l.text).join('\n').length

test('documents over the limit are refused with both numbers, and the model is not asked', (t) => limited(t, 10, async () => {
  for (const act of [draw, change]) {
    const { ctx, state, writes, calls } = fakeCtx({ drafts: [stored([step('a', 'start')])] })
    state.sources.push({ sha256: SHA, name: 'quy-trinh.docx', lines: DOC.lines })
    await assert.rejects(act(ctx), (e) => {
      assert.ok(e instanceof ReadError)
      assert.deepEqual([e.code, e.params.chars, e.params.limit], ['too-long', CHARS, 10])
      assert.match(e.message, new RegExp(`\\(${CHARS} ký tự, tối đa 10\\)`))
      return true
    })
    assert.deepEqual([draftWrites(writes), calls], [[], []])
  }
}))

test('an overflow the model reports without numbers still carries them', (t) => limited(t, 100000, async () => {
  const { ctx, writes } = fakeCtx({ fail: new ReadError('too-long') })
  await assert.rejects(draw(ctx), (e) => {
    assert.deepEqual([e.code, e.params], ['too-long', { chars: CHARS, limit: 100000 }])
    assert.doesNotMatch(e.message, /undefined|ký tự/)
    return true
  })
  assert.deepEqual(draftWrites(writes), [])
}))

test('another failure of the model passes through as it is', async () => {
  const fail = new ReadError('ai-unavailable')
  const { ctx } = fakeCtx({ fail })
  await assert.rejects(draw(ctx), (e) => e === fail)
})

const OPS = JSON.stringify({ ops: [
  { op: 'edit', id: 'a', patch: { title: 'AI viết lại' } },
  { op: 'add', step: { id: 'c', title: 'Trả kết quả', lane: 'Công chức', kind: 'end', next: [], source: 's3', quote: LINE.text } },
] })

test('sua_quy_trinh sends a reopened step as locked, applies the rest and saves the draft', async () => {
  const typed = step('a', 'start', ['b'], { wasEdited: true, time: { text: '2 ngày', hours: null, days: 2 } })
  const old = stored([typed, step('b', 'end')])
  const { ctx, state, writes, calls } = fakeCtx({ drafts: [old], answer: OPS })
  state.sources.push({ sha256: SHA, name: 'quy-trinh.docx', lines: DOC.lines })
  const r = await change(ctx)
  const sent = JSON.parse(/QUY TRÌNH HIỆN CÓ: (.*)/.exec(calls[0].messages[1].content)[1])
  assert.deepEqual(sent.map((s) => [s.id, s.locked]), [['a', true], ['b', false]])
  assert.match(calls[0].messages[1].content, /TÀI LIỆU s3 «quy-trinh.docx»/)
  assert.deepEqual(draftWrites(writes).map((w) => w.method), ['PATCH'])
  assert.equal(draftWrites(writes)[0].body.effective_from, '2026-12-01')
  assert.deepEqual(r.data.steps.map((s) => [s.id, s.title]), [['a', 'a'], ['b', 'b'], ['c', 'Trả kết quả']])
  assert.equal(r.data.steps[0].wasEdited, true)
  assert.equal(r.data.draftId, old.id)
  assert.equal(r.data.refused.length, 1)
  assert.equal(r.data.changed, true)
  assert.deepEqual(r.sources, [{ sha256: SHA, line: r.data.steps[2].src.from }])
  assert.equal(r.summary, 'Đã sửa quy trình, hiện có 3 bước.')
})

const linkOps = (extra = {}) => JSON.stringify({ ops: [
  { op: 'add', step: { id: 'n', title: 'Thu phí', lane: 'Công chức', kind: 'task', next: [], source: 's3', quote: LINE.text } },
  { op: 'link', from: 'a', to: 'n', ...extra },
] })

test('sua_quy_trinh puts a step it adds after a step in series instead of an unlabelled fork', async () => {
  const old = stored([step('a', 'start', ['c']), step('c', 'end')])
  const { ctx, state, writes } = fakeCtx({ drafts: [old], answer: linkOps() })
  state.sources.push({ sha256: SHA, name: 'quy-trinh.docx', lines: DOC.lines })
  const r = await change(ctx)
  const next = (id) => r.data.steps.find((s) => s.id === id).next.map((e) => e.to)
  assert.deepEqual([next('a'), next('n'), next('c')], [['n'], ['c'], []])
  assert.equal(r.data.fixes.length, 1)
  assert.equal(r.data.fixes[0].rule, 'nhanh-khong-nhan')
  assert.equal(r.data.fixes[0].stepId, 'a')
  assert.deepEqual(r.data.fixes[0].before.next.map((e) => e.to), ['c', 'n'])
  assert.deepEqual(r.data.fixes[0].after.next.map((e) => e.to), ['n'])
  assert.deepEqual(draftWrites(writes).map((w) => w.method), ['PATCH'])
  assert.equal(
    sayFix(r.data.fixes[0].rule, insertedVars(r.data.fixes[0], r.data.steps)),
    'Tôi đã chèn «Thu phí» vào giữa «a» và «c», không để bước «a» rẽ hai nhánh không có nhãn.',
  )
})

test('a new step that already leads on is left as an unlabelled fork for the check', async () => {
  const old = stored([step('a', 'start', ['c']), step('c', 'end')])
  const answer = JSON.stringify({ ops: [
    { op: 'add', step: { id: 'n', title: 'Thu phí', lane: 'Công chức', kind: 'task', next: ['c'], source: 's3', quote: LINE.text } },
    { op: 'link', from: 'a', to: 'n' },
  ] })
  const { ctx, state } = fakeCtx({ drafts: [old], answer })
  state.sources.push({ sha256: SHA, name: 'quy-trinh.docx', lines: DOC.lines })
  const r = await change(ctx)
  assert.deepEqual(r.data.fixes, [])
  assert.deepEqual(r.data.steps.find((s) => s.id === 'a').next.map((e) => e.to), ['c', 'n'])
})

test('sua_quy_trinh leaves a branch alone when its edges are labelled, and makes no fix without a fork', async () => {
  const old = stored([step('a', 'start', ['c']), step('c', 'end')])
  const labelled = fakeCtx({ drafts: [old], answer: linkOps({ label: 'Đủ' }) })
  labelled.state.sources.push({ sha256: SHA, name: 'quy-trinh.docx', lines: DOC.lines })
  const r = await change(labelled.ctx)
  assert.deepEqual([r.data.fixes, r.data.steps.find((s) => s.id === 'a').next.map((e) => e.to)], [[], ['c', 'n']])
  const alone = fakeCtx({ drafts: [stored([step('a', 'start', ['c']), step('c', 'end')])], answer: OPS })
  alone.state.sources.push({ sha256: SHA, name: 'quy-trinh.docx', lines: DOC.lines })
  assert.deepEqual((await change(alone.ctx)).data.fixes, [])
})

test('sua_quy_trinh writes nothing when no step changes, so the drafter stays', async () => {
  const old = stored([step('a', 'start', ['b'], { status: 'kept' }), step('b', 'end')], { drafted_by: 'cv2' })
  const { ctx, state, writes } = fakeCtx({ drafts: [old], answer: JSON.stringify({ ops: [{ op: 'drop', id: 'a' }] }) })
  state.sources.push({ sha256: SHA, name: 'quy-trinh.docx', lines: DOC.lines })
  const r = await change(ctx)
  assert.deepEqual(writes, [])
  assert.deepEqual([r.data.steps, r.data.refused.length, r.sources, r.data.changed], [old.body.steps, 1, [], false])
  assert.equal(r.summary, 'Không có thay đổi nào cho quy trình.')
})

test('sua_quy_trinh needs a draft, and a prompt of 1 to 500 characters', async () => {
  await assert.rejects(change(fakeCtx().ctx), { code: 'no-workflow' })
  const { ctx, writes } = fakeCtx()
  await assert.rejects(tool('sua_quy_trinh').run({ prompt: 'a'.repeat(501) }, ctx), { status: 400 })
  await assert.rejects(tool('phac_quy_trinh').run({ fileIds: ['f1'], prompt: ' ' }, ctx), { status: 400 })
  assert.deepEqual(writes, [])
})

const citizen = (ctx) => tool('phac_buoc_nguoi_dan').run({}, ctx)
const asCall = (steps) => ({ tool_calls: [{ function: { name: 'phac_buoc_nguoi_dan', arguments: JSON.stringify({ steps }) } }] })

function citizenCtx(message, { drafts = [stored([STEP, END])] } = {}) {
  const writes = []
  const asked = []
  const gw = async (_token, path, { method = 'GET', body } = {}) => {
    if (method !== 'GET') { writes.push({ method, path, body }); return null }
    if (path.startsWith('/data/drafts?kind=eq.quy-trinh')) return drafts
    if (path.startsWith('/data/drafts?')) return []
    if (path.startsWith('/data/services?')) return [{ jsonld: { documentsRequired: [{ name: 'Tờ khai' }] }, draft: null }]
    throw new Error(`unexpected ${method} ${path}`)
  }
  const local = async (messages, offered, options) => {
    asked.push({ messages, offered, options })
    if (message instanceof Error) throw message
    return message
  }
  const ctx = { gw, bffToken: async () => 'svc', user: { username: 'cv1' }, code: '9.000001', chat: { local }, progress: () => {} }
  return { ctx, writes, asked }
}

test('phac_buoc_nguoi_dan keeps five steps of seven, cuts a long note, and stores one steps reading', async () => {
  const steps = Array.from({ length: 7 }, (_, i) => ({ title: `Bước ${i + 1}`, ...(i === 0 ? { note: 'a'.repeat(400) } : {}) }))
  const { ctx, writes, asked } = citizenCtx(asCall(steps))
  const r = await citizen(ctx)
  assert.equal(r.summary, '5 bước')
  assert.deepEqual(r.data, { readingId: writes[0].body.id, count: 5 })
  assert.match(asked[0].messages[1].content, /Trình ký/)
  assert.match(asked[0].messages[1].content, /Tờ khai/)
  const row = writes[0].body
  assert.deepEqual([row.kind, row.created_by, row.file_name], ['steps', 'cv1', undefined])
  assert.deepEqual(row.lines, [], 'the column `lines` is NOT NULL, a steps reading has no text lines')
  assert.equal(row.items.length, 5)
  assert.ok(row.items[0].value.note.length <= 300)
  assert.deepEqual(row.items.map((i) => i.flags), [[], [], [], [], []])
  // The new reading is stored first; the older open ones are then dismissed.
  assert.deepEqual(writes.map((w) => w.method), ['POST', 'PATCH'])
  assert.match(writes[1].path, new RegExp(`kind=eq.steps&id=neq.${row.id}`))
})

test('the citizen steps record the local model that wrote them', async () => {
  const { ctx, writes } = citizenCtx(asCall([{ title: 'Nộp hồ sơ' }]))
  await citizen(ctx)
  assert.equal(writes[0].body.model, LOCAL_MODEL)
})

test('phac_buoc_nguoi_dan keeps fewer than three steps with the too-few flag', async () => {
  const { ctx, writes } = citizenCtx(asCall([{ title: 'Nộp hồ sơ' }, { title: ' ' }]))
  assert.equal((await citizen(ctx)).data.count, 1)
  assert.deepEqual(writes[0].body.items[0].flags.map((f) => f.code), ['too-few'])
})

test('phac_buoc_nguoi_dan fails the step when the model makes no tool call or no usable step', async () => {
  const none = citizenCtx({ content: 'xin chào' })
  await assert.rejects(() => citizen(none.ctx), ReadError)
  assert.deepEqual(none.writes, [])
  const empty = citizenCtx(asCall([{ title: '' }]))
  await assert.rejects(() => citizen(empty.ctx), (e) => e.code === 'no-steps')
  const down = citizenCtx(new Error('down'))
  await assert.rejects(() => citizen(down.ctx), /down/)
})

test('phac_buoc_nguoi_dan skips without a drafted workflow and never calls the model', async () => {
  const { ctx, writes, asked } = citizenCtx(asCall([]), { drafts: [] })
  assert.equal((await citizen(ctx)).skip, 'chua-co-quy-trinh')
  assert.deepEqual([writes, asked], [[], []])
})
