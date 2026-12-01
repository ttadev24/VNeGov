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
import { toBpmn, taskKey, stepOf, BRANCH_VAR } from './toBpmn.js'

const step = (id, kind, next = [], extra = {}) => ({ id, kind, title: `Bước ${id}`, lane: 'l', time: {}, next, ...extra })
const count = (xml, re) => (xml.match(re) ?? []).length

const straight = {
  lanes: [{ id: 'l', name: 'L', color: 0 }],
  steps: [
    step('s0', 'start', [{ to: 's1' }]),
    step('s1', 'task', [{ to: 's2' }]),
    step('s2', 'ai', [{ to: 'g1' }], { does: 'doc-giay' }),
    step('g1', 'gate', [{ to: 's9' }]),
    step('s9', 'end'),
  ],
}

const loop = {
  lanes: [{ id: 'l', name: 'L', color: 0 }],
  steps: [
    step('s1', 'start', [{ to: 's2' }]),
    step('s2', 'task', [{ to: 'g1' }]),
    step('g1', 'gate', [{ to: 's5', label: 'Đạt' }, { to: 's2', label: 'Chưa đạt: trả bổ sung' }]),
    step('s5', 'end'),
  ],
}

test('a straight line becomes start, user tasks and end', () => {
  const xml = toBpmn(straight, { key: 'thu-1.004873' })
  assert.equal(count(xml, /<startEvent/g), 1)
  assert.equal(count(xml, /<endEvent/g), 1)
  assert.equal(count(xml, /<userTask id="t-/g), 3)
  assert.match(xml, /<userTask id="t-s1" name="Bước s1"/)
  assert.match(xml, /process id="thu-1\.004873" [^>]*isExecutable="true"/)
  assert.match(xml, /<sequenceFlow id="f-s0-s1" sourceRef="e-s0" targetRef="t-s1"/)
  assert.match(xml, /<sequenceFlow id="f-g1-s9" sourceRef="t-g1" targetRef="e-s9"/)
  assert.equal(count(xml, /exclusiveGateway/g), 0)
})

test('a gate with two branches goes through an exclusive gateway on branch', () => {
  const xml = toBpmn(loop, { key: 'thu-1' })
  assert.equal(BRANCH_VAR, 'branch')
  assert.match(xml, /<exclusiveGateway id="x-g1"/)
  assert.match(xml, /<sequenceFlow id="f-g1-x" sourceRef="t-g1" targetRef="x-g1"/)
  assert.match(xml, /<sequenceFlow id="f-x-g1-s5" sourceRef="x-g1" targetRef="e-s5">\s*<conditionExpression xsi:type="tFormalExpression">\$\{branch == 's5'\}<\/conditionExpression>/)
  assert.match(xml, /<sequenceFlow id="f-x-g1-s2" sourceRef="x-g1" targetRef="t-s2">\s*<conditionExpression xsi:type="tFormalExpression">\$\{branch == 's2'\}<\/conditionExpression>/)
  assert.match(xml, /xmlns:xsi="http:\/\/www\.w3\.org\/2001\/XMLSchema-instance"/)
})

test('titles with markup are escaped', () => {
  const l = { ...straight, steps: straight.steps.map((s) => (s.id === 's1' ? { ...s, title: 'A & <B> "C"' } : s)) }
  assert.match(toBpmn(l, { key: 'k' }), /name="A &amp; &lt;B&gt; &quot;C&quot;"/)
})

test('the same luong gives the same xml', () => {
  assert.equal(toBpmn(loop, { key: 'k' }), toBpmn(structuredClone(loop), { key: 'k' }))
})

test('a step id that is not a safe name is refused', () => {
  const l = { ...straight, steps: [...straight.steps, step('a b', 'task')] }
  assert.throws(() => toBpmn(l, { key: 'k' }), new Error('bước có mã không hợp lệ: a b'))
})

test('a key that is not a safe process id is refused', () => {
  assert.throws(() => toBpmn(straight, { key: '1 "x' }), /khoá quy trình không hợp lệ/)
})

test('taskKey and stepOf are inverse', () => {
  assert.equal(taskKey('s5'), 't-s5')
  assert.equal(stepOf('t-s5'), 's5')
})

test('two edges from one step to the same target are refused', () => {
  const l = {
    lanes: [],
    steps: [
      step('s1', 'start', [{ to: 'g1' }]),
      step('g1', 'gate', [{ to: 's5', label: 'A' }, { to: 's5', label: 'B' }]),
      step('s5', 'end'),
    ],
  }
  assert.throws(() => toBpmn(l, { key: 'k' }), new Error('hai đường nối trùng mã: f-x-g1-s5'))
})

test('edges whose ids collide through hyphens are refused', () => {
  const l = {
    lanes: [],
    steps: [
      step('s', 'start', [{ to: 'a' }]),
      step('a', 'task', [{ to: 'b-c' }]),
      step('a-b', 'task', [{ to: 'c' }]),
      step('b-c', 'task', [{ to: 'c' }]),
      step('c', 'end'),
    ],
  }
  assert.throws(() => toBpmn(l, { key: 'k' }), new Error('hai đường nối trùng mã: f-a-b-c'))
})
