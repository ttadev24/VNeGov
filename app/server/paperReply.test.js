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
  assert.deepEqual(issues.items.map((i) => i.field), ['holderBirthDate'])
  assert.match(issues.items[0].text, /cần kiểm lại ảnh/)
  assert.deepEqual(r.blocks.filter((b) => b.type === 'place'), [{ type: 'place', old: 'Phường Bến Nghé (Quận 1)', now: 'Phường Sài Gòn' }])
  assert.equal(r.text, 'Tôi đã đọc 3 giấy và thấy 1 chỗ cần xem lại.')
})

test('defaultLead tells no fields, warnings and none apart', () => {
  assert.equal(defaultLead({ readings: [{ docType: 'can-cuoc', fields: [f('holderName', ' ')] }], issues: [], mismatches: [] }), 'Tôi chưa đọc được thông tin trên giấy. Bạn chụp lại rõ hơn nhé.')
  assert.equal(defaultLead({ readings: [card, card], issues: [{}], mismatches: [{}, {}] }), 'Tôi đã đọc 2 giấy và thấy 3 chỗ cần xem lại.')
  assert.equal(defaultLead({ readings: [card], issues: [], mismatches: [] }), 'Tôi đã đọc 1 giấy. Bạn muốn làm gì tiếp với giấy này?')
})

test('suggestions past 80 characters, past four, or naming a fee are dropped', async () => {
  const long = 'Câu hỏi này dài quá tám mươi ký tự nên không được giữ lại trong danh sách gợi ý của lượt này'
  const r = await reply({ chat: replies({ text: 'Đây là căn cước của bạn.', suggestions: ['Một?', long, 'Lệ phí 50.000 đồng phải không?', 'Hai?', 'Ba?', 'Bốn?', 'Năm?'] }) })
  assert.deepEqual(r.suggestions, ['Một?', 'Hai?', 'Ba?', 'Bốn?'])
})
