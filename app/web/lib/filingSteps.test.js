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
import { filingSteps, stepReady, stepKey } from './filingSteps.js'

const fields = [
  { id: 'kind', name: 'Loại', type: 'enum', writable: true, required: true, enumValues: [{ id: 'a', name: 'A' }] },
  { id: 'title', name: 'Nội dung', type: 'string', writable: true, required: true },
  { id: 'age', name: 'Tuổi', type: 'long', writable: true, required: true },
  { id: 'born', name: 'Ngày sinh', type: 'date', writable: true },
  { id: 'proof', name: 'Ảnh giấy tờ', type: 'string', writable: true, required: true },
  { id: 'initiator', name: 'Người nộp', type: 'string', writable: false },
]
const kinds = (steps) => steps.map((s) => s.kind)

test('a filing is story, ward, one step per writable field, then review and done', () => {
  const steps = filingSteps({ serviceChosen: true, wardKnown: false, fields })
  assert.deepEqual(kinds(steps), ['story', 'ward', 'field', 'field', 'field', 'field', 'field', 'review', 'done'])
  assert.deepEqual(steps.filter((s) => s.kind === 'field').map((s) => s.field.id), ['kind', 'title', 'age', 'born', 'proof'], 'the read-only field has no step')
})

test('choosing the procedure is a step only while none is chosen, and a known ward skips the ward step', () => {
  assert.deepEqual(kinds(filingSteps({ serviceChosen: false, wardKnown: true, fields: [] })), ['service', 'story', 'review', 'done'])
  assert.deepEqual(kinds(filingSteps({ serviceChosen: true, wardKnown: true, fields: [] })), ['story', 'review', 'done'])
})

test('every step has a key the flow can name it by', () => {
  const steps = filingSteps({ serviceChosen: true, wardKnown: false, fields })
  assert.deepEqual(steps.map(stepKey), ['story', 'ward', 'f:kind', 'f:title', 'f:age', 'f:born', 'f:proof', 'review', 'done'])
})

test('a required field is not ready while it is empty, blank or missing', () => {
  const [kind, title] = filingSteps({ serviceChosen: true, wardKnown: true, fields }).filter((s) => s.kind === 'field')
  for (const v of ['', '   ', undefined, null, Number.NaN]) assert.equal(stepReady(title, { values: { title: v }, wardCode: '' }), false, String(v))
  assert.equal(stepReady(title, { values: { title: 'Khai sinh' }, wardCode: '' }), true)
  assert.equal(stepReady(kind, { values: {}, wardCode: '' }), false)
  assert.equal(stepReady(kind, { values: { kind: 'a' }, wardCode: '' }), true)
})

test('zero is a real answer for a number', () => {
  const age = filingSteps({ serviceChosen: true, wardKnown: true, fields }).find((s) => s.field?.id === 'age')
  assert.equal(stepReady(age, { values: { age: 0 }, wardCode: '' }), true)
  assert.equal(stepReady(age, { values: { age: '' }, wardCode: '' }), false)
})

test('an optional field is always ready, and a required upload needs its key', () => {
  const steps = filingSteps({ serviceChosen: true, wardKnown: true, fields })
  const born = steps.find((s) => s.field?.id === 'born')
  const proof = steps.find((s) => s.field?.id === 'proof')
  assert.equal(stepReady(born, { values: {}, wardCode: '' }), true)
  assert.equal(stepReady(proof, { values: {}, wardCode: '' }), false)
  assert.equal(stepReady(proof, { values: { proof: '1b4e28ba-2fa1-11d2-883f-0016d3cca427/cmnd.pdf' }, wardCode: '' }), true)
})

test('the ward step needs a ward; the other steps never block', () => {
  const steps = filingSteps({ serviceChosen: false, wardKnown: false, fields: [] })
  const by = (kind) => steps.find((s) => s.kind === kind)
  assert.equal(stepReady(by('ward'), { values: {}, wardCode: '' }), false)
  assert.equal(stepReady(by('ward'), { values: {}, wardCode: '26740' }), true)
  for (const kind of ['service', 'story', 'review', 'done']) assert.equal(stepReady(by(kind), { values: {}, wardCode: '' }), true, kind)
})
