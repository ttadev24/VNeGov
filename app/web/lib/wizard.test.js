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
import { autosaveReady, nextSave, reviewLine, blockerStep, submitText, nothingChanged, unsavedStep } from './wizard.js'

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

test('reviewLine summarises each step in one line', () => {
  const svc = { name: 'Khai sinh', processingTime: 'P3D', offers: { price: 50000 }, documentsRequired: [1, 2], 'x:fields': [1, 2, 3] }
  assert.equal(reviewLine('thong-tin', { service: svc }), 'Khai sinh · 3 ngày làm việc · 50000 đồng')
  assert.equal(reviewLine('giay-to', { service: svc }), '2 giấy tờ · 3 mục người dân khai')
  assert.equal(reviewLine('quy-tac', { count: 4 }), '4 quy tắc')
  assert.equal(reviewLine('quy-tac', { count: 0 }), 'Chưa có quy tắc')
  assert.equal(reviewLine('quy-trinh', { count: 5 }), '5 bước')
  assert.equal(reviewLine('quy-trinh', {}), 'Chưa có quy trình')
})
test('blockerStep maps a part to its step', () => {
  assert.equal(blockerStep('thu-tuc'), 'thong-tin')
  assert.equal(blockerStep('quy-tac'), 'quy-tac')
  assert.equal(blockerStep('quy-trinh'), 'quy-trinh')
})
test('submitText names the changed parts and the effective day', () => {
  const parts = [{ kind: 'thu-tuc', changed: true }, { kind: 'quy-tac', changed: false }, { kind: 'quy-trinh', changed: true }]
  assert.equal(submitText(parts, '2026-12-01'), 'Gồm: thủ tục, quy trình. Cả gói có hiệu lực từ ngày 01/12/2026.')
  assert.equal(submitText(parts, ''), 'Gồm: thủ tục, quy trình. Cả gói có hiệu lực từ ngày duyệt.')
  assert.equal(nothingChanged([{ changed: false }]), true)
  assert.equal(nothingChanged([]), false)
  assert.equal(nothingChanged(parts), false)
})

test('unsavedStep names the first step still holding an unsaved edit', () => {
  assert.equal(unsavedStep({ unsaved: false, blocked: false, reading: null }), null)
  assert.equal(unsavedStep({ unsaved: true, blocked: true, reading: 'form' }), 'thong-tin')
  assert.equal(unsavedStep({ unsaved: false, blocked: true, reading: 'form' }), 'quy-tac')
  assert.equal(unsavedStep({ unsaved: false, blocked: false, reading: 'form' }), 'giay-to')
})
