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
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import {
  MAX_LANES, MAX_STEPS, applyOps, checkStep, dropStep, mergeLanes, stepTime, structureErrors,
} from './luong.js'

const ROW3 = 'Bước 3 | Thẩm định, xử lý hồ sơ | Công chức được phân công xử lý hồ sơ | 03 giờ làm việc'
const lines = [{ n: 1, text: 'Bước | Nội dung' }, { n: 2, text: 'Bước 2 | Phân công | Lãnh đạo phòng | 01 giờ làm việc' }, { n: 3, text: ROW3 }]
const sources = [{ id: 's1', lines }]
const raw = (over = {}) => ({
  id: 'b3', title: 'Thẩm định, xử lý hồ sơ', lane: 'Công chức được phân công xử lý hồ sơ', kind: 'task',
  next: [{ to: 'b4' }], source: 's1', quote: ROW3, ...over,
})

test('checkStep: quote on a table row gives role, time and span', () => {
  const s = checkStep(raw(), { sources })
  assert.equal(s.status, 'ai')
  assert.equal(s.time.hours, 3)
  assert.equal(s.src.from, 3)
  assert.equal(s.src.from, s.src.to)
  assert.deepEqual(s.next, [{ to: 'b4' }])
})

test('checkStep: role outside the quote or quote outside the document is unsourced', () => {
  const noRole = checkStep(raw({ lane: 'Văn thư' }), { sources })
  assert.equal(noRole.status, 'unsourced')
  assert.equal(noRole.time.hours, null)
  const noQuote = checkStep(raw({ quote: 'Một câu không có trong tài liệu nào cả' }), { sources })
  assert.equal(noQuote.status, 'unsourced')
  assert.equal(noQuote.time.hours, null)
  assert.equal(noQuote.src.from, null)
})

test('checkStep: broken AI data never throws', () => {
  assert.equal(checkStep({ id: 'x', title: '  ' }, { sources }), null)
  assert.equal(checkStep(null, { sources }), null)
  const s = checkStep({ id: 'x', title: 'Chỉ có tên', kind: '??', next: 'lung tung' }, { sources })
  assert.equal(s.status, 'unsourced')
  assert.equal(s.kind, 'task')
  assert.deepEqual(s.next, [])
})

test('stepTime: only a lone readable cell gives numbers', () => {
  assert.deepEqual(stepTime(ROW3), { text: '03 giờ làm việc', hours: 3, days: null })
  assert.deepEqual(stepTime('Bước 1 | x | 01 giờ làm việc | 2 ngày'), { text: '01 giờ làm việc', hours: null, days: null })
  assert.deepEqual(stepTime('Bước 7 | Trả kết quả | Theo giấy hẹn'), { text: 'Theo giấy hẹn', hours: null, days: null })
  assert.deepEqual(stepTime('Bước 7 | Trả kết quả'), { text: null, hours: null, days: null })
})

test('mergeLanes: case and spacing merge, a different name does not', () => {
  const m = mergeLanes([{ id: 'a', lane: 'Công chức ' }, { id: 'b', lane: 'công chức' }, { id: 'c', lane: 'Một cửa' }, { id: 'd', lane: 'Bộ phận một cửa' }])
  assert.equal(m.lanes.length, 3)
  assert.deepEqual(m.steps.map((s) => s.lane), [m.lanes[0].id, m.lanes[0].id, m.lanes[1].id, m.lanes[2].id])
  assert.equal(m.lanes[0].name, 'Công chức')
  assert.match(m.lanes[2].id, /^[a-z0-9-]+$/)
  assert.deepEqual(m.lanes.map((l) => l.color), [0, 1, 2])
  assert.equal(new Set(m.lanes.map((l) => l.id)).size, 3)
})

// QT01 of Decision 3424, process B.1: seven steps read from the committed data.
async function qt01() {
  const d = JSON.parse(await readFile(new URL('../data/qtnb/hcm-3424.json', import.meta.url), 'utf8'))
  const p = d.processes.find((x) => x.code === '2.000908')
  const rows = p.branches[0].steps.map((s) => [s.no, s.content, s.role, s.time.trim()].join(' | '))
  const doc = rows.map((text, i) => ({ n: i + 1, text }))
  const steps = p.branches[0].steps.map((s, i, all) => checkStep({
    id: `b${i + 1}`, title: s.content, lane: s.role, kind: i === 0 ? 'start' : i === all.length - 1 ? 'end' : 'task',
    next: i < all.length - 1 ? [{ to: `b${i + 2}` }] : [], source: 's1', quote: rows[i],
  }, { sources: [{ id: 's1', lines: doc }] }))
  return mergeLanes(steps)
}

test('QT01 of Decision 3424 passes every check', async () => {
  const { lanes, steps } = await qt01()
  assert.equal(steps.length, 7)
  assert.ok(steps.every((s) => s.status === 'ai'))
  assert.equal(lanes.length, 5)
  assert.deepEqual(steps.map((s) => s.time.hours), [1, 1, 3, 1, 1, 1, null])
  assert.equal(steps[6].time.text, 'Theo giấy hẹn')
  assert.deepEqual(structureErrors({ lanes, steps }), [])
})

const st = (id, next = [], over = {}) => ({ id, kind: 'task', title: `Bước ${id}`, lane: 'l', next: next.map((to) => ({ to })), status: 'kept', ...over })
const base = (...extra) => ({ lanes: [{ id: 'l', name: 'L', color: 0 }], steps: [st('a', ['b'], { kind: 'start' }), st('b', ['c']), st('c', [], { kind: 'end' }), ...extra] })

test('structureErrors: one error per broken rule', () => {
  assert.deepEqual(structureErrors(base()), [])
  assert.equal(structureErrors(base(st('s2', ['b'], { kind: 'start' }))).length, 1)
  const dangling = base(); dangling.steps[1].next.push({ to: 'x9' })
  const e1 = structureErrors(dangling)
  assert.equal(e1.length, 1)
  assert.match(e1[0], /x9/)
  const oneBranch = base(); oneBranch.steps[1].kind = 'decision'; oneBranch.steps[1].next = [{ to: 'c', label: 'Đạt' }]
  assert.equal(structureErrors(oneBranch).length, 1)
  const noLabel = base(); noLabel.steps[1].kind = 'decision'; noLabel.steps[1].next = [{ to: 'c', label: 'Đạt' }, { to: 'c' }]
  assert.equal(structureErrors(noLabel).length, 1)
  assert.equal(structureErrors(base(st('d', ['c']), st('e', [], { kind: 'task' }))).filter(Boolean).length, 2) // d unreachable, e unreachable and dead end
  const deadEnd = base(st('d', [])); deadEnd.steps[1].next.push({ to: 'd' })
  assert.equal(structureErrors(deadEnd).length, 1)
  const many = { lanes: base().lanes, steps: Array.from({ length: MAX_STEPS + 1 }, (_, i) => st(`n${i}`, i < MAX_STEPS ? [`n${i + 1}`] : [], { kind: i === 0 ? 'start' : i === MAX_STEPS ? 'end' : 'task' })) }
  assert.equal(structureErrors(many).length, 1)
  assert.equal(MAX_LANES, 8)
})

test('structureErrors: duplicate ids and unknown lanes are reported, not thrown', () => {
  const dup = base(st('b')); assert.ok(structureErrors(dup).some((e) => /trùng/.test(e)))
  const lane = base(); lane.steps[1].lane = 'zz'; assert.equal(structureErrors(lane).length, 1)
})

test('dropStep joins the steps before to the steps after', () => {
  const out = dropStep(base(), 'b')
  assert.deepEqual(out.steps.find((s) => s.id === 'a').next, [{ to: 'c' }])
  assert.equal(out.steps.length, 2)
  assert.equal(base().steps.length, 3)
})

test('applyOps: locked steps refuse, new steps can be linked from them', () => {
  const l = base()
  const r = applyOps(l, [
    { op: 'edit', id: 'b', patch: { title: 'Đổi' } },
    { op: 'add', step: st('n', ['c'], { status: 'ai' }) },
    { op: 'link', from: 'b', to: 'n', label: 'Thêm' },
    { op: 'link', from: 'b', to: 'a' },
    { op: 'drop', id: 'c' },
  ])
  assert.equal(r.refused.length, 3)
  assert.equal(r.luong.steps.find((s) => s.id === 'b').title, 'Bước b')
  assert.deepEqual(r.luong.steps.find((s) => s.id === 'b').next, [{ to: 'c' }, { to: 'n', label: 'Thêm' }])
  assert.equal(r.luong.steps.find((s) => s.id === 'n').status, 'ai')
})

test('applyOps: unlocked steps change, new lane names get a lane, empty lanes go', () => {
  const l = base(); l.steps[1].status = 'ai'
  const r = applyOps(l, [{ op: 'edit', id: 'b', patch: { title: 'Mới', lane: 'Làn mới' } }, { op: 'drop', id: 'ghost' }])
  assert.equal(r.refused.length, 1)
  assert.equal(r.luong.steps[1].title, 'Mới')
  assert.equal(r.luong.lanes.length, 2)
  assert.equal(r.luong.steps[1].lane, r.luong.lanes[1].id)
  const d = applyOps(r.luong, [{ op: 'drop', id: 'b' }])
  assert.equal(d.luong.lanes.length, 1)
})
