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
import test from 'node:test'
import assert from 'node:assert/strict'
import { STEPS, visibleSteps, firstStep, stepState, stepAfter, autosaveReady, nextSave } from './wizard.js'

const full = { name: 'A', processingTime: 'P3D', offers: { price: 0 }, documentsRequired: ['x'], 'x:fields': [{}] }
const st = (id, o = {}) => stepState(id, { service: full, isNew: false, hasRules: false, hasWorkflow: false, blockers: [], ...o })

test('visibleSteps drops bat-dau for an existing service', () => {
  assert.equal(visibleSteps({ isNew: true }).length, STEPS.length)
  assert.equal(visibleSteps({ isNew: false })[0].id, 'thong-tin')
})
test('firstStep', () => {
  assert.equal(firstStep({ isNew: true }), 'bat-dau')
  assert.equal(firstStep({ isNew: false }), 'ra-trinh')
})
test('stepState bat-dau', () => {
  assert.equal(st('bat-dau', { isNew: true }), 'todo')
  assert.equal(st('bat-dau'), 'done')
})
test('stepState thong-tin', () => {
  assert.equal(st('thong-tin'), 'done')
  assert.equal(st('thong-tin', { service: { ...full, name: '' } }), 'todo')
  assert.equal(st('thong-tin', { service: { ...full, offers: {} } }), 'todo')
  assert.equal(st('thong-tin', { blockers: [{ kind: 'thu-tuc' }] }), 'warn')
})
test('stepState giay-to', () => {
  assert.equal(st('giay-to'), 'done')
  assert.equal(st('giay-to', { service: { ...full, documentsRequired: [] } }), 'todo')
  assert.equal(st('giay-to', { service: { ...full, 'x:fields': [] } }), 'todo')
})
test('stepState quy-tac and quy-trinh', () => {
  assert.equal(st('quy-tac'), 'todo')
  assert.equal(st('quy-tac', { hasRules: true }), 'done')
  assert.equal(st('quy-tac', { hasRules: true, blockers: [{ kind: 'quy-tac' }] }), 'warn')
  assert.equal(st('quy-trinh'), 'todo')
  assert.equal(st('quy-trinh', { hasWorkflow: true }), 'done')
  assert.equal(st('quy-trinh', { blockers: [{ kind: 'quy-trinh' }] }), 'warn')
})
test('stepState ra-trinh is always todo', () => {
  assert.equal(st('ra-trinh', { hasRules: true, hasWorkflow: true }), 'todo')
})
test('stepAfter', () => {
  const s = visibleSteps({ isNew: true })
  assert.equal(stepAfter(s, 'bat-dau', 1), 'thong-tin')
  assert.equal(stepAfter(s, 'bat-dau', -1), null)
  assert.equal(stepAfter(s, 'ra-trinh', 1), null)
  assert.equal(stepAfter(s, 'ra-trinh', -1), 'quy-trinh')
})
test('autosaveReady mirrors the PUT rules', () => {
  const ok = { identifier: 'abc-1.2', name: 'Tên', 'x:jurisdiction': 'bat-ky' }
  assert.equal(autosaveReady(ok), true)
  assert.equal(autosaveReady({ ...ok, name: '  ' }), false)
  assert.equal(autosaveReady({ ...ok, identifier: 'AB' }), false)
  assert.equal(autosaveReady({ ...ok, 'x:jurisdiction': 'khac' }), false)
})
test('nextSave', () => {
  assert.equal(nextSave({ changedAt: 0, now: 100, delay: 1500, saving: false }), 'wait')
  assert.equal(nextSave({ changedAt: 0, now: 1500, delay: 1500, saving: false }), 'save')
  assert.equal(nextSave({ changedAt: 0, now: 1500, delay: 1500, saving: true }), 'queue')
})
test('nextSave waits when fired 1 ms early', () => {
  assert.equal(nextSave({ changedAt: 0, now: 1499, delay: 1500, saving: false }), 'wait')
})
