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
import { buildBlocks } from './blocks.js'

const read = (path) => JSON.parse(readFileSync(new URL(`../data/${path}`, import.meta.url), 'utf8'))
const service = read('services/1.004873.jsonld')
const ruleSet = read('rules/1.004873.json')
const laws = new Map([
  ['nq-18-2026-hdnd-hcm', { number: '18/2026/NQ-HĐND', title: 'Nghị quyết quy định lệ phí hộ tịch' }],
  ['nd-123-2015', { number: '123/2015/NĐ-CP', title: 'Nghị định' }],
])
const citations = [
  { id: 'service:1.004873', uri: 'u:service', label: 'Thủ tục Cấp Giấy xác nhận tình trạng hôn nhân' },
  { id: 'article:nq-18-2026-hdnd-hcm/dieu-1', uri: 'u:nq', label: 'Nghị quyết 18/2026/NQ-HĐND, Điều 1' },
  { id: 'article:nd-123-2015/dieu-22', uri: 'u:nd', label: 'Nghị định 123/2015/NĐ-CP, Điều 22' },
]
const chunks = new Map([
  ['service:1.004873', { text: 'Thủ tục: Cấp Giấy xác nhận (mã 1.004873).\nLệ phí: 4.000 đồng/bản khi nộp trực tiếp.' }],
  ['article:nq-18-2026-hdnd-hcm/dieu-1', { text: 'Điều 1. Mức thu lệ phí hộ tịch: 4.000 đồng.' }],
])
const answer = (over = {}) => ({ text: 'Lệ phí là 4.000 đồng.', citations, chunks, blocks: [], ...over })
const of = (blocks, type) => blocks.find((b) => b.type === type)
const NOTE_1_004873 = '03 ngày làm việc kể từ ngày nhận đủ hồ sơ hợp lệ (Nghị định 123/2015/NĐ-CP Điều 22 khoản 3); trường hợp phải xác minh thì thời gian gửi văn bản yêu cầu và trả lời kết quả không tính vào thời hạn (Nghị định 123/2015/NĐ-CP Điều 3 khoản 4).'

test('facts block carries 4.000 đ from offers and cites the fee article', () => {
  const facts = of(buildBlocks({ answer: answer(), service, ruleSet, laws }), 'facts')
  const fee = facts.items.find((i) => i.key === 'fee')
  assert.ok(fee.value.startsWith('4.000 đ'))
  assert.equal(fee.cite, 2)
  const time = facts.items.find((i) => i.key === 'time')
  assert.equal(time.cite, 3)
  assert.equal(facts.items.find((i) => i.key === 'validity').value, '6 tháng kể từ ngày cấp')
})

test('facts block also sends the raw deadline and fee, and keeps value as before', () => {
  const facts = of(buildBlocks({ answer: answer(), service, ruleSet, laws }), 'facts')
  const fee = facts.items.find((i) => i.key === 'fee')
  assert.equal(fee.amount, service.offers.price)
  const time = facts.items.find((i) => i.key === 'time')
  assert.equal(time.iso, service.processingTime)
  assert.equal(time.value, service['x:processingTimeNote'] ?? service.processingTime)
  // The same item, word for word, is the input of web/lib/blocks.test.js "factsLine reads the deadline of 1.004873"
  // (web/ and server/ may not import each other, so the contract is pinned on both sides).
  assert.deepEqual(time, { key: 'time', label: 'Thời hạn giải quyết', value: NOTE_1_004873, iso: 'P3D', cite: 3 })
  const free = of(buildBlocks({ answer: answer(), service: { ...service, offers: { ...service.offers, price: 0 } }, ruleSet, laws }), 'facts')
  assert.equal(free.items.find((i) => i.key === 'fee').amount, 0)
})

test('steps block mirrors x:steps', () => {
  const steps = of(buildBlocks({ answer: answer(), service, ruleSet, laws }), 'steps')
  assert.deepEqual(steps.items, service['x:steps'].map(({ title, note }) => ({ title, ...(note && { note }) })))
})

test('actions always include ask-officer', () => {
  for (const s of [service, null]) {
    const actions = of(buildBlocks({ answer: answer({ citations: [] }), service: s, ruleSet, laws }), 'actions')
    assert.ok(actions.items.some((i) => i.kind === 'ask-officer'))
  }
  const withService = of(buildBlocks({ answer: answer(), service, ruleSet, laws }), 'actions').items.map((i) => i.kind)
  assert.ok(withService.includes('checklist') && withService.includes('upload') && withService.includes('portal'))
  assert.ok(!of(buildBlocks({ answer: answer(), service: null, laws }), 'actions').items.some((i) => i.kind === 'checklist'))
})

test('no facts block without a service', () => {
  const blocks = buildBlocks({ answer: answer({ blocks: ['facts', 'docs', 'steps'] }), service: null, laws })
  assert.equal(of(blocks, 'facts'), undefined)
  assert.equal(of(blocks, 'steps'), undefined)
})

test('basis quote starts at the number the answer states and stops at 240 characters', () => {
  const long = { text: `${'x'.repeat(300)} 4.000 đồng ${'y'.repeat(400)}` }
  const basis = of(buildBlocks({ answer: answer({ chunks: new Map([['service:1.004873', long]]) }), service, ruleSet, laws }), 'basis')
  assert.equal(basis.items.length, 3)
  assert.ok(basis.items[0].quote.includes('4.000 đồng'))
  assert.ok(basis.items[0].quote.length <= 242) // 240 characters of the passage and an ellipsis at each cut end
  assert.equal(basis.items[0].n, 1)
})

test('place and table blocks come from the old ward and its several new wards', () => {
  const ward = { code: '26740', name: 'Phường Sài Gòn', old: { name: 'Phường Bến Nghé', district: 'Quận 1' }, candidates: [{ code: '26740', name: 'Phường Sài Gòn' }, { code: '30001', name: 'Phường Khác' }] }
  const blocks = buildBlocks({ answer: answer({ blocks: ['table'] }), service: null, ward, laws })
  assert.deepEqual(of(blocks, 'place'), { type: 'place', old: 'Phường Bến Nghé', now: 'Phường Sài Gòn' })
  assert.equal(of(blocks, 'table').rows.length, 2)
  assert.equal(of(buildBlocks({ answer: answer(), service: null, ward, laws }), 'table'), undefined)
})

test('docs block marks required and conditional papers', () => {
  const docs = of(buildBlocks({ answer: answer(), service, ruleSet, laws }), 'docs')
  assert.ok(docs.items.some((i) => i.required))
  assert.ok(docs.items.every((i) => typeof i.name === 'string'))
})

test('docs block lists the papers of 1.000894 and leaves out its note', () => {
  const marriage = read('services/1.000894.jsonld')
  const docs = of(buildBlocks({ answer: answer({ citations: [] }), service: marriage, laws }), 'docs')
  const note = marriage.documentsRequired.find((d) => d['x:kind'] === 'note')
  assert.ok(note)
  assert.equal(docs.items.length, marriage.documentsRequired.length - 1)
  assert.ok(docs.items.every((i) => i.name !== note.name))
})

test('a basis quote cut from a longer passage says so with an ellipsis at the cut end', () => {
  const quoteFor = (text, said = 'Lệ phí là 4.000 đồng.') => of(buildBlocks({ answer: answer({ text: said, chunks: new Map([['service:1.004873', { text }]]) }), service, ruleSet, laws }), 'basis').items[0].quote
  const middle = quoteFor(`${'x'.repeat(300)} 4.000 đồng ${'y'.repeat(400)}`)
  assert.ok(middle.startsWith('…') && middle.endsWith('…'), middle.slice(0, 5))
  assert.ok(middle.length <= 242)
  const head = quoteFor(`Điều 22. Thủ tục ${'z'.repeat(400)}`, 'Bạn nộp tờ khai.')
  assert.ok(!head.startsWith('…') && head.endsWith('…'))
  assert.equal(quoteFor('Điều 1. Ngắn.', 'Bạn nộp tờ khai.'), 'Điều 1. Ngắn.', 'a whole passage has no ellipsis')
})
