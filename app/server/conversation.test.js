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
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { asksWardChange, isDontKnow, isGreeting, isThanks, onlyAsksWhichWard } from './conversation.js'
import { buildAreaIndex, findAreas } from './areas.js'
import { outsideRows } from './routes/public.js'

const index = buildAreaIndex([
  { code: '26734', name: 'Phường Bến Nghé', district: 'Quận 1', province: 'Thành phố Hồ Chí Minh', new_code: '26740', is_default: true },
  { code: '27184', name: 'Phường 1', district: 'Quận 10', province: 'Thành phố Hồ Chí Minh', new_code: '27190', is_default: true },
], [{ code: '26740', name: 'Phường Sài Gòn' }, { code: '27190', name: 'Phường Vườn Lài' }, { code: '30009', name: 'Xã Thạnh' }])
const asks = (t) => asksWardChange(t, findAreas(t, index), index)

test('a short greeting, thanks or question about the assistant is a greeting', () => {
  for (const t of ['hi', 'Hi!', 'hello', 'xin chào', 'Xin chào bạn', 'chào bạn', 'Chào trợ lý ạ', 'chao ban', 'cảm ơn', 'Cảm ơn bạn nhiều nhé',
    'cám ơn', 'thanks', 'bạn là ai', 'Bạn là ai?', 'trợ lý là ai vậy', 'bạn làm được gì?', 'alo', 'xin cảm ơn', 'vâng cảm ơn', 'Dạ, cảm ơn ạ']) {
    assert.equal(isGreeting(t), true, t)
  }
})

test('a question that only starts with a greeting is not a greeting', () => {
  for (const t of ['Chào bạn, khai sinh cần gì?', 'hi, đăng ký kết hôn ở đâu', 'cảm ơn, còn lệ phí bao nhiêu?', 'bạn', 'trợ lý',
    'khai sinh', 'Không nhớ', '']) {
    assert.equal(isGreeting(t), false, t)
  }
})

// app/web/lib/conversation.js keeps a copy of these lists and asserts the same cases.
const shared = JSON.parse(readFileSync(new URL('../test-fixtures/conversation-cases.json', import.meta.url), 'utf8'))
test('the cases shared with the browser copy read the same here', () => {
  for (const [name, fn] of Object.entries({ isGreeting, isDontKnow })) {
    for (const t of shared[name].true) assert.equal(fn(t), true, `${name}(${JSON.stringify(t)})`)
    for (const t of shared[name].false) assert.equal(fn(t), false, `${name}(${JSON.stringify(t)})`)
  }
})

test('thanks are told apart from other greetings', () => {
  for (const t of ['cảm ơn', 'Xin cảm ơn bạn nhiều', 'dạ cám ơn', 'thanks', 'chào bạn, cảm ơn nhé']) assert.equal(isThanks(t), true, t)
  for (const t of ['xin chào', 'hi', 'bạn là ai', 'cảm ơn, còn lệ phí bao nhiêu?']) assert.equal(isThanks(t), false, t)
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
    'Phường cũ của tôi giờ thuộc đâu?', 'Nhà tôi sau sáp nhập thuộc phường nào?']) {
    assert.equal(asks(t), true, t)
  }
})

test('a ward named, or a question that is not about the ward changing, does not ask for the ward', () => {
  const named = [{ kind: 'legacy', old: { code: '26734', name: 'Phường Bến Nghé' }, candidates: [] }]
  assert.equal(asksWardChange('Phường Bến Nghé nay là phường nào?', named, index), false)
  for (const t of ['Phường tôi làm khai sinh ở đâu?', 'Khai sinh nộp ở phường nào?', 'Thủ tục này nộp ở phường nào?',
    'Tôi ở phường cũ, khai sinh cần gì?', 'đăng ký kết hôn cần gì', 'Nhà tôi làm khai sinh ở phường nào?']) {
    assert.equal(asks(t), false, t)
  }
})

// The web appends the citizen's reply to the question, so a bare "Bến Nghé" after ask-ward must not ask again.
test('a ward name written without its kind word counts as naming the ward', () => {
  for (const t of ['Phường cũ của tôi là Bến Nghé, nay là phường nào?', 'Phường cũ Bến Nghé nay là phường nào?',
    'Phường cũ của tôi nay là phường nào? Bến Nghé', 'Phường cũ của tôi nay là phường nào? ben nghe']) {
    assert.equal(asks(t), false, t)
  }
})

test('a one-word or numbered name is not taken as named, since it is also an ordinary word', () => {
  for (const t of ['Phường cũ của tôi nay thuộc phường nào? Thạnh lắm', 'Phường cũ của tôi số 1 nay là phường nào?']) {
    assert.equal(asks(t), true, t)
  }
})

test('the merger alone, without one\'s own or old ward, is a general question', () => {
  for (const t of ['Sau sáp nhập, khai sinh nộp ở phường nào?', 'Sau sắp xếp thì đăng ký kết hôn ở phường nào?']) {
    assert.equal(asks(t), false, t)
  }
})

test('a name written right after quận, huyện, thành phố or thị xã is a district, not the ward', () => {
  for (const t of ['Phường cũ của tôi ở quận Sài Gòn nay là phường nào?', 'Phường cũ của tôi ở thành phố Vườn Lài nay là phường nào?']) {
    assert.equal(asks(t), true, t)
  }
  assert.equal(asks('Phường cũ của tôi ở Sài Gòn nay là phường nào?'), false, 'without a district word it names the ward')
})

// The real area data: 27 old districts have a bare name that is also a new ward ("Quận Gò Vấp" and "Phường Gò Vấp").
const csv = readFileSync(new URL('../data/areas-hcm.csv', import.meta.url), 'utf8').trim().split('\n').slice(1).map((l) => l.split(','))
const realIndex = buildAreaIndex(
  csv.map((r) => ({ code: r[0], name: r[1], district: r[2], province: r[3], new_code: r[4], is_default: r[7] === 'true' })),
  [...new Map(csv.map((r) => [r[4], { code: r[4], name: r[5] }])).values()], outsideRows())
const asksReal = (t) => asksWardChange(t, findAreas(t, realIndex), realIndex)

test('an old district named with the question is where the ward was, not the ward, so the ward is still asked for', () => {
  for (const t of ['Phường cũ của tôi ở Gò Vấp nay là phường nào?', 'Phường cũ của tôi ở quận Bình Thạnh nay là phường nào?',
    'Phường cũ của tôi thuộc Tân Bình, nay là phường nào?', 'Xã cũ của tôi ở huyện Củ Chi nay là xã nào?',
    'Phường cũ của tôi nay là phường nào? Quận Gò Vấp', 'Phường cũ của tôi nay là phường nào? Bình Thạnh',
    'Phường cũ của tôi nay là phường nào?', 'Phường trước đây của tôi nay là phường nào?']) {
    assert.equal(asksReal(t), true, t)
  }
})

test('with the real data, a ward named with or without its kind word is not asked for', () => {
  for (const t of ['Phường cũ của tôi là Bến Nghé, nay là phường nào?', 'Phường cũ của tôi nay là phường nào? Bến Nghé',
    'Phường cũ của tôi nay là phường nào? Phường Gò Vấp']) {
    assert.equal(asksReal(t), false, t)
  }
})

// Read on the question with its places already taken out (withoutPlaces).
test('a question left with only "which ward is it now" asks nothing the area data cannot answer', () => {
  for (const t of ['Phường cũ của tôi nay là phường nào?', 'của tôi nay là phường nào?', 'nay thuộc phường nào vậy?', 'bây giờ là phường gì ạ',
    'sau sáp nhập thuộc xã nào', 'Phường cũ của tôi giờ thuộc đâu?', 'đổi thành phường nào rồi?']) {
    assert.equal(onlyAsksWhichWard(t), true, t)
  }
})

test('a question that asks anything else besides the ward is not only a ward question', () => {
  for (const t of ['làm khai sinh ở đâu?', 'nay là phường nào, làm khai sinh ở đâu?', 'phường nào cấp giấy xác nhận tình trạng hôn nhân?',
    'của tôi nay là phường nào? lệ phí bao nhiêu', 'cần giấy tờ gì', 'phường cũ', '']) {
    assert.equal(onlyAsksWhichWard(t), false, t)
  }
})
