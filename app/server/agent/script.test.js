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
import { readFileSync } from 'node:fs'
import { HttpError } from '../forms.js'
import { ReadError } from '../readErrors.js'
import { ToolError } from './tools/errors.js'
import { createRunFiles } from './files.js'
import { getAgent, getSkill } from './registry.js'
import { createRunStore } from './runStore.js'
import { answerRun, retryStep, reviseRun, startRun } from './script.js'
import { say } from './say.js'

const cases = JSON.parse(readFileSync(new URL('../../test-fixtures/luong-cases.json', import.meta.url), 'utf8'))
const NO_END = cases[0].luong
const CODE = '2.000815'
const USER = { username: 'cv1' }
const TEMPLATES = getSkill('noi-cho-nguoi-lon-tuoi').templates

/**
 * PostgREST for one procedure: the runs and their events as the store sends them, and the rows the real structure,
 * form and probe queries read. Anything else fails the test.
 */
function world({ draft = null, readings = [], service = null, suggestions = [], ruleDraft = null, rules = null } = {}) {
  const w = { runs: [], events: [], draft, readings, service, suggestions, ruleDraft, rules, onPost: () => {} }
  let made = 0
  w.gw = async (token, path, { method = 'GET', body } = {}) => {
    assert.equal(token, 'svc')
    const url = new URL(path, 'http://gw')
    const q = url.searchParams
    const eq = (name) => q.get(name)?.replace(/^eq\./, '')
    switch (url.pathname) {
      case '/data/agent_events': {
        if (method === 'POST') {
          w.onPost(body)
          w.events.push({ ...structuredClone(body), at: `at-${body.seq}` })
          const { run_id: _, ...row } = w.events.at(-1)
          return [structuredClone(row)]
        }
        const after = Number(q.get('seq')?.replace(/^gt\./, '') ?? 0)
        const rows = w.events.filter((e) => e.run_id === eq('run_id') && e.seq > after).sort((a, b) => a.seq - b.seq)
        if (q.get('order') === 'seq.desc') return rows.slice(-1).map(({ seq }) => ({ seq }))
        return rows.map(({ run_id: _, ...row }) => structuredClone(row))
      }
      case '/data/agent_runs': {
        if (method === 'POST') {
          w.runs.push({ id: `run-${++made}`, ...structuredClone(body) })
          return [structuredClone(w.runs.at(-1))]
        }
        if (method === 'GET') {
          const wanted = /^in\.\((.*)\)$/.exec(q.get('status') ?? '')?.[1].split(',') ?? []
          return w.runs.filter((r) => wanted.includes(r.status)).map(({ id }) => ({ id }))
        }
        assert.equal(method, 'PATCH')
        Object.assign(w.runs.find((r) => r.id === eq('id')), body)
        return null
      }
      case '/data/drafts': {
        if (method === 'PATCH') {
          assert.equal(eq('id'), w.draft.id)
          Object.assign(w.draft, structuredClone(body), { updated_at: `u${++made}` })
          return [structuredClone(w.draft)]
        }
        assert.equal(method, 'GET')
        if (q.get('status') === 'eq.cho-duyet') return []
        if (eq('kind') === 'quy-tac') return w.ruleDraft ? [w.ruleDraft] : []
        assert.equal(eq('kind'), 'quy-trinh')
        const status = q.get('status')
        const open = w.draft && (status === 'neq.da-duyet' || status === 'in.(nhap,tra-ve)') ? [structuredClone(w.draft)] : []
        return open
      }
      case '/data/service_readings': return w.readings
      case '/data/services': return w.service ? [w.service] : []
      case '/data/rule_suggestions': return w.suggestions
      case '/data/service_rules': return w.rules ? [{ body: w.rules }] : []
      default: throw new Error(`unexpected ${method} ${path}`)
    }
  }
  return w
}

const draftRow = (body) => ({ id: '11111111-1111-4111-8111-111111111111', kind: 'quy-trinh', ref: CODE, body, status: 'nhap', effective_from: null, drafted_by: 'cv1', updated_at: 'u0' })
const done = (summary, data = {}, more = {}) => ({ summary, data, sources: [], ...more })

/** Tools that stand in for the ones that call a model or the catalogue; the structure tools stay real. */
function fakeTools(w, over = {}) {
  const called = []
  const fake = (name, run) => ({ name, access: 'read', run: async (input, ctx) => { called.push([name, input]); return run(input, ctx) } })
  const tools = {
    tra_ma_thu_tuc: fake('tra_ma_thu_tuc', () => done('Mã này có trong danh mục.', { source: 'snapshot', legislation: ['luat-ho-tich/dieu-1'], nationalFields: [] })),
    doc_to_khai: fake('doc_to_khai', (input, ctx) => {
      ctx.progress('Đã đọc 1 ô')
      return done('Đã đọc 2 ô.', { readingId: 'r1', count: 2, items: [{ key: 'a' }, { key: 'b' }] })
    }),
    trich_giay_to: fake('trich_giay_to', () => done('2 giấy', { readingId: 'r2', count: 2, items: [{ key: 'p1' }, { key: 'p2' }] })),
    phac_buoc_nguoi_dan: fake('phac_buoc_nguoi_dan', () => done('3 bước', { readingId: 'r3', count: 3 })),
    trich_can_cu: fake('trich_can_cu', () => done('Tìm thấy 1 Điều.', { articles: ['luat-ho-tich/dieu-2'] })),
    tra_dieu_luat: fake('tra_dieu_luat', ({ ids }) => done('Có Điều.', { articles: ids.map((id) => ({ id, title: id })) })),
    phac_quy_trinh: fake('phac_quy_trinh', async () => {
      w.draft = draftRow(structuredClone(NO_END))
      return done('Đã phác 7 bước.', { draftId: w.draft.id, steps: w.draft.body.steps })
    }),
    de_xuat_quy_tac: fake('de_xuat_quy_tac', ({ articles }) => done('Đề xuất.', { byArticle: Object.fromEntries(articles.map((a) => [a, [{ id: 'q' }]])) })),
    sua_quy_trinh: fake('sua_quy_trinh', () => done('Đã sửa.', { draftId: 'd', steps: w.draft.body.steps, refused: [], changed: true })),
    kiem_goi: fake('kiem_goi', () => done('Còn 2 việc.', { blockers: ['Rà tờ khai', 'Rà quy trình'] })),
  }
  for (const [name, run] of Object.entries(over)) tools[name] = fake(name, run)
  return { tools, called }
}

const FILES = [{ label: 'to-khai', name: 'to-khai.docx' }, { label: 'quy-trinh', name: 'quy-trinh.docx' }, { label: 'quyet-dinh', name: 'quyet-dinh.pdf' }]

async function setup({ w = world(), over = {}, files = FILES, clock = { t: 0 }, input = {}, provider = 'ollama' } = {}) {
  const logged = []
  const log = { error: (...args) => logged.push(args) }
  const store = createRunStore({ gw: w.gw, bffToken: async () => 'svc', log })
  const held = createRunFiles({ ttlMinutes: 120, now: () => clock.t })
  const ids = files.map((f) => held.put({ ...f, body: Buffer.from(f.name), docKind: 'docx', user: USER.username }))
  const run = await store.create({ code: CODE, agent: 'dung-thu-tuc', user: USER, prompt: 'Dựng thủ tục', model: 'm', provider, files: [] })
  const { tools, called } = fakeTools(w, over)
  const controller = new AbortController()
  const ctx = { gw: w.gw, bffToken: async () => 'svc', user: USER, code: CODE, signal: controller.signal, now: () => new Date('2026-11-24T03:00:00Z') }
  const args = {
    store, files: held, ctx, agent: getAgent('dung-thu-tuc'), run, tools, log,
    input: { code: CODE, prompt: 'Dựng thủ tục', files: ids.map((id, i) => ({ id, label: files[i].label })), ...input },
  }
  return { w, store, held, run, args, called, controller, logged, clock }
}

const types = (w) => w.events.map((e) => e.type)
const ofType = (w, type) => w.events.filter((e) => e.type === type)
const stepEvents = (w, type, step) => w.events.filter((e) => e.type === type && e.data.step === step)
const at = (w, type, step) => w.events.findIndex((e) => e.type === type && e.data.step === step)
const keys = (w) => ofType(w, 'say').map((e) => e.data.key)
const status = (s) => s.w.runs[0].status

/** Every sentence is a template filled in: its key exists and no gap is left. */
function saysAreTemplates(w) {
  for (const { data } of ofType(w, 'say')) {
    assert.ok(Object.hasOwn(TEMPLATES, data.key), `câu mẫu ${data.key}`)
    assert.equal(typeof data.text, 'string')
    assert.doesNotMatch(data.text, /\{[a-z_]+\}/)
  }
}

test('a whole run traces every step from run.start to run.done, the rules waiting for the articles', async () => {
  const s = await setup()
  await startRun(s.args)
  const t = types(s.w)
  assert.equal(t[0], 'run.start')
  assert.equal(t.at(-1), 'run.done')
  for (const start of ofType(s.w, 'step.start')) {
    const ends = s.w.events.filter((e) => ['step.done', 'step.error'].includes(e.type) && e.data.step === start.data.step)
    assert.equal(ends.length, 1, start.data.step)
  }
  assert.ok(at(s.w, 'step.start', 'de_xuat_quy_tac') > at(s.w, 'step.done', 'tra_dieu_luat'))
  assert.equal(ofType(s.w, 'step.start').length, 12)
  assert.deepEqual(ofType(s.w, 'run.done')[0].data, { todo: ['Rà tờ khai', 'Rà quy trình'] })
  assert.equal(status(s), 'xong')
  // The articles of the catalogue and of the announcement go to the lookup, its first three to the rules.
  assert.deepEqual(s.called.find(([n]) => n === 'tra_dieu_luat')[1], { ids: ['luat-ho-tich/dieu-1', 'luat-ho-tich/dieu-2'] })
  assert.deepEqual(s.called.find(([n]) => n === 'de_xuat_quy_tac')[1], { articles: ['luat-ho-tich/dieu-1', 'luat-ho-tich/dieu-2'] })
  const start = ofType(s.w, 'run.start')[0].data
  assert.equal(start.agent, 'dung-thu-tuc')
  assert.deepEqual(start.files.map((f) => [f.label, f.name, f.sha256.length]), [['to-khai', 'to-khai.docx', 64], ['quy-trinh', 'quy-trinh.docx', 64], ['quyet-dinh', 'quyet-dinh.pdf', 64]])
  assert.equal(start.input.prompt, 'Dựng thủ tục')
  const form = stepEvents(s.w, 'step.start', 'doc_to_khai')[0].data
  assert.deepEqual(form.skills, [{ name: 'doc-mau-to-khai', sha256: getSkill('doc-mau-to-khai').sha256 }])
  assert.equal(form.tool, 'doc_to_khai')
  assert.deepEqual(stepEvents(s.w, 'step.progress', 'doc_to_khai').map((e) => e.data.text), ['Đã đọc 1 ô'])
  assert.equal(stepEvents(s.w, 'step.start', 'kiem_lai_cau_truc')[0].data.tool, 'kiem_cau_truc')
  // Parallel steps speak in the order they finish; the first and the last sentence are fixed.
  assert.deepEqual([keys(s.w)[0], keys(s.w).at(-1)], ['bat-dau', 'con-viec'])
  assert.deepEqual(keys(s.w).sort(), ['bat-dau', 'ma-trong-danh-muc', 'to-khai-xong', 'giay-to-xong', 'buoc-nguoi-dan-xong', 'can-cu-xong', 'phac-xong', 'tu-sua', 'quy-tac-xong', 'con-viec'].sort())
  assert.equal(ofType(s.w, 'say').find((e) => e.data.key === 'con-viec').data.text, say('con-viec', { so_viec: 2 }))
  assert.equal(ofType(s.w, 'say').find((e) => e.data.key === 'to-khai-xong').data.text, say('to-khai-xong', { so_o: 2, ten_tep: 'to-khai.docx' }))
  saysAreTemplates(s.w)
})

test('the 7 steps of 24/11 without an end get it from the auto-fix, said in the chat, and the second check is clean', async () => {
  const s = await setup()
  await startRun(s.args)
  const fixed = stepEvents(s.w, 'step.done', 'tu_sua_cau_truc')[0]
  assert.equal(fixed.data.fix.rule, 'thieu-ket-thuc-mot')
  assert.equal(fixed.data.fix.stepId, 'b7')
  const next = s.w.events[s.w.events.indexOf(fixed) + 1]
  assert.equal(next.type, 'say')
  assert.match(next.data.text, /kết thúc/)
  assert.equal(next.data.text, say('tu-sua', { cau: 'Quy trình chưa có bước kết thúc, nên tôi đặt bước «Trả kết quả» làm bước kết thúc.' }))
  assert.deepEqual(stepEvents(s.w, 'step.done', 'kiem_cau_truc')[0].data.data.errors, ['Cần ít nhất một bước kết thúc.'])
  assert.deepEqual(stepEvents(s.w, 'step.done', 'kiem_lai_cau_truc')[0].data.data.errors, [])
  assert.equal(s.w.draft.body.steps[6].kind, 'end')
})

test('a sketch over the limit fails alone: the checks after it are skipped, the other parts go on and the run ends', async () => {
  const tooLong = () => { throw Object.assign(new ReadError('too-long', { chars: 150000, max: 120000 }), { params: { chars: 150000, limit: 120000 } }) }
  const s = await setup({ over: { phac_quy_trinh: tooLong } })
  await startRun(s.args)
  const [error] = stepEvents(s.w, 'step.error', 'phac_quy_trinh')
  assert.equal(error.data.code, 'too-long')
  assert.equal(error.data.message, new ReadError('too-long', { chars: 150000, max: 120000 }).message)
  assert.equal(typeof error.data.hint, 'string')
  assert.equal(s.w.events[s.w.events.indexOf(error) + 1].data.text, say('tep-qua-dai', { so_ky_tu: 150000, gioi_han: 120000 }))
  for (const step of ['kiem_cau_truc', 'tu_sua_cau_truc', 'kiem_lai_cau_truc']) {
    assert.deepEqual(stepEvents(s.w, 'step.skip', step).map((e) => e.data), [{ step, because: 'phac_quy_trinh' }])
    assert.equal(at(s.w, 'step.start', step), -1, `${step} không bắt đầu`)
  }
  for (const step of ['doc_to_khai', 'de_xuat_quy_tac', 'kiem_goi']) assert.equal(stepEvents(s.w, 'step.done', step).length, 1, step)
  assert.equal(types(s.w).at(-1), 'run.done')
  assert.equal(status(s), 'xong')
  saysAreTemplates(s.w)
})

test('on Claude, or when the model overflows below the limit, the sentence about a long file stays true', async () => {
  const overflow = (chars, limit) => () => { throw Object.assign(new ReadError('too-long'), { params: { chars, limit } }) }
  const claude = await setup({ provider: 'anthropic', over: { phac_quy_trinh: overflow(150000, 120000) } })
  await startRun(claude.args)
  assert.ok(keys(claude.w).includes('tep-qua-dai-chon-tep'))
  assert.doesNotMatch(ofType(claude.w, 'say').map((e) => e.data.text).join(' '), /bật Claude/)
  assert.doesNotMatch(stepEvents(claude.w, 'step.error', 'phac_quy_trinh')[0].data.hint, /bật Claude/)
  const fallback = await setup({ provider: 'anthropic', over: { phac_quy_trinh: overflow(9000, 120000) } })
  await startRun(fallback.args)
  assert.ok(keys(fallback.w).includes('qua-suc-doc-chon-tep'))
  const local = await setup({ over: { phac_quy_trinh: overflow(9000, 120000) } })
  await startRun(local.args)
  assert.ok(keys(local.w).includes('qua-suc-doc'))
})

test('a form over the reader limit gets its numbers, and no advice about Claude or about the workflow', async () => {
  const s = await setup({ over: { doc_to_khai: () => { throw new ReadError('too-long', { chars: 9000, max: 6000 }) } } })
  await startRun(s.args)
  const error = stepEvents(s.w, 'step.error', 'doc_to_khai')[0]
  const next = s.w.events[s.w.events.indexOf(error) + 1]
  assert.deepEqual(next.data, { key: 'tep-qua-dai-chon-tep', text: say('tep-qua-dai-chon-tep', { so_ky_tu: 9000, gioi_han: 6000 }) })
  assert.doesNotMatch(next.data.text + error.data.hint, /quy trình|Claude/)
})

test('the last sentence does not invite a submit when nothing changed', async () => {
  const s = await setup({ over: { kiem_goi: () => done('Chưa có thay đổi nào để trình.', { blockers: [], changed: false }) } })
  await startRun(s.args)
  assert.equal(keys(s.w).at(-1), 'chua-co-thay-doi')
  const ready = await setup({ over: { kiem_goi: () => done('Không còn việc nào trước khi trình.', { blockers: [], changed: true }) } })
  await startRun(ready.args)
  assert.equal(keys(ready.w).at(-1), 'het-viec')
})

test('while a retry runs, another retry or a chat sentence is refused', async () => {
  let release
  let fail = true
  const s = await setup({
    over: {
      trich_can_cu: () => {
        if (fail) throw new Error('down')
        return new Promise((resolve) => { release = () => resolve(done('Tìm thấy 0 Điều.', { articles: [] })) })
      },
    },
  })
  await startRun(s.args)
  fail = false
  const first = retryStep({ ...s.args, step: 'trich_can_cu' })
  while (!release) await new Promise((r) => setImmediate(r))
  await assert.rejects(retryStep({ ...s.args, step: 'trich_can_cu' }), { status: 409 })
  await assert.rejects(reviseRun({ ...s.args, prompt: 'Thêm bước' }), { status: 409 })
  release()
  await first
  assert.equal(ofType(s.w, 'run.done').length, 2)
})

test('a code outside the catalogue without an announcement file says so, finds no basis and skips the rules', async () => {
  const s = await setup({
    files: FILES.slice(0, 2),
    over: { tra_ma_thu_tuc: () => done('Mã này chưa có trong danh mục.', { source: 'none', legislation: [], nationalFields: [] }) },
  })
  await startRun(s.args)
  assert.ok(keys(s.w).includes('ma-ngoai-danh-muc'))
  assert.ok(keys(s.w).includes('khong-tim-thay-can-cu'))
  assert.deepEqual(stepEvents(s.w, 'step.skip', 'trich_can_cu').map((e) => e.data.because), ['khong-co-tep'])
  assert.deepEqual(stepEvents(s.w, 'step.skip', 'de_xuat_quy_tac').map((e) => e.data.because), ['khong-co-can-cu'])
  // A skip for a reason is not a failure: the lookup of articles still runs, with nothing to look up.
  assert.deepEqual(stepEvents(s.w, 'step.done', 'tra_dieu_luat').length, 1)
  assert.equal(s.called.some(([n]) => n === 'de_xuat_quy_tac' || n === 'trich_can_cu'), false)
  assert.equal(types(s.w).at(-1), 'run.done')
  saysAreTemplates(s.w)
})

test('the papers are read from the internal process file, else from the announcement; with neither the step is skipped', async () => {
  const both = await setup()
  await startRun(both.args)
  assert.deepEqual(both.called.find(([n]) => n === 'trich_giay_to')[1], { fileId: both.args.input.files[1].id })
  assert.equal(ofType(both.w, 'say').find((e) => e.data.key === 'giay-to-xong').data.text, say('giay-to-xong', { so_giay: 2, ten_tep: 'quy-trinh.docx' }))
  const onlyDecision = await setup({ files: [FILES[2]] })
  await startRun(onlyDecision.args)
  assert.deepEqual(onlyDecision.called.find(([n]) => n === 'trich_giay_to')[1], { fileId: onlyDecision.args.input.files[0].id })
  const none = await setup({ files: [FILES[0]] })
  await startRun(none.args)
  assert.deepEqual(stepEvents(none.w, 'step.skip', 'trich_giay_to').map((e) => e.data.because), ['khong-co-tep'])
  assert.equal(none.called.some(([n]) => n === 'trich_giay_to'), false)
  assert.equal(types(none.w).at(-1), 'run.done')
})

test('a process file without a list of papers skips the step with its reason and says so', async () => {
  const s = await setup({ over: { trich_giay_to: () => ({ skip: 'khong-co-giay-to', summary: '0 giấy', data: { count: 0 }, sources: [] }) } })
  await startRun(s.args)
  assert.deepEqual(stepEvents(s.w, 'step.skip', 'trich_giay_to').map((e) => e.data.because), ['khong-co-giay-to'])
  assert.equal(stepEvents(s.w, 'step.done', 'trich_giay_to').length, 0)
  assert.ok(ofType(s.w, 'say').some((e) => e.data.key === 'khong-co-giay-to'))
  assert.equal(stepEvents(s.w, 'step.done', 'tra_dieu_luat').length, 1)
  assert.equal(types(s.w).at(-1), 'run.done')
})

test('no form file skips the form reading and says so; no workflow skips the checks', async () => {
  const s = await setup({ files: [FILES[2]] })
  await startRun(s.args)
  const skip = stepEvents(s.w, 'step.skip', 'doc_to_khai')[0]
  assert.equal(skip.data.because, 'khong-co-tep')
  assert.equal(s.w.events[s.w.events.indexOf(skip) + 1].data.key, 'khong-co-to-khai')
  for (const step of ['phac_quy_trinh']) assert.equal(stepEvents(s.w, 'step.skip', step)[0].data.because, 'khong-co-tep')
  for (const step of ['kiem_cau_truc', 'tu_sua_cau_truc', 'kiem_lai_cau_truc']) assert.equal(stepEvents(s.w, 'step.skip', step)[0].data.because, 'khong-co-quy-trinh')
  assert.deepEqual(stepEvents(s.w, 'step.skip', 'phac_buoc_nguoi_dan').map((e) => e.data.because), ['chua-co-quy-trinh'])
  assert.equal(types(s.w).at(-1), 'run.done')
})

test('a procedure with a workflow being drafted asks first, waits, and «missing» does only what is not there', async () => {
  const kept = NO_END.steps.slice(0, 5).map((step) => ({ ...step, status: 'kept' }))
  const w = world({ draft: draftRow({ ...structuredClone(NO_END), steps: kept }), readings: [{ id: 'r0' }] })
  const s = await setup({ w })
  await startRun(s.args)
  const [ask] = ofType(s.w, 'ask')
  assert.deepEqual(ask.data, {
    id: 'mode', question: say('hoi-chay-lai', { giu: 5 }),
    choices: [{ id: 'full', label: 'Phác lại từ đầu' }, { id: 'missing', label: 'Làm phần còn thiếu' }],
  })
  assert.equal(types(s.w).at(-1), 'ask')
  assert.equal(status(s), 'cho')
  assert.deepEqual(s.called, [])

  await answerRun({ ...s.args, store: createRunStore({ gw: w.gw, bffToken: async () => 'svc' }), choice: 'missing' })
  assert.deepEqual(ofType(s.w, 'answer').map((e) => e.data), [{ id: 'mode', choice: 'missing' }])
  assert.equal(s.called.some(([n]) => n === 'phac_quy_trinh'), false)
  assert.equal(stepEvents(s.w, 'step.skip', 'phac_quy_trinh')[0].data.because, 'da-co')
  // An open form reading is there already; the rules are not.
  assert.equal(stepEvents(s.w, 'step.skip', 'doc_to_khai')[0].data.because, 'da-co')
  assert.equal(stepEvents(s.w, 'step.done', 'de_xuat_quy_tac').length, 1)
  assert.equal(stepEvents(s.w, 'step.done', 'kiem_cau_truc').length, 1)
  assert.equal(types(s.w).at(-1), 'run.done')
  assert.equal(status(s), 'xong')
  await assert.rejects(answerRun({ ...s.args, choice: 'full' }), { status: 409 })
})

test('«missing» leaves the rules when this officer has suggestions, or the procedure has rules', async () => {
  for (const has of [{ suggestions: [{ article: 'x' }] }, { ruleDraft: { id: 'q' } }, { rules: { rules: [{ id: 'r' }], facts: [] } }]) {
    const s = await setup({ w: world({ draft: draftRow(structuredClone(NO_END)), ...has }) })
    await startRun({ ...s.args, mode: 'missing' })
    assert.equal(ofType(s.w, 'ask').length, 0)
    assert.equal(stepEvents(s.w, 'step.skip', 'de_xuat_quy_tac')[0]?.data.because, 'da-co', JSON.stringify(has))
  }
  const fields = await setup({ w: world({ service: { jsonld: {}, draft: { 'x:fields': [{ id: 'ho_ten' }] } } }) })
  await startRun({ ...fields.args, mode: 'missing' })
  assert.equal(stepEvents(fields.w, 'step.skip', 'doc_to_khai')[0]?.data.because, 'da-co')
})

test('a retry of a file that is still expired fails again with the hint to drop it again, also after a restart', async () => {
  const s = await setup()
  // The real form tool: the file is gone before it reads it.
  delete s.args.tools.doc_to_khai
  s.clock.t = 121 * 60_000
  await startRun(s.args)
  const first = stepEvents(s.w, 'step.error', 'doc_to_khai')
  assert.deepEqual(first.map((e) => [e.data.code, e.data.hint]), [['file-expired', 'Tệp đã hết hạn giữ, hãy thả lại tệp']])
  assert.equal(status(s), 'xong')
  const before = s.w.events.length
  const restarted = createRunStore({ gw: s.w.gw, bffToken: async () => 'svc' })
  await retryStep({ ...s.args, store: restarted, step: 'doc_to_khai' })
  const again = s.w.events.slice(before)
  assert.deepEqual(again.map((e) => e.seq), again.map((_, i) => before + 1 + i), 'seq goes on')
  assert.deepEqual(again.filter((e) => e.type === 'step.error').map((e) => [e.data.step, e.data.code, e.data.hint]), [['doc_to_khai', 'file-expired', 'Tệp đã hết hạn giữ, hãy thả lại tệp']])
  assert.deepEqual(again.filter((e) => e.type === 'step.start').map((e) => e.data.step), ['doc_to_khai', 'kiem_goi'])
  assert.equal(again.at(-1).type, 'run.done')
  await assert.rejects(retryStep({ ...s.args, step: 'tra_ma_thu_tuc' }), { status: 409 })
})

test('a retry reruns the failed step and then the steps it skipped, with the inputs of the stored results', async () => {
  let fail = true
  const s = await setup({
    over: {
      trich_can_cu: () => {
        if (fail) throw new Error('the database said: quyết định của ông A')
        return done('Tìm thấy 1 Điều.', { articles: ['nghi-dinh/dieu-5'] })
      },
    },
  })
  await startRun(s.args)
  const [error] = stepEvents(s.w, 'step.error', 'trich_can_cu')
  assert.equal(error.data.code, 'internal')
  assert.doesNotMatch(JSON.stringify(s.w.events), /ông A/)
  assert.equal(s.logged.length > 0, true)
  assert.deepEqual(['tra_dieu_luat', 'de_xuat_quy_tac'].map((step) => stepEvents(s.w, 'step.skip', step)[0].data.because), ['trich_can_cu', 'trich_can_cu'])
  fail = false
  const before = s.w.events.length
  await retryStep({ ...s.args, store: createRunStore({ gw: s.w.gw, bffToken: async () => 'svc' }), step: 'trich_can_cu' })
  const again = s.w.events.slice(before)
  assert.deepEqual(again.filter((e) => e.type === 'step.start').map((e) => e.data.step), ['trich_can_cu', 'tra_dieu_luat', 'de_xuat_quy_tac', 'kiem_goi'])
  assert.deepEqual(s.called.filter(([n]) => n === 'tra_dieu_luat').at(-1)[1], { ids: ['luat-ho-tich/dieu-1', 'nghi-dinh/dieu-5'] })
  assert.equal(again.at(-1).type, 'run.done')
  assert.equal(status(s), 'xong')
})

test('a cancel in the middle ends with run.cancel, without run.done or an error for the stopped work', async () => {
  let s
  const sketch = (_input, ctx) => new Promise((_, reject) => {
    ctx.signal.addEventListener('abort', () => reject(ctx.signal.reason))
    s.controller.abort()
  })
  s = await setup({ over: { phac_quy_trinh: sketch } })
  await startRun(s.args)
  assert.equal(types(s.w).at(-1), 'run.cancel')
  assert.equal(ofType(s.w, 'run.done').length, 0)
  assert.equal(ofType(s.w, 'step.error').length, 0)
  assert.equal(at(s.w, 'step.start', 'kiem_goi'), -1)
  assert.equal(status(s), 'huy')
})

test('a chat sentence revises the workflow, checks it again and ends with the bundle check', async () => {
  const s = await setup()
  await startRun(s.args)
  const before = s.w.events.length
  await reviseRun({ ...s.args, store: createRunStore({ gw: s.w.gw, bffToken: async () => 'svc' }), prompt: 'Thêm bước ký số' })
  const again = s.w.events.slice(before)
  assert.deepEqual(again[0], { ...again[0], type: 'answer', data: { id: 'message', prompt: 'Thêm bước ký số' } })
  assert.deepEqual(again.filter((e) => e.type === 'step.start').map((e) => [e.data.step, e.data.tool]), [
    ['sua_quy_trinh', 'sua_quy_trinh'], ['kiem_cau_truc', 'kiem_cau_truc'], ['tu_sua_cau_truc', 'tu_sua_cau_truc'], ['kiem_lai_cau_truc', 'kiem_cau_truc'], ['kiem_goi', 'kiem_goi'],
  ])
  assert.deepEqual(s.called.find(([n]) => n === 'sua_quy_trinh'), ['sua_quy_trinh', { prompt: 'Thêm bước ký số' }])
  assert.ok(again.some((e) => e.type === 'say' && e.data.key === 'sua-xong'))
  assert.equal(again.at(-1).type, 'run.done')
  assert.equal(status(s), 'xong')
})

test('a chat sentence that changes nothing gets the sentence of what the assistant can do', async () => {
  const s = await setup({ over: { sua_quy_trinh: () => done('Không có thay đổi nào cho quy trình.', { draftId: 'd', steps: [], refused: ['x'], changed: false }) } })
  await startRun(s.args)
  await reviseRun({ ...s.args, prompt: 'Thời tiết hôm nay thế nào?' })
  assert.ok(keys(s.w).includes('chi-sua-quy-trinh'))
  saysAreTemplates(s.w)
})

test('a progress line that cannot be written breaks nothing, and a runner that cannot write ends the run in error', async () => {
  const s = await setup()
  s.w.onPost = (body) => { if (body.type === 'step.progress') throw new Error('down') }
  await startRun(s.args)
  assert.equal(types(s.w).at(-1), 'run.done')
  const broken = await setup()
  broken.w.onPost = (body) => { if (body.type === 'step.done' && body.data.step === 'tra_ma_thu_tuc') throw new Error('down') }
  await startRun(broken.args)
  assert.equal(types(broken.w).at(-1), 'run.error')
  assert.equal(status(broken), 'loi')
})

/** Every step.start is followed, later, by exactly one done or error of that step before the next start of it. */
function oneOutcomeEach(w) {
  const open = new Set()
  for (const { type, data } of w.events) {
    if (type === 'step.start') {
      assert.equal(open.has(data.step), false, `${data.step} bắt đầu lại khi chưa xong`)
      open.add(data.step)
    } else if (type === 'step.done' || type === 'step.error') {
      assert.ok(open.delete(data.step), `${data.step} có kết quả mà không bắt đầu`)
    }
  }
  assert.deepEqual([...open], [], 'mọi bước đã bắt đầu đều có kết quả')
}

test('a retry of the sketch after a chat sentence reruns the checks after it, so the missing end is fixed', async () => {
  let fail = true
  const s = await setup({
    over: {
      phac_quy_trinh: async () => {
        if (fail) throw new ToolError('file-expired')
        s.w.draft = draftRow(structuredClone(NO_END))
        return done('Đã phác 7 bước.', { draftId: s.w.draft.id, steps: s.w.draft.body.steps })
      },
      sua_quy_trinh: () => { throw new ToolError('no-workflow') },
    },
  })
  await startRun(s.args)
  await reviseRun({ ...s.args, prompt: 'Thêm bước ký số' })
  assert.equal(stepEvents(s.w, 'step.skip', 'kiem_cau_truc').at(-1).data.because, 'sua_quy_trinh')
  fail = false
  const before = s.w.events.length
  await retryStep({ ...s.args, step: 'phac_quy_trinh' })
  const again = s.w.events.slice(before)
  assert.deepEqual(again.filter((e) => e.type === 'step.start').map((e) => e.data.step), ['phac_quy_trinh', 'kiem_cau_truc', 'tu_sua_cau_truc', 'kiem_lai_cau_truc', 'phac_buoc_nguoi_dan', 'kiem_goi'])
  assert.equal(again.find((e) => e.type === 'step.done' && e.data.step === 'tu_sua_cau_truc').data.fix.rule, 'thieu-ket-thuc-mot')
  assert.deepEqual(again.find((e) => e.type === 'step.done' && e.data.step === 'kiem_lai_cau_truc').data.data.errors, [])
  assert.equal(s.w.draft.body.steps[6].kind, 'end')
})

test('a retry of the sketch over a workflow that now has steps is refused and writes nothing', async () => {
  const s = await setup({ over: { phac_quy_trinh: () => { throw new ToolError('file-expired') } } })
  await startRun(s.args)
  s.w.draft = draftRow(structuredClone(NO_END))
  const before = s.w.events.length
  await assert.rejects(retryStep({ ...s.args, step: 'phac_quy_trinh' }), (err) => err.status === 409 && /lượt mới/.test(err.message))
  assert.equal(s.w.events.length, before)
  assert.equal(status(s), 'xong')
})

test('a run lost with the server is retried: the step it was in is closed as interrupted, then the rest runs', async () => {
  const s = await setup({ over: { phac_quy_trinh: () => new Promise(() => {}) } })
  void startRun(s.args)
  // The rules step waits behind the sketch for the model, so the lost run never reached it.
  while (!stepEvents(s.w, 'step.done', 'tra_dieu_luat').length || !stepEvents(s.w, 'step.start', 'phac_quy_trinh').length) await new Promise((r) => setImmediate(r))
  assert.equal(stepEvents(s.w, 'step.start', 'de_xuat_quy_tac').length, 0)
  const restarted = createRunStore({ gw: s.w.gw, bffToken: async () => 'svc', log: { error: () => {} } })
  assert.equal(await restarted.recoverOnBoot(), 1)
  assert.equal(status(s), 'loi')
  s.args.tools.phac_quy_trinh = { name: 'phac_quy_trinh', run: async () => {
    s.w.draft = draftRow(structuredClone(NO_END))
    return done('Đã phác 7 bước.', { draftId: s.w.draft.id, steps: s.w.draft.body.steps })
  } }
  const before = s.w.events.length
  await retryStep({ ...s.args, store: createRunStore({ gw: s.w.gw, bffToken: async () => 'svc' }), step: 'phac_quy_trinh' })
  const again = s.w.events.slice(before)
  assert.deepEqual([again[0].type, again[0].data.step, again[0].data.code], ['step.error', 'phac_quy_trinh', 'interrupted'])
  assert.equal(typeof again[0].data.hint, 'string')
  const started = again.filter((e) => e.type === 'step.start').map((e) => e.data.step)
  assert.deepEqual([started[0], started.at(-1)], ['phac_quy_trinh', 'kiem_goi'])
  assert.deepEqual(started.sort(), ['de_xuat_quy_tac', 'kiem_cau_truc', 'kiem_goi', 'kiem_lai_cau_truc', 'phac_buoc_nguoi_dan', 'phac_quy_trinh', 'tu_sua_cau_truc'])
  assert.equal(again.at(-1).type, 'run.done')
  assert.equal(status(s), 'xong')
  oneOutcomeEach(s.w)
})

test('a step left open by a runner failure is closed as interrupted and can be retried', async () => {
  const s = await setup()
  let down = true
  s.w.onPost = (body) => { if (down && body.type === 'step.done' && body.data.step === 'tra_ma_thu_tuc') throw new Error('down') }
  await startRun(s.args)
  assert.equal(types(s.w).at(-1), 'run.error')
  assert.equal(stepEvents(s.w, 'step.error', 'tra_ma_thu_tuc')[0].data.code, 'interrupted')
  oneOutcomeEach(s.w)
  down = false
  await retryStep({ ...s.args, step: 'tra_ma_thu_tuc' })
  assert.equal(types(s.w).at(-1), 'run.done')
  for (const step of ['doc_to_khai', 'phac_quy_trinh', 'kiem_lai_cau_truc', 'de_xuat_quy_tac']) assert.equal(stepEvents(s.w, 'step.done', step).length, 1, step)
  oneOutcomeEach(s.w)
})

test('without a workflow file the run does not ask about the workflow being drafted', async () => {
  const kept = NO_END.steps.map((step) => ({ ...step, status: 'kept' }))
  const s = await setup({ w: world({ draft: draftRow({ ...structuredClone(NO_END), steps: kept }) }), files: [FILES[0], FILES[2]] })
  await startRun(s.args)
  assert.equal(ofType(s.w, 'ask').length, 0)
  assert.equal(stepEvents(s.w, 'step.skip', 'phac_quy_trinh')[0].data.because, 'khong-co-tep')
  assert.equal(types(s.w).at(-1), 'run.done')
})

test('a chat sentence the prompt check refuses is rejected before anything is written', async () => {
  const s = await setup()
  await startRun(s.args)
  const before = s.w.events.length
  await assert.rejects(reviseRun({ ...s.args, prompt: 'x'.repeat(501) }), { status: 400 })
  assert.equal(s.w.events.length, before)
})

test('a draft content check refusing the revise is shown as its error, not as a request out of scope', async () => {
  const s = await setup({ over: { sua_quy_trinh: () => { throw new HttpError(400, 'Bước «b2»: thiếu tên') } } })
  await startRun(s.args)
  await reviseRun({ ...s.args, prompt: 'Thêm bước' })
  assert.equal(stepEvents(s.w, 'step.error', 'sua_quy_trinh')[0].data.message, 'Bước «b2»: thiếu tên')
  assert.equal(keys(s.w).includes('chi-sua-quy-trinh'), false)
})

test('the rules sentence counts only the articles that gave a rule', async () => {
  const s = await setup({ over: { de_xuat_quy_tac: () => done('Đề xuất.', { byArticle: { a: [{ id: 'q1' }, { id: 'q2' }], b: [] } }) } })
  await startRun(s.args)
  assert.equal(ofType(s.w, 'say').find((e) => e.data.key === 'quy-tac-xong').data.text, say('quy-tac-xong', { so_quy_tac: 2, so_dieu: 1 }))
})

test('a sentence that cannot be built writes no result for its step and ends the run in error', async () => {
  const s = await setup({ over: { tu_sua_cau_truc: () => done('Đã sửa.', { fixes: [{ rule: 'khong-co-luat-nay', after: { title: 'x' } }], steps: [] }) } })
  await startRun(s.args)
  assert.equal(stepEvents(s.w, 'step.done', 'tu_sua_cau_truc').length, 0)
  assert.equal(types(s.w).at(-1), 'run.error')
  oneOutcomeEach(s.w)
})

test('a retry that would sketch over a workflow with steps is refused, also when an earlier step is retried', async () => {
  const s = await setup({ over: { tra_ma_thu_tuc: () => { throw new ToolError('file-expired') } } })
  await startRun(s.args)
  assert.equal(ofType(s.w, 'ask').length, 0)
  s.w.draft = draftRow({ ...structuredClone(NO_END), steps: NO_END.steps.map((step) => ({ ...step, status: 'kept' })) })
  const before = s.w.events.length
  await assert.rejects(retryStep({ ...s.args, step: 'tra_ma_thu_tuc' }), (err) => err.status === 409 && /lượt mới/.test(err.message))
  assert.equal(s.w.events.length, before)
  assert.equal(s.called.some(([n]) => n === 'phac_quy_trinh'), false)
})

test('after «Phác lại từ đầu» a failed sketch stays retryable, until the draft changes', async () => {
  for (const changed of [false, true]) {
    let fail = true
    const kept = NO_END.steps.map((step) => ({ ...step, status: 'kept' }))
    const s = await setup({
      w: world({ draft: draftRow({ ...structuredClone(NO_END), steps: kept }) }),
      over: {
        phac_quy_trinh: () => {
          if (fail) throw new ToolError('file-expired')
          return done('Đã phác 7 bước.', { draftId: s.w.draft.id, steps: s.w.draft.body.steps })
        },
      },
    })
    await startRun(s.args)
    await answerRun({ ...s.args, choice: 'full' })
    assert.equal(stepEvents(s.w, 'step.error', 'phac_quy_trinh').length, 1)
    fail = false
    if (changed) s.w.draft.updated_at = 'sua-tay'
    const before = s.w.events.length
    if (changed) {
      await assert.rejects(retryStep({ ...s.args, step: 'phac_quy_trinh' }), { status: 409 })
      assert.equal(s.w.events.length, before)
    } else {
      await retryStep({ ...s.args, step: 'phac_quy_trinh' })
      assert.equal(stepEvents(s.w, 'step.done', 'phac_quy_trinh').length, 1)
      assert.equal(types(s.w).at(-1), 'run.done')
    }
  }
})

test('a sentence that cannot be written after a result does not give the step a second outcome', async () => {
  const s = await setup()
  s.w.onPost = (body) => { if (body.type === 'say' && body.data.key === 'ma-trong-danh-muc') throw new Error('down') }
  await startRun(s.args)
  assert.equal(types(s.w).at(-1), 'run.error')
  assert.equal(stepEvents(s.w, 'step.done', 'tra_ma_thu_tuc').length, 1)
  assert.equal(stepEvents(s.w, 'step.error', 'tra_ma_thu_tuc').length, 0)
  oneOutcomeEach(s.w)
})

test('say fills a template and throws on an unknown key or a missing value', () => {
  assert.equal(say('con-viec', { so_viec: 3 }), 'Còn 3 việc trước khi trình.')
  assert.throws(() => say('khong-co-khoa-nay'), /khong-co-khoa-nay/)
  assert.throws(() => say('con-viec'), /so_viec/)
})

test('the script uses only tools that read, suggest or draft', () => {
  const agent = getAgent('dung-thu-tuc')
  const access = new Map(agent.tools.map((t) => [t.name, t.access]))
  for (const step of agent.script) assert.ok(['read', 'suggest', 'draft'].includes(access.get(step.tool)), step.step)
  assert.ok(['read', 'suggest', 'draft'].includes(access.get('sua_quy_trinh')))
})

test('a sketch that met a changed draft tells the officer to start a new run; a revision still offers «Thử lại»', async () => {
  const s = await setup({ over: { phac_quy_trinh: () => { throw new ToolError('draft-changed') } } })
  await startRun(s.args)
  const [sketch] = stepEvents(s.w, 'step.error', 'phac_quy_trinh')
  assert.equal(sketch.data.code, 'draft-changed')
  assert.match(sketch.data.hint, /lượt mới/)
  assert.doesNotMatch(sketch.data.hint, /Thử lại/)
  const r = await setup({ over: { sua_quy_trinh: () => { throw new ToolError('draft-changed') } } })
  await startRun(r.args)
  await reviseRun({ ...r.args, prompt: 'Thêm bước' })
  assert.match(stepEvents(r.w, 'step.error', 'sua_quy_trinh')[0].data.hint, /Thử lại/)
})

const MODEL_STEPS = new Set(['doc_to_khai', 'trich_giay_to', 'phac_quy_trinh', 'phac_buoc_nguoi_dan', 'sua_quy_trinh', 'de_xuat_quy_tac'])
const nextTurn = () => new Promise((r) => setImmediate(r))

/** No two steps that call the model are between their start and their outcome at the same time. */
function oneModelStepAtATime(events) {
  const open = new Set()
  for (const { type, data } of events) {
    if (!MODEL_STEPS.has(data.step)) continue
    if (type === 'step.start') {
      assert.deepEqual([...open], [], `${data.step} bắt đầu khi ${[...open]} chưa xong`)
      open.add(data.step)
    } else if (type === 'step.done' || type === 'step.error') open.delete(data.step)
  }
}

test('the steps that call the model run one at a time, in the order of the script, while the other steps go on', async () => {
  let release
  const s = await setup({ over: { doc_to_khai: () => new Promise((resolve) => { release = () => resolve(done('Đã đọc 2 ô.', { readingId: 'r1', count: 2, items: [] })) }) } })
  const run = startRun(s.args)
  while (!release || !stepEvents(s.w, 'step.done', 'tra_dieu_luat').length) await nextTurn()
  for (let i = 0; i < 20; i++) await nextTurn()
  assert.deepEqual(['phac_quy_trinh', 'de_xuat_quy_tac'].map((step) => stepEvents(s.w, 'step.start', step).length), [0, 0])
  assert.equal(stepEvents(s.w, 'step.done', 'trich_can_cu').length, 1)
  release()
  await run
  oneModelStepAtATime(s.w.events)
  assert.ok(at(s.w, 'step.start', 'phac_quy_trinh') < at(s.w, 'step.start', 'de_xuat_quy_tac'))
  assert.equal(types(s.w).at(-1), 'run.done')
  oneOutcomeEach(s.w)
})

test('a cancel while a step waits for the model ends the run without starting that step', async () => {
  const held = (_input, ctx) => new Promise((_, reject) => ctx.signal.addEventListener('abort', () => reject(ctx.signal.reason)))
  const s = await setup({ over: { doc_to_khai: held } })
  const run = startRun(s.args)
  while (!stepEvents(s.w, 'step.start', 'doc_to_khai').length || !stepEvents(s.w, 'step.done', 'tra_dieu_luat').length) await nextTurn()
  s.controller.abort()
  await run
  assert.deepEqual(['phac_quy_trinh', 'de_xuat_quy_tac'].map((step) => stepEvents(s.w, 'step.start', step).length), [0, 0])
  assert.equal(ofType(s.w, 'step.error').length, 0)
  assert.equal(types(s.w).at(-1), 'run.cancel')
  assert.equal(status(s), 'huy')
})

test('a model step that fails lets the next one have the model', async () => {
  const s = await setup({ over: { doc_to_khai: () => { throw new Error('down') } } })
  await startRun(s.args)
  assert.equal(stepEvents(s.w, 'step.error', 'doc_to_khai').length, 1)
  assert.deepEqual(['phac_quy_trinh', 'de_xuat_quy_tac'].map((step) => stepEvents(s.w, 'step.done', step).length), [1, 1])
  oneModelStepAtATime(s.w.events)
  assert.equal(types(s.w).at(-1), 'run.done')
})

test('the model steps of one run never wait for those of another run', async () => {
  let release
  const a = await setup({ over: { doc_to_khai: () => new Promise((resolve) => { release = () => resolve(done('Đã đọc 0 ô.', { readingId: 'r1', count: 0, items: [] })) }) } })
  const first = startRun(a.args)
  while (!release) await nextTurn()
  const b = await setup()
  await startRun(b.args)
  assert.equal(types(b.w).at(-1), 'run.done')
  release()
  await first
  assert.equal(types(a.w).at(-1), 'run.done')
})

test('a retry runs its model steps one at a time too', async () => {
  let fail = true
  const found = () => done('Mã này có trong danh mục.', { source: 'snapshot', legislation: ['luat-ho-tich/dieu-1'], nationalFields: [] })
  const s = await setup({ over: { tra_ma_thu_tuc: () => { if (fail) throw new Error('down'); return found() } } })
  await startRun(s.args)
  fail = false
  const before = s.w.events.length
  await retryStep({ ...s.args, step: 'tra_ma_thu_tuc' })
  const again = { events: s.w.events.slice(before) }
  assert.deepEqual(['doc_to_khai', 'phac_quy_trinh', 'de_xuat_quy_tac'].map((step) => stepEvents(again, 'step.done', step).length), [1, 1, 1])
  oneModelStepAtATime(again.events)
})
