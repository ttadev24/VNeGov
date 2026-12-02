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
import { readFileSync } from 'node:fs'
import { buildApp } from '../index.js'
import { createSigner } from '../speechToken.js'

const rules = JSON.parse(readFileSync(new URL('../../data/rules/1.004873.json', import.meta.url), 'utf8'))
const CHUNK = { source_kind: 'service', source_id: '1.004873', text: 'Thủ tục: Cấp Giấy xác nhận tình trạng hôn nhân (mã 1.004873).\nThời hạn giải quyết: 03 ngày làm việc.' }
const answerCall = { tool_calls: [{ function: { name: 'answer', arguments: JSON.stringify({ text: 'Cần tờ khai.', citations: ['service:1.004873'] }) } }] }

// A fake platform: the lists the answerer loads, the rules of one procedure, and a usage_events table that can be made to fail.
async function start(t, { usageFails = false, ruleBody = rules, chat = async () => answerCall, catalogFails = false, form = null, laws = [{ slug: 'x', number: '1/2000/QH10', title: 'Luật' }], turnSigner, services = [], chunks = [CHUNK], entries = [], entriesDown = false, linked = [], linkedDown = false, now, signer, env } = {}) {
  const usage = []
  const entryReads = []
  const app = await buildApp({
    logger: false,
    bffToken: async () => 'service',
    gw: async (_token, path, opts = {}) => {
      if (path.startsWith('/data/usage_events')) {
        usage.push(opts.body)
        if (usageFails) throw new Error('write refused')
        return null
      }
      if (path.startsWith('/data/questions?knowledge_id=in.')) {
        if (linkedDown) throw new Error('read refused')
        return linked
      }
      if (path.startsWith('/data/knowledge_items?id=in.')) {
        entryReads.push(decodeURIComponent(path))
        if (entriesDown) throw new Error('read refused')
        return entries
      }
      if (path.startsWith('/data/areas')) return [{ code: '26740', name: 'Phường Sài Gòn' }]
      if (path.startsWith('/data/legacy_areas')) return []
      if (path.startsWith('/data/laws')) return laws
      if (path.startsWith('/data/service_rules')) return ruleBody ? [{ body: ruleBody }] : []
      if (path.startsWith('/data/services?code=eq.')) return form ? [{ jsonld: form }] : []
      if (path.startsWith('/data/services?select=jsonld&') && catalogFails) throw new Error('read refused')
      if (path.startsWith('/data/services?select=jsonld&')) return services.map((jsonld) => ({ jsonld }))
      if (path.startsWith('/data/services?select=code,name&') && catalogFails) throw new Error('read refused')
      if (path.startsWith('/data/services?select=code,name&')) return [{ code: '1.004873', name: 'Cấp Giấy xác nhận tình trạng hôn nhân' }, { code: '1.001193', name: 'Đăng ký khai sinh' }, { code: '1.000894', name: 'Đăng ký kết hôn' }]
      return []
    },
    retrieve: async () => chunks,
    chat,
    ...(now && { now }),
    ...(turnSigner && { turnSigner }),
    ...(signer && { signer }),
    ...(env && { env }),
  })
  t.after(() => app.close())
  return { app, usage, entryReads, ask: (payload) => app.inject({ method: 'POST', url: '/public/ask', payload }) }
}

test('facts with 11 keys is rejected 400', async (t) => {
  const { ask } = await start(t)
  const facts = Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`f${i}`, 'a']))
  assert.equal((await ask({ question: 'cần gì?', facts })).statusCode, 400)
  assert.equal((await ask({ question: 'cần gì?', facts: { a: 'x'.repeat(61) } })).statusCode, 400)
  assert.equal((await ask({ question: 'cần gì?', serviceCode: 'abc' })).statusCode, 400)
  assert.equal((await ask({ question: 'cần gì?', clarifyRounds: 3 })).statusCode, 400)
})

test('usage event write failure does not fail the answer', async (t) => {
  const { ask, usage } = await start(t, { usageFails: true, ruleBody: null })
  const r = await ask({ question: 'cần gì?' })
  assert.equal(r.statusCode, 200)
  assert.equal(r.json().kind, 'answer')
  assert.ok(Array.isArray(r.json().blocks))
  assert.deepEqual(usage[0].map((row) => row.kind), ['hoi', 'tra-loi-ngay'])
})

test('a rule question is answered as clarify and counted as hoi-lai, without the question text', async (t) => {
  const { ask, usage } = await start(t, { chat: async () => { throw new Error('the LLM must not be called') } })
  const r = await ask({ question: 'cần gì?', serviceCode: '1.004873' })
  assert.equal(r.statusCode, 200)
  assert.equal(r.json().kind, 'clarify')
  assert.deepEqual(usage[0].map((row) => row.kind), ['hoi', 'hoi-lai'])
  assert.ok(!JSON.stringify(usage).includes('cần gì'))
  const again = await ask({ question: 'cần gì?', serviceCode: '1.004873', facts: { 'tinh-trang-truoc': 'chua' }, clarifyRounds: 1 })
  assert.equal(again.json().fact, 'cap-lai')
  assert.deepEqual(usage[1].map((row) => row.kind), ['hoi-lai'])
})

test('a greeting is answered without the model and is not counted as a question', async (t) => {
  const { ask, usage } = await start(t, { chat: async () => { throw new Error('the LLM must not be called') } })
  const r = await ask({ question: 'xin chào' })
  assert.equal(r.statusCode, 200)
  assert.equal(r.json().kind, 'greeting')
  assert.deepEqual(r.json().suggestions.map((s) => s.source).sort(), ['service:1.000894', 'service:1.001193', 'service:1.004873'])
  assert.ok(r.json().speech.length > 0)
  assert.deepEqual(usage, [])
})

test('a greeting still goes out, without samples, when the procedure list cannot be read', async (t) => {
  const { ask } = await start(t, { catalogFails: true })
  const r = await ask({ question: 'xin chào' })
  assert.equal(r.statusCode, 200)
  assert.equal(r.json().kind, 'greeting')
  assert.deepEqual(r.json().suggestions, [])
})

test('replyTo "ward" turns "Không nhớ" into the way out; any other replyTo is ignored, not refused', async (t) => {
  const { ask, usage } = await start(t, { ruleBody: null })
  assert.equal((await ask({ question: 'Không nhớ', replyTo: 'ward' })).json().kind, 'ward-help')
  assert.deepEqual(usage, [], 'the reply to the assistant\'s own ward question is not a question')
  for (const replyTo of ['x', 5, { a: 1 }, null]) {
    const r = await ask({ question: 'Không nhớ', replyTo })
    assert.equal(r.statusCode, 200, JSON.stringify(replyTo))
    assert.notEqual(r.json().kind, 'ward-help', JSON.stringify(replyTo))
  }
})

test('wardReply counts only as a string of at most 100 characters next to replyTo "ward"', async (t) => {
  const { ask } = await start(t, { ruleBody: null })
  const question = 'Phường cũ của tôi nay là phường nào? Sài Gòn'
  const ward = async (body) => (await ask({ question, ...body })).json().ward
  assert.deepEqual(await ward({ replyTo: 'ward', wardReply: '  Sài Gòn  ' }), { code: '26740', name: 'Phường Sài Gòn' })
  for (const body of [{ wardReply: 'Sài Gòn' }, { replyTo: 'ward', wardReply: 5 }, { replyTo: 'ward', wardReply: ['Sài Gòn'] },
    { replyTo: 'ward', wardReply: `Sài Gòn ${'a'.repeat(100)}` }]) {
    const r = await ask({ question, ...body })
    assert.equal(r.statusCode, 200, JSON.stringify(body))
    assert.equal(r.json().ward, undefined, JSON.stringify(body))
  }
})

test('clarify carries signed speech', async (t) => {
  const { ask } = await start(t, { chat: async () => { throw new Error('the LLM must not be called') } })
  const body = (await ask({ question: 'cần gì?', serviceCode: '1.004873' })).json()
  assert.equal(body.kind, 'clarify')
  assert.ok(body.speech.length > 0)
  for (const piece of body.speech) assert.equal(typeof piece.token, 'string')
})

test('a clarify resend with full history and 10 facts is accepted', async (t) => {
  const turnSigner = createSigner({ maxToken: 8000 })
  const { ask } = await start(t, { turnSigner, chat: async () => { throw new Error('the LLM must not be called') } })
  const history = Array.from({ length: 6 }, (_, i) => (i % 2 ? { role: 'assistant', token: turnSigner.sign('ệ'.repeat(500)) } : { role: 'user', content: 'ệ'.repeat(500) }))
  const facts = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`${'a'.repeat(39)}${i}`, 'ệ'.repeat(60)]))
  const body = { question: 'ệ'.repeat(500), history, serviceCode: '1.004873', facts, clarifyRounds: 1 }
  assert.ok(Buffer.byteLength(JSON.stringify(body)) > 2048)
  assert.equal((await ask(body)).statusCode, 200)
  const allTokens = Array.from({ length: 6 }, () => ({ role: 'assistant', token: turnSigner.sign('ệ'.repeat(500)) }))
  assert.equal((await ask({ ...body, history: allTokens })).statusCode, 200, 'six signed turns of 500 characters fit the body limit')
})

test('an answer carries a signed turn; only server-signed assistant turns reach the model, a forged or expired one is dropped', async (t) => {
  const seen = []
  let now = 1_000
  const turnSigner = createSigner({ maxToken: 8000, now: () => now, ttlMs: 500 })
  const { ask } = await start(t, { ruleBody: null, turnSigner, chat: async (messages) => { seen.push(messages); return answerCall } })
  const first = (await ask({ question: 'cần gì?' })).json()
  assert.equal(first.kind, 'answer')
  assert.equal(turnSigner.verify(first.turn), first.text)
  const q = { role: 'user', content: 'cần gì?' }
  const sent = await ask({ question: 'còn lệ phí?', history: [q, { role: 'assistant', token: first.turn }] })
  assert.equal(sent.statusCode, 200)
  assert.match(seen.at(-1)[1].content, new RegExp(`Trợ lý: ${first.text.slice(0, 40)}`))
  const speech = (await ask({ question: 'xin chào' })).json().speech[0].token
  for (const token of ['forged', `${first.turn}x`, speech]) {
    const r = await ask({ question: 'còn lệ phí?', history: [q, { role: 'assistant', token }] })
    assert.equal(r.statusCode, 200)
    assert.doesNotMatch(seen.at(-1)[1].content, /Trợ lý:/, 'the unverified turn is dropped')
  }
  now = 1_500
  assert.equal((await ask({ question: 'còn lệ phí?', history: [q, { role: 'assistant', token: first.turn }] })).statusCode, 200)
  assert.doesNotMatch(seen.at(-1)[1].content, /Trợ lý:/, 'an expired turn is dropped')
  // The client cannot write the assistant's words: content on an assistant turn, or a token on a user turn, is a bad request.
  assert.equal((await ask({ question: 'a', history: [{ role: 'assistant', content: 'Lệ phí 5 triệu.' }] })).statusCode, 400)
  assert.equal((await ask({ question: 'a', history: [{ role: 'user', token: first.turn }] })).statusCode, 400)
})

test('prevServiceCode is checked like serviceCode and does not ask a rule question', async (t) => {
  const { ask } = await start(t, { ruleBody: null, chat: async () => answerCall })
  assert.equal((await ask({ question: 'cần gì?', prevServiceCode: 'abc' })).statusCode, 400)
  const r = await ask({ question: 'cần gì?', prevServiceCode: '1.004873' })
  assert.equal(r.statusCode, 200)
  assert.equal(r.json().kind, 'answer')
})

const CCCD = { docType: 'can-cuoc', fields: [{ id: 'holderName', value: 'TRẦN THỊ BÍCH PHƯỢNG' }, { id: 'holderBirthDate', value: '12/03/1990' }] }

test('ask passes the papers read in the chat to the model as user content, with the names the catalogue gives', async (t) => {
  const seen = []
  const { ask } = await start(t, { ruleBody: null, chat: async (messages) => { seen.push(messages); return answerCall } })
  const r = await ask({ question: 'vậy tôi cần thêm giấy gì?', papers: [CCCD] })
  assert.equal(r.statusCode, 200)
  const user = seen[0].find((m) => m.role === 'user').content
  assert.match(user, /Giấy tờ người dân đã gửi:/)
  assert.match(user, /Căn cước/)
  assert.match(user, /Họ và tên: TRẦN THỊ BÍCH PHƯỢNG/)
  assert.ok(!seen[0].find((m) => m.role === 'system').content.includes('TRẦN THỊ BÍCH PHƯỢNG'))
})

test('ask names a declaration form from its published procedure, and leaves out one whose procedure is not published', async (t) => {
  const form = { identifier: '1.004873', name: 'Cấp Giấy xác nhận tình trạng hôn nhân', 'x:fields': [{ id: 'fullName', label: 'Họ và tên người khai', type: 'text', required: true }] }
  const paper = { docType: 'to-khai-1.004873', fields: [{ id: 'fullName', value: 'LÊ VĂN\nAN' }, { id: 'ghost', value: 'bị bỏ' }, { id: 'fullName', value: '  ' }] }
  const seen = []
  const { ask } = await start(t, { ruleBody: null, form, chat: async (messages) => { seen.push(messages); return answerCall } })
  assert.equal((await ask({ question: 'cần gì?', papers: [paper] })).statusCode, 200)
  const user = seen[0].find((m) => m.role === 'user').content
  assert.match(user, /- Tờ khai cấp Giấy xác nhận tình trạng hôn nhân\n  Họ và tên người khai: LÊ VĂN AN\nKhông suy ra hoàn cảnh của người hỏi từ các giấy này khi câu hỏi không nói tới giấy\.$/)
  assert.ok(!user.includes('bị bỏ'))
  // A form kept in the tab while its procedure was withdrawn: the question is still answered, with the other papers.
  const later = []
  const unpublished = await start(t, { ruleBody: null, chat: async (messages) => { later.push(messages); return answerCall } })
  assert.equal((await unpublished.ask({ question: 'cần gì?', papers: [paper, CCCD] })).statusCode, 200)
  const asked = later[0].find((m) => m.role === 'user').content
  assert.ok(!asked.includes('Tờ khai') && !asked.includes('LÊ VĂN AN'), 'the unpublished form is left out')
  assert.match(asked, /Họ và tên: TRẦN THỊ BÍCH PHƯỢNG/)
})

test('ask names a generic paper by the title and labels the browser kept, as user content only', async (t) => {
  const diploma = { docType: 'giay-to-khac', name: 'Bằng tốt nghiệp\ntrung học phổ thông', fields: [{ id: 'f1', label: 'Họ và  tên', value: 'TRẦN THỊ BÍCH PHƯỢNG' }, { id: 'f2', label: 'Xếp loại', value: '  ' }] }
  const seen = []
  const { ask } = await start(t, { ruleBody: null, chat: async (messages) => { seen.push(messages); return answerCall } })
  assert.equal((await ask({ question: 'bằng này cần kèm giấy gì nữa?', papers: [diploma] })).statusCode, 200)
  const user = seen[0].find((m) => m.role === 'user').content
  assert.match(user, /- Bằng tốt nghiệp trung học phổ thông\n {2}Họ và tên: TRẦN THỊ BÍCH PHƯỢNG\nKhông suy ra hoàn cảnh của người hỏi từ các giấy này khi câu hỏi không nói tới giấy\.$/)
  assert.ok(!user.includes('Xếp loại') && !user.includes('Giấy tờ khác'))
  assert.ok(!seen[0].find((m) => m.role === 'system').content.includes('Bằng tốt nghiệp'))
})

const DIPLOMA = { docType: 'van-bang', fields: [{ id: 'holderName', value: 'PHAN GIA BẢO' }] }
const OLD_STATUS = { docType: 'xac-nhan-hon-nhan-cu', fields: [{ id: 'holderName', value: 'LÊ VĂN AN' }] }
const servicesLd = ['1.000894', '1.004873'].map((code) => JSON.parse(readFileSync(new URL(`../../data/services/${code}.jsonld`, import.meta.url), 'utf8')))

test('ask answers whether the papers still hold by itself, as a signed answer that can come back as history', async (t) => {
  const seen = []
  const turnSigner = createSigner({ maxToken: 8000 })
  const { ask, usage } = await start(t, { ruleBody: null, turnSigner, chat: async (messages) => { seen.push(messages); return answerCall } })
  const r = await ask({ question: 'giấy tờ của tôi còn hiệu lực không', papers: [DIPLOMA] })
  assert.equal(r.statusCode, 200)
  const body = r.json()
  assert.equal(body.kind, 'answer')
  assert.match(body.text, /^Bằng tốt nghiệp\/Văn bằng: trên giấy không ghi thời hạn sử dụng\./)
  assert.doesNotMatch(body.text, /PHAN GIA BẢO/)
  assert.equal(turnSigner.verify(body.turn), body.text)
  assert.equal(seen.length, 0, 'no model call')
  assert.deepEqual(usage[0].map((row) => row.kind), ['hoi', 'tra-loi-ngay'])
})

test('ask takes the words sent with photos as about them only with withPhotos: true', async (t) => {
  const seen = []
  const { ask } = await start(t, { ruleBody: null, chat: async (messages) => { seen.push(messages); return answerCall } })
  const card = { docType: 'can-cuoc', fields: [{ id: 'expiresAt', value: '14/03/2099' }] }
  assert.match((await ask({ question: 'còn hạn không?', papers: [card], withPhotos: true })).json().text, /vẫn còn hạn/)
  assert.equal(seen.length, 0)
  await ask({ question: 'còn hạn không?', papers: [card], withPhotos: 'yes' })
  assert.equal(seen.length, 1, 'any other value is dropped')
})

test('ask answers what a paper is for from the published procedures, and says so when none asks for it', async (t) => {
  const { ask } = await start(t, { ruleBody: null, services: servicesLd })
  const one = (await ask({ question: 'giấy này để làm gì', papers: [OLD_STATUS] })).json()
  assert.match(one.text, /^Trong các thủ tục đang có, Giấy xác nhận tình trạng hôn nhân đã cấp được yêu cầu khi làm: /)
  assert.equal(one.serviceCode, '1.004873')
  const none = (await ask({ question: 'giấy này dùng để làm gì?', papers: [DIPLOMA] })).json()
  assert.match(none.text, /^Chưa thủ tục nào đang có trên hệ thống yêu cầu Bằng tốt nghiệp\/Văn bằng\./)
  const down = await start(t, { ruleBody: null, services: servicesLd, catalogFails: true })
  const unread = await down.ask({ question: 'giấy này để làm gì', papers: [OLD_STATUS] })
  assert.equal(unread.statusCode, 200)
  assert.match(unread.json().text, /chưa đọc được danh sách thủ tục/, 'an outage is not "no procedure asks for it"')
})

test('ask refuses a generic paper without its title or labels, or with them too long', async (t) => {
  const { ask } = await start(t, { ruleBody: null })
  const paper = (over) => ({ docType: 'giay-to-khac', name: 'Biên lai', fields: [{ id: 'f1', label: 'Số', value: '1' }], ...over })
  for (const bad of [paper({ name: undefined }), paper({ name: ' ' }), paper({ name: 'a'.repeat(121) }), paper({ fields: [{ id: 'f1', value: '1' }] }), paper({ fields: [{ id: 'f1', label: 'a'.repeat(81), value: '1' }] }), paper({ fields: [{ id: 'f1', label: 3, value: '1' }] })]) {
    assert.equal((await ask({ question: 'cần gì?', papers: [bad] })).statusCode, 400, JSON.stringify(bad).slice(0, 90))
  }
  assert.equal((await ask({ question: 'cần gì?', papers: [paper()] })).statusCode, 200)
})

test('ask refuses a paper of unknown type', async (t) => {
  const { ask } = await start(t, { ruleBody: null })
  const r = await ask({ question: 'cần gì?', papers: [{ docType: 'khong-co', fields: [] }] })
  assert.equal(r.statusCode, 400)
  assert.match(r.json().message, /Giấy tờ/)
  assert.equal((await ask({ question: 'cần gì?', papers: [{ docType: 'to-khai-9.999999', fields: [] }] })).statusCode, 400, 'a declaration of a procedure with no form')
})

test('ask refuses papers that are malformed or too many', async (t) => {
  const { ask } = await start(t, { ruleBody: null })
  const bad = [
    'x',
    Array.from({ length: 11 }, () => CCCD),
    [{ docType: 'can-cuoc', fields: 'x' }],
    [{ docType: 'can-cuoc', fields: [{ id: 'holderName', value: 'x'.repeat(201) }] }],
    [{ docType: 'can-cuoc', fields: [{ id: 'holderName', value: 5 }] }],
    [{ docType: 'can-cuoc', fields: [{ id: 'bad id!', value: 'x' }] }],
    [{ docType: 'can-cuoc', fields: Array.from({ length: 21 }, () => ({ id: 'holderName', value: 'x' })) }],
    [null],
  ]
  for (const papers of bad) assert.equal((await ask({ question: 'cần gì?', papers })).statusCode, 400, JSON.stringify(papers).slice(0, 60))
  assert.equal((await ask({ question: 'cần gì?', papers: Array.from({ length: 10 }, () => CCCD) })).statusCode, 200)
})

// DESIGN.md section 5, Citation chip: the web names a cited law with the label the assistant gives it.
test('GET /public/laws names every loaded law as a person reads it', async (t) => {
  const laws = [
    { slug: 'luat-ho-tich-2014', number: '60/2014/QH13', title: 'Luật Hộ tịch' },
    { slug: 'nd-123-2015', number: '123/2015/NĐ-CP', title: 'Nghị định quy định chi tiết Luật Hộ tịch' },
  ]
  const { app } = await start(t, { laws })
  const r = await app.inject({ method: 'GET', url: '/public/laws' })
  assert.equal(r.statusCode, 200)
  assert.deepEqual(r.json(), [
    { slug: 'luat-ho-tich-2014', label: 'Luật Hộ tịch 2014' },
    { slug: 'nd-123-2015', label: 'Nghị định 123/2015/NĐ-CP' },
  ])
})

test('GET /public/laws is an empty list when no law is loaded', async (t) => {
  const { app } = await start(t, { laws: [] })
  const r = await app.inject({ method: 'GET', url: '/public/laws' })
  assert.equal(r.statusCode, 200)
  assert.deepEqual(r.json(), [])
})

const ARTICLE_CHUNK = { source_kind: 'article', source_id: 'nd-123-2015/dieu-22', text: 'Điều 22. Hồ sơ gồm tờ khai.' }
const ENTRY_CHUNK = { source_kind: 'hoi-dap', source_id: 'KT-0007', text: 'Ly hôn rồi cần gì? Cần tờ khai.' }
// The row holds more than the read asks for, so a test can see that nothing else is copied.
const ENTRY_ROW = { id: 'KT-0007', title: 'Ly hôn rồi cần gì?', approved_at: '2027-03-01T01:00:00Z', citations: [{ kind: 'law', id: 'nd-123-2015/dieu-22' }], approved_by: 'lanh.dao', drafted_by: 'chuyen.vien', question_id: '3f2c1b8e-0000-4000-8000-000000000001', answer: 'LOI NGUOI KHAC' }
const citing = (...citations) => async () => ({ tool_calls: [{ function: { name: 'answer', arguments: JSON.stringify({ text: 'Cần tờ khai.', citations }) } }] })
const SOURCES = ['service:1.004873', 'article:nd-123-2015/dieu-22']
const taught = (extra = {}) => ({
  ruleBody: null,
  chunks: [CHUNK, ARTICLE_CHUNK, ENTRY_CHUNK],
  chat: citing(...SOURCES, 'hoi-dap:KT-0007'),
  entries: [ENTRY_ROW],
  now: () => new Date('2027-03-01T05:00:00Z'),
  ...extra,
})
const QUESTION = { question: 'Đã ly hôn thì cần giấy gì?' }

test('an answer that cites an approved entry carries its path', async (t) => {
  const { ask, entryReads } = await start(t, taught())
  // The day the person looks at moves the sources, never what "today" means for an approval.
  for (const payload of [QUESTION, { ...QUESTION, asOf: '2027-01-15' }]) {
    const res = await ask(payload)
    assert.equal(res.statusCode, 200)
    const body = res.json()
    assert.equal(body.kind, 'answer')
    assert.deepEqual(body.path.map((s) => s.kind), ['service', 'article', 'knowledge'])
    assert.deepEqual(body.path.at(-1), { kind: 'knowledge', id: 'KT-0007', title: 'Ly hôn rồi cần gì?', approvedOn: '2027-03-01', today: true })
    assert.equal(body.viaOffice, true)
    // A token is random base64, which could spell anything.
    assert.doesNotMatch(JSON.stringify(body, (name, value) => (['token', 'turn'].includes(name) ? undefined : value)), /HD-|PCB-|[0-9a-f]{8}-[0-9a-f]{4}-|lanh\.dao|chuyen\.vien|LOI NGUOI KHAC/)
  }
  assert.equal(entryReads[0], '/data/knowledge_items?id=in.(KT-0007)&replaced_by=is.null&select=id,title,approved_at,citations')
})

test('an answer that carries a path signs the words that read it', async (t) => {
  const signer = createSigner()
  const { ask } = await start(t, taught({ signer }))
  const body = (await ask(QUESTION)).json()
  const said = body.pathSpeech.map((piece) => signer.verify(piece.token))
  assert.ok(said.every((words) => typeof words === 'string'))
  assert.match(said.join(' '), /Thủ tục .*Sở vừa duyệt hôm nay/)
  assert.doesNotMatch(said.join(' '), /HD-|PCB-|[0-9a-f]{8}-[0-9a-f]{4}-|lanh\.dao|chuyen\.vien|LOI NGUOI KHAC/)
  // The pieces of the answer text are apart from those of the path: the page marks the sentence it reads by their places.
  assert.ok(body.speech.every((piece) => piece.end <= body.text.length))
})

test('a path that cannot be made ready for reading leaves the answer whole', async (t) => {
  const real = createSigner()
  const signer = { ...real, sign: (words) => { if (words.startsWith('Thủ tục')) throw new Error('cannot sign'); return real.sign(words) } }
  const { ask } = await start(t, taught({ signer }))
  const res = await ask(QUESTION)
  assert.equal(res.statusCode, 200)
  const body = res.json()
  assert.ok(body.speech.length && body.path.length)
  assert.ok(!('pathSpeech' in body))
})

test('an answer with no entry carries no viaOffice', async (t) => {
  const { ask, entryReads } = await start(t, taught({ chat: citing(...SOURCES) }))
  const body = (await ask(QUESTION)).json()
  assert.deepEqual(body.path.map((s) => s.kind), ['service', 'article'])
  assert.ok(!('viaOffice' in body))
  assert.deepEqual(entryReads, [])
})

test('an unreadable entry leaves the answer without a path', async (t) => {
  const { ask, entryReads } = await start(t, taught({ entriesDown: true }))
  const res = await ask(QUESTION)
  assert.equal(res.statusCode, 200)
  const body = res.json()
  assert.equal(body.kind, 'answer')
  assert.equal(entryReads.length, 1)
  assert.ok(body.text && body.speech.length)
  assert.ok(!('path' in body) && !('viaOffice' in body) && !('pathSpeech' in body))
})

test('a clarify or a no-basis reply has no path', async (t) => {
  for (const [kind, extra] of [['clarify', { ruleBody: rules }], ['no-basis', { chat: citing() }]]) {
    const { ask, entryReads } = await start(t, taught(extra))
    const body = (await ask({ ...QUESTION, serviceCode: '1.004873' })).json()
    assert.equal(body.kind, kind)
    assert.ok(!('path' in body) && !('viaOffice' in body), kind)
    assert.deepEqual(entryReads, [])
  }
})

test('an entry titled in another person\'s words, or that cannot be checked, is cited without its title', async (t) => {
  const asked = { question: 'Cấp Giấy xác nhận: ly hôn rồi cần gì?', context: { precheck: { others: { a: 'ly hôn rồi cần gì?' }, papers: [] } } }
  for (const extra of [{ linked: [asked] }, { linkedDown: true }]) {
    const { ask } = await start(t, taught(extra))
    const res = await ask(QUESTION)
    assert.equal(res.statusCode, 200)
    const body = res.json()
    assert.deepEqual(body.path.at(-1), { kind: 'knowledge', id: 'KT-0007', approvedOn: '2027-03-01', today: true })
    assert.equal(body.viaOffice, true)
    assert.ok(!JSON.stringify(body.path).includes('rồi cần gì'))
  }
})

const ARTICLE = { source_kind: 'article', source_id: 'x/dieu-1', text: '1/2000/QH10 Điều 1. Một việc khác\n1. ...' }
const articleAnswer = { tool_calls: [{ function: { name: 'answer', arguments: JSON.stringify({ text: 'Theo Điều 1 [1].', citations: ['article:x/dieu-1'] }) } }] }
const offTopic = { tool_calls: [{ function: { name: 'dung_chu_de', arguments: JSON.stringify({ dung: false }) } }] }

test('an answer resting on an article about another matter is no basis', async (t) => {
  let n = 0
  const { ask } = await start(t, { chunks: [ARTICLE], chat: async () => (++n === 1 ? articleAnswer : offTopic) })
  const res = await ask({ question: 'Đăng ký nhận cha cho con thế nào?' })
  assert.equal(res.json().kind, 'no-basis')
  assert.equal(n, 2)
})

test('ASSIST_TOPIC_CHECK=false leaves the topic check out', async (t) => {
  let n = 0
  const { ask } = await start(t, { chunks: [ARTICLE], env: { ...process.env, ASSIST_TOPIC_CHECK: 'false' }, chat: async () => (++n === 1 ? articleAnswer : offTopic) })
  const res = await ask({ question: 'Điều 1 nói gì?' })
  assert.equal(res.json().kind, 'answer')
  assert.equal(n, 1)
})
