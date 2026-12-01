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
import { cleanHistory, paperNames } from './officerHistory.js'
import { DOC_TYPES, FORM_CODES, FORM_PREFIX, catalogOf } from './paperCatalog.js'

test('cleanHistory keeps the last six turns, cut to 500, and known paper codes', () => {
  const form = `${FORM_PREFIX}${FORM_CODES[0]}`
  const turns = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', '  ', 42]
  const got = cleanHistory({ turns, papers: ['can-cuoc', 'can-cuoc', 'giay-to-khac', 'x-unknown', form], summarized: 'yes' })
  assert.deepEqual(got.turns, ['c3', 'c4', 'c5', 'c6', 'c7', 'c8'])
  assert.deepEqual(got.papers, ['can-cuoc', 'giay-to-khac', form])
  assert.equal(Object.hasOwn(got, 'summarized'), false)
  assert.equal(cleanHistory({ turns: ['a'.repeat(600)] }).turns[0].length, 500)
  assert.equal(cleanHistory({ turns: ['a'], summarized: true }).summarized, true)
})

test('cleanHistory gives null for nothing usable', () => {
  assert.equal(cleanHistory(undefined), null)
  assert.equal(cleanHistory([]), null)
  assert.equal(cleanHistory({ turns: [], papers: ['nope'] }), null)
  assert.equal(cleanHistory({ turns: [], papers: [], summarized: false }), null)
})

test('cleanHistory keeps the AI-summary flag when the citizen removed every turn', () => {
  assert.deepEqual(cleanHistory({ turns: [], papers: [], summarized: true }), { turns: [], papers: [], summarized: true })
  assert.deepEqual(cleanHistory({ turns: [], papers: ['nope'], summarized: true }), { turns: [], papers: [], summarized: true })
})

test('paperNames names from the catalogue only', () => {
  const name = DOC_TYPES.find((d) => d.code === 'can-cuoc').name
  assert.deepEqual(paperNames(['giay-to-khac', 'zz', 'can-cuoc'], catalogOf([])), ['Giấy tờ khác', name])
})
