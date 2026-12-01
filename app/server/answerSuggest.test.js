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
import { afterAnswer, suggestFromAnswer, ANSWER_TOOL } from './answerSuggest.js'

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'))
const RULESET = read('../data/rules/1.004873.json')
const ARTICLE = { id: 'nd-123-2015/dieu-22', text: read('../data/laws/nd-123-2015.json').articles.find((a) => a.number === 22).text }
const QUOTE = 'nếu thuộc trường hợp quy định tại khoản 2 Điều 37 của Nghị định này thì cung cấp thông tin tương ứng của Trích lục ghi chú ly hôn'
const SERVICE = { identifier: '1.004873', name: 'Cấp Giấy xác nhận tình trạng hôn nhân', documentsRequired: [{ key: 'to-khai', name: 'Tờ khai', docType: 'to-khai', required: true }] }
const DOC_TYPES = read('../data/doc-types.json')
const OPTION = { fact: 'tinh-trang-truoc', value: 'ly-hon-nuoc-ngoai', label: 'Đã ly hôn ở nước ngoài' }
const RULE = {
  when: { any: [{ fact: 'tinh-trang-truoc', in: ['ly-hon-nuoc-ngoai'] }] },
  then: [{ op: 'add-doc', doc: { key: 'trich-luc-ghi-chu-ly-hon', name: 'Trích lục ghi chú ly hôn', required: true } }],
  article: ARTICLE.id,
  quote: QUOTE,
}
const call = (args) => ({ tool_calls: [{ function: { name: 'de_xuat_tu_cau_tra_loi', arguments: args } }] })
const ask = (args, { chat } = {}) => suggestFromAnswer({
  chat: chat ?? (async () => call(args)), question: 'Tôi ly hôn ở Hàn Quốc', answer: 'Cần Trích lục ghi chú ly hôn.', articles: [ARTICLE], ruleSet: RULESET, service: SERVICE, docTypes: DOC_TYPES,
})
const basisOf = ({ article, quote }) => ({ article, quote })

test('the tool is named and takes at most three rules', () => {
  assert.equal(ANSWER_TOOL.function.name, 'de_xuat_tu_cau_tra_loi')
  assert.equal(ANSWER_TOOL.function.parameters.properties.rules.maxItems, 3)
})

test('a new option with a rule quoting the article is kept', async () => {
  const got = await ask({ option: { ...OPTION, from: 'HD-FORGED' }, rules: [RULE] })
  assert.deepEqual(got.option, OPTION)
  assert.equal(got.rules.length, 1)
  assert.deepEqual(got.rules[0].basis, basisOf({ article: ARTICLE.id, quote: QUOTE }))
  assert.deepEqual(got.rules[0].when, RULE.when)
  assert.ok(!('docType' in got.rules[0].then[0].doc))
})

test('a quote that is not in the article drops the rule, and the option with it', async () => {
  const got = await ask({ option: OPTION, rules: [{ ...RULE, quote: 'một đoạn không có trong điều luật này, bịa ra để thử' }] })
  assert.deepEqual(got, { option: null, rules: [] })
})

test('an option whose value exists is dropped with the rules that use it', async () => {
  const same = { ...OPTION, value: 'ly-hon' }
  const got = await ask({ option: same, rules: [{ ...RULE, when: { any: [{ fact: 'tinh-trang-truoc', in: ['ly-hon'] }] } }] })
  assert.deepEqual(got, { option: null, rules: [] })
})

test('an option for an undeclared question is dropped', async () => {
  const got = await ask({ option: { ...OPTION, fact: 'khong-co' }, rules: [{ ...RULE, when: { any: [{ fact: 'khong-co', in: ['ly-hon-nuoc-ngoai'] }] } }] })
  assert.deepEqual(got, { option: null, rules: [] })
})

test('an option with a bad value or label is dropped', async () => {
  assert.equal((await ask({ option: { ...OPTION, value: 'Ly Hôn!' }, rules: [RULE] })).option, null)
  assert.equal((await ask({ option: { ...OPTION, label: 'x' }, rules: [RULE] })).option, null)
})

test('a rule that needs no new option is kept alone', async () => {
  const plain = { ...RULE, when: { any: [{ fact: 'tinh-trang-truoc', in: ['ly-hon'] }] } }
  const got = await ask({ option: OPTION, rules: [plain] })
  assert.equal(got.option, null)
  assert.equal(got.rules.length, 1)
})

test('a rule with a paper type outside the catalog is dropped', async () => {
  const typed = { ...RULE, then: [{ op: 'add-doc', doc: { key: 'giay-la', name: 'Giấy lạ', docType: 'khong-co-loai-nay', required: true } }] }
  assert.deepEqual(await ask({ option: OPTION, rules: [typed] }), { option: null, rules: [] })
})

test('a fourth rule is ignored', async () => {
  const note = (text) => ({ ...RULE, then: [{ op: 'note', text }] })
  const got = await ask({ option: OPTION, rules: [note('a1'), note('a2'), note('a3'), note('a4')] })
  assert.equal(got.rules.length, 3)
})

test('a model that fails gives nothing and does not throw', async () => {
  const empty = { option: null, rules: [] }
  assert.deepEqual(await ask(null, { chat: async () => { throw new Error('down') } }), empty)
  assert.deepEqual(await ask(null, { chat: async () => ({ content: 'xin chào' }) }), empty)
  assert.deepEqual(await ask({ rules: 'x' }), empty)
})

test('the model is called with the local token cap', async () => {
  let options
  await ask(null, { chat: async (_m, _t, o) => { options = o; return call({ rules: [] }) } })
  assert.deepEqual(options, { maxTokens: 1024 })
})

const QID = '11111111-1111-4111-8111-111111111111'
const ROW = {
  id: QID, code: 'HD-AAAA-BBBB', question: 'Tôi ly hôn ở Hàn Quốc, cần giấy gì?', drafted_by: 'chuyenvien.an',
  draft: { title: 'Ly hôn ở nước ngoài', text: 'Cần Trích lục ghi chú ly hôn.', citations: [{ id: `article:${ARTICLE.id}`, label: 'Nghị định 123, Điều 22' }] },
  context: { serviceCode: '1.004873', precheck: { others: { 'tinh-trang-truoc': 'ly hôn ở Hàn Quốc' }, papers: ['Bản án nước ngoài'] } },
}

function world({ chat }) {
  const calls = []
  const gw = async (_t, path, opts = {}) => {
    calls.push({ path, ...opts })
    if (path.startsWith('/data/law_articles?id=in.')) return [ARTICLE]
    if (path.startsWith('/data/service_rules?')) return [{ body: RULESET }]
    if (path.startsWith('/data/services?')) return [{ jsonld: SERVICE, draft: null }]
    return []
  }
  const seen = []
  const localChat = async (...args) => { seen.push(args); return chat(...args) }
  return { gw, calls, seen, localChat }
}

test('an answer to a pre-check question stores its suggestions for the officer who wrote it, with the question code as source', async () => {
  const w = world({ chat: async () => call({ option: OPTION, rules: [RULE] }) })
  assert.equal(await afterAnswer({ gw: w.gw, token: 's', row: ROW, localChat: w.localChat }), true)
  const [stored] = w.calls.filter((c) => c.path.startsWith('/data/rule_suggestions'))
  assert.equal(stored.method, 'POST')
  assert.ok(stored.path.endsWith('on_conflict=service_code,created_by,article,source'), stored.path)
  assert.equal(stored.body.created_by, 'chuyenvien.an')
  assert.equal(stored.body.article, ARTICLE.id)
  assert.equal(stored.body.source, 'HD-AAAA-BBBB')
  assert.deepEqual(stored.body.option, { ...OPTION, from: QID })
  assert.equal(stored.body.rules.length, 1)
  const [mark] = w.calls.filter((c) => c.method === 'PATCH')
  assert.ok(mark.path.startsWith(`/data/questions?id=eq.${QID}`), mark.path)
  assert.deepEqual(mark.body, { rule_suggested: true })
  const prompt = JSON.stringify(w.seen[0][0])
  assert.ok(prompt.includes('ly hôn ở Hàn Quốc') && prompt.includes('Bản án nước ngoài'), 'the model reads the citizen lines')
})

test('nothing valid marks the question as not suggested', async () => {
  const w = world({ chat: async () => call({ rules: [] }) })
  assert.equal(await afterAnswer({ gw: w.gw, token: 's', row: ROW, localChat: w.localChat }), false)
  assert.ok(!w.calls.some((c) => c.path.startsWith('/data/rule_suggestions')))
  assert.deepEqual(w.calls.find((c) => c.method === 'PATCH').body, { rule_suggested: false })
})

test('a question that is not from the pre-check asks no model', async () => {
  const w = world({ chat: async () => { throw new Error('asked') } })
  for (const row of [{ ...ROW, context: { serviceCode: '1.004873' } }, { ...ROW, drafted_by: null }, { ...ROW, context: { precheck: ROW.context.precheck } }]) {
    assert.equal(await afterAnswer({ gw: w.gw, token: 's', row, localChat: w.localChat }), false)
  }
  assert.equal(w.seen.length + w.calls.length, 0)
})
