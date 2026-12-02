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
import { addOption, withKeptOption, linesOf, optionsFromBox, usesOption, ruleOrigin, otherGroup, addCondition, addFact, localProblems, factInUse, optionsFromLines, removeFact, setFact, addThen, conditionsOf, emptyRule, keyFromName, newOp, nextRuleId, removeCondition, removeThen, setBasis, setConditionFact, setMode, setThen, toggleConditionValue, whenMode } from './ruleEdit.js'

const FACT = { id: 'tinh-trang', options: [{ value: 'chua' }, { value: 'ly-hon' }, { value: 'chet' }] }
const OTHER = { id: 'cap-lai', options: [{ value: 'khong' }, { value: 'co' }] }

test('emptyRule starts with no conditions, no actions and an empty basis', () => {
  assert.deepEqual(emptyRule('r1'), { id: 'r1', when: { any: [] }, then: [], basis: { article: '', quote: '' } })
  assert.notEqual(emptyRule('a').when, emptyRule('b').when)
})

test('addCondition adds a condition on the first option and does not touch the old rule', () => {
  const rule = emptyRule('r1')
  const next = addCondition(rule, FACT)
  assert.deepEqual(next.when, { any: [{ fact: 'tinh-trang', in: ['chua'] }] })
  assert.deepEqual(rule.when, { any: [] })
})

test('removeCondition keeps the rule valid shape', () => {
  let rule = addCondition(addCondition(emptyRule('r1'), FACT), OTHER)
  rule = removeCondition(rule, 0)
  assert.deepEqual(rule.when, { any: [{ fact: 'cap-lai', in: ['khong'] }] })
  rule = removeCondition(rule, 0)
  assert.deepEqual(rule.when, { any: [] })
  assert.ok(Array.isArray(rule.when.any) && rule.when.all === undefined)
  assert.deepEqual(Object.keys(rule).sort(), ['basis', 'id', 'then', 'when'])
  // The same for a rule in VÀ mode.
  const all = removeCondition(setMode(addCondition(emptyRule('r2'), FACT), 'all'), 0)
  assert.deepEqual(all.when, { all: [] })
  assert.deepEqual(removeCondition(all, 5).when, { all: [] })
})

test('setMode moves the conditions between any and all', () => {
  const rule = addCondition(addCondition(emptyRule('r1'), FACT), OTHER)
  const all = setMode(rule, 'all')
  assert.equal(whenMode(all), 'all')
  assert.deepEqual(all.when, { all: conditionsOf(rule) })
  assert.equal(whenMode(setMode(all, 'any')), 'any')
  assert.equal(whenMode(emptyRule('r3')), 'any')
})

test('a condition keeps at least one value, and a new question starts from its first option', () => {
  let rule = addCondition(emptyRule('r1'), FACT)
  rule = toggleConditionValue(rule, 0, 'chet')
  assert.deepEqual(conditionsOf(rule)[0].in, ['chua', 'chet'])
  rule = toggleConditionValue(toggleConditionValue(rule, 0, 'chua'), 0, 'chet')
  assert.deepEqual(conditionsOf(rule)[0].in, ['chet'], 'the last value stays')
  assert.deepEqual(conditionsOf(setConditionFact(rule, 0, OTHER))[0], { fact: 'cap-lai', in: ['khong'] })
})

test('setThen replaces one action; addThen and removeThen add and drop one', () => {
  let rule = addThen(emptyRule('r1'), newOp('add-doc'))
  rule = addThen(rule, newOp('note'))
  rule = setThen(rule, 0, { op: 'add-doc', doc: { key: 'ly-hon', name: 'Giấy ly hôn', docType: 'quyet-dinh-ly-hon', required: true } })
  assert.deepEqual(rule.then.map((o) => o.op), ['add-doc', 'note'])
  assert.equal(rule.then[0].doc.key, 'ly-hon')
  assert.deepEqual(removeThen(rule, 1).then.map((o) => o.op), ['add-doc'])
})

test('newOp starts a key action on the first document and leaves the key empty when there is none', () => {
  assert.deepEqual(newOp('remove-doc', [{ key: 'cu-tru' }]), { op: 'remove-doc', key: 'cu-tru' })
  assert.deepEqual(newOp('require-doc'), { op: 'require-doc', key: '' })
})

test('setBasis changes the article or the quote and keeps the other', () => {
  const rule = setBasis(setBasis(emptyRule('r1'), { article: 'nd-123-2015/dieu-22' }), { quote: 'một đoạn trích' })
  assert.deepEqual(rule.basis, { article: 'nd-123-2015/dieu-22', quote: 'một đoạn trích' })
})

test('nextRuleId never repeats an id in use', () => {
  assert.equal(nextRuleId([]), 'quy-tac-1')
  assert.equal(nextRuleId([{ id: 'quy-tac-2' }, { id: 'ly-hon' }]), 'quy-tac-3')
  assert.equal(nextRuleId([{ id: 'quy-tac-2' }]), 'quy-tac-3')
})

test('keyFromName makes an ascii key and avoids taken ones', () => {
  assert.equal(keyFromName('Giấy chứng minh ly hôn'), 'giay-chung-minh-ly-hon')
  assert.equal(keyFromName('Đơn xin', ['don-xin']), 'don-xin-2')
  assert.equal(keyFromName('  ', []), 'giay-to')
})

test('addFact names the new question apart from the ones there and removeFact refuses a question a rule asks', () => {
  const base = { facts: [], rules: [] }
  const one = addFact(base)
  const two = addFact(one)
  assert.deepEqual(two.facts.map((f) => f.id), ['cau-hoi', 'cau-hoi-2'])
  assert.deepEqual(base.facts, [])
  const used = { ...setFact(one, 0, { question: 'Bạn đã kết hôn chưa?' }), rules: [addCondition(emptyRule('r1'), { id: 'cau-hoi', options: [{ value: 'a' }] })] }
  assert.equal(factInUse(used, 'cau-hoi'), true)
  assert.equal(removeFact(used, 0), used)
  assert.deepEqual(removeFact(two, 1).facts.map((f) => f.id), ['cau-hoi'])
})

test('optionsFromLines keeps the value of an answer whose label stays and makes new ones from the label', () => {
  const before = [{ value: 'ly-hon', label: 'Đã ly hôn' }, { value: 'chua', label: 'Chưa từng' }]
  assert.deepEqual(optionsFromLines('Chưa từng\n\n Đã ly hôn \nVợ/chồng đã mất\nChưa từng', before), [
    { value: 'chua', label: 'Chưa từng' }, { value: 'ly-hon', label: 'Đã ly hôn' }, { value: 'vo-chong-da-mat', label: 'Vợ/chồng đã mất' },
  ])
  assert.deepEqual(optionsFromLines('', before), [])
})

test('localProblems names each gap once, by the position of the rule', () => {
  const rule = emptyRule('r1')
  const facts = [{ id: 'a', question: '', options: [{ value: 'x', label: 'X' }] }]
  assert.deepEqual(localProblems({ facts, rules: [rule] }), [
    'Quy tắc 1: chưa có việc nào ở phần THÌ', 'Quy tắc 1: chưa chọn điều luật làm căn cứ', 'Quy tắc 1: chưa có đoạn trích',
    'Sự kiện 1: chưa có câu hỏi', 'Sự kiện 1: cần ít nhất hai lựa chọn',
  ])
  const full = setBasis(addThen(rule, newOp('note')), { article: 'a/dieu-1', quote: 'x' })
  assert.deepEqual(localProblems({ facts: [], rules: [full] }), ['Quy tắc 1: ghi chú còn trống'])
})

test('editing one condition group keeps the other', () => {
  const both = { ...emptyRule('r1'), when: { any: [{ fact: 'a', in: ['x'] }], all: [{ fact: 'b', in: ['y'] }] } }
  const added = addCondition(both, FACT)
  assert.deepEqual(added.when.all, [{ fact: 'b', in: ['y'] }])
  assert.equal(added.when.any.length, 2)
  assert.deepEqual(removeCondition(both, 0).when, { any: [], all: [{ fact: 'b', in: ['y'] }] })
  assert.deepEqual(toggleConditionValue(both, 0, 'z').when.all, both.when.all)
  assert.deepEqual(otherGroup(both), { mode: 'all', list: [{ fact: 'b', in: ['y'] }] })
  assert.equal(setMode(both, 'all'), both, 'moving would merge the groups, so it is refused')
  assert.equal(otherGroup(emptyRule('r2')), null)
})

test('an option keeps its origin when the labels are edited', () => {
  const before = [{ value: 'a', label: 'A', from: 'HD-1' }, { value: 'b', label: 'B' }]
  assert.deepEqual(optionsFromLines('A\nB\nC', before), [{ value: 'a', label: 'A', from: 'HD-1' }, { value: 'b', label: 'B' }, { value: 'c', label: 'C' }])
})

// The box was filled with SHOWN; ARRIVED was then kept from a proposal, so the question holds one answer the box may not show.
const SHOWN = [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]
const ARRIVED = { value: 'moi', label: 'Mới', from: 'HD-1' }
const NOW_HELD = [...SHOWN, ARRIVED]

test('linesOf writes one answer per line, the text optionsFromLines reads back', () => {
  assert.equal(linesOf(NOW_HELD), 'A\nB\nMới')
  assert.deepEqual(optionsFromLines(linesOf(NOW_HELD), NOW_HELD), NOW_HELD)
  assert.equal(linesOf([]), '')
})

test('an options box left untouched changes nothing, even when the question gained an option meanwhile', () => {
  assert.equal(optionsFromBox('A\nB', SHOWN, NOW_HELD), NOW_HELD)
  assert.equal(optionsFromBox('A\nB', SHOWN, SHOWN), SHOWN)
  // Two answers may read alike; passing through the box must not merge them.
  const alike = [{ value: 'a', label: 'A' }, { value: 'a-2', label: 'A' }]
  assert.equal(optionsFromBox('A\nA', alike, alike), alike)
})

test('lines typed while an option arrived are read as typed and the arrived option stays', () => {
  assert.deepEqual(optionsFromBox('A\nB sửa\nC', SHOWN, NOW_HELD), [{ value: 'a', label: 'A' }, { value: 'b-sua', label: 'B sửa' }, { value: 'c', label: 'C' }, ARRIVED])
})

test('typing the label of the arrived option does not add it twice', () => {
  assert.deepEqual(optionsFromBox('Mới\nA', SHOWN, NOW_HELD), [ARRIVED, { value: 'a', label: 'A' }])
})

test('a line removed from a box that showed its option removes the option', () => {
  assert.deepEqual(optionsFromBox('A\nB', NOW_HELD, NOW_HELD), SHOWN)
})

test('addOption adds once and leaves the set it was given untouched', () => {
  const set = { facts: [{ id: 'f', options: [{ value: 'a', label: 'A' }] }], rules: [] }
  const next = addOption(set, { fact: 'f', value: 'b', label: 'B', from: 'HD-1' })
  assert.deepEqual(next.facts[0].options.at(-1), { value: 'b', label: 'B', from: 'HD-1' })
  assert.equal(set.facts[0].options.length, 1)
  assert.equal(addOption(next, { fact: 'f', value: 'b', label: 'B' }), next)
  assert.equal(addOption(set, { fact: 'none', value: 'b', label: 'B' }), set)
})

test('withKeptOption adds the option as the server gave it and names its id by the group it came from', () => {
  const set = { facts: [{ id: 'f', options: [{ value: 'a', label: 'A' }] }], rules: [] }
  const kept = withKeptOption(set, { source: 'HD-1', option: { fact: 'f', value: 'b', label: 'B', from: 'id-1' } })
  assert.deepEqual(kept.ruleSet.facts[0].options.at(-1), { value: 'b', label: 'B', from: 'id-1' })
  assert.deepEqual(kept.origin, { 'id-1': 'HD-1' })
  assert.equal(set.facts[0].options.length, 1)
  // An option that names no question has nothing to name.
  const bare = withKeptOption(set, { source: 'HD-1', option: { fact: 'f', value: 'b', label: 'B' } })
  assert.deepEqual(bare.ruleSet.facts[0].options.at(-1), { value: 'b', label: 'B' })
  assert.deepEqual(bare.origin, {})
})

test('usesOption sees the option in "any" and in "all"', () => {
  const o = { fact: 'f', value: 'b' }
  assert.equal(usesOption({ when: { any: [{ fact: 'f', in: ['a', 'b'] }] } }, o), true)
  assert.equal(usesOption({ when: { all: [{ fact: 'f', in: ['b'] }] } }, o), true)
  assert.equal(usesOption({ when: { any: [{ fact: 'g', in: ['b'] }] } }, o), false)
  assert.equal(usesOption({ when: { any: [{ fact: 'f', in: ['a'] }] } }, o), false)
})

test('ruleOrigin shows a code and never an id', () => {
  const id = '3f2c1b8e-0000-4000-8000-000000000001'
  const facts = [{ id: 'f', options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B', from: id }, { value: 'c', label: 'C', from: 'constructor' }] }]
  const uses = (...values) => ({ when: { any: [{ fact: 'f', in: values }] } })
  assert.equal(ruleOrigin(uses('a', 'b'), facts, { [id]: 'HD-9' }), 'HD-9')
  assert.equal(ruleOrigin(uses('a'), facts, { [id]: 'HD-9' }), null)
  // With no name for the id there is nothing to show.
  assert.equal(ruleOrigin(uses('b'), facts), null)
  assert.equal(ruleOrigin(uses('b'), facts, {}), null)
  assert.equal(ruleOrigin(uses('c'), facts, {}), null)
  // An option that cannot be named does not hide one that can.
  assert.equal(ruleOrigin(uses('c', 'b'), facts, { [id]: 'HD-9' }), 'HD-9')
})
