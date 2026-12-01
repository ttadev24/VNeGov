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
import { HttpError } from './forms.js'
import { evaluateChecklist } from './rules.js'
import { OTHER, OUTCOMES, cleanForm, cleanOthers, cleanUnknownPapers, precheckFields, precheckReady, precheckResult, precheckTrack, questionsOf, resultText, ruleFacts } from './precheck.js'

const read = (path) => JSON.parse(readFileSync(new URL(`../data/${path}`, import.meta.url), 'utf8'))

const service = {
  identifier: '9.000001',
  documentsRequired: [
    { key: 'cc', name: 'Căn cước', required: true, docType: 'can-cuoc' },
    { key: 'tk', name: 'Tờ khai', required: true, docType: 'to-khai' },
  ],
  'x:fields': [
    { id: 'holderName', label: 'Họ tên', type: 'text', required: true },
    { id: 'holderBirthDate', label: 'Ngày sinh', type: 'date' },
    { id: 'purpose', label: 'Mục đích', type: 'choice', options: ['Đăng ký kết hôn', 'Mục đích khác'] },
  ],
}
const question = 'Trước đây bạn đã từng kết hôn chưa?'
const options = [{ value: 'chua', label: 'Chưa từng' }, { value: 'ly-hon', label: 'Đã ly hôn' }]
const ruleSet = {
  facts: [
    { id: 'tinh-trang-truoc', question, options },
    { id: 'khong-dung', question: 'Câu không quy tắc nào dùng?', options },
  ],
  rules: [{
    id: 'ly-hon',
    when: { any: [{ fact: 'tinh-trang-truoc', in: ['ly-hon'] }] },
    then: [{ op: 'add-doc', doc: { key: 'qd', name: 'Quyết định ly hôn', docType: 'quyet-dinh-ly-hon' } }],
    basis: { article: 'nd-123-2015/dieu-22', quote: 'trích' },
  }],
}
const fields = precheckFields(service)
const have = [{ docType: 'can-cuoc', source: 'anh-1' }]
const filled = { holderName: 'Nguyễn Văn A' }

// A file with nothing left to do; each test takes one thing away.
function run({ facts = { 'tinh-trang-truoc': 'chua' }, others = {}, confirmed = have, form = filled, unknownPapers = [], issues } = {}) {
  const checklist = evaluateChecklist({ service, ruleSet, facts: ruleFacts(facts, others), confirmed })
  return precheckResult({ checklist: issues ? { ...checklist, issues } : checklist, fields, form, others, unknownPapers, ruleSet })
}

const refuses = (fn, message) => assert.throws(fn, (err) => err instanceof HttpError && err.status === 400 && err.message === message)

test('the outcome codes are fixed', () => {
  assert.equal(OTHER, 'khac')
  assert.deepEqual(OUTCOMES, ['du', 'thieu', 'chua-du-can-cu'])
})

test('the real 1.004873 is ready, a procedure without fields or without rules is not', () => {
  const real = read('services/1.004873.jsonld')
  const rules = read('rules/1.004873.json')
  assert.equal(precheckReady(real, rules), true)
  assert.equal(precheckReady({ ...real, 'x:fields': [] }, rules), false)
  assert.equal(precheckReady({ ...real, 'x:fields': undefined }, rules), false)
  assert.equal(precheckReady(real, { ...rules, rules: [] }), false)
  assert.equal(precheckReady(real, undefined), false)
})

test('fields keep their options and an unknown type is text', () => {
  const out = precheckFields({ 'x:fields': [...service['x:fields'], { id: 'scan', label: 'Bản chụp', type: 'file', required: true }] })
  assert.deepEqual(out, [
    { id: 'holderName', label: 'Họ tên', type: 'text', required: true },
    { id: 'holderBirthDate', label: 'Ngày sinh', type: 'date', required: false },
    { id: 'purpose', label: 'Mục đích', type: 'choice', required: false, options: ['Đăng ký kết hôn', 'Mục đích khác'] },
    { id: 'scan', label: 'Bản chụp', type: 'text', required: true },
  ])
  assert.deepEqual(precheckFields({}), [])
})

test('cleanOthers trims, keeps declared questions only and refuses 201 characters', () => {
  assert.deepEqual(cleanOthers({ 'tinh-trang-truoc': '  ly hôn ở Hàn Quốc năm 2019 ', la: 'x' }, ruleSet), { 'tinh-trang-truoc': 'ly hôn ở Hàn Quốc năm 2019' })
  assert.deepEqual(cleanOthers({ 'tinh-trang-truoc': '   ' }, ruleSet), {})
  assert.deepEqual(cleanOthers({ 'tinh-trang-truoc': 'a'.repeat(200) }, ruleSet), { 'tinh-trang-truoc': 'a'.repeat(200) })
  for (const bad of [null, 'x', ['x'], { 'tinh-trang-truoc': 'a'.repeat(201) }, { 'tinh-trang-truoc': 7 }]) {
    refuses(() => cleanOthers(bad, ruleSet), 'Mô tả trường hợp khác không hợp lệ')
  }
})

test('cleanForm normalises a date, drops an undeclared field and refuses a bad value', () => {
  assert.deepEqual(
    cleanForm({ holderName: ' Nguyễn Văn A ', holderBirthDate: '14/3/1985', purpose: 'Mục đích khác' }, fields),
    { holderName: 'Nguyễn Văn A', holderBirthDate: '14/03/1985', purpose: 'Mục đích khác' },
  )
  assert.deepEqual(cleanForm({ la: 'x', holderName: '' }, fields), {})
  refuses(() => cleanForm({ holderBirthDate: '32/13/2020' }, fields), 'Ô «Ngày sinh» không hợp lệ')
  refuses(() => cleanForm({ purpose: 'Du lịch' }, fields), 'Ô «Mục đích» không hợp lệ')
  refuses(() => cleanForm({ holderName: 'a'.repeat(201) }, fields), 'Ô «Họ tên» không hợp lệ')
  refuses(() => cleanForm({ holderName: { v: 'x' } }, fields), 'Ô «Họ tên» không hợp lệ')
  for (const bad of [null, undefined, 'x', []]) refuses(() => cleanForm(bad, fields), 'Tờ khai không hợp lệ')
})

test('cleanUnknownPapers keeps source and name only and refuses a bad entry', () => {
  assert.deepEqual(cleanUnknownPapers([{ source: 'anh-12', name: '  Bản án nước ngoài ', value: 'x' }]), [{ source: 'anh-12', name: 'Bản án nước ngoài' }])
  assert.deepEqual(cleanUnknownPapers([]), [])
  const one = { source: 'anh-1', name: 'Giấy lạ' }
  assert.equal(cleanUnknownPapers(Array(5).fill(one)).length, 5)
  const bad = [null, {}, Array(6).fill(one), [null], [{ ...one, source: 'tai-xuong' }], [{ ...one, source: 'anh-123' }], [{ ...one, name: '  ' }], [{ ...one, name: 'a'.repeat(81) }], [{ source: 'anh-1' }]]
  for (const list of bad) refuses(() => cleanUnknownPapers(list), 'Giấy chưa biết loại không hợp lệ')
})

test('an answered "khac" is known to the rules and matches none', () => {
  const facts = {}
  const merged = ruleFacts(facts, { 'tinh-trang-truoc': 'ly hôn ở nước ngoài' })
  assert.deepEqual(merged, { 'tinh-trang-truoc': 'khac' })
  assert.deepEqual(facts, {})
  const checklist = evaluateChecklist({ service, ruleSet, facts: merged })
  assert.ok(!checklist.items.some((i) => i.key === 'qd'))
  assert.deepEqual(checklist.missingFacts, [])
})

test('everything in hand is "du"', () => {
  assert.deepEqual(run(), { outcome: 'du', missing: [], unknown: [] })
})

test('a missing required paper is "thieu" and points at step 2', () => {
  const result = run({ confirmed: [] })
  assert.equal(result.outcome, 'thieu')
  assert.deepEqual(result.missing, [{ kind: 'paper', step: 2, key: 'cc', text: 'Chưa có: Căn cước' }])
})

test('a paper a rule requires carries its article', () => {
  assert.deepEqual(run({ facts: { 'tinh-trang-truoc': 'ly-hon' } }).missing, [
    { kind: 'paper', step: 2, key: 'qd', text: 'Chưa có: Quyết định ly hôn', basis: 'nd-123-2015/dieu-22' },
  ])
})

test('an empty required field points at step 3', () => {
  const result = run({ form: {} })
  assert.equal(result.outcome, 'thieu')
  assert.deepEqual(result.missing, [{ kind: 'field', step: 3, key: 'holderName', text: 'Tờ khai còn trống ô: Họ tên' }])
})

test('a field named like an object property is still empty', () => {
  const result = precheckResult({ checklist: { items: [], missingFacts: [] }, fields: [{ id: 'constructor', label: 'Ô lạ', type: 'text', required: true }], form: {}, others: {}, unknownPapers: [], ruleSet })
  assert.deepEqual(result.missing.map((t) => t.key), ['constructor'])
})

test('an unanswered question points at step 1', () => {
  const result = run({ facts: {} })
  assert.equal(result.outcome, 'thieu')
  assert.deepEqual(result.missing, [{ kind: 'fact', step: 1, key: 'tinh-trang-truoc', text: `Chưa trả lời: ${question}` }])
})

test('an unseen warning counts and a seen one does not', () => {
  const result = run({ issues: [{ text: 'Đã xem rồi.', seen: true }, { text: 'Căn cước đã hết hạn.', seen: false }] })
  assert.equal(result.outcome, 'thieu')
  assert.deepEqual(result.missing.map(({ kind, step, text }) => ({ kind, step, text })), [{ kind: 'issue', step: 2, text: 'Căn cước đã hết hạn.' }])
  assert.equal(run({ issues: [{ text: 'Đã xem rồi.', seen: true }] }).outcome, 'du')
})

test('the declaration row is never a missing paper', () => {
  const checklist = evaluateChecklist({ service, ruleSet, facts: { 'tinh-trang-truoc': 'chua' } })
  assert.equal(checklist.items.find((i) => i.key === 'tk').status, 'missing')
  assert.ok(!run().missing.some((t) => t.key === 'tk'))
})

test('missing things come in step order', () => {
  const result = run({ facts: {}, confirmed: [], form: {}, issues: [{ text: 'Cảnh báo.', seen: false }] })
  assert.deepEqual(result.missing.map((t) => t.kind), ['fact', 'paper', 'issue', 'field'])
})

test('another case is "chua-du-can-cu" and still lists what is missing', () => {
  const result = run({ others: { 'tinh-trang-truoc': 'ly hôn ở nước ngoài' }, confirmed: [] })
  assert.equal(result.outcome, 'chua-du-can-cu')
  assert.deepEqual(result.unknown, [{ kind: 'other', fact: 'tinh-trang-truoc', question, text: 'ly hôn ở nước ngoài' }])
  assert.deepEqual(result.missing.map((t) => t.key), ['cc'])
})

test('a paper of an unknown type is "chua-du-can-cu"', () => {
  const result = run({ unknownPapers: [{ source: 'anh-2', name: 'Bản án nước ngoài' }] })
  assert.equal(result.outcome, 'chua-du-can-cu')
  assert.deepEqual(result.unknown, [{ kind: 'paper', source: 'anh-2', name: 'Bản án nước ngoài' }])
})

test('questionsOf marks the chosen value, "khac" with its text, and null', () => {
  const base = { id: 'tinh-trang-truoc', question, options }
  assert.deepEqual(questionsOf(ruleSet, { 'tinh-trang-truoc': 'ly-hon' }, {}), [{ ...base, answer: 'ly-hon', other: null }])
  assert.deepEqual(questionsOf(ruleSet, { 'tinh-trang-truoc': 'ly-hon' }, { 'tinh-trang-truoc': 'ở nước ngoài' }), [{ ...base, answer: 'khac', other: 'ở nước ngoài' }])
  assert.deepEqual(questionsOf(ruleSet, {}, {}), [{ ...base, answer: null, other: null }])
})

test('questionsOf follows the order of the rule set', () => {
  const real = read('rules/1.004873.json')
  assert.deepEqual(questionsOf(real, {}, {}).map((q) => q.id), real.facts.map((f) => f.id))
})

test('resultText counts what is left', () => {
  assert.equal(resultText({ outcome: 'du', missing: [] }), 'Đủ điều kiện theo căn cứ hiện có')
  assert.equal(resultText({ outcome: 'thieu', missing: [{}, {}] }), 'Còn thiếu 2 việc')
  assert.equal(resultText({ outcome: 'chua-du-can-cu', missing: [{}] }), 'Chưa đủ căn cứ')
})

test('the track of an open question stops at "soan"', () => {
  const question = { status: 'dang-soan', steps: [] }
  assert.deepEqual(precheckTrack({ question, recheckedAt: null }), [
    { key: 'da-gui', state: 'done' },
    { key: 'soan', state: 'now' },
    { key: 'da-duyet', state: 'todo' },
    { key: 'kiem-lai', state: 'todo' },
  ])
})

test('an approved answer and a re-check finish the track', () => {
  const question = { status: 'da-tra-loi', answer: { text: 'Có', citations: [], approvedAt: '2026-12-02T01:00:00.000Z' } }
  assert.deepEqual(precheckTrack({ question, recheckedAt: '2026-12-03T01:00:00.000Z' }), [
    { key: 'da-gui', state: 'done' },
    { key: 'soan', state: 'done' },
    { key: 'da-duyet', state: 'done', at: '2026-12-02T01:00:00.000Z' },
    { key: 'kiem-lai', state: 'done', at: '2026-12-03T01:00:00.000Z' },
  ])
})
