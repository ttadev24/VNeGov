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
import { MAX_QUESTION, MIN_OFFICER_QUESTION, NO_ID_NUMBERS, officerAskProblem, readAskParam } from './askParam.js'

test('the question in ?hoi= is trimmed, capped at 500 and empty means none', () => {
  assert.equal(readAskParam('?hoi=%20Khai%20sinh%20'), 'Khai sinh')
  assert.equal(readAskParam('?hoi=%20%20'), null)
  assert.equal(readAskParam(''), null)
  assert.equal(MAX_QUESTION, 500)
  assert.equal(readAskParam('?hoi=' + 'a'.repeat(600)).length, MAX_QUESTION)
})

test('the reminder names the numbers not to type, in one sentence with no em-dash', () => {
  for (const word of ['căn cước', 'giấy tờ', 'điện thoại']) assert.ok(NO_ID_NUMBERS.includes(word), word)
  assert.match(NO_ID_NUMBERS, /^[^.]+\.$/)
  assert.doesNotMatch(NO_ID_NUMBERS, /\u2014/)
})

// The same bound as POST /public/questions and the CHECK on api.questions.question (018): 5 characters once trimmed.
test('a question too short for an officer is explained instead of sent', () => {
  assert.equal(MIN_OFFICER_QUESTION, 5)
  assert.equal(officerAskProblem('Ly hôn'), '')
  assert.equal(officerAskProblem('  abcde  '), '')
  for (const q of ['abcd', '  ab  ', '', undefined]) assert.match(officerAskProblem(q), /ít nhất 5 ký tự/)
})
