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
import { readFileSync, readdirSync } from 'node:fs'
import { asksHowTo, asksProcedure, asksValidity, paperTargets, procedureAnswer } from './paperQuestions.js'

const read = (path) => JSON.parse(readFileSync(new URL(`../data/${path}`, import.meta.url), 'utf8'))
const services = readdirSync(new URL('../data/services/', import.meta.url)).filter((f) => f.endsWith('.jsonld')).map((f) => read(`services/${f}`))
const CCCD = { name: 'Căn cước/Căn cước công dân', docType: 'can-cuoc', fields: [] }
const DIPLOMA = { name: 'Bằng tốt nghiệp/Văn bằng', docType: 'van-bang', fields: [] }

test('asksValidity hears the ways a citizen asks whether a paper still holds, with or without marks', () => {
  for (const q of ['giấy tờ của tôi còn hiệu lực không', 'giấy tờ của tôi còn hiệu lực ko', 'còn hạn không?', 'còn hạn k', 'còn hiệu lực hông', 'Căn cước này hết hạn chưa',
    'hạn sử dụng đến bao giờ', 'thẻ này có giá trị đến khi nào', 'giấy này còn dùng được không', 'giấy này còn giá trị không', 'giấy này còn xài được hok',
    'giay to cua toi con hieu luc khong', 'giay nay con han ko']) assert.ok(asksValidity(q), q)
  for (const q of ['giấy này để làm gì', 'cần giấy tờ gì', 'lệ phí bao nhiêu']) assert.ok(!asksValidity(q), q)
})

test('asksProcedure hears what a paper is for, in the citizen\'s words and in the server\'s own chips', () => {
  for (const q of ['giấy này để làm gì', 'giấy này dùng để làm gì?', 'Giấy này dùng để làm thủ tục gì?', 'Bằng tốt nghiệp này dùng làm được thủ tục gì?',
    'Giấy này dùng làm được thủ tục gì?', 'bằng này dùng làm gì?', 'nộp cho thủ tục nào', 'cần cho thủ tục nào', 'giay nay de lam gi']) assert.ok(asksProcedure(q), q)
  for (const q of ['Tôi phải làm gì để đăng ký kết hôn', 'còn hạn không?', 'khai sinh cần gì']) assert.ok(!asksProcedure(q), q)
})

test('asksHowTo hears a question about renewing or replacing a paper', () => {
  for (const q of ['Thẻ căn cước hết hạn thì làm lại thế nào?', 'Bằng lái xe của tôi hết hạn thì đổi ở đâu?', 'cách gia hạn hộ chiếu', 'hết hạn thì làm sao']) assert.ok(asksHowTo(q), q)
  for (const q of ['giấy tờ của tôi còn hiệu lực không', 'giấy này để làm gì', 'Giấy này dùng làm được thủ tục gì?']) assert.ok(!asksHowTo(q), q)
})

test('paperTargets takes a reference to the papers in view, with or without marks', () => {
  for (const q of ['giấy tờ của tôi còn hiệu lực không', 'giấy này để làm gì', 'giấy này dùng để làm gì?', 'thẻ này còn hạn không', 'giấy đó nộp ở đâu', 'nó còn hạn không', 'giay nay con han ko',
    'bang nay con han ko', 'bằng này còn hạn không']) {
    assert.deepEqual(paperTargets(q, [CCCD, DIPLOMA]), [CCCD, DIPLOMA], q)
  }
  assert.deepEqual(paperTargets('còn hạn không?', [CCCD], { withPhotos: true }), [CCCD], 'the words sent with the photos are about them')
})

test('paperTargets leaves questions about other subjects and other papers to the grounded path', () => {
  for (const q of ['Luật này có hiệu lực từ khi nào?', 'Nghị định 123 còn hiệu lực không?', 'Hết hạn nộp hồ sơ là khi nào?', 'Còn hạn đăng ký không?',
    'Mã định danh dùng để làm gì?', 'Đăng ký tạm trú để làm gì?', 'Tôi cần đến phường để làm gì?', 'còn hạn không?', 'Tạm trú của tôi còn hạn không?',
    'Giấy xác nhận tình trạng hôn nhân của tôi còn hiệu lực không?', 'Giấy xác nhận tình trạng hôn nhân có hiệu lực bao lâu?', 'CMND còn dùng được không?', 'Hộ khẩu còn hiệu lực không?',
    'Văn bản này có hiệu lực từ khi nào?', 'Hồ sơ như thế này còn hạn nộp không?', 'Tôi còn nợ thuế, thủ tục này còn hiệu lực không', 'Bảng này còn hiệu lực không',
    'Làm như này còn hạn không?', 'Thẻ tạm trú này còn hạn không?']) {
    assert.deepEqual(paperTargets(q, [DIPLOMA]), [], q)
    if (!q.startsWith('CMND')) assert.deepEqual(paperTargets(q, [CCCD]), [], q) // CMND is the căn cước's old name
  }
  // A question about another subject is not about the photos, even when it was sent with them.
  for (const q of ['Luật này có hiệu lực từ khi nào?', 'Thủ tục này còn hạn không?', 'Hộ khẩu còn hiệu lực không?']) assert.deepEqual(paperTargets(q, [CCCD], { withPhotos: true }), [], q)
  assert.deepEqual(paperTargets('Căn cước và hộ khẩu còn hạn không?', [CCCD]), [], 'one of the papers named is not on the page')
  assert.deepEqual(paperTargets('CMND còn dùng được không?', [CCCD]), [CCCD], 'an alias of a paper on the page names it')
  assert.deepEqual(paperTargets('còn hạn không?', []), [])
})

test('paperTargets answers for the named paper only, and a generic one by its printed title', () => {
  assert.deepEqual(paperTargets('Căn cước này còn hạn không?', [CCCD, DIPLOMA]), [CCCD])
  assert.deepEqual(paperTargets('Bằng tốt nghiệp này dùng làm được thủ tục gì?', [CCCD, DIPLOMA]), [DIPLOMA])
  const permit = { name: 'Giấy phép kinh doanh', docType: 'giay-to-khac', fields: [] }
  assert.deepEqual(paperTargets('giấy phép kinh doanh còn hạn không', [CCCD, permit]), [permit])
  const form = { name: 'Tờ khai cấp Giấy xác nhận tình trạng hôn nhân', docType: 'to-khai-1.004873', fields: [] }
  assert.deepEqual(paperTargets('tờ khai này dùng để làm gì', [CCCD, form]), [form])
  // A paper whose own name holds a subject word ("quyết định", "văn bản") is still that paper.
  const decision = { name: 'Bản án/Quyết định ly hôn', docType: 'quyet-dinh-ly-hon', fields: [] }
  assert.deepEqual(paperTargets('Quyết định ly hôn này còn hiệu lực không?', [CCCD, decision]), [decision])
  const proxy = { name: 'Văn bản ủy quyền', docType: 'van-ban-uy-quyen', fields: [] }
  assert.deepEqual(paperTargets('văn bản ủy quyền này dùng để làm gì', [proxy]), [proxy])
  assert.deepEqual(paperTargets('Giấy này dùng để làm thủ tục gì?', [CCCD]), [CCCD], '"thủ tục gì" asks what the paper is for')
  assert.deepEqual(paperTargets('cmnd con han ko', [CCCD]), [CCCD], 'an alias typed without marks')
})

test('procedureAnswer names the procedures that ask for the paper, and one procedure is the answer\'s', () => {
  const one = procedureAnswer([{ ...CCCD, docType: 'xac-nhan-hon-nhan-cu', name: 'Giấy xác nhận tình trạng hôn nhân đã cấp' }], services)
  assert.match(one.text, /^Trong các thủ tục đang có, Giấy xác nhận tình trạng hôn nhân đã cấp được yêu cầu khi làm: /)
  assert.deepEqual(one.codes, ['1.004873'])
  const many = procedureAnswer([CCCD], services)
  assert.ok(many.codes.length > 1)
  for (const s of services.filter((x) => many.codes.includes(x.identifier))) assert.ok(many.text.includes(s.name.slice(1)), s.name)
})

test('procedureAnswer says when no procedure asks for the paper and asks where it is wanted, hiding a number in a printed title', () => {
  const none = procedureAnswer([DIPLOMA], services)
  assert.equal(none.text, 'Chưa thủ tục nào đang có trên hệ thống yêu cầu Bằng tốt nghiệp/Văn bằng. Bạn cho biết nơi đang yêu cầu giấy này để tôi tìm thủ tục phù hợp.')
  assert.deepEqual(none.codes, [])
  assert.doesNotMatch(procedureAnswer([{ name: 'Giấy số 079123456789', docType: 'giay-to-khac', fields: [] }], services).text, /079123456789/)
})
