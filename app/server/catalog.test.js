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
import { canStart, serviceSummary } from './catalog.js'

test('canStart: open process, matching group, no matching group', () => {
  assert.equal(canStart([], ['citizen']), true)
  assert.equal(canStart([{ type: 'candidate', group: 'mot-cua' }], ['mot-cua']), true)
  assert.equal(canStart([{ type: 'candidate', group: 'mot-cua' }], ['citizen']), false)
})

// Same cases as app/web/lib/phonePreview.test.js: change both together.
const SUMMARY_CASES = [
  [
    { identifier: '1.001193', name: 'Cấp giấy', offers: { price: 0 }, processingTime: 'P1D', documentsRequired: [{ name: 'Tờ khai' }] },
    { price: 0, processingTime: 'P1D', documentsRequired: [{ name: 'Tờ khai' }] },
  ],
  [{ identifier: '1.001193', name: 'Cấp giấy' }, { price: null, processingTime: null, documentsRequired: [] }],
  [{ identifier: '1.001193', name: 'Cấp giấy', offers: { price: 50000 } }, { price: 50000, processingTime: null, documentsRequired: [] }],
]

test('serviceSummary: the price, deadline and documents the citizen list shows', () => {
  for (const [s, expected] of SUMMARY_CASES) {
    const got = serviceSummary({ code: s.identifier, name: s.name, jsonld: s })
    assert.equal(got.code, s.identifier)
    assert.equal(got.name, s.name)
    for (const key of Object.keys(expected)) assert.deepEqual(got[key], expected[key], key)
  }
})
