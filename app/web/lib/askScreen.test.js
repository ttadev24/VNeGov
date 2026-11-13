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
import { askScreen } from './askScreen.js'

const user = { id: 0, role: 'user', text: 'khai sinh' }
const bot = (result, extra = {}) => ({ id: 1, role: 'bot', question: 'khai sinh', history: [], result, ...extra })

test('with no chat yet the first screen asks', () => {
  assert.equal(askScreen({ messages: [], busy: false, composing: false }), 'ask')
})

test('a question that is on its way is the searching screen', () => {
  assert.equal(askScreen({ messages: [user], busy: true, composing: false }), 'searching')
})

test('a last message from the person with no reply and nothing running goes back to asking', () => {
  assert.equal(askScreen({ messages: [user], busy: false, composing: false }), 'ask')
})

test('the screen follows the kind of the last reply', () => {
  const screen = (result, extra) => askScreen({ messages: [user, bot(result, extra)], busy: false, composing: false })
  assert.equal(screen({ kind: 'choose-ward', candidates: [] }), 'ward')
  assert.equal(screen({ kind: 'ask-district', districts: [] }), 'ward')
  assert.equal(screen({ kind: 'answer', text: 'Cần tờ khai.' }), 'answer')
  assert.equal(screen({ kind: 'no-basis', text: 'Chưa có căn cứ' }), 'refer')
  assert.equal(screen(undefined, { error: 'Không kết nối được' }), 'refer')
})

test('composing always means the asking screen, even while busy or after an answer', () => {
  const answered = [user, bot({ kind: 'answer', text: 'x' })]
  assert.equal(askScreen({ messages: answered, busy: false, composing: true }), 'ask')
  assert.equal(askScreen({ messages: answered, busy: true, composing: true }), 'ask')
})

test('a reply kind nobody planned for is not a dead end: it is treated as a referral', () => {
  assert.equal(askScreen({ messages: [user, bot({ kind: 'something-new' })], busy: false, composing: false }), 'refer')
})
