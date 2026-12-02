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
import { clusterQuestions, clusterText, sameCase } from './questionClusters.js'

const SERVICE = '1.004873'
const q = (id, second, context = { serviceCode: SERVICE }) => ({ id, question: `Câu ${id}`, context, created_at: `2026-11-01T00:00:0${second}Z` })
const idsOf = (clusters) => clusters.map((c) => c.rows.map((r) => r.id))
const together = (...ids) => new Map(ids.map((id) => [id, [1, 0]]))
const v = new Map([['a', [1, 0]], ['b', [0.8, 0.6]], ['c', [0.28, 0.96]]]) // a~b 0.8, b~c 0.8, a~c 0.28

const MARRIED = 'Trước đây bạn đã từng kết hôn chưa?'
const AGAIN = 'Bạn xin cấp lại giấy đã được cấp trước đó?'
const PROXY = 'Bạn tự đi nộp hay nhờ người khác?'
const UNKNOWN_PAPERS = 'Giấy máy chưa biết loại'
const option = (value, label) => ({ value, label })
const RULE_SET = {
  facts: [
    { id: 'tinh-trang-truoc', question: MARRIED, options: [option('chua', 'Chưa từng'), option('ly-hon', 'Đã ly hôn')] },
    { id: 'cap-lai', question: AGAIN, options: [option('khong', 'Không, xin lần đầu cho mục đích này'), option('co', 'Có, xin cấp lại')] },
    { id: 'uy-quyen', question: PROXY, options: [option('tu-nop', 'Tự nộp'), option('uy-quyen', 'Nhờ người khác nộp')] },
  ],
  rules: [{ when: { any: [{ fact: 'tinh-trang-truoc', in: ['ly-hon'] }] }, then: [] }, { when: { all: [{ fact: 'cap-lai', in: ['co'] }, { fact: 'uy-quyen', in: ['uy-quyen'] }] }, then: [] }],
}
const FACTS = { 'tinh-trang-truoc': 'ly-hon', 'cap-lai': 'khong', 'uy-quyen': 'tu-nop' }
const answered = (facts = FACTS, others) => ({ serviceCode: SERVICE, facts, ...(others ? { precheck: { others, papers: [] } } : {}) })
const without = (id) => Object.fromEntries(Object.entries(FACTS).filter(([key]) => key !== id))

test('a chain of close questions does not become one cluster', () => {
  assert.deepEqual(idsOf(clusterQuestions([q('a', 1), q('b', 2), q('c', 3)], v)), [['a', 'b'], ['c']])
})

test('a newer question never becomes the representative', () => {
  const rows = [q('c', 3), q('b', 2), q('a', 1)]
  const clusters = clusterQuestions(rows, v)
  assert.deepEqual(clusters.map((c) => c.id), ['a', 'c'])
  assert.equal(clusters[0].rows[0], rows[2], 'the representative is the first row of its cluster')
  assert.deepEqual(rows.map((r) => r.id), ['c', 'b', 'a'], 'the rows given are left in their order')
  const later = clusterQuestions([q('0', 4), ...rows], new Map([...v, ['0', [1, 0]]]))
  assert.deepEqual(later.map((c) => c.id), ['a', 'c'])
  assert.deepEqual(clusterQuestions([q('b', 1), q('a', 1)], v).map((c) => c.id), ['a'], 'asked at the same moment, the lower id is first')
})

test('a question joins the closest representative, and the older one on a tie', () => {
  const vectors = new Map([['a', [1, 0]], ['b', [0, 1]], ['near-b', [0.6, 0.8]], ['between', [1, 1]]])
  const clusters = clusterQuestions([q('a', 1), q('b', 2), q('near-b', 3), q('between', 4)], vectors, { min: 0.5 })
  assert.deepEqual(idsOf(clusters), [['a', 'between'], ['b', 'near-b']])
})

test('questions of two procedures are never clustered', () => {
  const rows = [q('a', 1), q('b', 2, { serviceCode: '2.000635' })]
  assert.deepEqual(idsOf(clusterQuestions(rows, together('a', 'b'))), [['a'], ['b']])
})

test('questions without a procedure cluster only among themselves', () => {
  const rows = [q('a', 1, {}), q('b', 2), q('c', 3, null)]
  assert.deepEqual(idsOf(clusterQuestions(rows, together('a', 'b', 'c'))), [['a', 'c'], ['b']])
})

test('no vectors leaves every question alone', () => {
  const clusters = clusterQuestions([q('b', 2), q('a', 1)], null)
  assert.deepEqual(idsOf(clusters), [['a'], ['b']])
  assert.deepEqual(clusters.map((c) => c.id), ['a', 'b'])
})

test('a question with no vector stays alone', () => {
  const rows = [q('a', 1), q('b', 2), q('c', 3)]
  assert.deepEqual(idsOf(clusterQuestions(rows, together('b', 'c'))), [['a'], ['b', 'c']])
})

test('a pre-check question is compared without its procedure name', () => {
  const row = {
    question: 'Cấp Giấy xác nhận tình trạng hôn nhân: tôi ly hôn ở Đức; bản án nước ngoài',
    context: { serviceCode: SERVICE, precheck: { others: { 'tinh-trang-truoc': 'tôi ly hôn ở Đức' }, papers: ['bản án nước ngoài'] } },
  }
  assert.equal(clusterText(row), 'tôi ly hôn ở Đức; bản án nước ngoài')
  assert.equal(clusterText({ question: 'Xin giấy độc thân: cần gì?', context: {} }), 'Xin giấy độc thân: cần gì?')
  assert.equal(clusterText({ question: 'Xin giấy độc thân cần gì?', context: null }), 'Xin giấy độc thân cần gì?')
})

test('a pre-check question with only unknown papers still has a text', () => {
  const described = { ...q('a', 1, { serviceCode: SERVICE, facts: FACTS, precheck: { others: {}, papers: ['bản án của toà ở Mỹ'] } }), question: 'Tên thủ tục: bản án của toà ở Mỹ' }
  assert.equal(clusterText(described), 'bản án của toà ở Mỹ')
  const bare = { ...q('b', 2, { serviceCode: SERVICE, facts: FACTS, precheck: { others: {}, papers: [] } }), question: 'Tên thủ tục: giấy «Bản án» có dùng được không?' }
  assert.equal(clusterText(bare), bare.question)
  assert.deepEqual(idsOf(clusterQuestions([described, bare], together('a', 'b'))), [['a', 'b']])
  assert.deepEqual(sameCase(described.context, bare.context, RULE_SET), { same: false, differs: [], unknown: [UNKNOWN_PAPERS] })
})

test('a pre-check question sent with no description cannot be compared', () => {
  const sentBare = { serviceCode: SERVICE, facts: FACTS, precheck: { others: {}, papers: [] } }
  const unmatched = { same: false, differs: [], unknown: [UNKNOWN_PAPERS] }
  assert.deepEqual(sameCase(sentBare, sentBare, RULE_SET), unmatched)
  assert.deepEqual(sameCase(answered(), sentBare, RULE_SET), unmatched)
  assert.deepEqual(sameCase(sentBare, answered(), RULE_SET), unmatched)
  assert.deepEqual(sameCase(answered(), answered(), RULE_SET), { same: true, differs: [], unknown: [] }, 'a typed question has no pre-check lines to miss')
})

test('a different unknown paper is a different case', () => {
  const holding = (...papers) => ({ serviceCode: SERVICE, facts: FACTS, precheck: { others: {}, papers } })
  assert.deepEqual(sameCase(holding('bản án của toà ở Mỹ'), holding('giấy ủy quyền viết tay'), RULE_SET), {
    same: false, differs: [{ question: UNKNOWN_PAPERS, a: 'bản án của toà ở Mỹ', b: 'giấy ủy quyền viết tay' }], unknown: [],
  })
  assert.deepEqual(sameCase(answered(), holding('Bản án', 'Giấy viết tay'), RULE_SET).differs, [{ question: UNKNOWN_PAPERS, a: 'Không có', b: 'Bản án, Giấy viết tay' }])
  assert.equal(sameCase(holding('Bản án'), holding('Bản án', 'Giấy viết tay'), RULE_SET).same, false)
  assert.deepEqual(sameCase(holding('Bản án', 'Giấy viết tay'), holding('  giấy VIẾT tay ', 'bản án'), RULE_SET), { same: true, differs: [], unknown: [] })
})

test('a paper name typed with separate accent marks is the same name', () => {
  const holding = (name) => ({ serviceCode: SERVICE, facts: FACTS, precheck: { others: {}, papers: [name] } })
  const composed = 'giấy viết tay'.normalize('NFC')
  const decomposed = 'Giấy viết tay'.normalize('NFD')
  assert.notEqual(decomposed.toLowerCase(), composed)
  assert.deepEqual(sameCase(holding(decomposed), holding(composed), RULE_SET), { same: true, differs: [], unknown: [] })
})

test('sameCase tells a different answer from a missing one', () => {
  assert.deepEqual(sameCase(answered(), answered({ ...FACTS, 'tinh-trang-truoc': 'chua' }), RULE_SET), {
    same: false, differs: [{ question: MARRIED, a: 'Đã ly hôn', b: 'Chưa từng' }], unknown: [],
  })
  const missing = { same: false, differs: [], unknown: [PROXY] }
  assert.deepEqual(sameCase(answered(), answered(without('uy-quyen')), RULE_SET), missing)
  assert.deepEqual(sameCase(answered(without('uy-quyen')), answered(), RULE_SET), missing)
})

test('an answer neither case gave is unknown, so two bare questions are not the same case', () => {
  assert.deepEqual(sameCase({ serviceCode: SERVICE }, { serviceCode: SERVICE }, RULE_SET), { same: false, differs: [], unknown: [MARRIED, AGAIN, PROXY] })
})

test('the same other question on both sides is the same case', () => {
  const rest = without('tinh-trang-truoc')
  const a = answered(rest, { 'tinh-trang-truoc': 'tôi ly hôn ở Đức' })
  const b = answered(rest, { 'tinh-trang-truoc': 'toà ở Hàn Quốc đã xử ly hôn' })
  assert.deepEqual(sameCase(a, b, RULE_SET), { same: true, differs: [], unknown: [] })
})

test('another case on one side is told apart from a listed answer', () => {
  const other = answered(without('tinh-trang-truoc'), { 'tinh-trang-truoc': 'tôi ly hôn ở Đức' })
  assert.deepEqual(sameCase(answered(), other, RULE_SET), { same: false, differs: [{ question: MARRIED, a: 'Đã ly hôn', b: 'Trường hợp khác' }], unknown: [] })
})

test('another case about a question the rules no longer ask still counts', () => {
  const stale = answered(FACTS, { 'cau-cu': 'trường hợp cũ' })
  assert.deepEqual(sameCase(stale, answered(), RULE_SET), { same: false, differs: [], unknown: ['cau-cu'] })
  assert.equal(sameCase(stale, stale, RULE_SET).same, true)
})

test('a case with no procedure is never the same', () => {
  const never = { same: false, differs: [], unknown: [] }
  assert.deepEqual(sameCase(answered(), answered(), null), never)
  assert.deepEqual(sameCase({ facts: FACTS }, { facts: FACTS }, RULE_SET), never)
  assert.deepEqual(sameCase(null, null, RULE_SET), never)
  assert.deepEqual(sameCase(answered(), { ...answered(), serviceCode: '2.000635' }, RULE_SET), never)
})

test('a rule set that asks nothing shows no two cases to be the same', () => {
  assert.equal(sameCase(answered(), answered(), { facts: RULE_SET.facts, rules: [] }).same, false)
})
