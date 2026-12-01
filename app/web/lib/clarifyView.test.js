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
import { canClose, clarifyPrimary, optionLabels, SENDER, showRuleSuggestion, waitNote } from './clarifyView.js'

const so = { from: 'so', text: 'Trước đây bạn đã từng kết hôn chưa?', at: '2026-11-16T15:05:00Z' }
const dan = { from: 'dan', text: 'Đã ly hôn', at: '2026-11-16T15:10:00Z' }

test('the sender reads Sở or Người dân', () => {
  assert.equal(SENDER.so, 'Sở')
  assert.equal(SENDER.dan, 'Người dân')
})

test('sending is the primary once the box has text, otherwise "Đã rõ" is, in every state of the pane', () => {
  assert.equal(clarifyPrimary({ status: 'lam-ro', messages: [], draftText: '' }), 'clear')
  assert.equal(clarifyPrimary({ status: 'lam-ro', messages: [so, dan], draftText: '' }), 'clear')
  assert.equal(clarifyPrimary({ status: 'cho-dan', messages: [so], draftText: '' }), 'clear')
  assert.equal(clarifyPrimary({ status: 'cho-dan', messages: [so], draftText: '   ' }), 'clear')
  assert.equal(clarifyPrimary({ status: 'lam-ro', messages: [so, dan], draftText: 'Bạn xin cấp lần đầu?' }), 'send')
  assert.equal(clarifyPrimary({ status: 'cho-dan', messages: [so], draftText: 'Thêm một câu' }), 'send')
})

test('a question closes only in Làm rõ once the wait has expired', () => {
  assert.equal(canClose({ status: 'lam-ro', waitExpired: true }), true)
  assert.equal(canClose({ status: 'lam-ro', waitExpired: false }), false)
  assert.equal(canClose({ status: 'cho-dan', waitExpired: true }), false)
  assert.equal(canClose({ status: 'dang-soan', waitExpired: true }), false)
})

test('the pane says when the reminder goes and when the wait ends, or that the wait ran out', () => {
  assert.equal(
    waitNote({ status: 'cho-dan', remindAt: '2026-11-18T15:05:00Z', expiresAt: '2026-11-23T15:05:00Z', waitExpired: false }),
    'Đang chờ người dân trả lời. Nhắc ngày 18/11/2026, hết hạn chờ ngày 23/11/2026.',
  )
  // 23:30 UTC is already the next day in Việt Nam.
  assert.equal(
    waitNote({ status: 'cho-dan', remindAt: '2026-11-18T23:30:00Z', expiresAt: '2026-11-23T23:30:00Z', waitExpired: false }),
    'Đang chờ người dân trả lời. Nhắc ngày 19/11/2026, hết hạn chờ ngày 24/11/2026.',
  )
  assert.equal(waitNote({ status: 'cho-dan', remindAt: null, expiresAt: null, waitExpired: false }), 'Đang chờ người dân trả lời.')
  assert.equal(waitNote({ status: 'lam-ro', remindAt: null, expiresAt: null, waitExpired: true }), 'Người dân chưa trả lời trong hạn chờ.')
  assert.equal(waitNote({ status: 'lam-ro', remindAt: null, expiresAt: null, waitExpired: false }), '')
})

test('a question back with the officer says the citizen answered when the newest message is theirs, otherwise nothing', () => {
  const plain = { status: 'lam-ro', remindAt: null, expiresAt: null, waitExpired: false }
  assert.equal(waitNote({ ...plain, messages: [so, dan] }), 'Người dân đã trả lời.')
  assert.equal(waitNote({ ...plain, messages: [dan] }), 'Người dân đã trả lời.')
  assert.equal(waitNote({ ...plain, messages: [so, dan, so] }), '')
  assert.equal(waitNote({ ...plain, messages: [] }), '')
  assert.equal(waitNote({ ...plain, waitExpired: true, messages: [so] }), 'Người dân chưa trả lời trong hạn chờ.')
  // While the department waits, the waiting sentence leads even if the citizen wrote before the newest question.
  assert.equal(waitNote({ ...plain, status: 'cho-dan', messages: [dan, so] }), 'Đang chờ người dân trả lời.')
})

test('the choices typed are split on lines, or on commas when on one line, without blanks or repeats, at most four', () => {
  assert.deepEqual(optionLabels('Có, Không,, Có'), ['Có', 'Không'])
  assert.deepEqual(optionLabels('Lần đầu\nCấp lại'), ['Lần đầu', 'Cấp lại'])
  // One choice per line keeps a comma inside a choice, as an AI suggestion may have.
  assert.deepEqual(optionLabels('Có, đã ly hôn\nChưa từng\n\nChưa từng'), ['Có, đã ly hôn', 'Chưa từng'])
  assert.deepEqual(optionLabels('a, b, c, d, e'), ['a', 'b', 'c', 'd'])
  assert.deepEqual(optionLabels('  '), [])
  assert.deepEqual(optionLabels(''), [])
})

test('the rule suggestion hides while the department waits for the answer to its newest message', () => {
  assert.equal(showRuleSuggestion({ status: 'cho-dan', messages: [so] }), false)
  assert.equal(showRuleSuggestion({ status: 'cho-dan', messages: [so, dan, so] }), false)
  assert.equal(showRuleSuggestion({ status: 'lam-ro', messages: [so, dan] }), true)
  assert.equal(showRuleSuggestion({ status: 'lam-ro', messages: [] }), true)
  // A wait that expired leaves the department's message newest, but the question is no longer pending.
  assert.equal(showRuleSuggestion({ status: 'lam-ro', messages: [so] }), true)
})
