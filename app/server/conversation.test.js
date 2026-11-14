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
import { asksWardChange, isDontKnow, isGreeting } from './conversation.js'

test('a short greeting, thanks or question about the assistant is a greeting', () => {
  for (const t of ['hi', 'Hi!', 'hello', 'xin chào', 'Xin chào bạn', 'chào bạn', 'Chào trợ lý ạ', 'chao ban', 'cảm ơn', 'Cảm ơn bạn nhiều nhé',
    'cám ơn', 'thanks', 'bạn là ai', 'Bạn là ai?', 'trợ lý là ai vậy', 'bạn làm được gì?', 'alo']) {
    assert.equal(isGreeting(t), true, t)
  }
})

test('a question that only starts with a greeting is not a greeting', () => {
  for (const t of ['Chào bạn, khai sinh cần gì?', 'hi, đăng ký kết hôn ở đâu', 'cảm ơn, còn lệ phí bao nhiêu?', 'bạn', 'trợ lý',
    'khai sinh', 'Không nhớ', '']) {
    assert.equal(isGreeting(t), false, t)
  }
})

test('saying one does not remember or know is recognised, with or without diacritics', () => {
  for (const t of ['Không nhớ', 'không nhớ ạ', 'khong nho', 'Tôi không nhớ tên phường cũ', 'không biết', 'Mình cũng không biết nữa',
    'chưa biết', 'không rõ', 'quên rồi', 'Tôi quên mất rồi', 'ko nhớ', 'k biết', 'hông nhớ']) {
    assert.equal(isDontKnow(t), true, t)
  }
})

test('a question that mentions not knowing something else is not a "do not remember" reply', () => {
  for (const t of ['Không biết khai sinh cần gì?', 'tôi không nhớ số căn cước thì làm lại thế nào', 'không biết nộp ở đâu', 'nhớ rồi', 'Phường Bến Nghé']) {
    assert.equal(isDontKnow(t), false, t)
  }
})

test('a question about what one\'s old ward is now, without naming it, asks for the ward', () => {
  for (const t of ['Phường cũ của tôi nay là phường nào?', 'Phường cũ của tôi nay là phường nào? Quận 10', 'xã mình nay là xã nào?',
    'phuong cu cua toi nay la phuong nao', 'Phường của tôi sau sáp nhập là phường nào?', 'Phường tôi bây giờ thuộc phường mới nào?',
    'Phường cũ của tôi giờ thuộc đâu?']) {
    assert.equal(asksWardChange(t, []), true, t)
  }
})

test('a ward named, or a question that is not about the ward changing, does not ask for the ward', () => {
  const named = [{ kind: 'legacy', old: { code: '26734', name: 'Phường Bến Nghé' }, candidates: [] }]
  assert.equal(asksWardChange('Phường Bến Nghé nay là phường nào?', named), false)
  for (const t of ['Phường tôi làm khai sinh ở đâu?', 'Khai sinh nộp ở phường nào?', 'Thủ tục này nộp ở phường nào?',
    'Tôi ở phường cũ, khai sinh cần gì?', 'đăng ký kết hôn cần gì']) {
    assert.equal(asksWardChange(t, []), false, t)
  }
})
