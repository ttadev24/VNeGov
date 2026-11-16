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
import { readFileSync, readdirSync } from 'node:fs'
import { aboutPapers, asksProcedure, asksValidity, procedureAnswer, refersToPapers } from './paperQuestions.js'

const read = (path) => JSON.parse(readFileSync(new URL(`../data/${path}`, import.meta.url), 'utf8'))
const services = readdirSync(new URL('../data/services/', import.meta.url)).filter((f) => f.endsWith('.jsonld')).map((f) => read(`services/${f}`))
const CCCD = { name: 'Căn cước/Căn cước công dân', docType: 'can-cuoc', fields: [] }
const DIPLOMA = { name: 'Bằng tốt nghiệp/Văn bằng', docType: 'van-bang', fields: [] }

test('asksValidity hears the ways a citizen asks whether a paper still holds', () => {
  for (const q of ['giấy tờ của tôi còn hiệu lực không', 'còn hạn không?', 'Căn cước này hết hạn chưa', 'hạn sử dụng đến bao giờ', 'thẻ này có giá trị đến khi nào', 'giấy này còn dùng được không']) assert.ok(asksValidity(q), q)
  for (const q of ['giấy này để làm gì', 'cần giấy tờ gì', 'lệ phí bao nhiêu']) assert.ok(!asksValidity(q), q)
})

test('asksProcedure hears what a paper is for, in the citizen\'s words and in the server\'s own chips', () => {
  for (const q of ['giấy này để làm gì', 'giấy này dùng để làm gì?', 'Giấy này dùng để làm thủ tục gì?', 'Bằng tốt nghiệp này dùng làm được thủ tục gì?', 'Giấy này dùng làm được thủ tục gì?', 'bằng này dùng làm gì?', 'nộp cho thủ tục nào', 'cần cho thủ tục nào']) assert.ok(asksProcedure(q), q)
  for (const q of ['Tôi phải làm gì để đăng ký kết hôn', 'còn hạn không?', 'khai sinh cần gì']) assert.ok(!asksProcedure(q), q)
})

test('refersToPapers hears "this paper" and "my paper"', () => {
  for (const q of ['giấy này để làm gì', 'giấy tờ của tôi còn hiệu lực không', 'thẻ này còn hạn không', 'giấy đó nộp ở đâu']) assert.ok(refersToPapers(q), q)
  assert.ok(!refersToPapers('khai sinh cần gì'))
})

test('aboutPapers keeps a question about another paper with retrieval, even with papers riding along', () => {
  assert.ok(aboutPapers('giấy tờ của tôi còn hiệu lực không', [DIPLOMA]))
  assert.ok(aboutPapers('còn hạn không?', [CCCD]), 'a short question with no paper named is about the papers in view')
  assert.ok(aboutPapers('Căn cước còn hạn đến bao giờ vậy bạn?', [CCCD]), 'the paper is named')
  assert.ok(!aboutPapers('Giấy xác nhận tình trạng hôn nhân có hiệu lực bao lâu?', [CCCD]))
  assert.ok(!aboutPapers('Giấy xác nhận độc thân hiệu lực bao lâu?', [CCCD]), 'short, but it names another paper')
  for (const q of ['CMND còn dùng được không?', 'Hộ khẩu còn hiệu lực không?', 'Visa còn hạn không?']) assert.ok(!aboutPapers(q, [CCCD]), q)
  assert.ok(!aboutPapers('còn hạn không?', []))
})

test('procedureAnswer names the procedures that ask for the paper, and one procedure is the answer\'s', () => {
  const one = procedureAnswer([{ ...CCCD, docType: 'xac-nhan-hon-nhan-cu', name: 'Giấy xác nhận tình trạng hôn nhân đã cấp' }], services)
  assert.match(one.text, /^Trong các thủ tục đang có, Giấy xác nhận tình trạng hôn nhân đã cấp được yêu cầu khi làm: /)
  assert.deepEqual(one.codes, ['1.004873'])
  const many = procedureAnswer([CCCD], services)
  assert.ok(many.codes.length > 1)
  for (const s of services.filter((x) => many.codes.includes(x.identifier))) assert.ok(many.text.includes(s.name.slice(1)), s.name)
})

test('procedureAnswer says when no procedure asks for the paper and asks where it is wanted', () => {
  const none = procedureAnswer([DIPLOMA], services)
  assert.equal(none.text, 'Chưa thủ tục nào đang có trên hệ thống yêu cầu Bằng tốt nghiệp/Văn bằng. Bạn cho biết nơi đang yêu cầu giấy này để tôi tìm thủ tục phù hợp.')
  assert.deepEqual(none.codes, [])
  assert.equal(procedureAnswer([DIPLOMA], []).codes.length, 0)
})
