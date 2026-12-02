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
import { answerPath, itemPath, originOf, pathText, ruleOfItem } from './basisPath.js'
import { ruleSentence } from './publicRules.js'
import { evaluateChecklist, firedRules } from './rules.js'

const data = new URL('../data/', import.meta.url)
const read = (path) => JSON.parse(readFileSync(new URL(path, data), 'utf8'))
const service = read('services/1.004873.jsonld')
const seeded = read('rules/1.004873.json')

const QID = '3f2b8c1a-9d4e-4f6b-8a2c-1e5d7b9c0a11'
const OTHER_QID = '7a1c9e30-2b4d-4c8f-9e6a-5d3b1f8a2c44'
const FACT = 'tinh-trang-truoc'
const KEY = 'trich-luc-ly-hon'
const QUOTE = 'Công dân Việt Nam đã ly hôn ở nước ngoài thì phải ghi vào Sổ hộ tịch'

const addPaper = (key, name) => ({ op: 'add-doc', doc: { key, name, required: true } })
const abroad = {
  id: 'ly-hon-nuoc-ngoai',
  when: { any: [{ fact: FACT, in: ['ly-hon-nuoc-ngoai'] }] },
  then: [addPaper(KEY, 'Trích lục ghi chú ly hôn')],
  basis: { article: 'luat-ho-tich-2014/dieu-37', quote: QUOTE },
}

// The seeded set after an officer kept one option from an answered question and wrote a rule on it.
const learned = ({ from = QID, rules = [abroad], extra = [] } = {}) => ({
  ...seeded,
  facts: seeded.facts.map((f) => (f.id === FACT
    ? { ...f, options: [...f.options, { value: 'ly-hon-nuoc-ngoai', label: 'Đã ly hôn ở nước ngoài', from }, ...extra] }
    : f)),
  rules: [...seeded.rules, ...rules],
})

const FACTS = { [FACT]: 'ly-hon-nuoc-ngoai', 'cap-lai': 'khong', 'uy-quyen': 'tu-nop' }
const ENTRY = { id: 'KT-0042', title: 'Ly hôn ở nước ngoài', approvedAt: '2026-12-09T01:00:00Z' }
const NOW = new Date('2026-12-09T05:00:00Z')

const path = (changes = {}) => {
  const { key, ...args } = {
    key: KEY,
    service,
    ruleSet: learned(),
    facts: FACTS,
    knowledge: new Map([[QID, ENTRY]]),
    approvals: { rulesAt: '2026-12-08T18:00:00Z' },
    now: NOW,
    ...changes,
  }
  return itemPath({ rule: ruleOfItem(firedRules(args.ruleSet, args.facts), key), ...args })
}
const kinds = (steps) => steps.map((s) => s.kind)

test('a file path runs from the answer to the approved entry', () => {
  const steps = path()
  assert.deepEqual(kinds(steps), ['answer', 'service', 'rule', 'article', 'knowledge'])
  assert.deepEqual(steps, [
    { kind: 'answer', label: 'Đã ly hôn ở nước ngoài' },
    { kind: 'service', code: '1.004873', name: 'Cấp Giấy xác nhận tình trạng hôn nhân' },
    {
      kind: 'rule',
      text: 'Khi Đã ly hôn ở nước ngoài (Trước đây bạn đã từng kết hôn chưa?) thì thêm giấy tờ: Trích lục ghi chú ly hôn',
      approvedOn: '2026-12-09',
    },
    { kind: 'article', id: 'luat-ho-tich-2014/dieu-37', quote: QUOTE },
    { kind: 'knowledge', id: 'KT-0042', title: 'Ly hôn ở nước ngoài', approvedOn: '2026-12-09', today: true },
  ])
})

test('an option without a known entry ends the path at the article', () => {
  const upToArticle = ['answer', 'service', 'rule', 'article']
  assert.deepEqual(kinds(path({ knowledge: new Map() })), upToArticle)
  assert.deepEqual(kinds(path({ knowledge: new Map([[OTHER_QID, ENTRY]]) })), upToArticle)
  for (const broken of [{ id: QID }, { approvedAt: null }, { approvedAt: 'hôm qua' }]) {
    assert.deepEqual(kinds(path({ knowledge: new Map([[QID, { ...ENTRY, ...broken }]]) })), upToArticle, JSON.stringify(broken))
  }
})

test('a link without its proof is dropped', () => {
  assert.deepEqual(kinds(path({ service: { ...service, name: undefined } })), ['answer', 'rule', 'article', 'knowledge'])
  const noArticle = learned({ rules: [{ ...abroad, basis: undefined }] })
  assert.deepEqual(kinds(path({ ruleSet: noArticle })), ['answer', 'service', 'rule', 'knowledge'])
  const noQuote = learned({ rules: [{ ...abroad, basis: { article: abroad.basis.article } }] })
  assert.deepEqual(path({ ruleSet: noQuote })[3], { kind: 'article', id: abroad.basis.article })
  const always = learned({ rules: [{ ...abroad, when: {} }] })
  assert.deepEqual(kinds(path({ ruleSet: always })), ['service', 'rule', 'article'])
})

test('only the option the citizen chose gives an origin', () => {
  const settled = { value: 'hoa-giai', label: 'Hoà giải tại toà', from: OTHER_QID }
  const either = { ...abroad, when: { any: [{ fact: FACT, in: ['ly-hon', 'ly-hon-nuoc-ngoai', 'hoa-giai'] }] } }
  const ruleSet = learned({ rules: [either], extra: [settled] })
  const rule = ruleSet.rules.at(-1)
  assert.equal(originOf(rule, { [FACT]: 'ly-hon-nuoc-ngoai' }, ruleSet), QID)
  assert.equal(originOf(rule, { [FACT]: 'hoa-giai' }, ruleSet), OTHER_QID)
  assert.equal(originOf(rule, { [FACT]: 'ly-hon' }, ruleSet), null, 'a seeded option has no origin, whatever the others hold')
  assert.equal(originOf(rule, {}, ruleSet), null)
  const steps = path({ ruleSet, facts: { ...FACTS, [FACT]: 'ly-hon' } })
  assert.deepEqual(kinds(steps), ['answer', 'service', 'rule', 'article'])
  assert.equal(steps[0].label, 'Đã ly hôn')

  // Two conditions: the answer shown is the one the entry came from, not the first one the rule names.
  const both = { ...abroad, when: { all: [{ fact: 'cap-lai', in: ['khong'] }, { fact: FACT, in: ['ly-hon-nuoc-ngoai'] }] } }
  const chained = path({ ruleSet: learned({ rules: [both] }) })
  assert.equal(chained[0].label, 'Đã ly hôn ở nước ngoài')
  assert.equal(chained.at(-1).id, 'KT-0042')
})

test('a rule that did not fire is never in a path', () => {
  assert.equal(path({ facts: { ...FACTS, [FACT]: 'ly-hon' } }), null)
  assert.equal(path({ facts: {} }), null)
  assert.equal(path({ key: 'can-cuoc' }), null, 'a paper no rule touches has no path')
  assert.equal(path({ ruleSet: null }), null)
  const half = { ...abroad, id: 'chua-ro', when: { all: [{ fact: FACT, in: ['ly-hon-nuoc-ngoai'] }, { fact: 'chua-hoi', in: ['co'] }] }, basis: { article: 'nd-123-2015/dieu-2', quote: QUOTE } }
  assert.equal(path({ ruleSet: learned({ rules: [abroad, half] }) })[3].id, abroad.basis.article)
})

test('the last rule that adds the paper wins', () => {
  const later = { ...abroad, id: 'sau', basis: { article: 'nd-123-2015/dieu-22', quote: QUOTE } }
  const required = { ...abroad, id: 'bat-buoc', then: [{ op: 'require-doc', key: KEY }], basis: { article: 'nd-123-2015/dieu-23', quote: QUOTE } }
  for (const rules of [[abroad, later], [abroad, later, required], [required, abroad]]) {
    const ruleSet = learned({ rules })
    const item = evaluateChecklist({ service, ruleSet, facts: FACTS }).items.find((i) => i.key === KEY)
    const rule = ruleOfItem(firedRules(ruleSet, FACTS), KEY)
    assert.equal(rule.id, rules.at(-1).id)
    assert.equal(rule.basis.article, item.basis.article)
    assert.equal(path({ ruleSet })[3].id, item.basis.article)
  }
  assert.equal(ruleOfItem([abroad], 'can-cuoc'), null)
  assert.equal(ruleOfItem([{ ...abroad, then: [{ op: 'remove-doc', key: KEY }] }], KEY), null)
})

test('an entry approved at 23:50 in Vietnam is yesterday at 00:10', () => {
  const step = path({
    knowledge: new Map([[QID, { ...ENTRY, approvedAt: '2026-12-09T16:50:00Z' }]]),
    now: new Date('2026-12-09T17:10:00Z'),
  }).at(-1)
  assert.equal(step.today, false)
  assert.equal(step.approvedOn, '2026-12-09')
})

test('a seeded rule set has no approval day', () => {
  for (const approvals of [{ rulesAt: null }, undefined]) {
    const rule = path({ approvals }).find((s) => s.kind === 'rule')
    assert.ok(!('approvedOn' in rule))
  }
})

const cite = (id, label = id) => ({ id, uri: `https://example.vn/${id}`, label })
const SERVICE_CITE = cite('service:1.004873', 'Thủ tục Cấp Giấy xác nhận tình trạng hôn nhân')
const answered = (citations, changes = {}) => ({
  kind: 'answer',
  text: 'Cần trích lục ghi chú ly hôn [1].',
  citations,
  serviceCode: '1.004873',
  blocks: [{ type: 'basis', items: citations.map((c, i) => ({ n: i + 1, ...c, quote: `Đoạn trích của ${c.id}` })) }],
  ...changes,
})
const entryOf = (id, articles = [], changes = {}) => [id, {
  id,
  title: `Mục ${id}`,
  approvedAt: '2026-12-01T03:00:00Z',
  citations: [...articles.map((a) => ({ kind: 'law', id: a })), { kind: 'service', id: '1.004873' }],
  ...changes,
}]

test('an answer path holds the procedure, the articles its entries cite first, and the entries', () => {
  const result = answered([
    cite('area:26740'),
    cite('article:nd-123-2015/dieu-21'),
    cite('article:nd-123-2015/dieu-22#p1'),
    cite('article:nd-123-2015/dieu-22#p2'),
    cite('article:nd-123-2015/dieu-23'),
    cite('article:luat-ho-tich-2014/dieu-37'),
    SERVICE_CITE,
    cite('hoi-dap:KT-0042#p2'),
    cite('hoi-dap:KT-0042#p3'),
    cite('hoi-dap:KT-0007'),
    cite('hoi-dap:KT-0008'),
  ])
  const knowledge = new Map([
    entryOf('KT-0042', ['luat-ho-tich-2014/dieu-37', 'nd-123-2015/dieu-2']),
    entryOf('KT-0007', ['nd-123-2015/dieu-23'], { approvedAt: '2026-12-09T01:00:00Z' }),
    entryOf('KT-0008', ['nd-123-2015/dieu-21']),
  ])
  const quoted = (id, from = id) => ({ kind: 'article', id, quote: `Đoạn trích của article:${from}` })
  assert.deepEqual(answerPath({ result, knowledge, now: NOW }), [
    { kind: 'service', code: '1.004873', name: 'Cấp Giấy xác nhận tình trạng hôn nhân' },
    quoted('nd-123-2015/dieu-23'),
    quoted('luat-ho-tich-2014/dieu-37'),
    quoted('nd-123-2015/dieu-21'),
    { kind: 'knowledge', id: 'KT-0042', title: 'Mục KT-0042', approvedOn: '2026-12-01', today: false },
    { kind: 'knowledge', id: 'KT-0007', title: 'Mục KT-0007', approvedOn: '2026-12-09', today: true },
  ])
})

test('an answer path drops what the answer cannot prove', () => {
  const article = cite('article:nd-123-2015/dieu-22')
  const result = answered([article, cite('hoi-dap:KT-0042')], { blocks: [] })
  assert.deepEqual(answerPath({ result, knowledge: new Map([entryOf('KT-0042')]), now: NOW }).map((s) => s.kind), ['article', 'knowledge'])
  assert.deepEqual(answerPath({ result, knowledge: new Map([entryOf('KT-0042')]), now: NOW })[0], { kind: 'article', id: 'nd-123-2015/dieu-22' })
  assert.equal(answerPath({ result, knowledge: new Map(), now: NOW }), null, 'neither a procedure nor an entry')
  // A procedure whose name the answer does not carry is not a link.
  for (const citations of [[article], [article, cite('service:1.004873', 'Thủ tục 1.004873')], [article, cite('service:1.001193', 'Thủ tục Đăng ký khai sinh')]]) {
    assert.equal(answerPath({ result: answered(citations), knowledge: new Map(), now: NOW }), null)
  }
  // A procedure only cited, not the one the answer is about, is not a link either.
  assert.equal(answerPath({ result: answered([article, SERVICE_CITE], { serviceCode: undefined }), knowledge: new Map(), now: NOW }), null)
  assert.deepEqual(answerPath({ result: answered([article, SERVICE_CITE]), knowledge: new Map(), now: NOW }).map((s) => s.kind), ['service', 'article'])
})

test('an answer that names only a ward has no path', () => {
  const none = new Map()
  const ward = { kind: 'answer', text: 'Phường Bến Nghé nay thuộc Phường Sài Gòn.', citations: [cite('area:26740')], blocks: [] }
  assert.equal(answerPath({ result: ward, knowledge: none, now: NOW }), null)
  assert.equal(answerPath({ result: answered([SERVICE_CITE]), knowledge: none, now: NOW }), null, 'a procedure alone says nothing')
  for (const kind of ['clarify', 'no-basis']) {
    const result = answered([SERVICE_CITE, cite('article:nd-123-2015/dieu-22')], { kind })
    assert.equal(answerPath({ result, knowledge: none, now: NOW }), null, kind)
  }
})

test('no path carries a code, an id or a name', () => {
  const people = { code: 'HD-0001', questionId: QID, fileCode: 'PCB-ABCD', drafted_by: 'chuyenvien', approved_by: 'lanhdao', others: 'lời của lanhdao' }
  const entry = { ...ENTRY, ...people }
  const files = [QID, 'HD-0001'].map((from) => path({ ruleSet: learned({ from }), knowledge: new Map([[from, entry]]), approvals: { rulesAt: ENTRY.approvedAt, by: 'lanhdao' } }))
  for (const steps of files) assert.equal(steps.at(-1).id, 'KT-0042')
  // An entry that names itself by anything but its KT number is no entry.
  const unnamed = path({ knowledge: new Map([[QID, { ...entry, id: QID }]]) })
  const answer = answerPath({
    result: answered([SERVICE_CITE, { ...cite('hoi-dap:KT-0042'), ...people }], people),
    knowledge: new Map([entryOf('KT-0042', [], people)]),
    now: NOW,
  })
  const all = [...files, unnamed, answer]
  const said = JSON.stringify([all, all.map(pathText)])
  assert.doesNotMatch(said, /HD-|PCB-|[0-9a-f]{8}-[0-9a-f]{4}-|lanhdao|chuyenvien/)
})

test('a path reads as one sentence for each link', () => {
  assert.equal(pathText(path()), [
    'Bạn chọn «Đã ly hôn ở nước ngoài».',
    'Thủ tục Cấp Giấy xác nhận tình trạng hôn nhân.',
    'Quy tắc: Khi Đã ly hôn ở nước ngoài (Trước đây bạn đã từng kết hôn chưa?) thì thêm giấy tờ: Trích lục ghi chú ly hôn, Sở duyệt 09/12/2026.',
    'Căn cứ Điều 37.',
    'KT-0042: Ly hôn ở nước ngoài, Lãnh đạo Sở.',
    'Sở vừa duyệt hôm nay.',
  ].join(' '))
  assert.equal(pathText([
    { kind: 'article', id: 'nq-18-2026-hdnd-hcm/phu-luc' },
    { kind: 'rule', text: 'Khi mọi trường hợp thì lưu ý: Mang bản chính.' },
    { kind: 'knowledge', id: 'KT-0007', title: 'Nộp ở đâu?', approvedOn: '2026-12-01', today: false },
  ]), 'Căn cứ Phụ lục. Quy tắc: Khi mọi trường hợp thì lưu ý: Mang bản chính. KT-0007: Nộp ở đâu, Lãnh đạo Sở. Sở duyệt 01/12/2026.')
  assert.equal(pathText(null), '')
})

test('a rule sentence joins its consequences without the end mark of each', () => {
  const rule = { when: {}, then: [{ op: 'note', text: 'Mang theo Giấy.' }, { op: 'remove-doc', key: 'to-khai' }, { op: 'note', text: 'Hỏi lại?! ' }] }
  assert.equal(ruleSentence(rule, { documentsRequired: [{ key: 'to-khai', name: 'Tờ khai.' }] }, { facts: [] }), 'Khi mọi trường hợp thì lưu ý: Mang theo Giấy; bỏ giấy tờ: Tờ khai; lưu ý: Hỏi lại')
})

test('an entry without a title keeps its link and is read by its number', () => {
  const steps = path({ knowledge: new Map([[QID, { id: 'KT-0042', approvedAt: ENTRY.approvedAt }]]) })
  assert.deepEqual(steps.at(-1), { kind: 'knowledge', id: 'KT-0042', approvedOn: '2026-12-09', today: true })
  assert.match(pathText(steps), /KT-0042, Lãnh đạo Sở\. Sở vừa duyệt hôm nay\.$/)
})
