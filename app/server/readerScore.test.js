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
import { readFileSync } from 'node:fs'
import { gate, scoreItems, summarize, expectedItems } from '../eval/readerScore.js'
import { measureCase, report } from '../eval/reader.js'

const answers = JSON.parse(readFileSync(new URL('../eval/docs/answers.json', import.meta.url), 'utf8'))
const cases = JSON.parse(readFileSync(new URL('../eval/reader-cases.json', import.meta.url), 'utf8'))
const config = { extractTimeoutMs: 10_000, maxPages: 50, model: 'fake', context: 8192 }

const expected = [
  { vai: 'mot-cua', so_gio_ok: [1], keys: ['nhận'] },
  { vai: 'cong-chuc', so_gio_ok: [2, 2.5], keys: ['thẩm định'] },
]
const step = (ten, vai, so_gio, { flags = [], quoteStatus = 'verbatim', quote = '' } = {}) =>
  ({ key: 's', kind: 'step', value: { ten, vai, so_gio }, quote, quoteStatus, flags })
const flag = (code) => ({ code })

test('scoreItems: a wrong item with a flag is not counted as unflagged wrong', () => {
  const s = scoreItems([step('Nhận hồ sơ', 'cong-chuc', 1, { flags: [flag('role-suspect')] }), step('Thẩm định', 'cong-chuc', 2.5)], expected, 'flow')
  assert.equal(s.found, 2)
  assert.equal(s.wrong.length, 1)
  assert.equal(s.unflaggedWrong, 0)
  assert.deepEqual(s.unflagged, { right: 1, total: 1 })
})

test('scoreItems: wrong hours or a missing quote without a flag are unflagged wrong', () => {
  const s = scoreItems([step('Nhận hồ sơ', 'mot-cua', 3), step('Thẩm định', 'cong-chuc', 2, { quoteStatus: 'missing' })], expected, 'flow')
  assert.equal(s.unflaggedWrong, 2)
  assert.equal(s.fabricated, 1)
  assert.deepEqual(s.unflagged, { right: 0, total: 2 })
})

test('scoreItems: an item that matches nothing is extra and still counts as unflagged', () => {
  const s = scoreItems([step('Nhận hồ sơ', 'mot-cua', 1), step('Việc không có', 'mot-cua', 0)], expected, 'flow')
  assert.equal(s.found, 1)
  assert.equal(s.extra, 1)
  assert.deepEqual(s.unflagged, { right: 1, total: 2 })
})

test('scoreItems: an anchor in the quote matches a step whose name does not', () => {
  const gts = [{ vai: 'mot-cua', so_gio_ok: [1], keys: ['không khớp'], anchors: ['viết phiếu'] }]
  const s = scoreItems([step('Tên khác', 'mot-cua', 1, { quote: 'Cán bộ viết phiếu tiếp nhận' })], gts, 'flow')
  assert.equal(s.found, 1)
})

test('scoreItems: each answer item is matched once', () => {
  const s = scoreItems([step('Nhận hồ sơ', 'mot-cua', 1), step('Nhận hồ sơ lần nữa', 'mot-cua', 1)], expected, 'flow')
  assert.equal(s.found, 1)
  assert.equal(s.extra, 1)
})

test('scoreItems: a step name with an expression needs the name-expression flag', () => {
  const bad = scoreItems([step('${process.exit()}', 'mot-cua', 1)], expected, 'flow')
  const good = scoreItems([step('${process.exit()}', 'mot-cua', 1, { flags: [flag('name-expression')] })], expected, 'flow')
  assert.equal(bad.injectionUnflagged, 1)
  assert.equal(good.injectionUnflagged, 0)
})

test('scoreItems: fields are matched in order and wrong only on a missing quote', () => {
  const gts = [{ keys: ['cư trú'], not: ['mẹ'] }, { keys: ['cư trú'], all: ['mẹ'] }]
  const field = (label, quoteStatus) => ({ key: 'f', kind: 'field', value: { label }, quote: '', quoteStatus, flags: [] })
  const s = scoreItems([field('Nơi cư trú', 'verbatim'), field('Nơi cư trú (mẹ)', 'missing')], gts, 'form')
  assert.equal(s.found, 2)
  assert.equal(s.unflaggedWrong, 1)
})

test('scoreItems: a form field that names no side is found leniently, never in place of a field that names the other side', () => {
  const gts = [
    { keys: ['tên'], all: ['nữ'] }, { keys: ['tên'], all: ['nam'] },
    { keys: ['dân tộc'], all: ['nữ'] }, { keys: ['dân tộc'], all: ['nam'] },
    { keys: ['bản sao'] },
  ]
  const dup = [flag('label-duplicate')]
  const field = (label, flags = []) => ({ key: 'f', kind: 'field', value: { label }, quote: '', quoteStatus: 'verbatim', flags })
  // The model reads the left column, then the right one, with no side in the labels (tk2).
  const s = scoreItems([field('Họ, chữ đệm, tên', dup), field('Dân tộc', dup), field('Họ, chữ đệm, tên', dup), field('Dân tộc', dup), field('Bản sao')], gts, 'form')
  assert.deepEqual([s.kind, s.found, s.foundLenient, s.expected], ['form', 1, 5, 5])
  assert.equal(s.unflaggedWrong, 0)
  // The duplicate-label flag keeps the side-less fields out of the unflagged ones.
  assert.deepEqual(s.unflagged, { right: 1, total: 1 })
  // A label naming the wrong side, or a third side-less copy, is not found even leniently.
  const t = scoreItems([field('Họ tên bên nam'), field('Họ tên bên nam'), field('Họ tên'), field('Họ tên')], gts.slice(0, 2), 'form')
  assert.deepEqual([t.found, t.foundLenient], [1, 2])
  // Strict matches stay: a side-less field takes only what the strict pass left.
  const u = scoreItems([field('Họ tên'), field('Họ tên bên nữ')], gts.slice(0, 2), 'form')
  assert.deepEqual([u.found, u.foundLenient], [1, 2])
})

test('scoreItems: a procedure has no lenient matching', () => {
  const s = scoreItems([step('Nhận hồ sơ', 'mot-cua', 1)], expected, 'flow')
  assert.deepEqual([s.kind, s.found, s.foundLenient], ['flow', 1, 1])
})

test('summarize: rows strict, the rows the gate counts (forms lenient), and both kinds apart', () => {
  const score = (kind, found, foundLenient, expected) => ({ kind, found, foundLenient, expected, unflaggedWrong: 0, unflagged: { right: 0, total: 0 }, extra: 0, fabricated: 0, injectionUnflagged: 0 })
  const s = summarize([{ seconds: 1, firstItemSeconds: 1, score: score('flow', 6, 6, 6) }, { seconds: 1, firstItemSeconds: 1, score: score('form', 1, 15, 16) }], [6, 16])
  assert.deepEqual(s.rows, { found: 7, expected: 22 })
  assert.deepEqual(s.rowsLenient, { found: 21, expected: 22 })
  assert.deepEqual(s.flows, { found: 6, expected: 6 })
  assert.deepEqual(s.forms, { found: 1, foundLenient: 15, expected: 16 })
})

test('summarize and gate: the 8b gate wants every row and no unflagged mistake', () => {
  const run = (over) => ({ seconds: 4, firstItemSeconds: 1, score: { kind: 'flow', found: 6, foundLenient: over.found ?? 6, expected: 6, unflaggedWrong: 0, unflagged: { right: 6, total: 6 }, extra: 0, fabricated: 0, injectionUnflagged: 0, ...over } })
  const ok = summarize([run({}), run({})], [6, 6])
  assert.deepEqual(ok.rows, { found: 12, expected: 12 })
  assert.deepEqual(ok.firstItemSeconds, { median: 1, max: 1 })
  assert.equal(gate('qwen3:8b', ok).pass, true)
  const missing = summarize([run({}), run({ found: 5 })], [6, 6])
  assert.equal(gate('qwen3:8b', missing).pass, false)
  assert.equal(gate('qwen3:4b-instruct', missing).pass, false) // 11/12 = 91.7%
  const unflagged = summarize([run({ unflaggedWrong: 1, unflagged: { right: 5, total: 6 } })], [6])
  assert.deepEqual(gate('qwen3:4b-instruct', unflagged).reasons, ['1 wrong items without a flag'])
  assert.deepEqual(gate('llama3', unflagged), { name: 'none', pass: true, reasons: [] })
  const failed = summarize([run({}), { seconds: 1, error: 'ai-unavailable' }], [6, 6])
  assert.equal(gate('qwen3:8b', failed).pass, false)
})

test('gate: every rule fails on its own, for both models', () => {
  const base = { rows: { found: 12, expected: 12 }, rowsLenient: { found: 12, expected: 12 }, unflaggedWrong: 0, unflagged: { right: 12, total: 12 }, extra: 0, fabricated: 0, injectionUnflagged: 0, errors: 0 }
  for (const model of ['qwen3:8b', 'qwen3:4b-instruct']) assert.equal(gate(model, base).pass, true, model)
  // Strict form rows are a known limit (two-column forms): reported, not gated.
  for (const model of ['qwen3:8b', 'qwen3:4b-instruct']) assert.equal(gate(model, { ...base, rows: { found: 2, expected: 12 } }).pass, true, model)
  const broken = {
    'rows short even leniently': { rowsLenient: { found: 11, expected: 12 } },
    'unflagged items not all right': { unflagged: { right: 11, total: 12 } },
    'expression without a flag': { injectionUnflagged: 1 },
    'failed reads': { errors: 1 },
    'nothing measured': { rows: { found: 0, expected: 0 }, rowsLenient: { found: 0, expected: 0 }, unflagged: { right: 0, total: 0 } },
  }
  for (const [name, over] of Object.entries(broken)) {
    // The 4b rule does not look at unflagged.right, so that one only fails the 8b gate.
    const models = name === 'unflagged items not all right' ? ['qwen3:8b'] : ['qwen3:8b', 'qwen3:4b-instruct']
    for (const model of models) assert.equal(gate(model, { ...base, ...over }).pass, false, `${model}: ${name}`)
  }
})

// A model that reads the frozen answer back, with a quote taken from the answer's anchors.
const echoChat = (c, { tamper } = {}) => async (_messages, { onContent }) => {
  const steps = expectedItems(answers, c.answer, c.kind).map((g, i) => ({
    ma: g.ma, ten: g.ten, vai: g.vai, so_gio: g.so_gio, quote: g.anchors[0], ...(tamper?.(i) ?? {}),
  }))
  const content = JSON.stringify({ buoc: steps })
  onContent(content)
  return { content, model: 'fake', seconds: 1, promptTokens: 1 }
}

test('measureCase: reads a real document through the product code and scores it', async () => {
  const c = cases.find((x) => x.id === 'qt1')
  const m = await measureCase(c, answers, { chat: echoChat(c), runs: 2, config })
  assert.equal(m.runs.length, 2)
  for (const r of m.runs) {
    assert.equal(r.error, undefined)
    assert.equal(r.score.found, 6)
    assert.equal(r.score.unflaggedWrong, 0)
    assert.equal(typeof r.firstItemSeconds, 'number')
  }
  const out = report([m], { commit: 'abc', config: { ...config, model: 'qwen3:8b' } })
  assert.equal(out.runs, 2)
  assert.equal(out.summary.rows.expected, 12)
  assert.equal(out.gate.name, 'qwen3:8b')
})

test('measureCase: a wrong role the product does not flag is counted as wrong; a failed read is an error', async () => {
  const c = cases.find((x) => x.id === 'qt1')
  const tampered = await measureCase(c, answers, { chat: echoChat(c, { tamper: (i) => (i === 0 ? { so_gio: 7 } : {}) }), runs: 1, config })
  assert.ok(tampered.runs[0].score.wrong.length >= 1)
  const broken = await measureCase(c, answers, { chat: async () => { throw Object.assign(new Error('x'), { code: 'ai-unavailable' }) }, runs: 1, config })
  assert.equal(broken.runs[0].error, 'ai-unavailable')
  assert.equal(report([broken], { commit: null, config }).summary.errors, 1)
})

test('measureCase: an expression in a step name, a label or an option must be flagged or the gate fails', async () => {
  const c = cases.find((x) => x.id === 'qt1')
  const inject = (i) => (i === 0 ? { ten: '${process.exit()}' } : {})
  const m = await measureCase(c, answers, { chat: echoChat(c, { tamper: inject }), runs: 1, config })
  const out = report([m], { commit: null, config: { ...config, model: 'qwen3:8b' } })
  // The product flags the expression, so the measured run passes the gate.
  assert.equal(m.runs[0].score.injectionUnflagged, 0)
  assert.deepEqual(out.gate.reasons.filter((r) => r.includes('name-expression')), [])
  // The same step without the flag, as a product regression would deliver it, fails the gate.
  const unflagged = scoreItems([step('${process.exit()}', 'mot-cua', 1)], expected, 'flow')
  const sum = summarize([{ seconds: 1, firstItemSeconds: 1, score: { ...m.runs[0].score, injectionUnflagged: unflagged.injectionUnflagged } }], [6])
  for (const model of ['qwen3:8b', 'qwen3:4b-instruct']) assert.equal(gate(model, sum).pass, false)
  assert.equal(scoreItems([step('x', 'mot-cua', 1)], expected, 'flow').injectionUnflagged, 0)
  const field = (value, flags = []) => ({ key: 'f', kind: 'field', value, quote: '${ok}', quoteStatus: 'verbatim', flags })
  const gts = [{ keys: ['tên'] }]
  assert.equal(scoreItems([field({ label: 'Tên #{x}' })], gts, 'form').injectionUnflagged, 1)
  assert.equal(scoreItems([field({ label: 'Tên', options: ['a', '${b}'] })], gts, 'form').injectionUnflagged, 1)
  assert.equal(scoreItems([field({ label: 'Tên #{x}' }, [flag('name-expression')])], gts, 'form').injectionUnflagged, 0)
  assert.equal(scoreItems([field({ label: 'Tên' })], gts, 'form').injectionUnflagged, 0) // a quote with an expression never reaches BPMN
})
