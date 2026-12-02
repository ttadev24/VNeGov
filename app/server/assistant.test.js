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
import { answerGuards, ask, strongEnough, validateCitations, citation, checkNote, renumberMarkers, HOI_DAP_LABEL, HOI_LAI_TOOL, NO_BASIS, THAM_KHAO_TOOL } from './assistant.js'
import { sampleQuestions, suggestFrom } from './suggestions.js'
import { buildAreaIndex, findAreas } from './areas.js'
import { HttpError } from './forms.js'
import { outsideRows } from './routes/public.js'

const old = (code, name, district, new_code, is_default = true) =>
  ({ code, name, district, province: 'Thành phố Hồ Chí Minh', new_code, is_default })
const index = buildAreaIndex([
  old('26734', 'Phường Bến Nghé', 'Quận 1', '26740'),
  old('25741', 'Phường Hiệp Thành', 'Thành phố Thủ Dầu Một', '25750'),
  old('25741', 'Phường Hiệp Thành', 'Thành phố Thủ Dầu Một', '25747', false),
  old('100', 'Phường 7', 'Quận 3', '26740'),
  old('200', 'Phường 7', 'Quận 5', '26740'),
  old('400', 'Phường Phú Mỹ', 'Quận 7', '30002'),
  old('25740', 'Phường Phú Cường', 'Thành phố Thủ Dầu Một', '25747'),
  old('500', 'Phường Tân Mỹ', 'Quận 7', '30002'),
  old('501', 'Phường Tân Mỹ', 'Quận 8', '30002'),
  old('400', 'Phường Phú Mỹ', 'Quận 7', '30003', false),
], [
  { code: '26740', name: 'Phường Sài Gòn' }, { code: '25747', name: 'Phường Thủ Dầu Một' }, { code: '25750', name: 'Phường Phú Lợi' },
  { code: '30001', name: 'Phường Phú Mỹ' }, { code: '30002', name: 'Phường Phú Thuận' }, { code: '30003', name: 'Phường Tân Mỹ' },
], [{ name: 'Phường Phúc Xá', province: 'Hà Nội' }])
const laws = new Map([
  ['luat-ho-tich-2014', { number: '60/2014/QH13', title: 'Luật Hộ tịch' }],
  ['nq-18-2026-hdnd-hcm', { number: '18/2026/NQ-HĐND', title: 'Nghị quyết quy định lệ phí hộ tịch' }],
])
const chunks = [
  { source_kind: 'article', source_id: 'luat-ho-tich-2014/dieu-16', text: '60/2014/QH13 Điều 16. Thủ tục đăng ký khai sinh\n1. ...' },
  { source_kind: 'service', source_id: '1.001193', text: 'Thủ tục: Đăng ký khai sinh (mã 1.001193).\nLệ phí: 8.000 đồng nếu đăng ký quá hạn.\nThời hạn giải quyết: 03 ngày làm việc.' },
  { source_kind: 'article', source_id: 'nq-18-2026-hdnd-hcm/phu-luc#p2', text: '18/2026/NQ-HĐND Phụ lục. Mức thu\n...' },
  { source_kind: 'area', source_id: '26740', text: 'Phường Sài Gòn được hình thành từ: Phường Bến Nghé (Quận 1, Thành phố Hồ Chí Minh).' },
]
const toolCall = (args) => ({ tool_calls: [{ function: { name: 'answer', arguments: JSON.stringify(args) } }] })
const published = [{ code: '1.001193', name: 'Đăng ký khai sinh' }, { code: '1.000894', name: 'Đăng ký kết hôn' },
  { code: '1.004873', name: 'Cấp Giấy xác nhận tình trạng hôn nhân' }, { code: '1.000656', name: 'Đăng ký khai tử' }]
// No basis, as ask gives it for a question over the test chunks: the suggestions those chunks and the published list give.
const noBasisFor = (question, model = null) => ({ kind: 'no-basis', text: NO_BASIS, suggestions: suggestFrom(chunks, published, question), model })

function deps({ reply = toolCall({ text: 'Cần tờ khai và giấy chứng sinh [1].', citations: ['article:luat-ho-tich-2014/dieu-16'] }), chat } = {}) {
  const calls = { retrieve: [], chat: [] }
  return {
    calls,
    index,
    laws,
    retrieve: async (q) => { calls.retrieve.push(q); return chunks },
    chat: chat ?? (async (messages, tools) => { calls.chat.push({ messages, tools }); return reply }),
    catalog: async () => published,
  }
}

test('divided legacy ward asks to choose', async () => {
  const d = deps()
  const r = await ask({ question: 'Tôi ở phường Hiệp Thành, làm khai sinh cần gì?' }, d)
  assert.equal(r.kind, 'choose-ward')
  assert.equal(r.old.name, 'Phường Hiệp Thành')
  assert.equal(r.text, 'Phường Hiệp Thành (Thành phố Thủ Dầu Một) nay thuộc nhiều phường/xã mới: Phường Phú Lợi, Phường Thủ Dầu Một. Bạn hỏi về nơi nào?')
  assert.deepEqual(r.candidates.map((c) => [c.code, c.isDefault]), [['25750', true], ['25747', false]])
  assert.equal(d.calls.chat.length, 0)

  const chosen = await ask({ question: 'Tôi ở phường Hiệp Thành, làm khai sinh cần gì?', wardCode: '25747' }, d)
  assert.equal(chosen.kind, 'answer')
  assert.deepEqual(chosen.ward, { code: '25747', name: 'Phường Thủ Dầu Một' })
  assert.equal(d.calls.retrieve[0], 'Tôi làm khai sinh cần gì?', 'the place is resolved by lookup, so it is not searched for')
})

test('place names are left out of the retrieval query, with or without diacritics or abbreviations', async () => {
  const query = async (question) => { const d = deps(); await ask({ question }, d); return d.calls.retrieve[0] }
  assert.equal(await query('phuong Ben Nghe quan 1 xin khai sinh can gi'), 'xin khai sinh can gi')
  assert.equal(await query('Tôi ở P. Bến Nghé, Q.1: khai sinh cần gì?'), 'Tôi khai sinh cần gì?')
  assert.equal(await query('Phường Sài Gòn khai sinh'), 'khai sinh')
  assert.equal(await query('khai sinh cần gì'), 'khai sinh cần gì', 'no place, unchanged')
})

// "Tôi ở cũ, xin…" left the model asking where the person lives instead of answering (design 6.1, scenario 1).
test('the words that only placed the place go with it, so the model reads a whole sentence', async () => {
  const query = async (question) => { const d = deps(); await ask({ question }, d); return d.calls.retrieve[0] }
  assert.equal(await query('Tôi ở phường Bến Nghé cũ, xin giấy xác nhận tình trạng hôn nhân để kết hôn'), 'Tôi xin giấy xác nhận tình trạng hôn nhân để kết hôn')
  assert.equal(await query('Nhà tôi tại phường Sài Gòn mới, khai sinh cần gì?'), 'Nhà tôi khai sinh cần gì?')
  assert.equal(await query('Tôi ở gần chợ, khai sinh cần gì?'), 'Tôi ở gần chợ, khai sinh cần gì?', 'no place, the words stay')
  assert.equal(await query('toi o phuong Ben Nghe cu xin khai sinh'), 'toi xin khai sinh', 'without diacritics too')
  assert.equal(await query('Tải mẫu phường Sài Gòn mỗi lần cần gì?'), 'Tải mẫu mỗi lần cần gì?', 'a word that only shares the letters stays')
})

test('a name that is a new ward and a divided old ward elsewhere offers all three', async () => {
  const r = await ask({ question: 'phường Phú Mỹ làm khai sinh' }, deps())
  assert.equal(r.kind, 'choose-ward')
  assert.deepEqual(r.candidates.map((c) => c.code), ['30001', '30002', '30003'])
  assert.deepEqual(r.candidates.filter((c) => c.isDefault).map((c) => c.code), ['30002'])
  assert.match(r.text, /nhiều phường\/xã mới: .*Bạn hỏi về nơi nào\?$/)
})

test('ambiguous name asks for district', async () => {
  const r = await ask({ question: 'phường 7 làm khai sinh' }, deps())
  assert.deepEqual(r, { kind: 'ask-district', name: 'Phường 7', districts: ['Quận 3', 'Quận 5'], newCandidates: [], text: 'Có nhiều “Phường 7”. Bạn hỏi về quận/huyện nào: Quận 3, Quận 5?', model: null })
})

test('a name that is a new ward and an ambiguous old ward asks the district and offers the new ward', async () => {
  const r = await ask({ question: 'phường Tân Mỹ làm khai sinh' }, deps())
  assert.deepEqual(r, { kind: 'ask-district', name: 'Phường Tân Mỹ', districts: ['Quận 7', 'Quận 8'], newCandidates: [{ code: '30003', name: 'Phường Tân Mỹ' }], text: 'Có nhiều “Phường Tân Mỹ”. Bạn hỏi về quận/huyện nào: Quận 7, Quận 8? Phường mới cùng tên: Phường Tân Mỹ.', model: null })
})

test('valid citations produce answer with URIs', async () => {
  process.env.PUBLIC_URL = 'https://mc.example'
  const d = deps({ reply: toolCall({
    text: 'Cần tờ khai [1]; lệ phí theo phụ lục [3].',
    citations: ['article:luat-ho-tich-2014/dieu-16', 'article:nq-18-2026-hdnd-hcm/phu-luc#p2', 'service:1.001193', 'area:26740'],
    serviceCode: '1.001193',
  }) })
  const r = await ask({ question: 'Tôi ở phường Bến Nghé quận 1, làm giấy khai sinh cho con cần gì?' }, d)
  delete process.env.PUBLIC_URL
  assert.equal(r.kind, 'answer')
  assert.deepEqual(r.ward, { code: '26740', name: 'Phường Sài Gòn' })
  assert.equal(r.serviceCode, '1.001193')
  // The model's [1] is retrieved block 1 (dieu-16), which is basis line 2 after the ward; its [3] (phu-luc#p2) stays line 3.
  assert.equal(r.text, 'Phường Bến Nghé (Quận 1) nay thuộc Phường Sài Gòn. Cần tờ khai [2]; lệ phí theo phụ lục [3].')
  assert.deepEqual(r.citations, [
    { id: 'area:26740', uri: 'https://mc.example/id/area/26740', label: 'Phường Sài Gòn' },
    { id: 'article:luat-ho-tich-2014/dieu-16', uri: 'https://mc.example/id/law/luat-ho-tich-2014/dieu-16', label: 'Luật Hộ tịch 2014, Điều 16' },
    { id: 'article:nq-18-2026-hdnd-hcm/phu-luc#p2', uri: 'https://mc.example/id/law/nq-18-2026-hdnd-hcm/phu-luc', label: 'Nghị quyết 18/2026/NQ-HĐND, Phụ lục' },
    { id: 'service:1.001193', uri: 'https://mc.example/id/service/1.001193', label: 'Thủ tục Đăng ký khai sinh' },
  ])
  const [system, user] = d.calls.chat[0].messages.slice(-2)
  assert.equal(system.role, 'system')
  assert.match(system.content, /\[1\] article:luat-ho-tich-2014\/dieu-16/)
  assert.ok(!system.content.includes('làm giấy khai sinh cho con'), 'user text stays out of the system prompt')
  assert.match(system.content, /Không nêu một phường, xã hay quận, huyện thuộc về đâu/)
  assert.equal(user.content, 'Tôi làm giấy khai sinh cho con cần gì?', 'the ward is in the system prompt, the place is not repeated')
})

test('history reaches the LLM as context inside one user message, ending with the question to answer', async () => {
  const d = deps()
  const history = [{ role: 'user', content: 'khai sinh cần gì' }, { role: 'assistant', content: 'Lệ phí là 8.000 đồng.' }]
  await ask({ question: 'còn lệ phí?', history }, d)
  const { messages } = d.calls.chat[0]
  // Earlier answers as chat turns drew the model into writing text instead of calling answer.
  assert.deepEqual(messages.map((m) => m.role), ['system', 'user'])
  assert.equal(messages[1].content, 'Hội thoại trước (chỉ là ngữ cảnh):\nNgười dân: khai sinh cần gì\nTrợ lý: Lệ phí là 8.000 đồng.\n\nCâu hỏi cần trả lời: còn lệ phí?')
  assert.match(messages[0].content, /chỉ trả lời câu hỏi cần trả lời/)
  assert.match(messages[0].content, /Không trình bày một quy định chung như thể nó xảy ra vì hoàn cảnh đó/)
})

test('without history the user message is the question alone; an assistant turn is cut to 500 characters', async () => {
  const plain = deps()
  await ask({ question: 'còn lệ phí?' }, plain)
  assert.equal(plain.calls.chat[0].messages[1].content, 'còn lệ phí?')
  assert.doesNotMatch(plain.calls.chat[0].messages[0].content, /hội thoại trước|hoàn cảnh của mình/, 'a lone question gets the prompt it always had')
  const d = deps()
  await ask({ question: 'còn lệ phí?', history: [{ role: 'user', content: 'khai sinh' }, { role: 'assistant', content: 'x'.repeat(900) }] }, d)
  assert.ok(d.calls.chat[0].messages[1].content.includes(`Trợ lý: ${'x'.repeat(500)}\n`))
})

test('papers reach the model as user content, not system', async () => {
  const d = deps()
  const papers = [{ name: 'Căn cước/Căn cước công dân', fields: [{ label: 'Họ và tên', value: 'TRẦN THỊ BÍCH PHƯỢNG' }, { label: 'Ngày sinh', value: '12/03/1990' }] }]
  await ask({ question: 'vậy tôi cần thêm giấy gì?', papers }, d)
  const { messages } = d.calls.chat[0]
  const user = messages.find((m) => m.role === 'user').content
  assert.match(user, /Giấy tờ người dân đã gửi:/)
  assert.match(user, /Căn cước/)
  assert.match(user, /Họ và tên: TRẦN THỊ BÍCH PHƯỢNG/)
  assert.match(user, /Ngày sinh: 12\/03\/1990/)
  assert.ok(user.startsWith('vậy tôi cần thêm giấy gì?'), 'the question stays first')
  const system = messages.find((m) => m.role === 'system').content
  assert.ok(!system.includes('TRẦN THỊ BÍCH PHƯỢNG') && !system.includes('12/03/1990'), 'citizen data never enters the system prompt')
})

test('papers go after the history context, inside the same user message', async () => {
  const d = deps()
  const history = [{ role: 'user', content: 'khai sinh cần gì' }, { role: 'assistant', content: 'Cần tờ khai.' }]
  await ask({ question: 'còn thiếu gì?', history, papers: [{ name: 'Căn cước/Căn cước công dân', fields: [{ label: 'Họ và tên', value: 'A' }] }] }, d)
  const { messages } = d.calls.chat[0]
  assert.deepEqual(messages.map((m) => m.role), ['system', 'user'])
  assert.match(messages[1].content, /Câu hỏi cần trả lời: còn thiếu gì\?\n\nGiấy tờ người dân đã gửi:\n/)
})

test('no papers leaves the user message as it was', async () => {
  const d = deps()
  await ask({ question: 'còn lệ phí?', papers: [] }, d)
  assert.equal(d.calls.chat[0].messages[1].content, 'còn lệ phí?')
})

test('a short follow-up is retrieved together with the previous question, a long new topic alone', async () => {
  const history = [{ role: 'user', content: 'Tôi muốn đăng ký kết hôn' }, { role: 'assistant', content: 'Cần tờ khai.' }]
  const short = deps()
  await ask({ question: 'nhưng tôi có con trước rồi', history }, short)
  assert.equal(short.calls.retrieve[0], 'Tôi muốn đăng ký kết hôn nhưng tôi có con trước rồi')
  const connector = deps()
  await ask({ question: 'Còn nếu một người là người nước ngoài sống ở tỉnh khác thì giấy tờ nào cần thêm nữa không', history }, connector)
  assert.ok(connector.calls.retrieve[0].startsWith('Tôi muốn đăng ký kết hôn '))
  const fresh = deps()
  await ask({ question: 'Tôi cần làm thủ tục đăng ký thường trú cho cả gia đình ba người ở căn hộ mới mua', history }, fresh)
  assert.equal(fresh.calls.retrieve[0], 'Tôi cần làm thủ tục đăng ký thường trú cho cả gia đình ba người ở căn hộ mới mua')
  const first = deps()
  await ask({ question: 'lệ phí?' }, first)
  assert.equal(first.calls.retrieve[0], 'lệ phí?', 'no earlier question, nothing to join')
})

test('the place of the previous question is not joined into the retrieval query', async () => {
  const d = deps()
  await ask({ question: 'còn lệ phí?', history: [{ role: 'user', content: 'Tôi ở phường Bến Nghé quận 1, làm khai sinh' }] }, d)
  assert.ok(!d.calls.retrieve[0].includes('Bến Nghé'))
  assert.ok(d.calls.retrieve[0].includes('khai sinh'))
})

test('prevServiceCode never asks a rule question before retrieval and puts its procedure first', async () => {
  const rules = JSON.parse(readFileSync(new URL('../data/rules/1.004873.json', import.meta.url), 'utf8'))
  const d = { ...deps(), rulesFor: async () => rules }
  const r = await ask({ question: 'Tôi cần làm khai sinh cho con', prevServiceCode: '1.001193' }, d)
  assert.equal(r.kind, 'answer', 'a serviceCode would have asked the rule question first')
  assert.equal(d.calls.chat.length, 1)
  const prompt = d.calls.chat[0].messages[0].content
  assert.ok(prompt.indexOf('Thủ tục: Đăng ký khai sinh') < prompt.indexOf('Điều 16'), 'the previous procedure leads the bases')
  const noHint = deps()
  await ask({ question: 'Tôi cần làm khai sinh cho con' }, noHint)
  assert.ok(noHint.calls.chat[0].messages[0].content.indexOf('Điều 16') < noHint.calls.chat[0].messages[0].content.indexOf('Thủ tục: Đăng ký khai sinh'))
})

test('number not in cited chunks becomes no-basis', async () => {
  const say = (text, citations) => ask({ question: 'lệ phí khai sinh?' }, deps({ reply: toolCall({ text, citations }) }))
  assert.equal((await say('Lệ phí là 5.000.000 đồng [1].', ['service:1.001193'])).kind, 'no-basis')
  assert.equal((await say('Lệ phí quá hạn 8.000 đồng.', ['article:luat-ho-tich-2014/dieu-16'])).kind, 'no-basis', 'only cited chunks count')
  const ok = await say('Quá hạn thì lệ phí 8000 đồng, giải quyết trong 3 ngày làm việc [2].', ['service:1.001193'])
  assert.equal(ok.kind, 'answer', 'dots and leading zeros are normalised')
  assert.equal((await say('Theo Điều 16, cần tờ khai.', ['article:luat-ho-tich-2014/dieu-16'])).kind, 'answer')
})

test('serviceCode comes from the first cited service, never from an uncited one', async () => {
  const say = (citations, serviceCode) => ask({ question: 'khai sinh' }, deps({ reply: toolCall({ text: 'Cần tờ khai.', citations, serviceCode }) }))
  assert.equal((await say(['article:luat-ho-tich-2014/dieu-16', 'service:1.001193'])).serviceCode, '1.001193', 'derived when the LLM omits it')
  assert.equal((await say(['service:1.001193'], '9.999999')).serviceCode, '1.001193', 'an uncited code is replaced')
  assert.equal((await say(['article:luat-ho-tich-2014/dieu-16'], '1.001193')).serviceCode, undefined, 'retrieved but not cited')
})

for (const [name, reply] of [
  ['invented citation becomes no-basis', toolCall({ text: 'Lệ phí 1 triệu [1].', citations: ['article:x/dieu-99'] })],
  ['answer without citations becomes no-basis', toolCall({ text: 'Lệ phí 1 triệu.', citations: [] })],
  ['plain text instead of the tool becomes no-basis', { content: 'Lệ phí 1 triệu.' }],
]) {
  test(name, async () => {
    const d = deps({ reply })
    const r = await ask({ question: 'lệ phí khai sinh bao nhiêu?' }, d)
    assert.deepEqual(r, noBasisFor('lệ phí khai sinh bao nhiêu?'))
    assert.equal(r.text, 'Tôi chưa có căn cứ để trả lời câu này. Bạn có thể gửi câu hỏi cho cán bộ Sở để được trả lời.')
  })
}

test('LLM down becomes no-basis', async () => {
  const d = deps({ chat: async () => { throw new Error('LLM HTTP 500') } })
  assert.deepEqual(await ask({ question: 'khai sinh cần gì?' }, d), noBasisFor('khai sinh cần gì?'))
})

test('a full LLM queue is a 503, not a no-basis answer', async () => {
  const d = deps({ chat: async () => { throw new HttpError(503, 'Hệ thống đang bận, vui lòng thử lại sau ít phút') } })
  await assert.rejects(ask({ question: 'khai sinh cần gì?' }, d), (e) => e.status === 503)
})

test('outside HCMC is flagged, not routed', async () => {
  const d = deps()
  const r = await ask({ question: 'Tôi ở phường Phúc Xá, Hà Nội, làm khai sinh ở đâu?' }, d)
  assert.equal(r.kind, 'answer')
  assert.equal(r.outside, 'Hà Nội')
  assert.equal(r.ward, undefined)
  assert.ok(r.text.includes('chỉ hỗ trợ TP.HCM'))
  assert.deepEqual(r.citations, [])
  assert.equal(d.calls.chat.length + d.calls.retrieve.length, 0)
})

test('validateCitations needs at least one citation, all from the retrieved set', () => {
  assert.equal(validateCitations({ citations: ['service:1.001193'] }, chunks), true)
  assert.equal(validateCitations({ citations: ['article:nq-18-2026-hdnd-hcm/phu-luc#p2'] }, chunks), true)
  assert.equal(validateCitations({ citations: ['article:nq-18-2026-hdnd-hcm/phu-luc'] }, chunks), false)
  assert.equal(validateCitations({ citations: [] }, chunks), false)
  assert.equal(validateCitations({ citations: 'service:1.001193' }, chunks), false)
  assert.equal(validateCitations({}, chunks), false)
})

test('POST /public/ask validates input, answers no-basis and is rate limited', async () => {
  const { buildApp } = await import('./index.js')
  const app = await buildApp({
    logger: false,
    bffToken: async () => 'service',
    gw: async (_token, path) => {
      if (path.startsWith('/data/areas')) return [{ code: '26740', name: 'Phường Sài Gòn' }]
      if (path.startsWith('/data/legacy_areas')) return []
      if (path.startsWith('/data/laws')) return [{ slug: 'luat-ho-tich-2014', number: '60/2014/QH13', title: 'Luật Hộ tịch' }]
      if (path === '/data/services?select=code,name&status=eq.xuat-ban&order=code') return published
      throw new Error(`unexpected ${path}`)
    },
    retrieve: async () => chunks,
    chat: async () => ({ content: 'không gọi công cụ' }),
  })
  const post = (payload) => app.inject({ method: 'POST', url: '/public/ask', payload })
  for (const bad of [{}, { question: ' ' }, { question: 'x'.repeat(501) }, { question: 'a', wardCode: '123' },
    { question: 'a', history: Array(7).fill({ role: 'user', content: 'x' }) }, { question: 'a', history: [{ role: 'system', content: 'x' }] }]) {
    assert.equal((await post(bad)).statusCode, 400, JSON.stringify(bad).slice(0, 60))
  }
  assert.equal((await post({ question: 'x'.repeat(400), history: Array(6).fill({ role: 'user', content: 'y'.repeat(5800) }) })).statusCode, 413, 'a body over 32 KB')
  const r = await post({ question: 'khai sinh cần gì?' })
  const { speech, asOf, turn, ...answer } = r.json()
  assert.deepEqual(answer, noBasisFor('khai sinh cần gì?'), 'the suggestions are made from the published procedures')
  assert.match(asOf, /^\d{4}-\d{2}-\d{2}$/, 'the answer says which day it was read for')
  assert.equal(typeof turn, 'string', 'the answer is signed to come back as history')
  assert.equal(speech.length, 2, 'one spoken part per sentence of the answer')
  assert.equal((await post({})).statusCode, 400, '9th call')
  assert.equal((await post({})).statusCode, 400, '10th call')
  assert.equal((await post({ question: 'a' })).statusCode, 429, '11th call in a minute')
  await app.close()
})

test('POST /public/ask retrieves with the laws and the day of each question, so a law starts to apply without a restart', async () => {
  const { buildApp } = await import('./index.js')
  let clock = '2027-02-28T10:00:00+07:00'
  const seen = []
  const app = await buildApp({
    logger: false,
    bffToken: async () => 'service',
    gw: async (_token, path) => {
      if (path.startsWith('/data/areas')) return [{ code: '26740', name: 'Phường Sài Gòn' }]
      if (path.startsWith('/data/legacy_areas')) return []
      if (path.startsWith('/data/laws')) {
        // The route must ask for the end day too, or a law that has ended would stay citable.
        const row = { slug: 'luat-moi', number: '03/2026/QH16', title: 'Luật Hộ tịch', effective_from: '2027-03-01', effective_to: '2030-12-31' }
        return [path.includes('effective_to') ? row : { ...row, effective_to: undefined }]
      }
      throw new Error(`unexpected ${path}`)
    },
    retrieve: async (_svc, _query, _k, _gw, laws, today) => { seen.push([laws.get('luat-moi')?.effective_from, today, laws.get('luat-moi')?.effective_to]); return [] },
    chat: async () => ({ content: '' }),
    now: () => new Date(clock),
  })
  const post = () => app.inject({ method: 'POST', url: '/public/ask', payload: { question: 'khai sinh cần gì?' } })
  assert.equal((await post()).statusCode, 200)
  clock = '2027-03-01T08:00:00+07:00'
  assert.equal((await post()).statusCode, 200)
  assert.deepEqual(seen, [['2027-03-01', '2027-02-28', '2030-12-31'], ['2027-03-01', '2027-03-01', '2030-12-31']])
  await app.close()
})

test('POST /public/ask reloads the law list when a chunk names a law it does not know, at most once in a while', async () => {
  const { buildApp } = await import('./index.js')
  let clock = Date.parse('2027-03-01T08:00:00+07:00')
  const store = [{ slug: 'luat-cu', number: '60/2014/QH13', title: 'Luật cũ', effective_from: '2015-01-01' }]
  let lawLoads = 0
  const sees = []
  const app = await buildApp({
    logger: false,
    bffToken: async () => 'service',
    gw: async (_token, path) => {
      if (path.startsWith('/data/areas')) return [{ code: '26740', name: 'Phường Sài Gòn' }]
      if (path.startsWith('/data/legacy_areas')) return []
      if (path.startsWith('/data/laws')) { lawLoads++; return store }
      throw new Error(`unexpected ${path}`)
    },
    retrieve: async (_svc, _q, _k, _gw, laws, today, onUnknown) => {
      for (const id of ['luat-cu/dieu-1', 'luat-hon/dieu-1', 'luat-sau/dieu-1']) {
        const slug = id.split('/')[0]
        if (!laws.has(slug)) onUnknown(slug)
        else if (today >= laws.get(slug).effective_from) sees.push(id)
      }
      return []
    },
    chat: async () => ({ content: '' }),
    now: () => new Date(clock),
  })
  const post = () => app.inject({ method: 'POST', url: '/public/ask', payload: { question: 'khai sinh cần gì?' } })
  await post()
  assert.deepEqual(sees, ['luat-cu/dieu-1'])
  store.push({ slug: 'luat-hon', number: '03/2026/QH16', title: 'Luật mới', effective_from: '2027-03-01' }, { slug: 'luat-sau', number: '9/2030/QH', title: 'Luật sau', effective_from: '2030-01-01' })
  await post()
  assert.equal(lawLoads, 1, 'no reload storm: one reload at most per interval')
  clock += 60_000
  await post()
  assert.equal(lawLoads, 2)
  await post()
  assert.equal(lawLoads, 2, 'known now: nothing more to reload')
  assert.deepEqual(sees.slice(1), ['luat-cu/dieu-1', 'luat-cu/dieu-1', 'luat-hon/dieu-1', 'luat-cu/dieu-1', 'luat-hon/dieu-1'])
  await app.close()
})

test('POST /public/ask reads the laws as of the asked day: the old law before 2027-03-01 and the new one from it', async (t) => {
  const { buildApp } = await import('./index.js')
  t.mock.method(globalThis, 'fetch', async () => Response.json({ embeddings: [[1]] }))
  const stored = [
    { source_kind: 'article', source_id: 'luat-cu/dieu-1', text: 'Điều 1 của luật cũ' },
    { source_kind: 'article', source_id: 'luat-moi/dieu-1', text: 'Điều 1 của luật mới' },
  ]
  const prompts = []
  let matched = 0
  const app = await buildApp({
    logger: false,
    bffToken: async () => 'service',
    gw: async (_token, path) => {
      if (path.startsWith('/data/areas')) return [{ code: '26740', name: 'Phường Sài Gòn' }]
      if (path.startsWith('/data/legacy_areas')) return []
      if (path.startsWith('/data/laws')) {
        return [
          { slug: 'luat-cu', number: '60/2014/QH13', title: 'Luật Hộ tịch 2014', effective_from: '2015-01-01', effective_to: '2027-02-28' },
          { slug: 'luat-moi', number: '03/2026/QH16', title: 'Luật Hộ tịch 2026', effective_from: '2027-03-01' },
        ]
      }
      if (path === '/data/rpc/match_chunks') { matched++; return stored }
      throw new Error(`unexpected ${path}`)
    },
    chat: async (messages) => { prompts.push(messages.find((m) => m.role === 'system').content); return { content: '' } },
    now: () => new Date('2027-02-20T10:00:00+07:00'),
  })
  const post = (payload) => app.inject({ method: 'POST', url: '/public/ask', payload: { question: 'khai sinh cần gì?', ...payload } })
  const sources = () => ['luat-cu/dieu-1', 'luat-moi/dieu-1'].filter((id) => prompts.at(-1).includes(`article:${id}`))

  const today = await post({})
  assert.equal(today.statusCode, 200)
  assert.equal(today.json().asOf, '2027-02-20')
  assert.deepEqual(sources(), ['luat-cu/dieu-1'])

  const later = await post({ asOf: '2027-03-01' })
  assert.equal(later.json().asOf, '2027-03-01')
  assert.deepEqual(sources(), ['luat-moi/dieu-1'], 'the old law ended on 2027-02-28')

  assert.equal((await post({ asOf: '2027-02-28' })).json().asOf, '2027-02-28')
  assert.deepEqual(sources(), ['luat-cu/dieu-1'], 'the last day of the old law still binds')
  assert.equal((await post({ asOf: '' })).json().asOf, '2027-02-20', 'an empty day is today')
  assert.deepEqual(sources(), ['luat-cu/dieu-1'], 'the earlier answer does not leak into this one')

  const asked = matched
  for (const asOf of ['abc', '2027-02-30', ['2027-03-01'], 20270301, '2041-01-01']) {
    const bad = await post({ asOf })
    assert.equal(bad.statusCode, 400, JSON.stringify(asOf))
    assert.equal(bad.json().message, 'Ngày xem không hợp lệ: cần dạng năm-tháng-ngày từ 2020 đến 2040')
  }
  assert.equal(matched, asked, 'a bad day never reaches retrieval')
  await app.close()
})

const VERSIONED = '2.000815'
const versionService = (fee) => ({
  '@type': 'GovernmentService', identifier: VERSIONED, name: 'Chứng thực bản sao', processingTime: 'P1D', 'x:jurisdiction': 'bat-ky',
  documentsRequired: [{ name: 'Bản chính', required: true }], offers: { description: fee },
})
// Two versions of one procedure in api.service_versions: 1.0.0 runs now, 2.0.0 starts on 2027-03-01.
const twoVersions = (seen, fail = () => false) => async (path) => {
  const asOf = /effective_from=lte\.([\d-]+)/.exec(path)[1]
  seen.push([VERSIONED, asOf])
  if (fail()) throw new Error('store unreadable')
  return asOf >= '2027-03-01'
    ? [{ effective_from: '2027-03-01', jsonld: versionService('Năm nghìn đồng một trang') }]
    : [{ effective_from: '2026-01-01', jsonld: versionService('Hai nghìn đồng một trang') }]
}

async function versionApp(t, { stored, versions }) {
  const { buildApp } = await import('./index.js')
  t.mock.method(globalThis, 'fetch', async () => Response.json({ embeddings: [[1]] }))
  const prompts = []
  const errors = []
  const app = await buildApp({
    logger: false,
    bffToken: async () => 'service',
    gw: async (_token, path) => {
      if (path.startsWith('/data/areas')) return [{ code: '26740', name: 'Phường Sài Gòn' }]
      if (path.startsWith('/data/legacy_areas')) return []
      if (path.startsWith('/data/laws')) return [{ slug: 'luat-ho-tich-2014', number: '60/2014/QH13', title: 'Luật Hộ tịch', effective_from: '2015-01-01' }]
      if (path === '/data/rpc/match_chunks') return stored
      if (path.startsWith('/data/service_versions')) return versions(path)
      throw new Error(`unexpected ${path}`)
    },
    chat: async (messages) => { prompts.push(messages.find((m) => m.role === 'system').content); return { content: '' } },
    now: () => new Date('2027-02-20T10:00:00+07:00'),
  })
  // The route logs through the request's logger, so each request gets one of its own that keeps the errors.
  app.addHook('onRequest', async (req) => { req.log = Object.assign(Object.create(req.log), { error: (...args) => { errors.push(args) } }) })
  t.after(() => app.close())
  const post = async (payload) => {
    const res = await app.inject({ method: 'POST', url: '/public/ask', payload: { question: 'chứng thực bản sao tốn bao nhiêu?', ...payload } })
    assert.equal(res.statusCode, 200)
    return res.json()
  }
  return { post, prompt: () => prompts.at(-1), errors }
}
const RUNNING_CHUNK = { source_kind: 'service', source_id: VERSIONED, text: 'Thủ tục: Chứng thực bản sao (mã 2.000815).\nLệ phí: Hai nghìn đồng một trang' }
const ARTICLE_CHUNK = { source_kind: 'article', source_id: 'luat-ho-tich-2014/dieu-16', text: '60/2014/QH13 Điều 16. Thủ tục đăng ký khai sinh' }

test('POST /public/ask for another day gives the procedure text of the version in force that day; today keeps the running text untouched', async (t) => {
  const seen = []
  const { post, prompt } = await versionApp(t, { stored: [RUNNING_CHUNK, ARTICLE_CHUNK], versions: twoVersions(seen) })

  const today = await post({})
  assert.match(prompt(), /Hai nghìn đồng/)
  assert.equal(today.serviceVersions, undefined)
  assert.deepEqual(seen, [], 'today never asks the store')

  const later = await post({ asOf: '2027-03-01' })
  assert.match(prompt(), /Lệ phí: Năm nghìn đồng một trang/)
  assert.doesNotMatch(prompt(), /Hai nghìn đồng/)
  assert.match(prompt(), /article:luat-ho-tich-2014\/dieu-16\n60\/2014\/QH13 Điều 16/, 'an article chunk is not touched')
  assert.deepEqual(later.serviceVersions, [{ code: VERSIONED, effectiveFrom: '2027-03-01' }])
  assert.deepEqual(seen, [[VERSIONED, '2027-03-01']])

  const running = await post({ asOf: '2027-02-25' })
  assert.match(prompt(), /Hai nghìn đồng/, 'the version running that day gives its own text')
  assert.deepEqual(running.serviceVersions, [{ code: VERSIONED, effectiveFrom: '2026-01-01' }])
})

test('POST /public/ask for another day fails closed: a store that cannot be read keeps the running text and lists no version', async (t) => {
  const seen = []
  const { post, prompt, errors } = await versionApp(t, { stored: [RUNNING_CHUNK], versions: twoVersions(seen, () => true) })
  const answer = await post({ asOf: '2027-03-01' })
  assert.match(prompt(), /Hai nghìn đồng/)
  assert.deepEqual(answer.serviceVersions, [])
  assert.equal(errors.length, 1)
})

test('POST /public/ask for another day fails closed when the dated version has no text to give', async (t) => {
  const versions = async () => [{ effective_from: '2027-03-01', jsonld: { name: 'no documents' } }]
  const { post, prompt } = await versionApp(t, { stored: [RUNNING_CHUNK], versions })
  const answer = await post({ asOf: '2027-03-01' })
  assert.match(prompt(), /Hai nghìn đồng/)
  assert.deepEqual(answer.serviceVersions, [])
})

test('POST /public/ask for another day asks once per procedure and gives a split procedure as one text of that day', async (t) => {
  const seen = []
  const parts = [
    { source_kind: 'service', source_id: `${VERSIONED}#p1`, text: 'Thủ tục: Chứng thực bản sao (mã 2.000815).\nGiấy tờ cũ' },
    ARTICLE_CHUNK,
    { source_kind: 'service', source_id: `${VERSIONED}#p2`, text: 'Thủ tục: Chứng thực bản sao (mã 2.000815).\nLệ phí: Hai nghìn đồng một trang' },
  ]
  const { post, prompt } = await versionApp(t, { stored: parts, versions: twoVersions(seen) })
  await post({ asOf: '2027-03-01' })
  assert.deepEqual(seen, [[VERSIONED, '2027-03-01']])
  assert.match(prompt(), /\[1\] service:2\.000815\n/)
  assert.doesNotMatch(prompt(), /#p\d|Giấy tờ cũ|Hai nghìn đồng/)
  assert.match(prompt(), /\[2\] article:/)
})

test('a citation by block number counts as that block id', async () => {
  const r = await ask({ question: 'khai sinh' }, deps({ reply: toolCall({ text: 'Cần tờ khai.', citations: ['1', '[2]'] }) }))
  assert.deepEqual(r.citations.map((c) => c.id), ['article:luat-ho-tich-2014/dieu-16', 'service:1.001193'])
  const bad = await ask({ question: 'khai sinh' }, deps({ reply: toolCall({ text: 'Cần tờ khai.', citations: ['9'] }) }))
  assert.equal(bad.kind, 'no-basis')
})

test('the server, not the LLM, states which ward a place belongs to', async () => {
  const d = deps({ reply: toolCall({ text: 'Phường Phú Cường không thuộc phường Thủ Dầu Một. Cần tờ khai.', citations: ['service:1.001193'] }) })
  const r = await ask({ question: 'phường Phú Cường Thủ Dầu Một xin xác nhận tình trạng hôn nhân' }, d)
  assert.ok(r.text.startsWith('Phường Phú Cường (Thành phố Thủ Dầu Một) nay thuộc Phường Thủ Dầu Một. '), r.text)
  assert.deepEqual(r.citations[0], { id: 'area:25747', uri: 'http://localhost:8000/id/area/25747', label: 'Phường Thủ Dầu Một' })
  const chosen = await ask({ question: 'phường Hiệp Thành khai sinh', wardCode: '25747' }, deps())
  assert.ok(chosen.text.startsWith('Phường Hiệp Thành (Thành phố Thủ Dầu Một) nay thuộc Phường Thủ Dầu Một. '))
  const fresh = await ask({ question: 'phường Sài Gòn khai sinh' }, deps())
  assert.ok(fresh.text.startsWith('Bạn đang hỏi về Phường Sài Gòn. '))
  const none = await ask({ question: 'khai sinh cần gì' }, deps())
  assert.equal(none.text, 'Cần tờ khai và giấy chứng sinh [1].', 'no ward, no prefix')
  const later = await ask({ question: 'còn lệ phí?', wardCode: '26740', history: [{ role: 'user', content: 'khai sinh' }, { role: 'assistant', content: 'Cần tờ khai.' }] }, deps())
  assert.equal(later.text, 'Cần tờ khai và giấy chứng sinh [2].', 'a follow-up does not say the ward again')
  assert.equal(later.ward.code, '26740')
})

test('the [n] of the answer are rewritten from retrieved block numbers to basis numbers, so a chip opens the line the model meant', async () => {
  // Retrieved block 1 is dieu-16; with a resolved ward the basis starts with the ward, so dieu-16 is basis line 2.
  const d = deps({ reply: toolCall({ text: 'Cần tờ khai [1] và giấy chứng sinh [1, 3] [9].', citations: ['article:luat-ho-tich-2014/dieu-16'] }) })
  const r = await ask({ question: 'phường Sài Gòn khai sinh' }, d)
  assert.equal(r.citations[0].id, 'area:26740')
  assert.equal(r.text, 'Bạn đang hỏi về Phường Sài Gòn. Cần tờ khai [2] và giấy chứng sinh [2].')
  const basis = r.blocks.find((b) => b.type === 'basis').items
  assert.equal(basis.find((c) => c.n === 2).id, 'article:luat-ho-tich-2014/dieu-16')
})

test('renumberMarkers maps each block number to its basis line, keeps a range, and drops a marker that names no line', () => {
  const retrieved = chunks
  const citations = [{ id: 'area:26740' }, { id: 'service:1.001193' }, { id: 'article:luat-ho-tich-2014/dieu-16' }]
  assert.equal(renumberMarkers('Phí [2], tờ khai [1].', retrieved, citations), 'Phí [2], tờ khai [3].')
  assert.equal(renumberMarkers('Xem [1-2] và [2–1].', retrieved, citations), 'Xem [2, 3] và.')
  assert.equal(renumberMarkers('Theo [3] [9].', retrieved, citations), 'Theo.')
  assert.equal(renumberMarkers('Lệ phí [5000000] đồng.', retrieved, citations), 'Lệ phí [5000000] đồng.')
})

test('a number with a unit must appear with that unit in a cited chunk', async () => {
  const say = (text) => ask({ question: 'lệ phí?' }, deps({ reply: toolCall({ text, citations: ['article:luat-ho-tich-2014/dieu-16', 'service:1.001193'] }) }))
  for (const t of ['Lệ phí 16 triệu đồng.', 'Lệ phí 16tr.', 'Lệ phí 8.000 nghìn.', 'Giải quyết trong 16 ngày.']) {
    assert.equal((await say(t)).kind, 'no-basis', t)
  }
  for (const t of ['Lệ phí 8.000đ, giải quyết 3 ngày.', 'Lệ phí 8000 đồng.', 'Theo Điều 16.']) assert.equal((await say(t)).kind, 'answer', t)
})

test('spelled-out amounts and durations become no-basis', async () => {
  const say = (text) => ask({ question: 'lệ phí?' }, deps({ reply: toolCall({ text, citations: ['service:1.001193'] }) }))
  for (const t of ['Lệ phí năm triệu đồng.', 'Giải quyết trong ba ngày.', 'Trong mười lăm ngày.', 'Hai mươi nghìn đồng.', 'Phạt năm tỷ.']) {
    assert.equal((await say(t)).kind, 'no-basis', t)
  }
  assert.equal((await say('Cần hai bản sao và tờ khai.')).kind, 'answer', 'a count without a unit is fine')
})

test('citation markers are not numbers', async () => {
  const r = await ask({ question: 'khai sinh' }, deps({ reply: toolCall({ text: 'Cần tờ khai [1, 3] và giấy chứng sinh [2-4] [5–7].', citations: ['article:luat-ho-tich-2014/dieu-16'] }) }))
  assert.equal(r.kind, 'answer')
})

test('only one- or two-digit brackets are citation markers, so a bracketed amount is still checked', async () => {
  const say = (text) => ask({ question: 'lệ phí?' }, deps({ reply: toolCall({ text, citations: ['service:1.001193'] }) }))
  assert.equal((await say('Lệ phí [5000000] đồng.')).kind, 'no-basis')
  assert.equal((await say('Lệ phí 8.000 đồng [12].')).kind, 'answer')
})

test('VNĐ and VND are đồng when grounding numbers', async () => {
  const say = (text) => ask({ question: 'lệ phí?' }, deps({ reply: toolCall({ text, citations: ['article:luat-ho-tich-2014/dieu-16', 'service:1.001193'] }) }))
  for (const t of ['Lệ phí 8.000 VNĐ.', 'Lệ phí 8000vnd.', 'Lệ phí 8.000 VND.']) assert.equal((await say(t)).kind, 'answer', t)
  assert.equal((await say('Lệ phí 16 VNĐ.')).kind, 'no-basis', 'the article number 16 does not ground 16 đồng')
})

test('a citation with a wrong part suffix counts as the retrieved part of that source', async () => {
  const say = (citations) => ask({ question: 'khai sinh' }, deps({ reply: toolCall({ text: 'Cần tờ khai.', citations }) }))
  assert.deepEqual((await say(['article:luat-ho-tich-2014/dieu-16#p1'])).citations.map((c) => c.id), ['article:luat-ho-tich-2014/dieu-16'])
  assert.deepEqual((await say(['article:nq-18-2026-hdnd-hcm/phu-luc'])).citations.map((c) => c.id), ['article:nq-18-2026-hdnd-hcm/phu-luc#p2'])
  assert.equal((await say(['article:luat-ho-tich-2014/dieu-99'])).kind, 'no-basis')
})

test('a ward whose province is the instance is not outside, and env changes apply per call', (t) => {
  assert.ok(outsideRows().some((r) => r.province === 'Đồng Nai'))
  process.env.INSTANCE_NAME = 'Đồng Nai'
  t.after(() => { delete process.env.INSTANCE_NAME })
  assert.ok(outsideRows().length > 0 && outsideRows().every((r) => r.province !== 'Đồng Nai'))
})

test('on another instance a TP.HCM ward is outside, on the TP.HCM instance it is not', (t) => {
  assert.ok(!outsideRows().some((r) => r.province === 'TP.HCM'))
  process.env.INSTANCE_NAME = 'Đồng Nai'
  t.after(() => { delete process.env.INSTANCE_NAME })
  assert.ok(outsideRows().some((r) => r.name === 'Phường Bến Thành' && r.province === 'TP.HCM'))
  const dongNai = buildAreaIndex([], [], outsideRows())
  assert.deepEqual(findAreas('phường Bến Thành', dongNai), [{ kind: 'outside', name: 'Phường Bến Thành', province: 'TP.HCM' }])
})

test('POST /public/ask retrieves with the laws cited by each knowledge item', async () => {
  const { buildApp } = await import('./index.js')
  const items = [{ id: 'KT-0001', citations: [{ kind: 'law', id: 'luat-moi/dieu-1' }, { kind: 'service', id: '1.001193' }] }]
  const seen = []
  const app = await buildApp({
    logger: false,
    bffToken: async () => 'service',
    gw: async (_token, path) => {
      if (path.startsWith('/data/areas')) return [{ code: '26740', name: 'Phường Sài Gòn' }]
      if (path.startsWith('/data/legacy_areas')) return []
      if (path.startsWith('/data/laws')) return [{ slug: 'luat-moi', number: '03/2026/QH16', title: 'Luật Hộ tịch', effective_from: '2027-03-01' }]
      if (path.startsWith('/data/knowledge_items')) return items
      throw new Error(`unexpected ${path}`)
    },
    retrieve: async (_svc, _q, _k, _gw, _laws, _today, _onUnknown, opts) => { seen.push(opts.itemLaws); return [] },
    chat: async () => ({ content: '' }),
  })
  assert.equal((await app.inject({ method: 'POST', url: '/public/ask', payload: { question: 'khai sinh cần gì?' } })).statusCode, 200)
  assert.deepEqual([...seen[0]], [['KT-0001', ['luat-moi']]])
  await app.close()
})

test('a procedure reached only by a link never becomes the answer\'s serviceCode', async () => {
  const linked = { source_kind: 'service', source_id: '1.004873', text: 'Thủ tục: Cấp Giấy xác nhận tình trạng hôn nhân (mã 1.004873).', linked: true }
  const d = deps()
  d.retrieve = async () => [...chunks, linked]
  const say = (citations, serviceCode) => {
    d.chat = async (messages, tools) => { d.tools = tools; return toolCall({ text: 'Cần tờ khai.', citations, serviceCode }) }
    return ask({ question: 'khai sinh' }, d)
  }
  assert.equal((await say(['service:1.004873', 'service:1.001193'], '1.004873')).serviceCode, '1.001193', 'the linked code is replaced by the directly retrieved one')
  assert.deepEqual(d.tools[0].function.parameters.properties.serviceCode.enum, ['1.001193'], 'the linked code is not offered')
  assert.equal((await say(['service:1.004873', 'article:luat-ho-tich-2014/dieu-16'])).serviceCode, undefined, 'a linked procedure alone gives none')
})

test('a knowledge item citation reads "theo trả lời của Sở Tư pháp"', () => {
  assert.equal(HOI_DAP_LABEL, 'theo trả lời của Sở Tư pháp')
  assert.equal(citation({ source_kind: 'hoi-dap', source_id: 'KT-0001#p2', text: 'x' }, { laws, index }).label, 'theo trả lời của Sở Tư pháp')
})

const marriageRules = JSON.parse(readFileSync(new URL('../data/rules/1.004873.json', import.meta.url), 'utf8'))
const marriageService = JSON.parse(readFileSync(new URL('../data/services/1.004873.jsonld', import.meta.url), 'utf8'))
const hoiLai = (args) => ({ tool_calls: [{ function: { name: 'hoi_lai', arguments: JSON.stringify(args) } }] })
const toolNames = (tools) => tools.map((t) => t.function.name)

test('rule question comes before the LLM', async () => {
  const d = deps({ chat: async () => { throw new Error('the LLM must not be called') } })
  d.rulesFor = async (code) => (code === '1.004873' ? marriageRules : null)
  const r = await ask({ question: 'cần gì?', serviceCode: '1.004873', facts: {} }, d)
  assert.equal(r.kind, 'clarify')
  assert.equal(r.source, 'rule')
  assert.equal(r.fact, 'tinh-trang-truoc')
  assert.equal(r.serviceCode, '1.004873')
  assert.deepEqual(r.options.map((o) => o.value), ['chua', 'ly-hon', 'vo-chong-chet'])
  assert.deepEqual(d.calls.retrieve, [])
})

test('third clarify is not offered', async () => {
  const d = deps()
  d.rulesFor = async () => marriageRules
  const r = await ask({ question: 'khai sinh', serviceCode: '1.004873', facts: {}, clarifyRounds: 2 }, d)
  assert.equal(r.kind, 'answer', 'rules are not asked again after two rounds')
  assert.deepEqual(toolNames(d.calls.chat[0].tools), ['answer'])
  const first = deps({ reply: toolCall({ text: 'Không rõ.', citations: [] }) })
  await ask({ question: 'khai sinh', clarifyRounds: 1 }, first)
  assert.deepEqual(first.calls.chat.map((c) => toolNames(c.tools)), [['answer'], ['hoi_lai', 'tham_khao']])
})

// Offered next to answer, hoi_lai made the model ask back on questions its bases answer ("which document?") and drop
// the procedure it cited: asking back is for a question that cannot be answered as it stands.
test('the model may ask back only after an answer to the question as asked fails its checks', async () => {
  const answered = deps()
  assert.equal((await ask({ question: 'khai sinh' }, answered)).kind, 'answer')
  assert.deepEqual(answered.calls.chat.map((c) => toolNames(c.tools)), [['answer']])
  for (const reply of [toolCall({ text: 'Không có căn cứ.', citations: [] }), toolCall({ text: 'Lệ phí là 99.000 đồng.', citations: ['service:1.001193'] }), { content: 'văn bản, không gọi công cụ' }]) {
    const replies = [reply, hoiLai({ question: 'Bạn muốn khai sinh cho ai?', options: ['Con mới sinh', 'Người lớn'] })]
    const d = deps({ chat: async (messages, tools) => { d.calls.chat.push({ messages, tools }); return replies.shift() } })
    const r = await ask({ question: 'khai sinh' }, d)
    assert.equal(r.kind, 'clarify')
    assert.equal(r.source, 'ai')
    assert.deepEqual(d.calls.chat.map((c) => toolNames(c.tools)), [['answer'], ['hoi_lai', 'tham_khao']])
  }
  const redraw = [toolCall({ text: 'Lệ phí là 99.000 đồng.', citations: ['service:1.001193'] }), toolCall({ text: 'Cần tờ khai.', citations: ['service:1.001193'] })]
  const again = deps({ chat: async (messages, tools) => { again.calls.chat.push({ messages, tools }); return redraw.shift() } })
  assert.deepEqual(await ask({ question: 'khai sinh' }, again), noBasisFor('khai sinh'), 'a failed answer gets no second draw')
  const down = deps({ chat: async (messages, tools) => { down.calls.chat.push({ messages, tools }); throw new TypeError('fetch failed') } })
  assert.equal((await ask({ question: 'khai sinh' }, down)).kind, 'no-basis')
  assert.equal(down.calls.chat.length, 1, 'an LLM that is down is not asked again')
  const last = deps({ reply: toolCall({ text: 'Không có căn cứ.', citations: [] }) })
  assert.equal((await ask({ question: 'khai sinh', clarifyRounds: 2 }, last)).kind, 'no-basis')
  assert.equal(last.calls.chat.length, 1, 'after two rounds there is no second call')
})

test('hoi_lai call becomes clarify with 2 to 4 options', async () => {
  const good = deps({ reply: hoiLai({ question: 'Bạn muốn khai sinh cho ai?', options: ['Con mới sinh', 'Người lớn đăng ký muộn'] }) })
  const r = await ask({ question: 'khai sinh' }, good)
  assert.deepEqual(r, { kind: 'clarify', source: 'ai', text: 'Bạn muốn khai sinh cho ai?', options: [{ value: 'Con mới sinh', label: 'Con mới sinh' }, { value: 'Người lớn đăng ký muộn', label: 'Người lớn đăng ký muộn' }], model: null })
  for (const options of [['chỉ một'], ['a', 'b', 'c', 'd', 'e']]) {
    const bad = deps({ reply: hoiLai({ question: 'Hỏi?', options }) })
    assert.equal((await ask({ question: 'khai sinh' }, bad)).kind, 'no-basis')
  }
})

// The model was told nothing of the limits aiClarify enforces, wrote options of a whole sentence, and the citizen got no-basis.
test('hoi_lai tells the model the limits it is held to, and anything past them still fails closed', async () => {
  const { question, options } = HOI_LAI_TOOL.function.parameters.properties
  assert.equal(question.maxLength, 300)
  assert.deepEqual([options.minItems, options.maxItems, options.items.maxLength], [2, 4, 80])
  assert.match(HOI_LAI_TOOL.function.description, /tối đa 80 ký tự/)
  const long = deps({ reply: hoiLai({ question: 'Hỏi?', options: ['ngắn', 'x'.repeat(81)] }) })
  assert.equal((await ask({ question: 'khai sinh' }, long)).kind, 'no-basis')
})

test('failed grounding gives no-basis', async () => {
  const d = deps({ reply: toolCall({ text: 'Lệ phí là 99.000 đồng.', citations: ['service:1.001193'] }) })
  assert.deepEqual(await ask({ question: 'khai sinh' }, d), noBasisFor('khai sinh'))
})

test('LLM down gives no-basis not a 500', async () => {
  const d = deps({ chat: async () => { throw new TypeError('fetch failed') } })
  assert.deepEqual(await ask({ question: 'khai sinh' }, d), noBasisFor('khai sinh'))
})

test('a good answer whose rules still lack a fact asks it, with the procedure, instead of answering', async () => {
  const d = deps({ reply: toolCall({ text: 'Cần tờ khai.', citations: ['service:1.001193'] }) })
  d.rulesFor = async (code) => (code === '1.001193' ? marriageRules : null)
  const r = await ask({ question: 'khai sinh' }, d)
  assert.equal(r.kind, 'clarify')
  assert.equal(r.source, 'rule')
  assert.equal(r.serviceCode, '1.001193')
  const settled = await ask({ question: 'khai sinh', facts: { 'tinh-trang-truoc': 'chua', 'cap-lai': 'khong', 'uy-quyen': 'tu-nop' } }, d)
  assert.equal(settled.kind, 'answer')
})

test('answer carries blocks and known circumstances reach the prompt by their label', async () => {
  const d = deps({ reply: toolCall({ text: 'Cần tờ khai.', citations: ['service:1.001193'], blocks: ['facts', 'bogus'] }) })
  d.rulesFor = async () => marriageRules
  d.serviceFor = async () => marriageService
  const r = await ask({ question: 'khai sinh', serviceCode: '1.004873', facts: { 'tinh-trang-truoc': 'ly-hon', 'cap-lai': 'khong', 'uy-quyen': 'tu-nop' } }, d)
  assert.equal(r.kind, 'answer')
  assert.ok(r.blocks.some((b) => b.type === 'facts') && r.blocks.some((b) => b.type === 'actions'))
  assert.match(d.calls.chat[0].messages[0].content, /Đã ly hôn/)
  assert.ok(!d.calls.chat[0].messages[0].content.includes('ly-hon'))
})

// p03: the model wrote the processing time and cited only the procedure, though the procedure's own time field names the
// article it comes from. That source is attached from the data, never guessed.
const timeChunks = (...articles) => [
  { source_kind: 'service', source_id: '1.004873#p2', text: 'Thủ tục: Cấp Giấy xác nhận tình trạng hôn nhân (mã 1.004873).\nThời hạn giải quyết: 03 ngày làm việc kể từ ngày nhận đủ hồ sơ hợp lệ (Nghị định 123/2015/NĐ-CP Điều 22 khoản 3).' },
  ...articles.map((id) => ({ source_kind: 'article', source_id: id, text: `123/2015/NĐ-CP Điều ${/dieu-(\d+)/.exec(id)[1]}. ...\n3. ... trong thời hạn 03 ngày làm việc ...` })),
]
function timeDeps(text, retrieved) {
  const d = deps({ reply: toolCall({ text, citations: ['service:1.004873#p2'] }) })
  d.laws = new Map([...laws, ['nd-123-2015', { number: '123/2015/NĐ-CP', title: 'Nghị định 123/2015/NĐ-CP' }]])
  d.retrieve = async () => retrieved
  d.serviceFor = async (code) => (code === '1.004873' ? marriageService : null)
  return d
}
const citedIds = (r) => r.citations.map((c) => c.id)

test('a stated processing time carries the article its field cites', async () => {
  const r = await ask({ question: 'bao lâu có kết quả?' }, timeDeps('Thời hạn giải quyết là 03 ngày làm việc.', timeChunks('nd-123-2015/dieu-22#p2', 'nd-123-2015/dieu-22#p3')))
  assert.equal(r.kind, 'answer')
  assert.deepEqual(citedIds(r), ['service:1.004873#p2', 'article:nd-123-2015/dieu-22#p2'])
  assert.equal(r.citations[1].label, 'Nghị định 123/2015/NĐ-CP, Điều 22')
  assert.ok(r.blocks.find((b) => b.type === 'basis').items.some((i) => i.id === 'article:nd-123-2015/dieu-22#p2'))
})

test('no article is added when the figure is not in the answer', async () => {
  const r = await ask({ question: 'nộp ở đâu?' }, timeDeps('Nộp tại Ủy ban nhân dân cấp xã nơi thường trú.', timeChunks('nd-123-2015/dieu-22')))
  assert.equal(r.kind, 'answer')
  assert.deepEqual(citedIds(r), ['service:1.004873#p2'])
})

test('no article is added that the field text does not name', async () => {
  // Điều 3 is named only for the clause without a figure, Điều 21 not at all, and Điều 22 was not retrieved.
  const r = await ask({ question: 'bao lâu có kết quả?' }, timeDeps('Thời hạn giải quyết là 03 ngày làm việc.', timeChunks('nd-123-2015/dieu-21', 'nd-123-2015/dieu-3#p4')))
  assert.equal(r.kind, 'answer')
  assert.deepEqual(citedIds(r), ['service:1.004873#p2'])
})

// A conversation turn that is not a question: answered from the server's own words, never by retrieval or the model.
function talkDeps() {
  const d = deps({ chat: async () => { throw new Error('the LLM must not be called') } })
  d.retrieve = async () => { throw new Error('nothing to retrieve') }
  d.catalog = async () => published
  return d
}

test('a greeting is answered with what the assistant does and sample questions from published procedures', async () => {
  for (const question of ['hi', 'xin chào', 'chào bạn', 'cảm ơn', 'bạn là ai']) {
    const r = await ask({ question, history: [{ role: 'user', content: 'Phường cũ của tôi nay là phường nào?' }] }, talkDeps())
    assert.equal(r.kind, 'greeting', question)
    assert.ok(r.text.length > 0)
    assert.ok(r.suggestions.length >= 3 && r.suggestions.length <= 4)
    for (const s of r.suggestions) assert.ok(published.some((p) => s.source === `service:${p.code}`), s.source)
  }
})

test('the greeting text never points at samples that are not there, and thanks get a thank-you reply', async () => {
  const d = talkDeps()
  const hello = await ask({ question: 'xin chào' }, d)
  assert.match(hello.text, /^Xin chào!/)
  assert.doesNotMatch(hello.text, /:\s*$/, 'a sentence that reads well aloud on its own')
  d.catalog = async () => []
  const bare = await ask({ question: 'xin chào' }, d)
  assert.deepEqual(bare.suggestions, [])
  assert.doesNotMatch(bare.text, /ví dụ|mẫu|:\s*$/)
  const thanks = await ask({ question: 'cảm ơn bạn nhiều' }, talkDeps())
  assert.equal(thanks.kind, 'greeting')
  assert.match(thanks.text, /^Không có gì ạ!/)
})

test('a known ward is not asked for again', async () => {
  const r = await ask({ question: 'Phường cũ của tôi nay là phường nào?', wardCode: '26740' }, deps())
  assert.notEqual(r.kind, 'ask-ward')
  assert.deepEqual(r.ward, { code: '26740', name: 'Phường Sài Gòn' })
})

// Prod: the model asked back "Phường cũ của bạn thuộc quận nào?" (Quận 1/3/5/10) and, given "Quận 10", named Phường Vườn Lài.
test('a question about what one\'s old ward is now, without naming it, asks for the ward and never reaches the model', async () => {
  for (const question of ['Phường cũ của tôi nay là phường nào?', 'Phường cũ của tôi nay là phường nào? Quận 10']) {
    const r = await ask({ question, clarifyRounds: question.endsWith('10') ? 1 : 0 }, talkDeps())
    assert.deepEqual(r, { kind: 'ask-ward', text: 'Phường/xã cũ của bạn tên là gì? Ví dụ: Phường Bến Nghé, Quận 1.', model: null }, question)
  }
})

test('"Không nhớ" in reply to a ward question offers the ward map and a way on without the ward', async () => {
  for (const question of ['Không nhớ', 'tôi không biết']) {
    const r = await ask({ question, replyTo: 'ward' }, talkDeps())
    assert.equal(r.kind, 'ward-help', question)
    assert.ok(r.text.length > 0 && !r.text.includes('?'), 'not the same question again')
    assert.deepEqual(r.links, [{ label: 'Xem bản đồ phường mới', href: '/do-thi' }])
  }
})

test('"Không nhớ" that answers no ward question is a question like any other', async () => {
  const r = await ask({ question: 'Không nhớ' }, deps())
  assert.notEqual(r.kind, 'ward-help')
})

test('a ward named in a question is still resolved as before', async () => {
  const d = deps()
  const r = await ask({ question: 'Tôi ở phường Bến Nghé quận 1, khai sinh cần gì?' }, d)
  assert.equal(r.kind, 'answer')
  assert.deepEqual(r.ward, { code: '26740', name: 'Phường Sài Gòn' })
  assert.deepEqual((await ask({ question: 'Tôi ở phường Bến Nghé quận 1' }, deps())).ward, { code: '26740', name: 'Phường Sài Gòn' })
  const named = await ask({ question: 'Phường Bến Nghé nay là phường nào?' }, deps())
  assert.notEqual(named.kind, 'ask-ward')
  assert.deepEqual(named.ward, { code: '26740', name: 'Phường Sài Gòn' })
})

const thamKhao = (text) => ({ tool_calls: [{ function: { name: 'tham_khao', arguments: JSON.stringify({ text }) } }] })
const NOTE = 'Bạn nên hỏi UBND phường và mang 2 bản sao.'
const failed = (model) => ({ ...toolCall({ text: 'Không có căn cứ.', citations: [] }), model })
// One reply per call, in order, each call recorded.
function turns(replies) {
  const d = deps({ chat: async (messages, tools) => { d.calls.chat.push({ messages, tools }); return replies.shift() } })
  return d
}

test('a general note passes only without legal references, amounts, durations or procedure codes, and within 600 characters', () => {
  assert.equal(checkNote('Bạn nên hỏi UBND phường và mang 2 bản sao.'), 'Bạn nên hỏi UBND phường và mang 2 bản sao.')
  assert.equal(checkNote('  Đủ điều kiện thì làm theo quy định của pháp luật, hỏi cán bộ.  '), 'Đủ điều kiện thì làm theo quy định của pháp luật, hỏi cán bộ.')
  for (const text of ['Làm theo Điều 18 Luật Hộ tịch.', 'Xem khoản 2 của điều này.', 'Theo Luật Hộ tịch, bạn nộp ở phường.',
    'Theo Nghị định 123/2015/NĐ-CP thì nộp ở phường.', 'Theo Thông tư 04 thì cần tờ khai.', 'Theo Quyết định của UBND thì nộp ở phường.',
    'Nghị quyết của HĐND quy định mức thu.', 'Mức thu theo 18/2026/NQ-HĐND.']) assert.equal(checkNote(text), null, text)
  for (const text of ['Lệ phí 100.000 đồng.', 'Lệ phí 50.000đ.', 'Khoảng 100.000 VNĐ.', 'Mất 5 triệu.', 'Lệ phí năm mươi nghìn đồng.'])
    assert.equal(checkNote(text), null, text)
  for (const text of ['Giải quyết trong 5 ngày làm việc.', 'Chờ 3 ngày.', 'Khoảng 2 tháng.', 'Trong 24 giờ.', 'Hạn 1 năm.',
    'Thường giải quyết trong ngày làm việc tiếp theo.', 'Trong năm ngày.']) assert.equal(checkNote(text), null, text)
  assert.equal(checkNote('Đây là thủ tục 1.000894.'), null)
  for (const text of ['Theo luật hộ tịch, bạn nộp ở phường.', 'Theo nghị định về hộ tịch thì nộp ở phường.', 'Làm theo thông tư hướng dẫn.',
    'THEO ĐIỀU 18 LUẬT HỘ TỊCH.', 'Xem quyết định số 12 của UBND.', 'Căn cứ quyết định của UBND thành phố.']) assert.equal(checkNote(text), null, text)
  for (const text of ['Đăng nhập bằng tài khoản VNeID.', 'Làm theo pháp luật Việt Nam, hỏi cán bộ phường.', 'Nộp ở đâu là bạn tự quyết định.'])
    assert.equal(checkNote(text), text, text)
  assert.equal(checkNote('x'.repeat(601)), null)
  assert.equal(checkNote('x'.repeat(600)), 'x'.repeat(600))
  for (const text of ['', '   ', 42, null, undefined]) assert.equal(checkNote(text), null, String(text))
})

// Each family the review found passing; a note fails closed, so a doubtful form drops it whole.
test('a general note also drops abbreviations, spelled numbers, fees, durations, ages, dates, links and phone numbers', () => {
  const families = {
    abbreviations: ['Theo NĐ 123 thì nộp ở phường.', 'Theo NĐ-CP hướng dẫn, nộp ở phường.', 'Theo TT 04 thì cần tờ khai.', 'Theo QĐ 12 của UBND.',
      'Nghị quyết NQ 18 quy định.', 'Theo BLDS, bạn cần đủ tuổi.', 'Theo BLHS thì bị phạt.', 'Xem Đ.18 nhé.', 'Xem Đ. 18 nhé.'],
    spelledArticle: ['Xem khoản hai Điều mười tám.', 'Theo điều mười tám thì nộp ở phường.'],
    otherInstruments: ['Theo Hiến pháp.', 'Theo pháp lệnh về phí.', 'Theo công văn của Sở.', 'Theo chỉ thị của UBND.'],
    feeNumbers: ['Lệ phí 100.000.', 'Lệ phí là 100.000 mỗi lần.', 'Phí 20 một bản.', 'Mức thu 8000 cho mỗi bản.', 'Lệ phí là hai trăm.'],
    foreignMoney: ['Lệ phí 5 USD.', 'Khoảng 10 EUR.', 'Khoảng $5.', 'Khoảng 5 đô la.'],
    durations: ['Mất khoảng một tuần.', 'Mất khoảng nửa tháng.', 'Mất hai tuần.', 'Mất mười lăm phút.', 'Mất 5 hôm.', 'Mất vài ngày.', 'Chờ ba tiếng.'],
    ages: ['Nam từ đủ 20 tuổi thì được kết hôn.', 'Trẻ dưới 6 tuổi được miễn.'],
    percent: ['Giảm 50% lệ phí.'],
    free: ['Thủ tục này miễn phí.', 'Được miễn lệ phí.', 'Không mất lệ phí.', 'Chẳng mất phí gì.'],
    dates: ['Có hiệu lực từ ngày 1/7/2025.', 'Từ 01/07/2025 thì nộp ở phường.'],
    links: ['Nộp tại https://dichvucong.gov.vn/abc.', 'Xem http://x.vn.', 'Vào www.dichvucong.gov.vn để nộp.'],
    phones: ['Gọi 1900 1234 để hỏi.', 'Gọi 028 3829 1234.', 'Gọi 0901234567.', 'Gọi 090.123.4567.'],
    codes: ['Mã thủ tục 1.00894.', 'Mã 1.0089 nhé.', 'Thủ tục 2.000815 nhé.'],
  }
  for (const [family, texts] of Object.entries(families)) for (const text of texts) assert.equal(checkNote(text), null, `${family}: ${text}`)
  for (const text of ['Bạn nên hỏi UBND phường và mang 2 bản sao.', 'Bạn nên mang giấy tờ tùy thân và hỏi cán bộ Tư pháp.',
    'Bạn có thể hỏi trên Cổng Dịch vụ công.', 'Trong buổi sáng, bạn hỏi cán bộ.',
    'Đăng nhập bằng tài khoản VNeID rồi hỏi cán bộ.', 'Đi đến UBND phường, hỏi bộ phận một cửa.'])
    assert.equal(checkNote(text), text, text)
})

test('tham_khao tells the model the limits its note is held to', () => {
  assert.equal(THAM_KHAO_TOOL.function.name, 'tham_khao')
  const { text } = THAM_KHAO_TOOL.function.parameters.properties
  assert.equal(text.type, 'string')
  assert.equal(text.maxLength, 600)
  assert.deepEqual(THAM_KHAO_TOOL.function.parameters.required, ['text'])
  assert.match(THAM_KHAO_TOOL.function.description, /600 ký tự/)
  assert.match(THAM_KHAO_TOOL.function.description, /điều luật.*số tiền.*thời hạn.*mã thủ tục/)
})

test('a question with no basis gets questions it can answer and the general note the model wrote', async () => {
  const question = 'Xây nhà cần giấy phép gì?'
  const d = turns([failed('mo-hinh-gia'), { ...thamKhao(NOTE), model: 'mo-hinh-gia' }])
  const r = await ask({ question }, d)
  assert.deepEqual(r, { ...noBasisFor(question, 'mo-hinh-gia'), note: NOTE })
  assert.ok(r.suggestions.length >= 2 && r.suggestions.length <= 4, JSON.stringify(r.suggestions))
  for (const s of r.suggestions) assert.ok(published.some((p) => s.source === `service:${p.code}`), s.source)
  assert.deepEqual(d.calls.chat.map((c) => toolNames(c.tools)), [['answer'], ['hoi_lai', 'tham_khao']])
})

test('the second call offers no answer tool and its prompt asks for hoi_lai or tham_khao, not answer', async () => {
  const d = turns([failed(), thamKhao(NOTE)])
  await ask({ question: 'Xây nhà cần giấy phép gì?' }, d)
  const [first, second] = d.calls.chat.map((c) => c.messages[0].content)
  assert.match(first, /gọi công cụ answer/)
  assert.doesNotMatch(second, /answer/)
  assert.match(second, /hoi_lai/)
  assert.match(second, /tham_khao/)
  assert.match(second, /600 ký tự/)
  assert.match(first, /không dùng hiểu biết ngoài căn cứ/, 'the answer keeps its rule')
  assert.doesNotMatch(second, /không dùng hiểu biết ngoài căn cứ|chuẩn bị gì/, 'a general note is not an answer from the bases')
  assert.match(second, /Tham khảo, chưa có căn cứ pháp lý/)
  assert.match(second, /UBND phường\/xã, Cổng Dịch vụ công/)
  assert.match(THAM_KHAO_TOOL.function.description, /chỉ là hướng dẫn chung.*Tham khảo, chưa có căn cứ pháp lý/)
  assert.doesNotMatch(THAM_KHAO_TOOL.function.description, /chuẩn bị gì/)
  assert.match(second, /\[1\] article:luat-ho-tich-2014\/dieu-16/, 'the same bases')
  assert.deepEqual(d.calls.chat[1].messages.slice(1), d.calls.chat[0].messages.slice(1), 'the same turns')
})

test('a note that fails its check is dropped whole; the suggestions stay', async () => {
  for (const text of ['Theo Điều 18 Luật Hộ tịch, nộp ở phường.', 'Lệ phí 100.000 đồng.', 'x'.repeat(601)]) {
    const r = await ask({ question: 'Xây nhà cần giấy phép gì?' }, turns([failed('m'), { ...thamKhao(text), model: 'm' }]))
    assert.deepEqual(r, noBasisFor('Xây nhà cần giấy phép gì?', 'm'), text)
  }
})

test('options the model made up are dropped, and with fewer than two left the citizen gets suggestions, not a question', async () => {
  const invented = hoiLai({ question: 'Bạn cần giấy phép nào?', options: ['Cấp giấy phép xây dựng', 'Xin giấy phép sửa nhà', 'Đăng ký khai sinh'] })
  const r = await ask({ question: 'Xây nhà cần giấy phép gì?' }, turns([failed('m'), { ...invented, model: 'm' }]))
  assert.deepEqual(r, noBasisFor('Xây nhà cần giấy phép gì?', 'm'))
  const mixed = hoiLai({ question: 'Bạn muốn khai sinh cho ai?', options: ['Cấp giấy khai sinh quốc tế', 'Con mới sinh', 'Người lớn'] })
  const kept = await ask({ question: 'khai sinh' }, turns([failed('m'), { ...mixed, model: 'm' }]))
  assert.deepEqual(kept, { kind: 'clarify', source: 'ai', text: 'Bạn muốn khai sinh cho ai?', model: 'm',
    options: [{ value: 'Con mới sinh', label: 'Con mới sinh' }, { value: 'Người lớn', label: 'Người lớn' }] })
})

test('the model down on the second call still says which model ran the first', async () => {
  let n = 0
  const d = deps({ chat: async () => { if (n++ === 0) return failed('m1'); throw new TypeError('fetch failed') } })
  assert.deepEqual(await ask({ question: 'Xây nhà cần giấy phép gì?' }, d), noBasisFor('Xây nhà cần giấy phép gì?', 'm1'))
})

test('a malformed question back still says which model replied', async () => {
  const two = { tool_calls: [hoiLai({ question: 'Hỏi?', options: ['Con mới sinh', 'Người lớn'] }).tool_calls[0], thamKhao(NOTE).tool_calls[0]], model: 'm' }
  const notJson = { tool_calls: [{ function: { name: 'hoi_lai', arguments: '{không phải JSON' } }], model: 'm' }
  for (const reply of [two, notJson]) {
    assert.deepEqual(await ask({ question: 'Xây nhà cần giấy phép gì?' }, turns([failed('m'), reply])), noBasisFor('Xây nhà cần giấy phép gì?', 'm'))
  }
})

test('every result says which model answered, and null when no model ran', async () => {
  const answered = await ask({ question: 'khai sinh' }, deps({ reply: { ...toolCall({ text: 'Cần tờ khai.', citations: ['service:1.001193'] }), model: 'mo-hinh-gia' } }))
  assert.equal(answered.kind, 'answer')
  assert.equal(answered.model, 'mo-hinh-gia')
  const fallback = await ask({ question: 'Xây nhà?' }, turns([failed('claude-haiku-5-5'), { ...thamKhao(NOTE), model: 'qwen3:4b-instruct' }]))
  assert.equal(fallback.model, 'qwen3:4b-instruct', 'the model of the call that gave the result')
  const none = [
    await ask({ question: 'xin chào' }, talkDeps()),
    await ask({ question: 'Phường cũ của tôi nay là phường nào?' }, talkDeps()),
    await ask({ question: 'Không nhớ', replyTo: 'ward' }, talkDeps()),
    await ask({ question: 'phường Hiệp Thành khai sinh' }, deps()),
    await ask({ question: 'phường 7 làm khai sinh' }, deps()),
    await ask({ question: 'Tôi ở phường Phúc Xá, Hà Nội, làm khai sinh ở đâu?' }, deps()),
    await ask({ question: 'khai sinh cần gì?' }, deps({ chat: async () => { throw new Error('LLM HTTP 500') } })),
  ]
  const rules = deps({ chat: async () => { throw new Error('the LLM must not be called') } })
  rules.rulesFor = async (code) => (code === '1.004873' ? marriageRules : null)
  none.push(await ask({ question: 'cần gì?', serviceCode: '1.004873', facts: {} }, rules))
  for (const r of none) assert.equal(r.model, null, r.kind)
  const missing = deps({ reply: { ...toolCall({ text: 'Cần tờ khai.', citations: ['service:1.001193'] }), model: 'mo-hinh-gia' } })
  missing.rulesFor = async (code) => (code === '1.001193' ? marriageRules : null)
  const asked = await ask({ question: 'khai sinh' }, missing)
  assert.equal(asked.source, 'rule')
  assert.equal(asked.model, 'mo-hinh-gia', 'the model answered; the rules then asked for a fact')
})

test('nothing retrieved still suggests the sample questions of the published procedures', async () => {
  const d = deps()
  d.retrieve = async () => []
  assert.deepEqual(await ask({ question: 'Xây nhà cần giấy phép gì?' }, d),
    { kind: 'no-basis', text: NO_BASIS, suggestions: sampleQuestions(published), model: null })
  assert.equal(d.calls.chat.length, 0)
})

// After ask-ward the web sends the citizen's bare reply as wardReply; it may name a phường, a xã or a thị trấn.
const hcmRows = readFileSync(new URL('../data/areas-hcm.csv', import.meta.url), 'utf8').trim().split('\n').slice(1).map((l) => l.split(','))
const realIndex = buildAreaIndex(
  hcmRows.map((r) => ({ code: r[0], name: r[1], district: r[2], province: r[3], new_code: r[4], is_default: r[7] === 'true' })),
  [...new Map(hcmRows.map((r) => [r[4], { code: r[4], name: r[5] }])).values()], outsideRows())
const WARD_QUESTION = 'Phường cũ của tôi nay là phường nào?'
const wardReply = async (reply, extra = { replyTo: 'ward' }) => {
  const d = deps()
  d.index = realIndex
  return ask({ question: `${WARD_QUESTION} ${reply}`, wardReply: reply, ...extra }, d)
}

test('a bare reply naming an old xã resolves to its new xã', async () => {
  const r = await wardReply('Tân Thông Hội')
  assert.equal(r.kind, 'answer')
  assert.deepEqual(r.ward, { code: '27553', name: 'Xã Củ Chi' })
})

test('a bare reply that is a xã and an old thị trấn offers both readings, never the ward question again', async () => {
  const r = await wardReply('Củ Chi')
  assert.equal(r.kind, 'choose-ward')
  assert.deepEqual(r.candidates.map((c) => c.code).sort(), ['27496', '27553'])
})

test('a bare ward reply resolves, with or without a leading ở, tại, thuộc or là', async () => {
  for (const reply of ['Bến Nghé', 'ở Bến Nghé', 'tại Bến Nghé', 'là phường Bến Nghé', 'Bến Nghé quận 1']) {
    const r = await wardReply(reply)
    assert.deepEqual(r.ward, { code: '26740', name: 'Phường Sài Gòn' }, reply)
  }
  assert.equal((await wardReply('12')).kind, 'ask-district', 'a bare number is a numbered phường')
})

test('a reply that names no ward gives the way out, never the same question twice', async () => {
  for (const reply of ['abc', 'nhà tôi gần chợ']) {
    const r = await wardReply(reply)
    assert.equal(r.kind, 'ward-help', reply)
  }
})

test('without replyTo, wardReply is ignored', async () => {
  const r = await wardReply('Bến Nghé', {})
  assert.equal(r.ward, undefined)
  assert.notEqual(r.kind, 'ward-help')
})

test('the bare reply is resolved by lookup, so it is left out of the retrieval query like a ward named in the question', async () => {
  const d = deps()
  d.index = realIndex
  await ask({ question: 'Phường cũ của tôi làm khai sinh cần gì? ở Bến Nghé', wardReply: 'ở Bến Nghé', replyTo: 'ward' }, d)
  assert.equal(d.calls.retrieve[0], 'Phường cũ của tôi làm khai sinh cần gì?')
})

// The web sends every typed reply after ask-ward, choose-ward or ask-district as wardReply; after ask-district a bare
// number goes into the question as "Quận N" while wardReply stays "5".
test('a typed reply to ask-district is the district, so the ward named in the question is kept', async () => {
  const d = deps()
  d.index = realIndex
  const r = await ask({ question: 'phường 7 làm khai sinh Quận 5', wardReply: '5', replyTo: 'ward' }, d)
  assert.deepEqual(r.ward, { code: '27316', name: 'Phường An Đông' })
})

test('a typed reply to choose-ward naming one of the offered wards picks it', async () => {
  const d = deps()
  d.index = realIndex
  const question = 'Tôi ở phường Hiệp Thành thành phố Thủ Dầu Một, khai sinh cần gì?'
  assert.equal((await ask({ question }, d)).kind, 'choose-ward')
  const r = await ask({ question: `${question} Phú Lợi`, wardReply: 'Phú Lợi', replyTo: 'ward' }, d)
  assert.deepEqual(r.ward, { code: '25750', name: 'Phường Phú Lợi' })
})

// Live with Claude Haiku: the ward was resolved, yet the stripped "… nay là phường nào?" went to the model, whose prompt bars
// it from saying where a ward belongs, and it asked back every time. The area data answers this question on its own.
test('a question only about which ward an old ward is now is answered from the area data, without the model', async () => {
  const d = talkDeps()
  d.index = realIndex
  for (const body of [{ question: 'Phường cũ của tôi nay là phường nào? Bến Nghé', replyTo: 'ward', wardReply: 'Bến Nghé' },
    { question: 'Phường Bến Nghé cũ của tôi nay là phường nào?' }, { question: 'Phường Bến Nghé nay thuộc phường nào vậy?' },
    { question: 'Phường cũ Bến Nghé nay là phường nào?' }]) {
    const r = await ask(body, d)
    assert.equal(r.kind, 'answer', body.question)
    assert.equal(r.text, 'Phường Bến Nghé (Quận 1) nay thuộc Phường Sài Gòn.', body.question)
    assert.deepEqual(r.ward, { code: '26740', name: 'Phường Sài Gòn' })
    assert.deepEqual(r.citations.map((c) => c.id), ['area:26740'])
    assert.equal(r.model, null)
  }
})

test('a ward with a procedure question still goes to the model, with the ward fact in front', async () => {
  const d = deps()
  d.index = realIndex
  for (const question of ['Phường cũ Bến Nghé, làm khai sinh ở đâu?', 'Phường Bến Nghé cũ quận 1, làm khai sinh ở đâu?']) {
    const r = await ask({ question }, d)
    assert.match(r.text, /^Phường Bến Nghé \(Quận 1\) nay thuộc Phường Sài Gòn\. /, question)
  }
  assert.equal(d.calls.chat.length, 2)
  const t = talkDeps()
  t.index = realIndex
  assert.equal((await ask({ question: 'Phường cũ của tôi nay là phường nào?' }, t)).kind, 'ask-ward', '"của" is not a name')
  const choose = await ask({ question: 'Phường Hiệp Thành cũ nay là phường nào?' }, talkDeps())
  assert.equal(choose.kind, 'choose-ward', 'a divided ward still offers its new wards')
})

// After a typed ward reply the citizen taps a ward or a district; the web sends that typed reply again with the tap.
const tapped = async (body) => {
  const d = talkDeps()
  d.index = realIndex
  return ask({ replyTo: 'ward', ...body }, d)
}

test('a ward tapped after a typed reply is that ward, answered from the area data', async () => {
  const r = await tapped({ question: `${WARD_QUESTION} Phú Thọ`, wardReply: 'Phú Thọ', wardCode: '25747' })
  assert.equal(r.kind, 'answer')
  assert.deepEqual(r.ward, { code: '25747', name: 'Phường Thủ Dầu Một' })
  assert.equal(r.text, 'Phường Phú Thọ (Thành phố Thủ Dầu Một) nay thuộc Phường Thủ Dầu Một.')
  assert.equal(r.model, null)
})

test('a district tapped after a typed reply narrows the reply to the ward of that district', async () => {
  const r = await tapped({ question: `${WARD_QUESTION} 7 Quận 5`, wardReply: '7' })
  assert.equal(r.kind, 'answer')
  assert.deepEqual(r.ward, { code: '27316', name: 'Phường An Đông' })
  assert.equal(r.model, null)
  const divided = await tapped({ question: `${WARD_QUESTION} 7 Quận 8`, wardReply: '7' })
  assert.equal(divided.kind, 'choose-ward')
  assert.deepEqual(divided.candidates.map((c) => c.code).sort(), ['27424', '27619'])
  const chosen = await tapped({ question: `${WARD_QUESTION} 7 Quận 8`, wardReply: '7', wardCode: '27619' })
  assert.deepEqual(chosen.ward, { code: '27619', name: 'Xã Bình Hưng' })
  const named = await tapped({ question: `${WARD_QUESTION} Phú Mỹ Quận 7`, wardReply: 'Phú Mỹ' })
  assert.equal(named.kind, 'choose-ward', 'never the way out for a ward the data knows')
})

test('a district tapped after a reply read as several kinds keeps only the reading in that district', async () => {
  const first = await tapped({ question: `${WARD_QUESTION} Tân Hưng`, wardReply: 'Tân Hưng' })
  assert.equal(first.kind, 'ask-district')
  const r = await tapped({ question: `${WARD_QUESTION} Tân Hưng Huyện Bàu Bàng`, wardReply: 'Tân Hưng' })
  assert.deepEqual(r.ward, { code: '25813', name: 'Phường Bến Cát' })
  assert.equal(r.model, null)
})

test('a numbered reply is found apart from the number of the district tapped after it', async () => {
  for (const [reply, district, code] of [['1', 'Quận 10', '27190'], ['5', 'Quận 5', '27316']]) {
    const r = await tapped({ question: `${WARD_QUESTION} ${reply} ${district}`, wardReply: reply })
    assert.deepEqual(r.ward?.code, code, `${reply} ${district}`)
  }
})

test('a reply whose name only looks like a kind word without diacritics ("Xà Bang") is still read as a name', async () => {
  const r = await tapped({ question: `${WARD_QUESTION} Xà Bang`, wardReply: 'Xà Bang' })
  assert.deepEqual(r.ward, { code: '26596', name: 'Xã Châu Đức' })
  assert.equal(r.model, null)
})

test('a general note that gives hours written with h is dropped, while words with an h are kept', () => {
  for (const text of ['Thường có kết quả trong 24h.', 'Nộp trước 17h để nhận trong ngày.', 'Chờ khoảng 48 h.']) assert.equal(checkNote(text), null, text)
  for (const text of ['Hỏi cán bộ phường để được hướng dẫn.', 'Mang theo CCCD và hộ khẩu.']) assert.equal(checkNote(text), text, text)
})

const servicesLd = ['1.000894', '1.001193', '1.004873', '2.000815'].map((code) => JSON.parse(readFileSync(new URL(`../data/services/${code}.jsonld`, import.meta.url), 'utf8')))
const NOW = new Date('2026-11-16T03:00:00Z')
const DIPLOMA = { name: 'Bằng tốt nghiệp/Văn bằng', docType: 'van-bang', fields: [{ id: 'holderName', label: 'Họ và tên', value: 'PHAN GIA BẢO' }] }
const CARD = { name: 'Căn cước/Căn cước công dân', docType: 'can-cuoc', fields: [{ id: 'id_number', label: 'Số định danh', value: '099900123456' }, { id: 'expiresAt', label: 'Có giá trị đến', value: '14/03/2030' }] }
const paperDeps = () => ({ ...deps(), now: () => NOW, paperServices: async () => servicesLd, serviceFor: async (code) => servicesLd.find((s) => s.identifier === code) ?? null })

test('whether the papers still hold is answered by the server from the printed date, with no model and no retrieval', async () => {
  const d = paperDeps()
  const r = await ask({ question: 'giấy tờ của tôi còn hiệu lực không', papers: [DIPLOMA, CARD] }, d)
  assert.equal(r.kind, 'answer')
  assert.equal(r.model, null)
  assert.deepEqual(r.citations, [])
  assert.match(r.text, /^Bằng tốt nghiệp\/Văn bằng: trên giấy không ghi thời hạn sử dụng\. Căn cước\/Căn cước công dân: trên giấy ghi Có giá trị đến 14\/03\/2030, hôm nay 16\/11\/2026 vẫn còn hạn\./)
  assert.doesNotMatch(r.text, /099900123456|PHAN GIA BẢO/)
  assert.ok(r.blocks.some((b) => b.type === 'actions'))
  assert.equal(d.calls.chat.length + d.calls.retrieve.length, 0)
})

test('what a paper is for is answered from the procedures that ask for it; one such procedure becomes the answer\'s', async () => {
  const d = paperDeps()
  const none = await ask({ question: 'giấy này để làm gì', papers: [DIPLOMA] }, d)
  assert.equal(none.text, 'Chưa thủ tục nào đang có trên hệ thống yêu cầu Bằng tốt nghiệp/Văn bằng. Bạn cho biết nơi đang yêu cầu giấy này để tôi tìm thủ tục phù hợp.')
  assert.equal(none.serviceCode, undefined)
  const old = { name: 'Giấy xác nhận tình trạng hôn nhân đã cấp', docType: 'xac-nhan-hon-nhan-cu', fields: [] }
  const one = await ask({ question: 'Giấy này dùng làm được thủ tục gì?', papers: [old] }, d)
  assert.equal(one.serviceCode, '1.004873')
  assert.ok(one.blocks.find((b) => b.type === 'actions').items.some((a) => a.kind === 'checklist'))
  assert.equal(one.model, null)
  assert.equal(d.calls.chat.length + d.calls.retrieve.length, 0)
})

test('a question about another paper is still retrieved and answered, even with papers riding along', async () => {
  const d = paperDeps()
  const r = await ask({ question: 'Giấy xác nhận tình trạng hôn nhân có hiệu lực bao lâu?', papers: [CARD] }, d)
  assert.equal(d.calls.retrieve.length, 1)
  assert.equal(d.calls.chat.length, 1)
  assert.equal(r.kind, 'answer')
  assert.doesNotMatch(r.text, /Căn cước/)
})

test('a question that points at the papers is searched with their type names, never their values or a printed title', async () => {
  const d = paperDeps()
  const generic = { name: 'Biên lai thu tiền', docType: 'giay-to-khac', fields: [{ id: 'f1', label: 'Số', value: '12' }] }
  await ask({ question: 'giấy này nộp ở đâu', papers: [CARD, generic] }, d)
  assert.equal(d.calls.retrieve[0], 'giấy này nộp ở đâu Căn cước/Căn cước công dân')
  const plain = paperDeps()
  await ask({ question: 'Đăng ký khai sinh cho con cần những giấy tờ gì vậy?', papers: [CARD] }, plain)
  assert.equal(plain.calls.retrieve[0], 'Đăng ký khai sinh cho con cần những giấy tờ gì vậy?')
  const short = paperDeps()
  await ask({ question: 'Lệ phí đăng ký kết hôn bao nhiêu?', papers: [CARD] }, short)
  assert.equal(short.calls.retrieve[0], 'Lệ phí đăng ký kết hôn bao nhiêu?', 'a short question about something else is searched as asked')
})

test('with a paper riding along, questions about other subjects, other papers or how to renew still get the grounded answer', async () => {
  for (const question of ['Luật này có hiệu lực từ khi nào?', 'Nghị định 123 còn hiệu lực không?', 'Hết hạn nộp hồ sơ là khi nào?', 'Mã định danh dùng để làm gì?',
    'Tôi cần đến phường để làm gì?', 'Thẻ căn cước hết hạn thì làm lại thế nào?', 'Giấy xác nhận tình trạng hôn nhân của tôi còn hiệu lực không?', 'Tạm trú của tôi còn hạn không?',
    'Văn bản này có hiệu lực từ khi nào?', 'Hồ sơ như thế này còn hạn nộp không?', 'Tôi còn nợ thuế, thủ tục này còn hiệu lực không', 'Bảng này còn hiệu lực không']) {
    const d = paperDeps()
    await ask({ question, papers: [CARD] }, d)
    assert.equal(d.calls.retrieve.length, 1, question)
  }
})

test('a question naming one of the papers is answered for that paper only', async () => {
  const r = await ask({ question: 'Căn cước này còn hạn không?', papers: [DIPLOMA, CARD] }, paperDeps())
  assert.match(r.text, /^Căn cước\/Căn cước công dân: /)
  assert.doesNotMatch(r.text, /Bằng tốt nghiệp/)
})

test('a paper whose term the server cannot read takes the grounded path, searched with its name', async () => {
  const d = paperDeps()
  const status = { name: 'Giấy xác nhận tình trạng hôn nhân đã cấp', docType: 'xac-nhan-hon-nhan-cu', fields: [{ id: 'holderName', label: 'Họ và tên', value: 'A' }] }
  const r = await ask({ question: 'giấy này còn hiệu lực không', papers: [status] }, d)
  assert.equal(d.calls.retrieve[0], 'giấy này còn hiệu lực không Giấy xác nhận tình trạng hôn nhân đã cấp')
  assert.equal(d.calls.chat.length, 1)
  assert.equal(r.kind, 'answer')
})

test('a law question sent with a photo still gets the grounded answer', async () => {
  const d = paperDeps()
  await ask({ question: 'Luật này có hiệu lực từ khi nào?', papers: [CARD], withPhotos: true }, d)
  assert.equal(d.calls.retrieve[0], 'Luật này có hiệu lực từ khi nào?')
})

test('the words sent with photos are about those photos even without "giấy này"', async () => {
  const r = await ask({ question: 'còn hạn không?', papers: [CARD], withPhotos: true }, paperDeps())
  assert.match(r.text, /vẫn còn hạn/)
  const d = paperDeps()
  await ask({ question: 'còn hạn không?', papers: [CARD] }, d)
  assert.equal(d.calls.retrieve[0], 'còn hạn không?', 'typed later, a bare short question is not taken as about the papers, nor searched with their names')
})

test('with the procedure list unreadable, "what is it for" says so rather than that no procedure asks for the paper', async () => {
  const r = await ask({ question: 'giấy này để làm gì', papers: [DIPLOMA] }, { ...paperDeps(), paperServices: async () => null })
  assert.match(r.text, /chưa đọc được danh sách thủ tục/)
})

test('the papers come with a warning not to read the asker\'s situation from them', async () => {
  const d = deps()
  await ask({ question: 'đăng ký khai tử cần giấy gì?', papers: [{ name: 'Bản án/Quyết định ly hôn', fields: [{ label: 'Số', value: '47/2024' }] }] }, d)
  const user = d.calls.chat[0].messages.find((m) => m.role === 'user').content
  assert.match(user, /Không suy ra hoàn cảnh của người hỏi từ các giấy này khi câu hỏi không nói tới giấy\./)
})

const scored = (score) => chunks.map((c) => ({ ...c, score }))
const topicReply = (dung) => ({ tool_calls: [{ function: { name: 'dung_chu_de', arguments: JSON.stringify({ dung }) } }] })

test('strongEnough wants one cited source, not reached by a link, at or above the floor', () => {
  const byId = new Map([['a', { score: 0.62 }], ['b', { score: 0.4 }], ['c', { score: 0.9, linked: true }]])
  assert.equal(strongEnough(['a', 'b'], byId, 0.5), true)
  assert.equal(strongEnough(['b', 'c'], byId, 0.5), false)
  assert.equal(strongEnough(['b'], byId, null), true, 'no floor set: every answer passes')
})

test('an answer whose cited sources all scored under the floor is no basis', async () => {
  const d = { ...deps(), retrieve: async () => scored(0.31), minScore: 0.5 }
  const r = await ask({ question: 'Khai sinh cần gì?' }, d)
  assert.equal(r.kind, 'no-basis')
})

test('an answer citing only articles is checked for its topic', async () => {
  const off = []
  const d = { ...deps(), checkTopic: true, chat: async (messages, tools) => { off.push(tools[0].function.name); return off.length === 1 ? toolCall({ text: 'Cần tờ khai và giấy chứng sinh [1].', citations: ['article:luat-ho-tich-2014/dieu-16'] }) : topicReply(false) } }
  assert.equal((await ask({ question: 'Đăng ký nhận cha cho con thế nào?' }, d)).kind, 'no-basis')
  assert.deepEqual(off, ['answer', 'dung_chu_de'])
  let n = 0
  const yes = { ...deps(), checkTopic: true, chat: async () => (++n === 1 ? toolCall({ text: 'Cần tờ khai và giấy chứng sinh [1].', citations: ['article:luat-ho-tich-2014/dieu-16'] }) : topicReply(true)) }
  assert.equal((await ask({ question: 'Khai sinh cần gì?' }, yes)).kind, 'answer')
})

test('the topic check failing to answer counts as off topic', async () => {
  let n = 0
  const d = { ...deps(), checkTopic: true, chat: async () => { if (++n === 1) return toolCall({ text: 'Cần tờ khai và giấy chứng sinh [1].', citations: ['article:luat-ho-tich-2014/dieu-16'] }); throw new Error('down') } }
  assert.equal((await ask({ question: 'Khai sinh cần gì?' }, d)).kind, 'no-basis')
})

test('an answer that cites a procedure goes without the topic check', async () => {
  const d = deps({ reply: toolCall({ text: 'Lệ phí khai sinh quá hạn là 8.000 đồng [1].', citations: ['service:1.001193'], serviceCode: '1.001193' }) })
  await ask({ question: 'Khai sinh quá hạn lệ phí bao nhiêu?' }, { ...d, checkTopic: true })
  assert.equal(d.calls.chat.length, 1)
})

test('answerGuards reads the floor and the topic check from the environment', () => {
  assert.deepEqual(answerGuards({ ASSIST_MIN_SCORE: '0.5', ASSIST_TOPIC_CHECK: 'false' }), { minScore: 0.5, checkTopic: false })
  assert.equal(answerGuards({}).checkTopic, true)
  assert.equal(answerGuards({ ASSIST_MIN_SCORE: 'abc' }).minScore, answerGuards({}).minScore, 'a bad value falls back to the default')
  assert.equal(answerGuards({ ASSIST_MIN_SCORE: '0' }).minScore, null, '0 turns the floor off')
})

test('the topic check of a follow-up reads the follow-up together with the question before it', async () => {
  const seen = []
  let n = 0
  const d = { ...deps(), checkTopic: true, chat: async (messages, tools) => {
    n += 1
    if (n === 1) return toolCall({ text: 'Cần tờ khai và giấy chứng sinh [1].', citations: ['article:luat-ho-tich-2014/dieu-16'] })
    seen.push(messages.find((m) => m.role === 'user').content)
    return topicReply(true)
  } }
  const r = await ask({ question: 'còn lệ phí?', history: [{ role: 'user', content: 'Làm khai sinh cho con cần gì?' }, { role: 'assistant', content: 'Cần tờ khai.' }] }, d)
  assert.equal(r.kind, 'answer')
  assert.match(seen[0], /Làm khai sinh cho con cần gì\?/, 'the earlier question goes with the follow-up')
  assert.match(seen[0], /còn lệ phí\?/)
})
