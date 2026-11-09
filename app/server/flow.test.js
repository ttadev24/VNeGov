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
import { flowShape, decisionsOf, decisionTargets, previousStep, stepRole, isAfterSign, RESERVED_STEPS, STEP_CODE } from './flow.js'

const step = (ma, vai) => ({ ma, ten: ma, vai, so_gio: 1 })
const DEFAULT = [step('tiep-nhan', 'mot-cua'), step('tham-dinh', 'cong-chuc'), step('ky', 'lanh-dao')]
const SIX = [step('nhan', 'mot-cua'), step('kiem-tra', 'cong-chuc'), step('tham-dinh', 'cong-chuc'), step('trinh-ky', 'lanh-dao'), step('ky', 'lanh-dao'), step('tra', 'mot-cua')]

test('flowShape adds the result step when nothing follows the sign step', () => {
  const shape = flowShape(DEFAULT, null)
  assert.deepEqual(shape.steps.map((s) => s.ma), ['tiep-nhan', 'tham-dinh', 'ky', 'tra-ket-qua'])
  assert.deepEqual(shape.steps[3], { ma: 'tra-ket-qua', ten: 'Trả kết quả', vai: 'mot-cua', so_gio: 0, added: true })
  assert.equal(shape.signStep, 'ky')
  assert.equal(shape.firstClerkStep, 'tham-dinh')
  assert.equal(shape.branchStep, null)
})

test('flowShape keeps a flow that already has steps after the sign step', () => {
  const shape = flowShape([...DEFAULT, step('tra-ket-qua', 'mot-cua')], null)
  assert.deepEqual(shape.steps.map((s) => s.ma), ['tiep-nhan', 'tham-dinh', 'ky', 'tra-ket-qua'])
  assert.equal(shape.steps[3].added, undefined)
  const six = flowShape(SIX, null)
  assert.equal(six.steps.length, 6)
  assert.equal(six.signStep, 'ky')
  assert.equal(six.firstClerkStep, 'kiem-tra')
})

test('the last lanh-dao step signs and the earlier one is an ordinary step', () => {
  const shape = flowShape(SIX, null)
  assert.equal(isAfterSign(shape, 'trinh-ky'), false)
  assert.equal(isAfterSign(shape, 'ky'), false)
  assert.equal(isAfterSign(shape, 'tra'), true)
  assert.equal(isAfterSign(shape, 'khong-co'), false)
  assert.equal(isAfterSign(flowShape(DEFAULT, null), 'tra-ket-qua'), true)
})

test('branchStep is xacMinh.buoc, else the first clerk step', () => {
  const xm = { vai: 'cong-chuc', so_gio: 2 }
  assert.equal(flowShape(SIX, xm).branchStep, 'kiem-tra')
  assert.equal(flowShape(SIX, { ...xm, buoc: 'tham-dinh' }).branchStep, 'tham-dinh')
  assert.equal(flowShape(SIX, undefined).branchStep, null)
})

test('decisionsOf gives the decision set of each kind of step', () => {
  const shape = flowShape(SIX, { vai: 'cong-chuc', so_gio: 2, buoc: 'tham-dinh' })
  assert.deepEqual(decisionsOf(shape, 'nhan'), ['chuyen-tiep'])
  assert.deepEqual(decisionsOf(shape, 'kiem-tra'), ['chuyen-tiep', 'tra-ve', 'tra-lai', 'tu-choi'])
  assert.deepEqual(decisionsOf(shape, 'tham-dinh'), ['chuyen-tiep', 'tra-ve', 'tra-lai', 'tu-choi', 'xac-minh'])
  assert.deepEqual(decisionsOf(shape, 'trinh-ky'), ['chuyen-tiep', 'tra-ve'])
  assert.deepEqual(decisionsOf(shape, 'ky'), ['duyet', 'tra-ve'])
  assert.deepEqual(decisionsOf(shape, 'tra'), ['da-tra'])
  assert.deepEqual(decisionsOf(shape, 'xac-minh'), ['xong'])
  assert.deepEqual(decisionsOf(shape, 'khong-co'), [])
})

test('decisionsOf for a mot-cua step between the first and the sign step allows tra-ve but not tra-lai', () => {
  const shape = flowShape([step('nhan', 'mot-cua'), step('ra-soat', 'mot-cua'), step('tham-dinh', 'cong-chuc'), step('ky', 'lanh-dao')], null)
  assert.deepEqual(decisionsOf(shape, 'ra-soat'), ['chuyen-tiep', 'tra-ve'])
  assert.deepEqual(decisionsOf(shape, 'tham-dinh'), ['chuyen-tiep', 'tra-ve', 'tra-lai', 'tu-choi'])
})

test('the default three-step flow with a branch offers xac-minh at tham-dinh only', () => {
  const shape = flowShape(DEFAULT, { vai: 'cong-chuc', so_gio: 1 })
  assert.deepEqual(decisionsOf(shape, 'tham-dinh'), ['chuyen-tiep', 'tra-ve', 'tra-lai', 'tu-choi', 'xac-minh'])
  assert.deepEqual(decisionsOf(shape, 'tiep-nhan'), ['chuyen-tiep'])
  assert.deepEqual(decisionsOf(shape, 'tra-ket-qua'), ['da-tra'])
})

test('previousStep is the main line step just before, and null for the first step', () => {
  const shape = flowShape(SIX, null)
  assert.equal(previousStep(shape, 'nhan'), null)
  assert.equal(previousStep(shape, 'kiem-tra'), 'nhan')
  assert.equal(previousStep(shape, 'ky'), 'trinh-ky')
  assert.equal(previousStep(shape, 'tra'), 'ky')
  assert.equal(previousStep(shape, 'xac-minh'), null)
  assert.equal(previousStep(shape, 'khong-co'), null)
})

test('stepRole reads the role from the flow and puts xac-minh with the clerks', () => {
  const shape = flowShape(SIX, null)
  assert.equal(stepRole(shape, 'trinh-ky'), 'lanh-dao')
  assert.equal(stepRole(shape, 'xac-minh'), 'cong-chuc')
  assert.equal(stepRole(flowShape(DEFAULT, null), 'tra-ket-qua'), 'mot-cua')
  assert.equal(stepRole(shape, 'khong-co'), null)
})

test('step codes and reserved codes', () => {
  for (const ok of ['a', 'tiep-nhan', 'b2', 'a'.repeat(40)]) assert.ok(STEP_CODE.test(ok), ok)
  for (const bad of ['1a', '-a', 'A', 'a_b', 'tiếp', '', 'a'.repeat(41)]) assert.equal(STEP_CODE.test(bad), false, bad)
  assert.deepEqual([...RESERVED_STEPS].sort(), ['ai-notes', 'end-approved', 'end-rejected', 'issue', 'start', 'supplement', 'xac-minh'])
})

// The same cases as SIM_CASES in app/web/lib/flowSim.test.js (web code may not import the server): change both together.
const SIM_CASES = [
  {
    name: 'default flow with a branch, issuing a certificate',
    flow: DEFAULT,
    xacMinh: { vai: 'cong-chuc', so_gio: 8 },
    issues: true,
    routes: {
      'tiep-nhan': [['chuyen-tiep', 'ai-notes']],
      'tham-dinh': [['chuyen-tiep', 'ky'], ['tra-ve', 'tiep-nhan'], ['tra-lai', 'supplement'], ['tu-choi', 'end-rejected'], ['xac-minh', 'xac-minh']],
      ky: [['duyet', 'issue'], ['tra-ve', 'tham-dinh']],
      'tra-ket-qua': [['da-tra', 'end-approved']],
      'xac-minh': [['xong', 'ky']],
    },
  },
  {
    name: 'default flow without a branch or a certificate',
    flow: DEFAULT,
    xacMinh: null,
    issues: false,
    routes: {
      'tiep-nhan': [['chuyen-tiep', 'ai-notes']],
      'tham-dinh': [['chuyen-tiep', 'ky'], ['tra-ve', 'tiep-nhan'], ['tra-lai', 'supplement'], ['tu-choi', 'end-rejected']],
      ky: [['duyet', 'tra-ket-qua'], ['tra-ve', 'tham-dinh']],
      'tra-ket-qua': [['da-tra', 'end-approved']],
    },
  },
  {
    name: 'six steps with the branch on tham-dinh, no certificate',
    flow: SIX,
    xacMinh: { vai: 'cong-chuc', so_gio: 2, buoc: 'tham-dinh' },
    issues: false,
    routes: {
      nhan: [['chuyen-tiep', 'ai-notes']],
      'kiem-tra': [['chuyen-tiep', 'tham-dinh'], ['tra-ve', 'nhan'], ['tra-lai', 'supplement'], ['tu-choi', 'end-rejected']],
      'tham-dinh': [['chuyen-tiep', 'trinh-ky'], ['tra-ve', 'kiem-tra'], ['tra-lai', 'supplement'], ['tu-choi', 'end-rejected'], ['xac-minh', 'xac-minh']],
      'trinh-ky': [['chuyen-tiep', 'ky'], ['tra-ve', 'tham-dinh']],
      ky: [['duyet', 'tra'], ['tra-ve', 'trinh-ky']],
      tra: [['da-tra', 'end-approved']],
      'xac-minh': [['xong', 'trinh-ky']],
    },
  },
]

test('decisionsOf and decisionTargets route every step of the shared cases', () => {
  for (const { name, flow, xacMinh, issues, routes } of SIM_CASES) {
    const shape = flowShape(flow, xacMinh)
    const targets = decisionTargets(shape, issues)
    const codes = [...shape.steps.map((s) => s.ma), ...(xacMinh ? ['xac-minh'] : [])]
    assert.deepEqual(Object.keys(routes), codes, name)
    for (const ma of codes) {
      assert.deepEqual(decisionsOf(shape, ma), routes[ma].map(([d]) => d), `${name}: ${ma}`)
      for (const [d, to] of routes[ma]) assert.equal(targets[d](ma), to, `${name}: ${ma} ${d}`)
    }
  }
})
