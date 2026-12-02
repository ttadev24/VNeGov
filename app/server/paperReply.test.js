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
import { paperCatalog } from './paperCatalog.js'
import { buildAreaIndex } from './areas.js'
import { REPLY_TOOL, defaultLead, replyToPapers } from './paperReply.js'

const read = (path) => JSON.parse(readFileSync(new URL(`../data/${path}`, import.meta.url), 'utf8'))
const docTypes = read('doc-types.json')
const services = readdirSync(new URL('../data/services/', import.meta.url)).filter((f) => f.endsWith('.jsonld')).map((f) => read(`services/${f}`))
const catalog = paperCatalog(docTypes, services, ['1.004873'])
const csv = (file) => readFileSync(new URL(`../data/${file}`, import.meta.url), 'utf8').trim().split('\n').slice(1).map((l) => l.split(','))
const hcm = csv('areas-hcm.csv')
const index = buildAreaIndex(
  hcm.map((r) => ({ code: r[0], name: r[1], district: r[2], province: r[3], new_code: r[4], is_default: r[7] === 'true' })),
  [...new Map(hcm.map((r) => [r[4], { code: r[4], name: r[5] }])).values()],
  csv('areas-vn-names.csv').map(([name, province]) => ({ name, province })))

const f = (id, value, checked = true) => ({ id, value, checked })
const ID_NUMBER = '079185001234'
const card = { source: 'anh-1', docType: 'can-cuoc', fields: [f('holderName', 'TRẦN THỊ BÍCH PHƯỢNG'), f('holderBirthDate', '14/03/1985'), f('id_number', ID_NUMBER)] }
const replies = (args) => async () => ({ tool_calls: [{ function: { name: 'paper_reply', arguments: JSON.stringify(args) } }] })
const reply = (over) => replyToPapers({ message: '', readings: [card], services, catalog, index, chat: replies({ text: 'Đây là căn cước của bạn.' }), ...over })
const actions = (blocks) => blocks.find((b) => b.type === 'actions').items.map((a) => a.kind)

test('REPLY_TOOL offers only the given procedure codes and caps the suggestions', () => {
  const { function: fn } = REPLY_TOOL(['1.004873'])
  assert.equal(fn.name, 'paper_reply')
  assert.deepEqual(fn.parameters.required, ['text'])
  assert.deepEqual(fn.parameters.properties.serviceCode.enum, ['1.004873'])
  assert.equal(fn.parameters.properties.suggestions.maxItems, 4)
  assert.equal(fn.parameters.properties.suggestions.items.maxLength, 80)
  assert.ok(!('serviceCode' in REPLY_TOOL([]).function.parameters.properties), 'an empty enum is not a valid schema')
})

test('replyToPapers keeps the model text and suggestions', async () => {
  const seen = []
  const chat = async (messages, tools) => {
    seen.push({ messages, tools })
    return replies({ text: 'Đây là căn cước của bạn.', serviceCode: '1.004873', suggestions: ['Căn cước này dùng làm được thủ tục gì?', 'Tôi cần thêm giấy gì?'] })()
  }
  const r = await reply({ message: 'Tôi muốn xin xác nhận độc thân', chat })
  assert.equal(r.text, 'Đây là căn cước của bạn.')
  assert.equal(r.serviceCode, '1.004873')
  assert.deepEqual(r.suggestions, ['Căn cước này dùng làm được thủ tục gì?', 'Tôi cần thêm giấy gì?'])
  assert.deepEqual(actions(r.blocks), ['checklist', 'upload'])
  assert.ok(!r.blocks.some((b) => b.type === 'paper-issues'), 'a well-formed card raises nothing')

  const [{ messages, tools }] = seen
  assert.equal(tools[0].function.name, 'paper_reply')
  assert.ok(tools[0].function.parameters.properties.serviceCode.enum.includes('1.004873'))
  const system = messages.find((m) => m.role === 'system').content
  assert.match(system, /lệ phí/i)
  assert.match(system, /thời hạn/i)
  assert.match(system, /điều luật/i)
  assert.match(system, /1\.004873/, 'the candidates are listed for the model')
  // Values ride in a user turn, the only kind chat() redacts before Claude.
  assert.ok(!system.includes(ID_NUMBER) && !system.includes('PHƯỢNG'))
  const user = messages.filter((m) => m.role === 'user').map((m) => m.content).join('\n')
  assert.match(user, /Tôi muốn xin xác nhận độc thân/)
  assert.match(user, /TRẦN THỊ BÍCH PHƯỢNG/)
})

test('replyToPapers replaces a lead that names a fee', async () => {
  const r = await reply({ chat: replies({ text: 'Lệ phí 50.000 đồng', suggestions: ['Câu một?', 'Câu hai?'] }) })
  assert.equal(r.text, 'Tôi đã đọc 1 giấy. Bạn muốn làm gì tiếp với giấy này?')
  const article = await reply({ chat: replies({ text: 'Theo Điều 18 Luật Hộ tịch, bạn cần nộp tờ khai.' }) })
  assert.equal(article.text, 'Tôi đã đọc 1 giấy. Bạn muốn làm gì tiếp với giấy này?')
})

test('replyToPapers drops a serviceCode outside the candidates', async () => {
  // 2.000815 is published but asks for no can-cuoc, so it is no candidate for this card.
  const r = await reply({ chat: replies({ text: 'Đây là căn cước của bạn.', serviceCode: '2.000815' }) })
  assert.equal(r.serviceCode, undefined)
  assert.deepEqual(actions(r.blocks), ['upload'])
})

test('replyToPapers falls back when chat throws', async () => {
  const r = await reply({ chat: async () => { throw new Error('LLM HTTP 500') } })
  assert.equal(r.text, 'Tôi đã đọc 1 giấy. Bạn muốn làm gì tiếp với giấy này?')
  assert.ok(r.suggestions.length >= 2 && r.suggestions.length <= 4)
  assert.ok(r.suggestions.every((s) => typeof s === 'string' && s.length <= 80))
  assert.ok(r.suggestions.some((s) => /Căn cước/.test(s)), 'the default questions follow the paper type')
  const none = await reply({ chat: async () => ({ content: 'Xin chào' }) })
  assert.equal(none.text, 'Tôi đã đọc 1 giấy. Bạn muốn làm gì tiếp với giấy này?')
})

test('a reading with no fields never says the paper is complete', async () => {
  let called = false
  const chat = async () => { called = true; return replies({ text: 'Tờ khai của bạn đã điền đầy đủ.' })() }
  const r = await reply({ readings: [{ source: 'anh-1', docType: 'to-khai-1.004873', fields: [] }], chat })
  assert.equal(r.text, 'Tôi chưa đọc được thông tin trên giấy. Bạn chụp lại rõ hơn nhé.')
  assert.equal(called, false)
  assert.ok(!r.blocks.some((b) => b.type === 'paper-issues'), 'an unread form is not a form with every cell empty')
  assert.deepEqual(actions(r.blocks), ['upload'])
})

test('the server checks become issue and place blocks, and the default lead counts them', async () => {
  const readings = [
    card,
    { source: 'anh-2', docType: 'giay-khai-sinh', fields: [f('holderName', 'TRẦN THỊ BÍCH PHƯỢNG'), f('holderBirthDate', '15/03/1985', false)] },
    { source: 'anh-3', docType: 'xac-nhan-cu-tru', fields: [f('holderName', 'TRẦN THỊ BÍCH PHƯỢNG'), f('address', '12 Lê Lợi, Phường Bến Nghé, Quận 1')] },
  ]
  const r = await reply({ readings, chat: async () => { throw new Error('down') } })
  const issues = r.blocks.find((b) => b.type === 'paper-issues')
  assert.deepEqual(issues.items.map((i) => i.fieldId), ['holderBirthDate'])
  assert.match(issues.items[0].text, /cần kiểm lại ảnh/)
  assert.deepEqual(r.blocks.filter((b) => b.type === 'place'), [{ type: 'place', old: 'Phường Bến Nghé (Quận 1)', now: 'Phường Sài Gòn' }])
  assert.equal(r.text, 'Tôi đã đọc 3 giấy và thấy 1 chỗ cần xem lại.')
})

test('a paper of this turn is checked against the papers confirmed before, which are not read again', async () => {
  const birth = (source, date) => ({ source, docType: 'giay-khai-sinh', fields: [f('holderName', 'TRẦN THỊ BÍCH PHƯỢNG'), f('holderBirthDate', date)] })
  const earlier = [birth('anh-1', '15/03/1985'), birth('anh-2', '16/03/1985')]
  const r = await reply({ readings: [{ ...card, source: 'anh-3' }], earlier, chat: async () => { throw new Error('down') } })
  const items = r.blocks.find((b) => b.type === 'paper-issues').items
  // anh-3 against each paper from before; the two from before differ too, but that was told on their own turn.
  assert.deepEqual(items.map((i) => [i.fieldId, i.a.source, i.b.source]), [['holderBirthDate', 'anh-3', 'anh-1'], ['holderBirthDate', 'anh-3', 'anh-2']])
  assert.equal(r.text, 'Tôi đã đọc 1 giấy và thấy 2 chỗ cần xem lại.', 'the papers from before are not counted as read')
})

test('defaultLead tells no fields, warnings and none apart', () => {
  assert.equal(defaultLead({ readings: [{ docType: 'can-cuoc', fields: [f('holderName', ' ')] }], issues: [], mismatches: [] }), 'Tôi chưa đọc được thông tin trên giấy. Bạn chụp lại rõ hơn nhé.')
  assert.equal(defaultLead({ readings: [card, card], issues: [{}], mismatches: [{}, {}] }), 'Tôi đã đọc 2 giấy và thấy 3 chỗ cần xem lại.')
  assert.equal(defaultLead({ readings: [card], issues: [], mismatches: [] }), 'Tôi đã đọc 1 giấy. Bạn muốn làm gì tiếp với giấy này?')
})

test('defaultLead speaks of the papers, not of one paper, when several were read', () => {
  assert.equal(defaultLead({ readings: [card, { ...card, source: 'anh-2' }], issues: [], mismatches: [] }), 'Tôi đã đọc 2 giấy. Bạn muốn làm gì tiếp với các giấy này?')
})

test('with a warning found, the lead is the server\'s own, never the model\'s word that the papers are complete', async () => {
  const form = { source: 'anh-1', docType: 'to-khai-1.004873', fields: [f('fullName', 'LÊ VĂN AN')] }
  const r = await reply({ readings: [form], chat: replies({ text: 'Tờ khai của bạn đã điền đầy đủ và hợp lệ.', suggestions: ['Nộp tờ khai ở đâu?', 'Tôi cần thêm giấy gì?'] }) })
  assert.ok(r.blocks.some((b) => b.type === 'paper-issues'), 'the form has required cells left empty')
  assert.match(r.text, /^Tôi đã đọc 1 giấy và thấy \d+ chỗ cần xem lại\.$/)
  assert.deepEqual(r.suggestions, ['Nộp tờ khai ở đâu?', 'Tôi cần thêm giấy gì?'], 'the model\'s suggestions are still kept')
})

test('suggestions past 80 characters, past four, or naming a fee are dropped', async () => {
  const long = 'Câu hỏi này dài quá tám mươi ký tự nên không được giữ lại trong danh sách gợi ý của lượt này'
  const r = await reply({ chat: replies({ text: 'Đây là căn cước của bạn.', suggestions: ['Một?', long, 'Lệ phí 50.000 đồng phải không?', 'Hai?', 'Ba?', 'Bốn?', 'Năm?'] }) })
  // The server's own question about the card leads (it can answer it), then the model's that pass the guard.
  assert.deepEqual(r.suggestions, ['Căn cước này dùng làm được thủ tục gì?', 'Một?', 'Hai?', 'Ba?'])
})

const DEFAULT = 'Tôi đã đọc 1 giấy. Bạn muốn làm gì tiếp với giấy này?'

test('a lead naming money, a deadline or a law number is replaced, a clean one is kept', async () => {
  for (const said of ['Phí là 50.000đ', 'phí 50.000đ.', 'Lệ phí 50.000 VNĐ.', 'Bạn nộp 50 nghìn', 'Kết quả có sau 15 ngày làm việc.', 'Chờ 2 tháng nhé', 'Theo Điều 16 bạn cần nộp tờ khai.', 'Theo khoản 2 thì cần thêm giấy.']) {
    assert.equal((await reply({ chat: replies({ text: said }) })).text, DEFAULT, said)
  }
  for (const said of ['Số căn cước cần đủ 12 chữ số.', 'Tôi đã đọc 2 giấy.', 'Giấy khai sinh ghi ngày sinh 14/03/1985.']) {
    assert.equal((await reply({ chat: replies({ text: said }) })).text, said, said)
  }
})

test('a lead past 300 characters is replaced, one of 300 is kept', async () => {
  const of = (n) => 'Đây là căn cước của bạn'.padEnd(n - 1, ' a').concat('.')
  assert.equal(of(300).length, 300)
  assert.equal((await reply({ chat: replies({ text: of(300) }) })).text, of(300))
  assert.equal((await reply({ chat: replies({ text: of(301) }) })).text, DEFAULT)
})

test('suggestions naming a deadline or a law number are dropped, the defaults survive the guard', async () => {
  const r = await reply({ chat: replies({ text: 'Đây là căn cước của bạn.', suggestions: ['Mất 15 ngày làm việc à?', 'Khoản 2 nói gì?', 'Phí 50.000đ phải không?', 'Một?', 'Hai?'] }) })
  assert.deepEqual(r.suggestions, ['Căn cước này dùng làm được thủ tục gì?', 'Một?', 'Hai?'])
  const fallback = await reply({ serviceCode: '1.004873', chat: async () => { throw new Error('down') } })
  assert.ok(fallback.suggestions.includes('Làm thủ tục cấp Giấy xác nhận tình trạng hôn nhân cần những giấy gì?'))
  assert.ok(fallback.suggestions.includes('Căn cước này dùng làm được thủ tục gì?'))
})

test('the page serviceCode is offered first, kept unless the model picks another, and dropped when unpublished', async () => {
  let tools, system
  const pick = (args) => async (messages, offered) => { tools = offered; system = messages[0].content; return replies(args)() }
  // 2.000815 is published but asks for no can-cuoc: only the page can bring it.
  const kept = await reply({ serviceCode: '2.000815', chat: pick({ text: 'Đây là căn cước của bạn.' }) })
  assert.equal(tools[0].function.parameters.properties.serviceCode.enum[0], '2.000815')
  assert.match(system, /2\.000815/)
  assert.equal(kept.serviceCode, '2.000815')
  assert.deepEqual(actions(kept.blocks), ['checklist', 'upload'])
  assert.equal((await reply({ serviceCode: '2.000815', chat: async () => { throw new Error('down') } })).serviceCode, '2.000815')
  assert.equal((await reply({ serviceCode: '2.000815', chat: pick({ text: 'Đây là căn cước của bạn.', serviceCode: '1.004873' }) })).serviceCode, '1.004873')

  await reply({ serviceCode: '1.004873', chat: pick({ text: 'Đây là căn cước của bạn.' }) })
  const codes = tools[0].function.parameters.properties.serviceCode.enum
  assert.equal(codes.filter((c) => c === '1.004873').length, 1, 'a page code that is a candidate is offered once')

  const unpublished = await reply({ serviceCode: '9.999999', chat: pick({ text: 'Đây là căn cước của bạn.' }) })
  assert.ok(!tools[0].function.parameters.properties.serviceCode.enum.includes('9.999999'))
  assert.equal(unpublished.serviceCode, undefined)
  assert.deepEqual(actions(unpublished.blocks), ['upload'])
})

test('a generic paper reaches the model under its printed title and labels, and its default question names no type', async () => {
  const diploma = { source: 'anh-2', docType: 'giay-to-khac', name: 'Bằng tốt nghiệp trung học phổ thông', fields: [{ id: 'f1', label: 'Họ và tên', value: 'TRẦN THỊ BÍCH PHƯỢNG', checked: true }, { id: 'f2', label: 'Xếp loại', value: 'Khá', checked: false }] }
  let user
  const chat = async (messages) => { user = messages[1].content; return replies({ text: 'Tôi đã đọc bằng của bạn.' })() }
  const out = await reply({ readings: [diploma], chat })
  assert.match(user, /ảnh 2, Bằng tốt nghiệp trung học phổ thông: Họ và tên: TRẦN THỊ BÍCH PHƯỢNG; Xếp loại: Khá \(AI đọc\)/)
  assert.ok(!user.includes('f1') && !user.includes('Giấy tờ khác'))
  assert.ok(out.suggestions.includes('Giấy này dùng làm được thủ tục gì?'))
  assert.ok(!out.suggestions.some((q) => q.includes('Giấy tờ khác')))
})

test('replyToPapers keeps a lead that quotes a date from the paper, and still drops a deadline or a fee', async () => {
  for (const said of ['Đây là bằng tốt nghiệp cấp ngày 20 tháng 09 năm 2019.', 'Giấy ghi Thái Bình, 20 tháng 9 năm 2019.', 'Bằng cấp tháng 9 năm 2019, tốt nghiệp năm 2019.', 'Căn cước cấp ngày 02/08/2022.',
    'Giấy cấp ngày 20 tháng 9, năm 2019.', 'Bằng cấp tháng 09/2019.']) {
    assert.equal((await reply({ chat: replies({ text: said }) })).text, said, said)
  }
  for (const said of ['Giấy này có giá trị 6 tháng.', 'Hồ sơ giải quyết trong 30 ngày.', 'Trả kết quả sau 15 ngày làm việc.', 'Lệ phí 50.000đ.', 'Theo Điều 5, bạn cần nộp tờ khai.']) {
    assert.equal((await reply({ chat: replies({ text: said }) })).text, 'Tôi đã đọc 1 giấy. Bạn muốn làm gì tiếp với giấy này?', said)
  }
})

test('replyToPapers says whether the lead is the model\'s and why one was dropped, never the text', async () => {
  const outcome = async (chat, over = {}) => { const note = {}; await reply({ chat, note, ...over }); return note }
  assert.deepEqual(await outcome(replies({ text: 'Đây là căn cước của bạn.' })), { lead: 'model' })
  assert.deepEqual(await outcome(replies({ text: 'x'.repeat(301) })), { lead: 'default', dropped: 'long' })
  assert.deepEqual(await outcome(replies({ text: 'Lệ phí 50.000 đồng.' })), { lead: 'default', dropped: 'law-or-fee' })
  assert.deepEqual(await outcome(replies({ text: '  ' })), { lead: 'default', dropped: 'empty' })
  const bad = { ...card, fields: [...card.fields, f('issuedAt', '30/02/2020')] }
  assert.deepEqual(await outcome(replies({ text: 'Đây là căn cước của bạn.' }), { readings: [bad] }), { lead: 'default', dropped: 'warned' })
})

test('replyToPapers tells the model to only sum up the papers when the message asks a question the server answers next', async () => {
  const seen = []
  const chat = async (messages) => { seen.push(messages); return replies({ text: 'Đây là căn cước của bạn.' })() }
  await reply({ message: 'giấy tờ của tôi còn hiệu lực không', chat })
  await reply({ message: 'đây là căn cước của tôi', chat })
  await reply({ message: 'giay nay con han ko', chat })
  const [asked, told, plain] = seen.map((m) => m.find((x) => x.role === 'system').content)
  assert.match(asked, /không trả lời câu hỏi/)
  assert.doesNotMatch(told, /không trả lời câu hỏi/)
  assert.match(plain, /không trả lời câu hỏi/, 'a question typed without marks is one too')
  assert.ok(!asked.includes('hiệu lực'), 'the message stays out of the system prompt')
})

test('replyToPapers answers a message that only asks what the paper is, since no question follows it', async () => {
  const seen = []
  const chat = async (messages) => { seen.push(messages); return replies({ text: 'Đây là căn cước của bạn.' })() }
  await reply({ message: 'đây là gì', chat })
  await reply({ message: 'day la giay gi vay', chat })
  for (const m of seen) {
    const system = m.find((x) => x.role === 'system').content
    assert.doesNotMatch(system, /không trả lời câu hỏi/)
    assert.match(system, /hỏi đây là giấy gì/)
  }
})

test('replyToPapers puts the questions the server can answer first, then the model\'s', async () => {
  const valid = { ...card, fields: [...card.fields, f('expiresAt', '14/03/2030')] }
  const r = await reply({ readings: [valid], chat: replies({ text: 'Đây là căn cước của bạn.', suggestions: ['Tôi cần thêm giấy gì?', 'Câu khác?', 'Câu nữa?'] }) })
  assert.deepEqual(r.suggestions, ['Căn cước này còn hạn không?', 'Căn cước này dùng làm được thủ tục gì?', 'Tôi cần thêm giấy gì?', 'Câu khác?'])
  const diploma = { source: 'anh-1', docType: 'van-bang', fields: [f('holderName', 'PHAN GIA BẢO')] }
  const asked = await reply({ readings: [diploma], message: 'giấy này còn hạn không', chat: replies({ text: 'Đây là bằng tốt nghiệp.' }) })
  assert.deepEqual(asked.suggestions.slice(0, 2), ['Bằng tốt nghiệp này còn hạn không?', 'Bằng tốt nghiệp này dùng làm được thủ tục gì?'])
  const quiet = await reply({ readings: [diploma], chat: replies({ text: 'Đây là bằng tốt nghiệp.' }) })
  assert.ok(!quiet.suggestions.includes('Bằng tốt nghiệp này còn hạn không?'), 'a diploma prints no expiry and nobody asked')
})

test('replyToPapers warns about a paper whose printed expiry is past', async () => {
  const expired = { ...card, fields: [...card.fields, f('expiresAt', '14/03/2021')] }
  const r = await reply({ readings: [expired], now: new Date('2026-11-16T03:00:00Z') })
  const issues = r.blocks.find((b) => b.type === 'paper-issues').items
  assert.deepEqual(issues.map((i) => i.text), ['Căn cước chỉ có giá trị đến 14/03/2021, nay đã hết hạn.'])
  assert.equal(r.text, 'Tôi đã đọc 1 giấy và thấy 1 chỗ cần xem lại.')
})

test('the suggestions are asked for in the citizen\'s voice, never as the assistant asking back', async () => {
  let system
  await reply({ chat: async (messages) => { system = messages[0].content; return replies({ text: 'Đây là căn cước của bạn.' })() } })
  assert.match(system, /viết như chính người dân hỏi, xưng "tôi"/)
  assert.match(system, /không hỏi ngược người dân/)
})
