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
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isDontKnow, isGreeting, namesWardKind } from './conversation.js'

// The same cases as app/server/conversation.test.js: the browser must read a turn as the server does.
test('a turn that only greets, thanks or asks who the assistant is, is a greeting', () => {
  for (const t of ['hi', 'Hi!', 'hello', 'xin chào', 'Xin chào bạn', 'chào bạn', 'Chào trợ lý ạ', 'chao ban', 'cảm ơn', 'Cảm ơn bạn nhiều nhé',
    'cám ơn', 'thanks', 'bạn là ai', 'Bạn là ai?', 'trợ lý là ai vậy', 'bạn làm được gì?', 'alo', 'xin cảm ơn', 'vâng cảm ơn', 'Dạ, cảm ơn ạ']) {
    assert.equal(isGreeting(t), true, t)
  }
  for (const t of ['Chào bạn, khai sinh cần gì?', 'hi, đăng ký kết hôn ở đâu', 'cảm ơn, còn lệ phí bao nhiêu?', 'bạn', 'trợ lý',
    'khai sinh', 'Không nhớ', '']) {
    assert.equal(isGreeting(t), false, t)
  }
})

test('a reply that only says the person does not remember or know is a dont-know', () => {
  for (const t of ['Không nhớ', 'không nhớ ạ', 'khong nho', 'Tôi không nhớ tên phường cũ', 'không biết', 'Mình cũng không biết nữa',
    'chưa biết', 'không rõ', 'quên rồi', 'Tôi quên mất rồi', 'ko nhớ', 'k biết', 'hông nhớ']) {
    assert.equal(isDontKnow(t), true, t)
  }
  for (const t of ['Không biết khai sinh cần gì?', 'tôi không nhớ số căn cước thì làm lại thế nào', 'không biết nộp ở đâu', 'nhớ rồi', 'Phường Bến Nghé', '']) {
    assert.equal(isDontKnow(t), false, t)
  }
})

test('a reply names the kind of its place with or without diacritics, and as the server abbreviates it', () => {
  for (const text of ['Phường Bến Nghé', 'phuong 7', 'P.7', 'p7', 'P 7', 'Xã Tân Thông Hội', 'xa Tan Thong Hoi', 'X. Tân Thông Hội', 'Thị trấn Củ Chi', 'TT. Củ Chi', 'Quận 1', 'Q.3', 'huyện Củ Chi', 'H. Củ Chi']) {
    assert.ok(namesWardKind(text), text)
  }
  for (const text of ['Bến Nghé', '7', 'Phú Mỹ', 'Phước Long']) assert.ok(!namesWardKind(text), text)
})
