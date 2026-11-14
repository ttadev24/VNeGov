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
import { OFFICER_IDLE, officerRow, officerStep } from './officerBox.js'

const Q = 'Xin giấy phép kinh doanh quán ăn cần gì?'

test('the button shows for a question an officer can take, and not for a short text or a greeting', () => {
  assert.equal(officerRow(Q, OFFICER_IDLE).button, true)
  assert.equal(officerRow('abcd', OFFICER_IDLE).button, false)
  assert.equal(officerRow('', OFFICER_IDLE).button, false)
  assert.equal(officerRow('Xin chào bạn', OFFICER_IDLE).button, false)
})

test('one question is sent at a time, and a send while one is on its way is ignored', () => {
  const sending = officerStep(OFFICER_IDLE, { type: 'send', question: Q })
  assert.equal(sending.sending, Q)
  assert.equal(officerStep(sending, { type: 'send', question: 'Một câu khác hẳn' }), sending)
  assert.equal(officerRow(Q, sending).button, false)
  assert.equal(officerRow(`${Q} thêm`, sending).button, false, 'an edit does not offer a second send while one is on its way')
})

test('the code of a sent question stays through edits until the next question is sent', () => {
  const sending = officerStep(OFFICER_IDLE, { type: 'send', question: Q })
  const sent = officerStep(sending, { type: 'sent', question: Q, code: 'HD-AAAA-BBBB' })
  assert.deepEqual(sent.sent, { question: Q, code: 'HD-AAAA-BBBB' })
  assert.equal(sent.sending, null)
  for (const typed of ['', 'a', `${Q} thêm`]) assert.deepEqual(officerRow(typed, sent).sent, { code: 'HD-AAAA-BBBB' }, typed)
  const next = officerStep(sent, { type: 'send', question: 'Một câu hỏi khác về lệ phí?' })
  assert.deepEqual(officerRow('', next).sent, { code: 'HD-AAAA-BBBB' }, 'kept while the next one is on its way')
  const after = officerStep(next, { type: 'sent', question: 'Một câu hỏi khác về lệ phí?', code: 'HD-CCCC-DDDD' })
  assert.deepEqual(officerRow('', after).sent, { code: 'HD-CCCC-DDDD' })
})

test('a question already sent is not offered again, however its spaces or capitals change', () => {
  const sent = officerStep(officerStep(OFFICER_IDLE, { type: 'send', question: Q }), { type: 'sent', question: Q, code: 'HD-AAAA-BBBB' })
  for (const typed of [Q, `  ${Q}  `, Q.toUpperCase(), Q.replace(' ', '   ')]) assert.equal(officerRow(typed, sent).button, false, typed)
  assert.equal(officerRow(`${Q} Ở phường Sài Gòn`, sent).button, true)
})

test('a failed send says why and offers the button again; a refusal of the question is not offered as a retry', () => {
  const sending = officerStep(OFFICER_IDLE, { type: 'send', question: Q })
  const busy = officerStep(sending, { type: 'failed', message: 'Máy chủ bận', status: 503 })
  assert.deepEqual(officerRow(Q, busy).error, { message: 'Máy chủ bận', retry: true })
  assert.equal(officerRow(Q, busy).button, true)
  const refused = officerStep(sending, { type: 'failed', message: 'Câu hỏi không hợp lệ', status: 400 })
  assert.equal(officerRow(Q, refused).error.retry, false)
  assert.equal(officerRow(Q, officerStep(busy, { type: 'send', question: Q })).error, null, 'a new send clears the old error')
})
