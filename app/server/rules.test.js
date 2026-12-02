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
import { readFileSync, readdirSync } from 'node:fs'
import { evaluateChecklist, firedRules, isNote, nextQuestion, validateRuleSet } from './rules.js'

const data = new URL('../data/', import.meta.url)
const read = (path) => JSON.parse(readFileSync(new URL(path, data), 'utf8'))
const service = read('services/1.004873.jsonld')
const ruleSet = read('rules/1.004873.json')
const docTypes = read('doc-types.json')

function loadArticles() {
  const articles = {}
  for (const file of readdirSync(new URL('laws/', data))) {
    const law = read(`laws/${file}`)
    for (const a of law.articles) articles[`${law.slug}/dieu-${a.number}`] = a
  }
  return articles
}
const articles = loadArticles()

const divorced = { 'tinh-trang-truoc': 'ly-hon', 'cap-lai': 'khong', 'uy-quyen': 'tu-nop' }

test('divorced citizen needs the divorce decision', () => {
  const c = evaluateChecklist({ service, ruleSet, facts: divorced })
  assert.ok(c.items.some((i) => i.key === 'thong-tin-ly-hon' && i.required === 'yes' && i.status === 'missing'))
  assert.deepEqual(c.missingFacts, [])
  assert.equal(c.fee.amount, 4000)
})

test('fired rules are those whose condition holds, in the order of the set', () => {
  const ids = (facts) => firedRules(ruleSet, facts).map((r) => r.id)
  assert.deepEqual(ids({ 'uy-quyen': 'uy-quyen', 'cap-lai': 'co', 'tinh-trang-truoc': 'ly-hon' }), ['ly-hon', 'cap-lai', 'uy-quyen'])
  assert.deepEqual(ids({ 'tinh-trang-truoc': 'chua', 'cap-lai': null }), [], 'false and unknown both stay out')
  assert.deepEqual(ids(undefined), [])
  assert.deepEqual(firedRules(null, divorced), [])
})

test('unknown fact is reported, rule not applied', () => {
  const c = evaluateChecklist({ service, ruleSet, facts: { 'cap-lai': 'khong', 'uy-quyen': 'tu-nop' } })
  assert.deepEqual(c.missingFacts, ['tinh-trang-truoc'])
  assert.ok(!c.items.some((i) => i.key === 'thong-tin-ly-hon'))
})

test('confirmed photo ticks the matching item', () => {
  const c = evaluateChecklist({ service, ruleSet, facts: divorced, confirmed: [{ docType: 'quyet-dinh-ly-hon', source: 'anh-1' }] })
  const item = c.items.find((i) => i.key === 'thong-tin-ly-hon')
  assert.equal(item.status, 'have')
  assert.equal(item.source, 'anh-1')
})

test('downloaded declaration ticks to-khai', () => {
  const c = evaluateChecklist({ service, ruleSet, facts: divorced, confirmed: [{ docType: 'to-khai', source: 'tai-xuong' }] })
  assert.equal(c.items.find((i) => i.key === 'to-khai').status, 'have')
})

test('residence document stays maybe with its condition', () => {
  const c = evaluateChecklist({ service, ruleSet, facts: divorced })
  const item = c.items.find((i) => i.key === 'xac-nhan-cu-tru')
  assert.equal(item.required, 'maybe')
  assert.equal(item.status, 'maybe')
  assert.match(item.condition, /Cơ sở dữ liệu quốc gia về dân cư/)
})

test('rules raise optional documents to required', () => {
  const c = evaluateChecklist({ service, ruleSet, facts: { 'tinh-trang-truoc': 'chua', 'cap-lai': 'co', 'uy-quyen': 'uy-quyen' } })
  for (const key of ['xac-nhan-hon-nhan-cu', 'van-ban-uy-quyen']) {
    assert.equal(c.items.find((i) => i.key === key).required, 'yes')
  }
})

test('requiredDone counts only required items', () => {
  const c = evaluateChecklist({
    service,
    ruleSet,
    facts: divorced,
    confirmed: [{ docType: 'can-cuoc', source: 'anh-1' }, { docType: 'xac-nhan-cu-tru', source: 'anh-2' }],
  })
  assert.equal(c.requiredTotal, 3)
  assert.equal(c.requiredDone, 1)
})

test('fee, time, place and validity come from the service', () => {
  const c = evaluateChecklist({ service, ruleSet, facts: divorced })
  assert.equal(c.time.iso, 'P3D')
  assert.match(c.fee.exemptNote, /^Miễn/)
  assert.match(c.validity, /^6 tháng/)
  assert.match(c.place, /UBND cấp xã/)
  assert.ok(c.citations.includes('nd-123-2015/dieu-22'))
})

test('place for a bat-ky procedure says any commune', () => {
  const chungThuc = read('services/2.000815.jsonld')
  const c = evaluateChecklist({ service: chungThuc, ruleSet: { facts: [], rules: [] }, facts: {} })
  assert.match(c.place, /bất kỳ phường\/xã nào/)
  assert.ok(!c.place.includes('nơi cư trú của người yêu cầu'))
})

test('place names an unmapped jurisdiction instead of dropping it', () => {
  const c = evaluateChecklist({ service: { ...service, 'x:jurisdiction': 'la' }, ruleSet, facts: {} })
  assert.match(c.place, /nơi nộp chưa xác định: la/)
})

test('nextQuestion asks facts in declared order and stops when all known', () => {
  assert.equal(nextQuestion(ruleSet, {}).id, 'tinh-trang-truoc')
  assert.equal(nextQuestion(ruleSet, { 'tinh-trang-truoc': 'chua' }).id, 'cap-lai')
  assert.equal(nextQuestion(ruleSet, { 'tinh-trang-truoc': 'chua', 'cap-lai': 'khong' }).id, 'uy-quyen')
  assert.equal(nextQuestion(ruleSet, divorced), null)
})

test('validateRuleSet rejects a paraphrased quote', () => {
  const bad = structuredClone(ruleSet)
  bad.rules[0].basis.quote = bad.rules[0].basis.quote.replace('ly hôn', 'chia tay')
  const errors = validateRuleSet(bad, { service, articles, docTypes })
  assert.ok(errors.some((e) => e.includes('Đoạn trích không khớp nguyên văn điều luật')))
})

test('validateRuleSet rejects add and remove of the same key under the same condition', () => {
  const bad = structuredClone(ruleSet)
  const twin = structuredClone(bad.rules[0])
  twin.id = 'ly-hon-bo'
  twin.then = [{ op: 'remove-doc', key: 'thong-tin-ly-hon' }]
  bad.rules.push(twin)
  const errors = validateRuleSet(bad, { service, articles, docTypes })
  assert.ok(errors.some((e) => e.includes('cùng điều kiện')))
})

test('validateRuleSet rejects unknown facts, options, keys and doc types', () => {
  const bad = structuredClone(ruleSet)
  bad.rules[0].when.any.push({ fact: 'khong-co', in: ['x'] }, { fact: 'cap-lai', in: ['sai'] })
  bad.rules[0].then[0].doc.docType = 'loai-la'
  bad.rules[2].then[0].key = 'khong-co-key'
  const errors = validateRuleSet(bad, { service, articles, docTypes }).join('\n')
  for (const part of ['"khong-co" chưa được khai báo', 'không có lựa chọn "sai"', '"loai-la"', '"khong-co-key"']) {
    assert.ok(errors.includes(part), part)
  }
})

test('validateRuleSet accepts the seeded 1.004873 rules', () => {
  assert.deepEqual(validateRuleSet(ruleSet, { service, articles, docTypes }), [])
})

const marriage = read('services/1.000894.jsonld')
const NOTE_KEY = 'khong-uy-quyen'

test('a documentsRequired entry marked x:kind note is a note of the sheet, not a paper', () => {
  const entry = marriage.documentsRequired.find((d) => d.key === NOTE_KEY)
  assert.equal(isNote(entry), true)
  const c = evaluateChecklist({ service: marriage })
  assert.equal(c.items.find((i) => i.key === NOTE_KEY), undefined)
  assert.deepEqual(c.items.map((i) => i.key), ['to-khai', 'can-cuoc', 'xac-nhan-cu-tru'])
  assert.deepEqual(c.notes, [{ text: entry.name }])
  assert.equal(c.requiredTotal, 2)
})

test('a note keeps its basis when it has one, and comes before the notes of the rules', () => {
  const svc = { ...marriage, documentsRequired: [
    { key: 'to-khai', name: 'Tờ khai', docType: 'to-khai', required: true },
    { key: 'luu-y', name: 'Hai bên cùng có mặt', docType: null, required: false, 'x:kind': 'note', basis: { article: 'luat-ho-tich-2014/dieu-18' } },
  ] }
  const rules = { facts: [], rules: [{ id: 'r1', when: {}, then: [{ op: 'note', text: 'Ghi chú của quy tắc' }], basis: { article: 'a/dieu-1' } }] }
  const c = evaluateChecklist({ service: svc, ruleSet: rules })
  assert.deepEqual(c.items.map((i) => i.key), ['to-khai'])
  assert.deepEqual(c.notes, [
    { text: 'Hai bên cùng có mặt', basis: { article: 'luat-ho-tich-2014/dieu-18' } },
    { text: 'Ghi chú của quy tắc', basis: { article: 'a/dieu-1' } },
  ])
})

test('isNote is true only for the explicit marker, never for a paper without a type', () => {
  assert.equal(isNote({ key: 'ban-chinh', docType: null, required: true }), false)
  assert.equal(isNote({ key: 'x', 'x:kind': 'paper' }), false)
  assert.equal(isNote(undefined), false)
})

test('validateRuleSet refuses a rule that requires or removes a note', () => {
  const rules = { facts: [], rules: [{ id: 'r1', when: {}, then: [{ op: 'require-doc', key: NOTE_KEY }], basis: { article: 'none' } }] }
  const errors = validateRuleSet(rules, { service: marriage, articles: {} })
  assert.ok(errors.includes(`Quy tắc r1: giấy tờ "${NOTE_KEY}" không có trong hồ sơ của thủ tục`), errors.join('\n'))
})

const typeNames = new Map(docTypes.map((t) => [t.code, t.name]))
const rowOf = (c, key) => c.items.find((i) => i.key === key)

test('a row takes its short name from x:shortName', () => {
  const c = evaluateChecklist({ service: marriage, typeNames })
  const row = rowOf(c, 'can-cuoc')
  assert.equal(row.title, 'Căn cước của hai bên nam, nữ (bản chính)')
  assert.equal(row.name, marriage.documentsRequired.find((d) => d.key === 'can-cuoc').name)
})

test('a row without a short name falls back to the type name, then to the full name', () => {
  const c = evaluateChecklist({ service: marriage, typeNames })
  assert.equal(rowOf(c, 'xac-nhan-cu-tru').title, 'Giấy xác nhận thông tin về cư trú')
  const svc = { ...marriage, documentsRequired: [{ key: 'tu-do', name: 'Một giấy không có loại', docType: null, required: true }] }
  assert.equal(rowOf(evaluateChecklist({ service: svc, typeNames }), 'tu-do').title, 'Một giấy không có loại')
  assert.equal(rowOf(evaluateChecklist({ service: svc }), 'tu-do').title, 'Một giấy không có loại')
})

test('a paper added by a rule takes its title by the same order', () => {
  const rules = { facts: [], rules: [{ id: 'r1', when: {}, basis: { article: 'a/dieu-1' }, then: [
    { op: 'add-doc', doc: { key: 'a', name: 'Đầy đủ A', docType: 'van-ban-uy-quyen', 'x:shortName': 'Ngắn A' } },
    { op: 'add-doc', doc: { key: 'b', name: 'Đầy đủ B', docType: 'van-ban-uy-quyen' } },
    { op: 'add-doc', doc: { key: 'c', name: 'Đầy đủ C' } },
  ] }] }
  const c = evaluateChecklist({ service: marriage, ruleSet: rules, typeNames })
  assert.deepEqual(['a', 'b', 'c'].map((k) => rowOf(c, k).title), ['Ngắn A', 'Văn bản ủy quyền', 'Đầy đủ C'])
})

test('only a typed paper other than the form can be photographed', () => {
  const c = evaluateChecklist({ service: marriage, typeNames })
  assert.equal(rowOf(c, 'can-cuoc').canPhoto, true)
  assert.equal(rowOf(c, 'to-khai').canPhoto, false)
  const chungThuc = evaluateChecklist({ service: read('services/2.000815.jsonld'), typeNames })
  assert.equal(rowOf(chungThuc, 'ban-chinh').canPhoto, false)
  assert.equal(rowOf(evaluateChecklist({ service: marriage }), 'can-cuoc').canPhoto, false)
})

test('a manual tick counts as have with its own source', () => {
  const svc = read('services/2.000815.jsonld')
  const before = evaluateChecklist({ service: svc, typeNames })
  const c = evaluateChecklist({ service: svc, typeNames, ticked: ['ban-chinh'] })
  assert.equal(rowOf(c, 'ban-chinh').status, 'have')
  assert.equal(rowOf(c, 'ban-chinh').source, 'tu-danh-dau')
  assert.equal(c.requiredDone, before.requiredDone + 1)
})

test('a confirmed photo wins over a manual tick', () => {
  const c = evaluateChecklist({ service: marriage, typeNames, ticked: ['can-cuoc'], confirmed: [{ docType: 'can-cuoc', source: 'anh-1' }] })
  assert.equal(rowOf(c, 'can-cuoc').status, 'have')
  assert.equal(rowOf(c, 'can-cuoc').source, 'anh-1')
})

test('a tick for a paper the procedure does not ask for is ignored', () => {
  const before = evaluateChecklist({ service: marriage, typeNames })
  const c = evaluateChecklist({ service: marriage, typeNames, ticked: ['khong-co-giay-nay', 'khong-uy-quyen'] })
  assert.deepEqual(c.items, before.items)
  assert.equal(c.requiredDone, before.requiredDone)
})

test('an optional paper whose rule is known not to apply is not listed', () => {
  const c = evaluateChecklist({ service, ruleSet, facts: divorced }) // cap-lai: khong, uy-quyen: tu-nop
  assert.ok(!c.items.some((i) => i.key === 'xac-nhan-hon-nhan-cu'))
  assert.ok(!c.items.some((i) => i.key === 'van-ban-uy-quyen'))
})

test('an optional paper stays while the fact of its rule is unknown', () => {
  const c = evaluateChecklist({ service, ruleSet, facts: { 'tinh-trang-truoc': 'ly-hon' } })
  assert.ok(c.items.some((i) => i.key === 'xac-nhan-hon-nhan-cu' && i.required === 'maybe'))
  assert.ok(c.items.some((i) => i.key === 'van-ban-uy-quyen' && i.required === 'maybe'))
})

test('an optional paper no rule names stays', () => {
  const c = evaluateChecklist({ service, ruleSet, facts: divorced })
  assert.ok(c.items.some((i) => i.required === 'maybe'), 'the residence paper is asked by no rule')
})
