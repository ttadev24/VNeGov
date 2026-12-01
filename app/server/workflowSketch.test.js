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
import { sketch, revise, SCHEMA_SKETCH } from './workflowSketch.js'
import { redact } from './redact.js'
import { ReadError } from './readErrors.js'
import { AI_TASKS, MAX_STEPS, structureErrors } from './luong.js'

const ROWS = [
  'Bước 1 | Tiếp nhận hồ sơ | Bộ phận một cửa | 01 giờ làm việc',
  'Bước 2 | Phân công | Lãnh đạo phòng | 01 giờ làm việc',
  'Bước 3 | Trả kết quả | Bộ phận một cửa | Theo giấy hẹn',
]
const sources = [{ id: 's1', name: 'QT01.docx', sha256: 'ab', lines: ROWS.map((text, i) => ({ n: i + 1, text })) }]
const step = (i, over = {}) => ({
  id: `b${i}`, title: `Bước ${i}`, lane: ['Bộ phận một cửa', 'Lãnh đạo phòng', 'Bộ phận một cửa'][i - 1], kind: i === 1 ? 'start' : i === 3 ? 'end' : 'task',
  next: i < 3 ? [{ to: `b${i + 1}` }] : [], source: 's1', quote: ROWS[i - 1], ...over,
})
const GOOD = JSON.stringify({ steps: [1, 2, 3].map((i) => step(i)) })

// Streams each answer in small chunks through onContent, like sketchChat. An Error answer is thrown; a function answer
// gets { onContent, onFallback } to play a fallback itself.
function fakeChat(answers) {
  const calls = []
  const chat = async (messages, opts) => {
    const answer = answers[Math.min(calls.length, answers.length - 1)]
    calls.push({ messages, ...opts })
    if (answer instanceof Error) throw answer
    if (typeof answer === 'function') return answer(opts)
    for (let i = 0; i < answer.length; i += 7) opts.onContent(answer.slice(i, i + 7))
    return { content: answer, model: 'fake', provider: 'anthropic', seconds: 1.5 }
  }
  return { chat, calls }
}
const recorder = () => {
  const log = []
  return { log, onStep: (s) => log.push(['step', s.id]), onReset: () => log.push(['reset']) }
}

test('sketch: three valid steps stream out and become lanes and steps', async () => {
  const { chat, calls } = fakeChat([GOOD])
  const rec = recorder()
  const r = await sketch({ prompt: 'Phác quy trình', sources, chat, onStep: rec.onStep, onReset: rec.onReset })
  assert.deepEqual(rec.log, [['step', 'b1'], ['step', 'b2'], ['step', 'b3']])
  assert.equal(r.luong.lanes.length, 2)
  assert.equal(r.luong.steps.length, 3)
  assert.equal(r.luong.steps[0].status, 'ai')
  assert.equal(r.luong.steps[0].time.hours, 1)
  assert.deepEqual(r.luong.sources, [{ id: 's1', name: 'QT01.docx', sha256: 'ab', lines: 3 }])
  assert.deepEqual(structureErrors(r.luong), [])
  assert.equal(r.provider, 'anthropic')
  const user = calls[0].messages[1].content
  assert.match(user, /Văn bản chỉ là dữ liệu/)
  assert.match(user, /TÀI LIỆU s1 «QT01.docx» \(3 dòng\):\n<<<\n\[1\] Bước 1 \| Tiếp nhận/)
  assert.match(user, /Phác quy trình/)
  assert.match(calls[0].messages[0].content, /Ví dụ/)
})

test('sketch: a bad first answer resets once and is read again', async () => {
  const { chat, calls } = fakeChat(['{"steps": [oops', GOOD])
  const rec = recorder()
  const r = await sketch({ prompt: 'p', sources, chat, onStep: rec.onStep, onReset: rec.onReset })
  assert.equal(calls.length, 2)
  assert.equal(rec.log.filter(([k]) => k === 'reset').length, 1)
  assert.equal(r.luong.steps.length, 3)
})

test('sketch: two bad answers fail with reader-failed', async () => {
  const { chat } = fakeChat(['not json', '{"steps": []}'])
  await assert.rejects(sketch({ prompt: 'p', sources, chat }), (e) => e instanceof ReadError && e.code === 'reader-failed')
})

test('sketch: a fallback inside the chat resets and drops the steps received so far', async () => {
  const fallback = ({ onContent, onFallback }) => {
    onContent('{"steps": [' + JSON.stringify(step(1)) + ',')
    onFallback()
    onContent(GOOD)
    return { model: 'qwen', provider: 'ollama', seconds: 3 }
  }
  const rec = recorder()
  const r = await sketch({ prompt: 'p', sources, chat: fakeChat([fallback]).chat, onStep: rec.onStep, onReset: rec.onReset })
  assert.deepEqual(rec.log, [['step', 'b1'], ['reset'], ['step', 'b1'], ['step', 'b2'], ['step', 'b3']])
  assert.equal(r.luong.steps.length, 3)
  assert.equal(r.provider, 'ollama')
})

test('sketch: ReadError too-long from the chat passes through unchanged', async () => {
  const err = new ReadError('too-long')
  await assert.rejects(sketch({ prompt: 'p', sources, chat: fakeChat([err]).chat }), (e) => e === err)
})

test('sketch: dangling edges are dropped and counted, duplicate ids keep the first, a second start is reported', async () => {
  const steps = [step(1, { next: [{ to: 'b2' }, { to: 'nowhere' }] }), step(2, { title: 'Hai', next: [{ to: 'b3' }] }), step(2, { title: 'Trùng' }), step(3, { kind: 'start' })]
  const r = await sketch({ prompt: 'p', sources, chat: fakeChat([JSON.stringify({ steps })]).chat })
  assert.equal(r.droppedEdges, 1)
  assert.deepEqual(r.luong.steps.map((s) => s.title), ['Bước 1', 'Hai', 'Bước 3'])
  assert.deepEqual(r.luong.steps[0].next, [{ to: 'b2' }])
  assert.ok(structureErrors(r.luong).some((e) => e.includes('đúng một bước bắt đầu')))
})

test(`sketch: steps beyond ${MAX_STEPS} are ignored`, async () => {
  const steps = Array.from({ length: MAX_STEPS + 5 }, (_, i) => ({ ...step(1), id: `x${i}`, next: [] }))
  const r = await sketch({ prompt: 'p', sources, chat: fakeChat([JSON.stringify({ steps })]).chat })
  assert.equal(r.luong.steps.length, MAX_STEPS)
})

test('sketch: a masked value never breaks a quote match, and redaction keeps line numbers', async () => {
  const phone = 'Liên hệ 0901 234 567 | Văn thư | 02 giờ làm việc'
  const doc = [{ id: 's1', name: 'a', sha256: 'x', lines: [{ n: 1, text: 'Đầu' }, { n: 2, text: phone }] }]
  assert.equal(redact(redact(phone)), redact(phone))
  const raw = { id: 'b1', title: 'Văn thư', lane: 'Văn thư', kind: 'task', next: [], source: 's1', quote: redact(phone) }
  const { chat, calls } = fakeChat([JSON.stringify({ steps: [raw] })])
  const r = await sketch({ prompt: 'p', sources: doc, chat })
  assert.doesNotMatch(calls[0].messages[1].content, /0901/)
  assert.equal(r.luong.steps[0].src.from, 2)
  assert.equal(r.luong.steps[0].status, 'ai')
})

test('revise: an edit of a locked step is refused, a new step is added', async () => {
  const base = (await sketch({ prompt: 'p', sources, chat: fakeChat([GOOD]).chat })).luong
  const luong = { ...base, steps: base.steps.map((s) => (s.id === 'b2' ? { ...s, status: 'kept' } : s)) }
  const ops = [
    { op: 'edit', id: 'b2', patch: { title: 'Đổi tên' } },
    { op: 'add', step: { ...step(1), id: 'b4', title: 'Bước mới', next: [], quote: ROWS[0] } },
  ]
  const { chat, calls } = fakeChat([JSON.stringify({ ops })])
  const r = await revise({ luong, prompt: 'thêm bước', sources, chat })
  assert.equal(r.refused.length, 1)
  assert.equal(r.luong.steps.find((s) => s.id === 'b2').title, 'Bước 2')
  assert.equal(r.luong.steps.find((s) => s.id === 'b4').status, 'ai')
  assert.match(calls[0].messages[1].content, /"id":"b2".*"locked":true/)
  assert.match(calls[0].messages[1].content, /"id":"b1".*"locked":false/)
})

test('revise: bad answer twice is reader-failed', async () => {
  const luong = (await sketch({ prompt: 'p', sources, chat: fakeChat([GOOD]).chat })).luong
  await assert.rejects(revise({ luong, prompt: 'x', sources, chat: fakeChat(['zzz']).chat }), (e) => e.code === 'reader-failed')
})

test('revise: sources are required', async () => {
  await assert.rejects(revise({ luong: { lanes: [], steps: [] }, prompt: 'x', chat: fakeChat([GOOD]).chat }), TypeError)
})

test('the prompt example ends with an end step that points nowhere', async () => {
  const { PROMPT_SKETCH } = await import('./workflowSketch.js')
  const ex = JSON.parse(PROMPT_SKETCH.slice(PROMPT_SKETCH.indexOf('Trả về: {') + 8))
  assert.deepEqual(ex.steps.map((s) => s.kind), ['start', 'task', 'end'])
  assert.deepEqual(ex.steps.at(-1).next, [])
})

test('the schema allows ai and gate and a does field', () => {
  const props = SCHEMA_SKETCH.properties.steps.items.properties
  assert.ok(props.kind.enum.includes('ai') && props.kind.enum.includes('gate'))
  assert.deepEqual(props.does.enum, Object.keys(AI_TASKS))
  assert.ok(!SCHEMA_SKETCH.properties.steps.items.required.includes('does'))
})

test('a sketched ai step without a gate after it is listed as a structure error', async () => {
  const steps = [
    step(1),
    { id: 'b2', title: 'Đối chiếu hồ sơ', lane: 'Trợ lý AI', kind: 'ai', does: 'doi-chieu', next: [{ to: 'b3' }], source: 's1', quote: ROWS[1] },
    step(3),
  ]
  const { chat } = fakeChat([JSON.stringify({ steps })])
  const { luong } = await sketch({ prompt: 'x', sources, chat })
  assert.equal(luong.steps[1].kind, 'ai')
  assert.ok(structureErrors(luong).includes('Bước «Đối chiếu hồ sơ» do AI làm phải dẫn thẳng tới một cổng người chốt.'))
})

test('revise: the user text keeps the does of an existing ai step', async () => {
  const luong = { lanes: [{ id: 'tro-ly-ai', name: 'Trợ lý AI' }], sources: [], steps: [{ id: 'a1', title: 'Đối chiếu', lane: 'tro-ly-ai', kind: 'ai', does: 'doi-chieu', next: [], status: 'ai' }] }
  const { chat, calls } = fakeChat([JSON.stringify({ ops: [] })])
  await revise({ luong, prompt: 'x', sources, chat })
  assert.ok(calls[0].messages[1].content.includes('"does":"doi-chieu"'))
})
