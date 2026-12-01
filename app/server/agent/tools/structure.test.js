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
import { structureErrors, MAX_STEPS, AI_LANE } from '../../luong.js'
import { draftErrors } from '../../drafts.js'
import { autoFix, tools } from './structure.js'

const cases = JSON.parse(readFileSync(new URL('../../../test-fixtures/luong-cases.json', import.meta.url), 'utf8'))
const tool = (name) => tools.find((t) => t.name === name)
const NO_END = cases[0].luong
const SOUND = cases.find((c) => c.name === 'quy trình đã đúng').luong
const lanes = [{ id: 'mot-cua', name: 'Bộ phận Một cửa', color: 0 }]
const step = (id, kind, to = [], more = {}) => ({ id, kind, title: id, lane: 'mot-cua', next: to.map((t) => ({ to: t })), status: 'ai', ...more })

for (const c of cases) {
  test(`ca dùng chung: ${c.name}`, () => {
    const input = structuredClone(c.luong)
    assert.deepEqual(structureErrors(input), c.errors)
    const r = autoFix(input)
    assert.deepEqual(input, c.luong, 'đầu vào không bị đổi')
    if (!c.fixed) {
      assert.deepEqual(r.fixes, [])
      assert.deepEqual(r.luong, c.luong)
      return
    }
    assert.deepEqual(structureErrors(r.luong), [])
    assert.deepEqual(Object.fromEntries(r.luong.steps.map((s) => [s.id, s.kind])), c.fixed.kinds)
    if (c.fixed.added) assert.equal(r.luong.steps.at(-1).id, c.fixed.added)
  })
}

test('autoFix reports each change with the whole step before and after', () => {
  const { luong, fixes } = autoFix(NO_END)
  assert.deepEqual(fixes, [{ rule: 'thieu-ket-thuc-mot', stepId: 'b7', before: NO_END.steps[6], after: luong.steps[6] }])
})

test('autoFix applies the rules in the order of the skill', () => {
  const { fixes } = autoFix({ lanes, steps: [step('b1', 'task', ['b2', 'b9']), step('b2', 'task', ['b3']), step('b3', 'task')] })
  assert.deepEqual(fixes.map((f) => [f.rule, f.stepId]), [['mui-ten-hong', 'b1'], ['thieu-bat-dau', 'b1'], ['thieu-ket-thuc-mot', 'b3']])
})

test('the added end step takes the next number, the last lane and links every dead end', () => {
  const { luong, fixes } = autoFix({ lanes, steps: [step('b1', 'start', ['b2', 'b7']), step('b2', 'task'), step('b7', 'task')] })
  const added = { id: 'b8', kind: 'end', title: 'Kết thúc', lane: 'mot-cua', time: { text: null, hours: null, days: null }, next: [], src: { source: null, from: null, to: null, quote: '' }, status: 'ai' }
  assert.deepEqual(fixes, [{ rule: 'thieu-ket-thuc-nhieu', stepId: 'b8', before: null, after: added }])
  assert.deepEqual(luong.steps.slice(1).map((s) => s.next), [[{ to: 'b8' }], [{ to: 'b8' }], []])
})

test('the added end step never goes into the AI lane', () => {
  const ai = step('b3', 'ai', [], { lane: AI_LANE.id, does: 'soan' })
  const { luong } = autoFix({ lanes: [...lanes, AI_LANE], steps: [step('b1', 'start', ['b2', 'b3']), step('b2', 'task'), ai] })
  assert.equal(luong.steps.at(-1).lane, 'mot-cua')
})

test('a changed step has to be reviewed again; one without a source stays without a source', () => {
  const kept = autoFix({ lanes, steps: [step('b1', 'task', ['b2'], { status: 'kept' }), step('b2', 'task', [], { status: 'unsourced' })] })
  assert.deepEqual(kept.luong.steps.map((s) => s.status), ['ai', 'unsourced'])
  const joined = autoFix({ lanes, steps: [step('b1', 'start', ['b2', 'b3'], { status: 'kept' }), step('b2', 'task', [], { status: 'edited' }), step('b3', 'task', [], { status: 'kept' })] })
  assert.deepEqual(joined.luong.steps.map((s) => s.status), ['kept', 'ai', 'ai', 'ai'])
})

test('a gate with no AI work before it may become the end', () => {
  const { fixes } = autoFix({ lanes, steps: [step('b1', 'start', ['b2']), step('b2', 'gate')] })
  assert.deepEqual(fixes.map((f) => [f.rule, f.stepId]), [['thieu-ket-thuc-mot', 'b2']])
})

test('a step the officer had edited is marked, so that keeping it restores that', () => {
  const one = autoFix({ lanes, steps: [step('b1', 'task', ['b2'], { status: 'edited' }), step('b2', 'task', [], { status: 'kept' })] })
  assert.deepEqual(one.luong.steps.map((s) => [s.status, s.wasEdited]), [['ai', true], ['ai', undefined]])
  const many = autoFix({ lanes, steps: [step('b1', 'start', ['b2', 'b3']), step('b2', 'task', [], { status: 'edited' }), step('b3', 'task')] })
  assert.deepEqual(many.luong.steps.map((s) => s.wasEdited), [undefined, true, undefined, undefined])
  // Two rules on one step: the second must not lose what the first noted.
  const twice = autoFix({ lanes, steps: [step('b1', 'task', ['b9'], { status: 'edited' })] })
  assert.deepEqual([twice.fixes.length, twice.luong.steps[0].wasEdited], [2, true])
})

test('an officer\'s typed time survives the auto-fix, the save and «Giữ» and passes the submit check', async () => {
  const lines = [{ n: 1, text: '1 | Trả kết quả | Bộ phận Một cửa | 01 giờ' }]
  const sha256 = 'a'.repeat(64)
  const typed = { text: '2 ngày', hours: null, days: 2 }
  const body = {
    lanes, sources: [{ id: 's1', sha256 }],
    steps: [step('b1', 'start', ['b2']), step('b2', 'task', [], { status: 'edited', time: typed, src: { source: 's1', from: 1, to: 1, quote: lines[0].text } })],
  }
  const { ctx, calls } = fakeCtx({ draft: row(body) })
  await tool('tu_sua_cau_truc').run({}, ctx)
  const saved = writes(calls)[0].body.body
  assert.deepEqual([saved.steps[1].status, saved.steps[1].wasEdited, saved.steps[1].time], ['ai', true, typed])
  const gw = async () => [{ sha256, lines }]
  const submitCheck = (second) => draftErrors({ gw, token: 'svc', row: row({ ...saved, steps: [{ ...saved.steps[0], status: 'kept' }, second] }) })
  // What «Giữ» makes of a marked step (web/lib/luongView.js, tested there: web and server do not import each other).
  const { wasEdited, ...rest } = saved.steps[1]
  assert.equal(wasEdited, true)
  assert.deepEqual(await submitCheck({ ...rest, status: 'edited' }), [])
  assert.deepEqual(await submitCheck({ ...rest, status: 'kept' }), ['Bước «b2»: thời gian không khớp dòng gốc trong tài liệu'])
})

test('autoFix leaves what its rules cannot repair', () => {
  const unchanged = (steps, extra = []) => assert.deepEqual(autoFix({ lanes: [...lanes, ...extra], steps }).fixes, [])
  // Two starts: the rule only speaks of a missing one.
  unchanged([step('b1', 'start', ['b3']), step('b2', 'start', ['b3']), step('b3', 'end')])
  // A loop: no dead end to turn into an end, and no step without an incoming arrow to start from.
  unchanged([step('b1', 'task', ['b2']), step('b2', 'task', ['b1'])])
  // Turning the only dead end into an end would take away the start, or break the AI lane.
  unchanged([step('b1', 'start')])
  unchanged([step('b1', 'start', ['b2']), step('b2', 'ai', [], { lane: AI_LANE.id, does: 'soan' })], [AI_LANE])
  const full = Array.from({ length: MAX_STEPS }, (_, i) => step(`b${i + 1}`, i ? 'task' : 'start', i ? [] : Array.from({ length: MAX_STEPS - 1 }, (__, j) => `b${j + 2}`)))
  unchanged(full)
})

test('autoFix does not throw on a broken body and keeps the other keys', () => {
  const { luong } = autoFix({ lanes, sources: [{ id: 's1' }], steps: [null, step('b1', 'task', [], { next: 'hỏng' })] })
  assert.deepEqual(luong.sources, [{ id: 's1' }])
  assert.equal(luong.steps[0], null)
})

const row = (body, more = {}) => ({ id: '11111111-1111-4111-8111-111111111111', kind: 'quy-trinh', ref: '2.000815', body, status: 'nhap', effective_from: '2027-01-01', drafted_by: 'cv1', ...more })

function fakeCtx({ draft = null, waiting = [] } = {}) {
  const calls = []
  const gw = async (token, path, opts = {}) => {
    calls.push({ token, path, ...opts })
    if (opts.method === 'PATCH') return [{ ...draft, ...opts.body }]
    if (opts.method) throw new Error(`unexpected ${opts.method}`)
    if (path.includes('status=eq.cho-duyet')) return waiting
    return draft ? [structuredClone(draft)] : []
  }
  return { calls, ctx: { gw, bffToken: async () => 'svc', user: { username: 'cv2' }, code: '2.000815' } }
}
const writes = (calls) => calls.filter((c) => c.method)

test('kiem_cau_truc reports the errors of the open draft', async () => {
  const { ctx, calls } = fakeCtx({ draft: row(NO_END) })
  const r = await tool('kiem_cau_truc').run({}, ctx)
  assert.deepEqual(r.data, { errors: ['Cần ít nhất một bước kết thúc.'] })
  assert.equal(r.summary, 'Quy trình còn 1 lỗi cấu trúc.')
  assert.deepEqual(r.sources, [])
  assert.ok(calls[0].path.includes('kind=eq.quy-trinh&ref=eq.2.000815&status=neq.da-duyet'))
  assert.equal(writes(calls).length, 0)
})

test('without an open draft neither tool calls the workflow clean', async () => {
  for (const name of ['kiem_cau_truc', 'tu_sua_cau_truc']) {
    await assert.rejects(tool(name).run({}, fakeCtx().ctx), (e) => e.code === 'no-workflow')
  }
})

test('tu_sua_cau_truc saves the fixed draft, keeps its day and returns the whole steps', async () => {
  const { ctx, calls } = fakeCtx({ draft: row(NO_END) })
  const r = await tool('tu_sua_cau_truc').run({}, ctx)
  const [patch, ...more] = writes(calls)
  assert.equal(more.length, 0)
  assert.equal(patch.method, 'PATCH')
  assert.equal(patch.token, 'svc')
  assert.equal(patch.body.effective_from, '2027-01-01')
  assert.equal(patch.body.drafted_by, 'cv2')
  assert.equal(patch.body.body.steps[6].kind, 'end')
  assert.deepEqual(r.data.steps, patch.body.body.steps)
  assert.equal(r.data.fixes.length, 1)
  assert.deepEqual(r.fix, r.data.fixes[0])
  assert.equal(r.summary, 'Đã sửa 1 lỗi cấu trúc.')
})

test('tu_sua_cau_truc writes nothing when there is nothing to fix', async () => {
  const { ctx, calls } = fakeCtx({ draft: row(SOUND) })
  const r = await tool('tu_sua_cau_truc').run({}, ctx)
  assert.equal(writes(calls).length, 0)
  assert.deepEqual(r.data, { fixes: [], steps: SOUND.steps })
  assert.equal('fix' in r, false)
})

test('tu_sua_cau_truc refuses while any part of the procedure waits for approval', async () => {
  const { ctx, calls } = fakeCtx({ draft: row(NO_END), waiting: [{ id: 'x' }] })
  await assert.rejects(tool('tu_sua_cau_truc').run({}, ctx), (e) => e.code === 'in-review' && e.message === 'Thủ tục có phần đang chờ duyệt')
  assert.equal(writes(calls).length, 0)
  assert.ok(calls[0].path.includes('ref=eq.2.000815&status=eq.cho-duyet&kind=in.(thu-tuc,quy-tac,quy-trinh)'))
})

test('tu_sua_cau_truc writes nothing once the run is cancelled', async () => {
  const { ctx, calls } = fakeCtx({ draft: row(NO_END) })
  await assert.rejects(tool('tu_sua_cau_truc').run({}, { ...ctx, signal: AbortSignal.abort() }), { name: 'AbortError' })
  assert.equal(writes(calls).length, 0)
})
