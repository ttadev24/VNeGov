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
import { MAX_QUESTION } from './askParam.js'
import { actionHref, answerView, checklistHref, choiceView, citeLabel, citedBasis, curlCommand, factsLine, followUp, latestAnswerId, lawLinks, replyView, serviceFacts } from './blocks.js'

test('actionHref checklist goes to /phieu?thu-tuc=<code>', () => {
  assert.equal(actionHref({ kind: 'checklist' }, { serviceCode: '1.004873' }), '/phieu?thu-tuc=1.004873')
  assert.equal(actionHref({ kind: 'checklist' }, {}), null)
  assert.equal(actionHref({ kind: 'checklist' }, { serviceCode: '../x' }), null)
})

test('checklistHref opens the sheet only when the actions offer the checklist for a real procedure code', () => {
  const items = (...kinds) => kinds.map((kind) => ({ kind }))
  assert.equal(checklistHref(items('checklist', 'ask-officer'), '1.004873'), '/phieu?thu-tuc=1.004873')
  assert.equal(checklistHref(items('ask-officer'), '1.004873'), null)
  assert.equal(checklistHref(items('checklist'), undefined), null)
  assert.equal(checklistHref(items('checklist'), '../x'), null)
  assert.equal(checklistHref(undefined, '1.004873'), null)
})

test('actionHref upload opens the chat with attachments and read has no address', () => {
  assert.equal(actionHref({ kind: 'upload' }), '/hoi-dap?dinh-kem=1')
  assert.equal(actionHref({ kind: 'upload' }, { serviceCode: '1.004873' }), '/hoi-dap?dinh-kem=1&thu-tuc=1.004873')
  assert.equal(actionHref({ kind: 'upload' }, { serviceCode: '../x' }), '/hoi-dap?dinh-kem=1')
  assert.equal(actionHref({ kind: 'read' }), null)
})

test('actionHref portal accepts only an https dichvucong.gov.vn address', () => {
  assert.equal(actionHref({ kind: 'portal', href: 'https://dichvucong.gov.vn/p/home' }), 'https://dichvucong.gov.vn/p/home')
  assert.equal(actionHref({ kind: 'portal', href: 'http://dichvucong.gov.vn/' }), null)
  assert.equal(actionHref({ kind: 'portal', href: 'https://evil.example/dichvucong.gov.vn' }), null)
  assert.equal(actionHref({ kind: 'portal', href: 'javascript:alert(1)' }), null)
})

test('citeLabel numbers from 1', () => {
  assert.equal(citeLabel(1), '1')
  assert.equal(citeLabel(12), '12')
  assert.equal(citeLabel(0), null)
  assert.equal(citeLabel(undefined), null)
})

test('serviceFacts reads figures from the record and leaves out what it lacks', () => {
  const ld = { offers: { price: 4000, priceCurrency: 'VND' }, processingTime: 'P3D', 'x:certificateValidityMonths': 6, provider: 'UBND cấp xã' }
  assert.deepEqual(serviceFacts(ld).map(({ key, value }) => [key, value]), [['fee', '4.000 đồng'], ['time', '3 ngày làm việc'], ['validity', '6 tháng'], ['place', 'UBND cấp xã']])
  assert.deepEqual(serviceFacts({}), [])
})

test('lawLinks points at /id/law and drops anything that is not a slug', () => {
  assert.deepEqual(lawLinks({ legislation: ['nd-123-2015/dieu-22', 'nq-18-2026-hdnd-hcm/phu-luc', '../x'] }), [
    { href: '/id/law/nd-123-2015/dieu-22', label: 'nd-123-2015, Điều 22' },
    { href: '/id/law/nq-18-2026-hdnd-hcm/phu-luc', label: 'nq-18-2026-hdnd-hcm, Phụ lục' },
  ])
})

test('curlCommand asks for JSON-LD at /id/service/<code>', () => {
  assert.equal(curlCommand('https://vnegov.example', '1.004873'), "curl -H 'Accept: application/ld+json' https://vnegov.example/id/service/1.004873")
})

test('choiceView turns a rule question into fact picks and the model question into label picks', () => {
  const rule = choiceView({ kind: 'clarify', source: 'rule', text: 'Đã kết hôn chưa?', fact: 'da-ket-hon', options: [{ value: 'khong', label: 'Chưa từng' }, { value: 'ly-hon', label: 'Đã ly hôn' }] })
  assert.deepEqual(rule.options.map((o) => o.pick), [{ fact: 'da-ket-hon', value: 'khong' }, { fact: 'da-ket-hon', value: 'ly-hon' }])
  const ai = choiceView({ kind: 'clarify', source: 'ai', text: 'Bạn muốn làm gì?', options: [{ value: 'Khai sinh', label: 'Khai sinh' }] })
  assert.deepEqual(ai.options[0].pick, { answer: 'Khai sinh' })
  assert.equal(choiceView({ kind: 'answer' }), null)
})

test('choiceView offers the officer next to the model question only', () => {
  const rule = choiceView({ kind: 'clarify', source: 'rule', text: 'Đã kết hôn chưa?', fact: 'da-ket-hon', options: [{ value: 'khong', label: 'Chưa từng' }] })
  const ai = choiceView({ kind: 'clarify', source: 'ai', text: 'Bạn muốn làm gì?', options: [{ value: 'Khai sinh', label: 'Khai sinh' }] })
  const ward = choiceView({ kind: 'choose-ward', text: 't', candidates: [{ code: '26740', name: 'Phường Sài Gòn' }] })
  assert.equal(ai.officer, true)
  assert.equal(rule.officer, false)
  assert.ok(!ward.officer)
})

test('choiceView lists districts then new wards for ask-district and marks the default ward', () => {
  const district = choiceView({ kind: 'ask-district', text: 't', districts: ['Quận 1'], newCandidates: [{ code: '26740', name: 'Phường Sài Gòn' }] })
  assert.deepEqual(district.options.map((o) => o.pick), [{ district: 'Quận 1' }, { wardCode: '26740' }])
  const ward = choiceView({ kind: 'choose-ward', text: 't', candidates: [{ code: '26740', name: 'Phường Sài Gòn', isDefault: true }] })
  assert.equal(ward.options[0].isDefault, true)
})

test('followUp adds the fact, keeps the procedure and counts a round', () => {
  const m = { question: 'Xin giấy xác nhận độc thân', history: [], facts: { a: '1' }, clarifyRounds: 0 }
  const next = followUp(m, { fact: 'da-ket-hon', value: 'ly-hon' }, { serviceCode: '1.004873' })
  assert.deepEqual(next, { question: m.question, history: [], wardCode: undefined, serviceCode: '1.004873', facts: { a: '1', 'da-ket-hon': 'ly-hon' }, clarifyRounds: 1 })
})

test('followUp answers the model by adding the label to the question, and a ward choice costs no round', () => {
  const m = { question: 'Tôi cần giấy', history: [], clarifyRounds: 1 }
  assert.equal(followUp(m, { answer: 'Khai sinh' }, {}).question, 'Tôi cần giấy Khai sinh')
  assert.equal(followUp(m, { answer: 'Khai sinh' }, {}).clarifyRounds, 2)
  const ward = followUp(m, { wardCode: '26740' }, {})
  assert.equal(ward.wardCode, '26740')
  assert.equal(ward.clarifyRounds, 1)
})

test('followUp keeps the question within the length the server accepts', () => {
  const m = { question: 'a'.repeat(MAX_QUESTION), history: [], clarifyRounds: 0 }
  const next = followUp(m, { answer: 'Khai sinh' }, {}).question
  assert.equal(next.length, MAX_QUESTION)
  assert.ok(next.endsWith('Khai sinh'))
})

test('choiceView asks for the old ward with a text box and no buttons, and every question back has the text box', () => {
  assert.deepEqual(choiceView({ kind: 'ask-ward', text: 'Phường/xã cũ của bạn tên là gì?' }), { text: 'Phường/xã cũ của bạn tên là gì?', options: [], freeText: true })
  const rule = choiceView({ kind: 'clarify', source: 'rule', text: 't', fact: 'f', options: [{ value: 'a', label: 'A' }] })
  const ai = choiceView({ kind: 'clarify', source: 'ai', text: 't', options: [{ value: 'A', label: 'A' }] })
  const ward = choiceView({ kind: 'choose-ward', text: 't', candidates: [{ code: '26740', name: 'Phường Sài Gòn' }] })
  const district = choiceView({ kind: 'ask-district', text: 't', districts: ['Quận 1'] })
  for (const v of [rule, ai, ward, district]) assert.equal(v.freeText, true)
})

const ASKED = { question: 'Phường cũ của tôi nay là phường nào?', history: [], clarifyRounds: 0 }

test('followUp sends a typed reply to a ward question with the question, replyTo ward and the bare reply, at no round', () => {
  const next = followUp(ASKED, { text: '  Phường 7 ' }, { kind: 'ask-ward' })
  assert.equal(next.question, 'Phường cũ của tôi nay là phường nào? Phường 7')
  assert.equal(next.replyTo, 'ward')
  assert.equal(next.wardReply, 'Phường 7')
  assert.equal(next.clarifyRounds, 0)
  for (const kind of ['choose-ward', 'ask-district']) {
    const reply = followUp(ASKED, { text: 'Quận 3' }, { kind })
    assert.equal(reply.replyTo, 'ward', kind)
    assert.equal(reply.wardReply, 'Quận 3', kind)
  }
})

test('followUp marks every pick in reply to a ward question, and never copies replyTo from the message', () => {
  assert.equal(followUp(ASKED, { wardCode: '26740' }, { kind: 'choose-ward' }).replyTo, 'ward')
  assert.equal(followUp(ASKED, { district: 'Quận 3' }, { kind: 'ask-district' }).replyTo, 'ward')
  assert.equal('wardReply' in followUp(ASKED, { wardCode: '26740' }, { kind: 'choose-ward' }), false, 'a button carries no typed reply')
  const after = { ...ASKED, replyTo: 'ward' }
  assert.equal('replyTo' in followUp(after, { answer: 'Khai sinh' }, { kind: 'clarify', source: 'ai' }), false)
})

// The ward a typed reply named is what the server reads the choice or the district against, so a button after it keeps it.
test('followUp keeps a typed ward reply on the ward or district picked after it', () => {
  const typed = followUp(ASKED, { text: '7' }, { kind: 'ask-ward' })
  const ward = followUp(typed, { wardCode: '27139' }, { kind: 'choose-ward' })
  assert.equal(ward.wardReply, '7')
  assert.equal(ward.replyTo, 'ward')
  assert.equal(ward.wardCode, '27139')
  const district = followUp(typed, { district: 'Quận 3' }, { kind: 'ask-district' })
  assert.equal(district.wardReply, '7')
  assert.equal(district.question, 'Phường cũ của tôi nay là phường nào? 7 Quận 3')
  const newWard = followUp(typed, { wardCode: '26740' }, { kind: 'ask-district' })
  assert.equal(newWard.wardReply, '7')
})

test('followUp keeps the typed ward when the district is typed too, so the district does not replace it', () => {
  const typed = followUp(ASKED, { text: '7' }, { kind: 'ask-ward' })
  const district = followUp(typed, { text: '3' }, { kind: 'ask-district' })
  assert.equal(district.question, 'Phường cũ của tôi nay là phường nào? 7 Quận 3')
  assert.equal(district.wardReply, '7')
  assert.equal(followUp(typed, { text: 'Không nhớ' }, { kind: 'ask-district' }).wardReply, undefined, '"không nhớ" still goes alone')
})

test('followUp adds a typed reply to any other question back as an answer, with no replyTo, and counts a round', () => {
  const m = { question: 'Tôi cần giấy', history: [], clarifyRounds: 0 }
  for (const result of [{ kind: 'clarify', source: 'ai' }, { kind: 'clarify', source: 'rule' }, { kind: 'answer' }]) {
    const next = followUp(m, { text: '  Khai sinh cho con  ' }, result)
    assert.equal(next.question, 'Tôi cần giấy Khai sinh cho con', result.kind)
    assert.equal('replyTo' in next, false, result.kind)
    assert.equal('wardReply' in next, false, result.kind)
    assert.equal(next.clarifyRounds, 1, result.kind)
  }
})

test('followUp keeps the procedure of a rule question for a typed reply, as for a picked fact', () => {
  const m = { question: 'Xin giấy xác nhận độc thân', history: [], clarifyRounds: 0 }
  assert.equal(followUp(m, { text: 'Tôi đã ly hôn' }, { kind: 'clarify', source: 'rule', serviceCode: '1.004873' }).serviceCode, '1.004873')
  assert.equal(followUp({ ...m, serviceCode: '1.000001' }, { text: 'Tôi đã ly hôn' }, { kind: 'clarify', source: 'ai' }).serviceCode, '1.000001')
})

test('followUp sends a greeting, or "không nhớ" to a ward question, on its own so the server answers the turn itself', () => {
  assert.deepEqual(followUp(ASKED, { text: 'Không nhớ' }, { kind: 'ask-ward' }), { ...ASKED, wardCode: undefined, serviceCode: undefined, facts: undefined, question: 'Không nhớ', replyTo: 'ward' })
  assert.equal(followUp(ASKED, { text: 'tôi không biết' }, { kind: 'choose-ward' }).question, 'tôi không biết')
  assert.equal(followUp(ASKED, { text: 'Xin chào' }, { kind: 'ask-district' }).question, 'Xin chào')
  const chat = followUp({ question: 'Tôi cần giấy', history: [], clarifyRounds: 1 }, { text: 'cảm ơn' }, { kind: 'clarify', source: 'ai' })
  assert.equal(chat.question, 'cảm ơn')
  assert.equal('replyTo' in chat, false)
  // Outside a ward question "không biết" answers the model's question: it goes with the question, as an option would.
  assert.equal(followUp({ question: 'Tôi cần giấy', history: [], clarifyRounds: 0 }, { text: 'Không biết' }, { kind: 'clarify', source: 'ai' }).question, 'Tôi cần giấy Không biết')
})

test('followUp adds a typed ward as written, so a xã or thị trấn named without its kind word is not made a phường', () => {
  const asked = (text, kind = 'ask-ward') => followUp(ASKED, { text }, { kind })
  for (const text of ['Bến Nghé', '7', 'Tân Thông Hội', 'Củ Chi', 'Phường Bến Nghé', 'P.7', 'Xã Tân Thông Hội']) {
    const next = asked(text)
    assert.equal(next.question, `${ASKED.question} ${text}`, text)
    assert.equal(next.wardReply, text, text)
  }
  assert.equal(asked('Sài Gòn', 'choose-ward').question, `${ASKED.question} Sài Gòn`)
  // The district question waits for a district: a bare number is one ("5" for Quận 5); the server still gets the reply as typed.
  assert.equal(asked('5', 'ask-district').question, `${ASKED.question} Quận 5`)
  assert.equal(asked('5', 'ask-district').wardReply, '5')
  assert.equal(asked('Bình Thạnh', 'ask-district').question, `${ASKED.question} Bình Thạnh`)
  assert.equal(asked('Quận 3', 'ask-district').question, `${ASKED.question} Quận 3`)
})

test('followUp keeps a typed reply within the length the server accepts', () => {
  const m = { question: 'a'.repeat(MAX_QUESTION), history: [], clarifyRounds: 0 }
  const next = followUp(m, { text: 'Bến Nghé' }, { kind: 'ask-ward' }).question
  assert.equal(next.length, MAX_QUESTION)
  assert.ok(next.endsWith(' Bến Nghé'))
})

test('replyView reads a greeting, a ward help and a no-basis reply, with their suggestions, links and note', () => {
  const suggestions = [{ question: 'Khai sinh cần gì?', source: 'service:1.000001' }, { question: 'Kết hôn ở đâu?', source: 'KT-0001' }]
  assert.deepEqual(replyView({ kind: 'greeting', text: 'Xin chào!', suggestions, model: null }), { kind: 'greeting', text: 'Xin chào!', suggestions: suggestions.map((s) => s.question), links: [] })
  assert.deepEqual(replyView({ kind: 'ward-help', text: 'Không sao.', links: [{ label: 'Xem bản đồ phường mới', href: '/do-thi' }] }),
    { kind: 'greeting', text: 'Không sao.', suggestions: [], links: [{ label: 'Xem bản đồ phường mới', href: '/do-thi' }] })
  assert.deepEqual(replyView({ kind: 'no-basis', text: 'Chưa có căn cứ.', suggestions, note: 'Mang theo giấy tờ tùy thân.' }),
    { kind: 'no-basis', text: 'Chưa có căn cứ.', suggestions: suggestions.map((s) => s.question), note: 'Mang theo giấy tờ tùy thân.' })
  for (const kind of ['answer', 'clarify', 'ask-ward', undefined]) assert.equal(replyView({ kind, text: 't' }), null, kind)
})

test('replyView reads an older reply without suggestions, links or note, and drops what it cannot show', () => {
  assert.deepEqual(replyView({ kind: 'no-basis', text: 'Chưa có căn cứ.' }), { kind: 'no-basis', text: 'Chưa có căn cứ.', suggestions: [], note: null })
  assert.deepEqual(replyView({ kind: 'greeting', text: 'Xin chào!' }), { kind: 'greeting', text: 'Xin chào!', suggestions: [], links: [] })
  const odd = replyView({ kind: 'greeting', text: 'x', suggestions: [{ question: ' ' }, null, { question: 'A?' }, { question: 'A?' }, 'B?', { question: 'C?' }, { question: 'D?' }, { question: 'E?' }],
    links: [{ label: 'Ngoài', href: 'https://example.com' }, { label: 'Hai gạch', href: '//example.com' }, { label: '', href: '/do-thi' }, { label: 'Bản đồ', href: '/do-thi' }] })
  assert.deepEqual(odd.suggestions, ['A?', 'C?', 'D?', 'E?'])
  assert.deepEqual(odd.links, [{ label: 'Bản đồ', href: '/do-thi' }])
  assert.equal(replyView({ kind: 'no-basis', text: 't', note: '   ' }).note, null)
})

const LONG_NOTE = 'Ngay trong ngày tiếp nhận yêu cầu, trường hợp nhận hồ sơ sau 15 giờ mà không giải quyết được ngay thì trả kết quả trong ngày làm việc tiếp theo (Điều 18 Luật Hộ tịch 2014).'
const PAPERS = { type: 'docs', items: [{ name: 'Tờ khai', required: true }, { name: 'Căn cước', required: true }, { name: 'Giấy xác nhận tình trạng hôn nhân', required: true }, { name: 'Trích lục ly hôn', required: false }] }

test('factsLine: a zero fee is Miễn phí, the deadline is its short figure, the papers are counted', () => {
  const facts = { type: 'facts', items: [
    { key: 'fee', label: 'Lệ phí', value: '0 đồng', amount: 0 },
    { key: 'time', label: 'Thời hạn giải quyết', value: LONG_NOTE, iso: 'P1D', cite: 2 },
    { key: 'place', label: 'Nơi nộp', value: 'UBND cấp xã' },
  ] }
  assert.deepEqual(factsLine([facts, PAPERS]), [
    { key: 'fee', label: 'Lệ phí', value: 'Miễn phí' },
    { key: 'time', label: 'Thời hạn', value: '1 ngày làm việc', cite: 2 },
    { key: 'papers', label: 'Hồ sơ', value: '3 giấy bắt buộc' },
  ])
})

test('factsLine: a fee with an amount keeps its value, a short deadline text is the figure itself', () => {
  const facts = { type: 'facts', items: [
    { key: 'fee', label: 'Lệ phí', value: '8.000 đồng', amount: 8000, cite: 1 },
    { key: 'time', label: 'Thời hạn giải quyết', value: '03 ngày làm việc', iso: 'P3D' },
  ] }
  assert.deepEqual(factsLine([facts]), [
    { key: 'fee', label: 'Lệ phí', value: '8.000 đồng', cite: 1 },
    { key: 'time', label: 'Thời hạn', value: '03 ngày làm việc' },
  ])
})

test('factsLine: without the ISO field it reads the value, and a long note it cannot shorten is left out', () => {
  const iso = { type: 'facts', items: [{ key: 'fee', label: 'Lệ phí', value: '0 đồng' }, { key: 'time', label: 'Thời hạn giải quyết', value: 'P5D' }] }
  assert.deepEqual(factsLine([iso]), [{ key: 'fee', label: 'Lệ phí', value: 'Miễn phí' }, { key: 'time', label: 'Thời hạn', value: '5 ngày làm việc' }])
  const note = { type: 'facts', items: [{ key: 'time', label: 'Thời hạn giải quyết', value: LONG_NOTE }, { key: 'fee', label: 'Lệ phí', value: LONG_NOTE }] }
  assert.deepEqual(factsLine([note]), [])
  assert.deepEqual(factsLine([{ type: 'facts', items: [{ key: 'time', label: 'Thời hạn giải quyết', value: 'P1M' }] }]), [])
})

test('factsLine reads the facts block as the server sends it: value and iso, no text', () => {
  const long = { type: 'facts', items: [{ key: 'time', label: 'Thời hạn giải quyết', value: LONG_NOTE, iso: 'P1D' }] }
  assert.deepEqual(factsLine([long]), [{ key: 'time', label: 'Thời hạn', value: '1 ngày làm việc' }])
  const short = { type: 'facts', items: [{ key: 'time', label: 'Thời hạn giải quyết', value: '03 ngày làm việc', iso: 'P3D' }] }
  assert.deepEqual(factsLine([short]), [{ key: 'time', label: 'Thời hạn', value: '03 ngày làm việc' }])
  const isoOnly = { type: 'facts', items: [{ key: 'time', label: 'Thời hạn giải quyết', value: 'P2D', iso: 'P2D' }] }
  assert.deepEqual(factsLine([isoOnly]), [{ key: 'time', label: 'Thời hạn', value: '2 ngày làm việc' }])
})

// The facts block of 1.004873 exactly as server/blocks.test.js pins it ("facts block also sends the raw deadline and fee").
const NOTE_1_004873 = '03 ngày làm việc kể từ ngày nhận đủ hồ sơ hợp lệ (Nghị định 123/2015/NĐ-CP Điều 22 khoản 3); trường hợp phải xác minh thì thời gian gửi văn bản yêu cầu và trả lời kết quả không tính vào thời hạn (Nghị định 123/2015/NĐ-CP Điều 3 khoản 4).'
test('factsLine reads the deadline of 1.004873 from the server facts block', () => {
  const facts = { type: 'facts', items: [
    { key: 'fee', label: 'Lệ phí', value: '4.000 đồng', amount: 4000, cite: 2 },
    { key: 'time', label: 'Thời hạn giải quyết', value: NOTE_1_004873, iso: 'P3D', cite: 3 },
  ] }
  assert.deepEqual(factsLine([facts]).find((f) => f.key === 'time'), { key: 'time', label: 'Thời hạn', value: '3 ngày làm việc', cite: 3 })
})

test('factsLine is empty for an answer without a procedure', () => {
  assert.deepEqual(factsLine([{ type: 'place', old: 'Phường Bến Nghé', now: 'Phường Sài Gòn' }, { type: 'basis', items: [] }]), [])
  assert.deepEqual(factsLine(undefined), [])
  assert.deepEqual(factsLine([{ type: 'docs', items: [{ name: 'Trích lục', required: false }] }]), [])
})

const BASIS = [1, 2, 3, 4, 5].map((n) => ({ n, id: `c${n}` }))
const ns = (items) => items.map((c) => c.n)

test('citedBasis keeps the basis lines the answer cites with [n], in basis order and once each', () => {
  assert.deepEqual(ns(citedBasis('Lệ phí 4.000 đồng [3]. Nộp tại UBND [1], xem thêm [3].', BASIS)), [1, 3])
  assert.deepEqual(ns(citedBasis('Theo [1, 2] và [4–5].', BASIS)), [1, 2, 4, 5])
  assert.deepEqual(ns(citedBasis('Xem [2-4].', BASIS)), [2, 3, 4])
})

test('citedBasis ignores numbers that name no basis line and amounts in brackets', () => {
  assert.deepEqual(ns(citedBasis('Theo [9] và [2].', BASIS)), [2])
  assert.deepEqual(ns(citedBasis('Phí [5000000] đồng [1].', BASIS)), [1])
})

test('citedBasis shows the first two lines when the answer cites none', () => {
  assert.deepEqual(ns(citedBasis('Phường Bến Nghé nay thuộc Phường Sài Gòn.', BASIS)), [1, 2])
  assert.deepEqual(ns(citedBasis('Theo [9].', BASIS)), [1, 2])
  assert.deepEqual(ns(citedBasis(undefined, [{ n: 1, id: 'a' }])), [1])
  assert.deepEqual(citedBasis('x', []), [])
})

test('citedBasis takes a limit for an answer that cites nothing', () => {
  assert.deepEqual(ns(citedBasis('Phường Bến Nghé nay thuộc Phường Sài Gòn.', BASIS, 1)), [1])
  assert.deepEqual(ns(citedBasis('Theo [3].', BASIS, 1)), [3])
})

const basisBlock = (count) => ({ type: 'basis', items: BASIS.slice(0, count) })

test('answerView: a ward lookup has one chip and folds the other basis lines so every one stays reachable', () => {
  const one = answerView({ text: 'Phường Bến Nghé nay thuộc Phường Sài Gòn.', blocks: [basisBlock(1)] })
  assert.deepEqual(ns(one.chips), [1])
  assert.equal(one.basisFold, false)
  assert.deepEqual(one.line, [])
  const three = answerView({ text: 'Phường Bến Nghé nay thuộc Phường Sài Gòn.', blocks: [basisBlock(3)] })
  assert.deepEqual(ns(three.chips), [1])
  assert.equal(three.basisFold, true)
})

test('answerView: without a procedure the basis folds only when a line has no chip', () => {
  assert.equal(answerView({ text: 'Theo [1] và [2].', blocks: [basisBlock(2)] }).basisFold, false)
  assert.equal(answerView({ text: 'Theo [2].', blocks: [basisBlock(2)] }).basisFold, true)
  assert.equal(answerView({ text: 'Không có căn cứ.', blocks: [] }).basisFold, false)
})

test('answerView: a procedure answer has two chips at most when it cites nothing, its facts line and the basis folded', () => {
  const view = answerView({ text: 'Đăng ký kết hôn.', serviceCode: '1.000894', blocks: [basisBlock(5), PAPERS] })
  assert.deepEqual(ns(view.chips), [1, 2])
  assert.equal(view.basisFold, true)
  assert.equal(view.docs.length, 4)
  assert.deepEqual(view.line, [{ key: 'papers', label: 'Hồ sơ', value: '3 giấy bắt buộc' }])
})

// DESIGN.md section 5, Button: in the chat only the newest answer keeps "Chuẩn bị hồ sơ" as the primary button.
test('latestAnswerId names the newest answer of the chat, whatever came after it', () => {
  const answer = (id) => ({ id, role: 'bot', result: { kind: 'answer', text: 'x' } })
  const messages = [{ id: 0, role: 'user' }, answer(1), { id: 2, role: 'user' }, answer(3), answer(5), { id: 6, role: 'bot', result: { kind: 'greeting' } }]
  assert.equal(latestAnswerId(messages), 5)
  assert.deepEqual(messages.filter((m) => m.result?.kind === 'answer').map((m) => m.id === latestAnswerId(messages)), [false, false, true])
  assert.equal(latestAnswerId([{ id: 0, role: 'user' }]), null)
})

test('answerView: the note that figures were checked stands only under an answer that has figures', () => {
  assert.equal(answerView({ text: 'Bạn nộp hồ sơ tại cơ quan đăng ký hộ tịch nơi cư trú của con.', blocks: [] }).figures, false)
  assert.equal(answerView({ text: 'Lệ phí là 4.000 đồng.', blocks: [] }).figures, true)
  assert.equal(answerView({ text: 'Bạn cần tờ khai.', serviceCode: '1.004873', blocks: [{ type: 'facts', items: [{ key: 'fee', label: 'Lệ phí', value: '4.000 đồng' }] }] }).figures, true)
})

test('answerView: a citation marker is no figure', () => {
  assert.equal(answerView({ text: 'Bạn nộp hồ sơ tại cơ quan đăng ký hộ tịch nơi cư trú của con [1].', blocks: [] }).figures, false)
  assert.equal(answerView({ text: 'Lệ phí là 4.000 đồng [1].', blocks: [] }).figures, true)
})
