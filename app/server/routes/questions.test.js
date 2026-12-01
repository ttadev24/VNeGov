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
import Fastify from 'fastify'
import rateLimit from '@fastify/rate-limit'
import { HttpError } from '../forms.js'
import { createSigner } from '../speechToken.js'
import questionRoutes from './questions.js'

const ROW = { id: 'q-1', code: 'HD-4F9K-2M0A', question: 'Ly hôn ở nước ngoài thì làm gì?', context: {}, status: 'dang-soan',
  due_at: '2026-11-15T02:00:00.000Z', created_at: '2026-11-13T02:00:00.000Z', answered_at: null, draft: null, knowledge_id: null, merged_into: null }

async function build({ rows = [ROW], files = [], messages = [], signer, log = [], env, mailer, chat, bffToken = async () => 't' } = {}) {
  const app = Fastify()
  await app.register(rateLimit, { global: false })
  app.setErrorHandler((err, _req, reply) => reply.code(err.status ?? err.statusCode ?? 500).send({ message: err instanceof HttpError ? err.message : 'loi' }))
  const posts = []
  const gw = async (_t, path, { method = 'GET', body } = {}) => {
    if (method === 'POST') posts.push({ path, body })
    if (path.startsWith('/data/questions?code=eq.')) return rows.filter((r) => r.code === decodeURIComponent(path.split('code=eq.')[1].split('&')[0]))
    if (path.startsWith('/data/checklists?code=eq.')) return files.filter((f) => f.code === decodeURIComponent(path.split('code=eq.')[1].split('&')[0]))
    if (path.startsWith('/data/question_messages?')) return messages
    if (path.startsWith('/data/service_rules?')) return []
    if (path === '/workflow/runtime/process-instances') return { id: 'pi-1' }
    if (path === '/data/questions' && method === 'POST') return [{ id: 'q-9', ...body }]
    return null
  }
  await app.register(questionRoutes, { gw, bffToken, signer, env, ...(mailer ? { mailer } : {}), ...(chat ? { chat } : {}), catalog: { publishedServices: async () => [] } })
  return { app, posts, log }
}

test('code with spaces and lowercase finds the question', async () => {
  const { app } = await build()
  const res = await app.inject({ url: '/public/questions/hd%204f9k%202mOa' })
  assert.equal(res.statusCode, 200)
  assert.equal(res.json().code, 'HD-4F9K-2M0A')
  assert.equal(res.headers['cache-control'], 'no-store')
})

test('unknown code gives 404 message', async () => {
  const { app } = await build()
  for (const code of ['HD-0000-0000', 'nonsense', 'PCB-7K2Q-9M']) {
    const res = await app.inject({ url: `/public/questions/${code}` })
    assert.equal(res.statusCode, 404)
    assert.equal(res.json().message, 'Không tìm thấy câu hỏi với mã này')
  }
})

test('sending a question returns a code and records a gui-can-bo usage event', async () => {
  const { app, posts } = await build()
  const res = await app.inject({ method: 'POST', url: '/public/questions', payload: { question: 'Ly hôn ở nước ngoài thì làm gì?', context: { serviceCode: '1.001' } } })
  assert.equal(res.statusCode, 200)
  assert.match(res.json().code, /^HD-/)
  assert.deepEqual(posts.find((p) => p.path === '/data/usage_events').body, { kind: 'gui-can-bo', service_code: '1.001', ward_code: null })
})

test('a question too short is a 400', async () => {
  const { app } = await build()
  const res = await app.inject({ method: 'POST', url: '/public/questions', payload: { question: 'ab' } })
  assert.equal(res.statusCode, 400)
})

test('sending questions is limited to 5 a minute', async () => {
  const { app } = await build()
  const send = () => app.inject({ method: 'POST', url: '/public/questions', payload: { question: 'Ly hôn ở nước ngoài thì làm gì?' } })
  for (let i = 0; i < 5; i++) assert.equal((await send()).statusCode, 200)
  assert.equal((await send()).statusCode, 429)
})

// The tracking page reads every 5 seconds while open; two tabs or a shared address must stay under the limit.
test('reading a question is limited to 120 a minute', async () => {
  const { app } = await build()
  const read = () => app.inject({ url: '/public/questions/HD-4F9K-2M0A' })
  for (let i = 0; i < 120; i++) assert.equal((await read()).statusCode, 200, `read ${i + 1}`)
  assert.equal((await read()).statusCode, 429)
})

test('reply on a question that no longer takes messages is a 409', async () => {
  const { app } = await build({ rows: [{ ...ROW, status: 'cho-duyet' }] })
  const res = await app.inject({ method: 'POST', url: '/public/questions/HD-4F9K-2M0A/reply', payload: { text: 'Đã ghi chú' } })
  assert.equal(res.statusCode, 409)
})

test('an approved answer carries signed sentences to read aloud', async () => {
  const answered = { ...ROW, status: 'da-tra-loi', answered_at: '2026-11-14T08:40:00.000Z', draft: { text: 'Cần ghi chú ly hôn trước. Sau đó xin xác nhận.' } }
  const { app } = await build({ rows: [answered], signer: createSigner() })
  const res = await app.inject({ url: '/public/questions/HD-4F9K-2M0A' })
  assert.ok(res.json().answer.speech.length >= 1)
  assert.ok(res.json().answer.speech[0].token)
})

// Chữ lớn reads the Sở's question aloud on the holder screen; every route that returns the view signs it, so saving an address does
// not take the reading away.
test('the question the Sở waits on carries signed sentences to read aloud', async () => {
  const waiting = { ...ROW, status: 'cho-dan' }
  const asked = [{ sender: 'so', body: 'Bác đăng ký kết hôn ở đâu? Ở Việt Nam hay ở nước ngoài?', at: '2026-11-14T08:00:00.000Z', options: null }]
  const signer = createSigner()
  const { app } = await build({ rows: [waiting], messages: asked, signer })
  const read = await app.inject({ url: '/public/questions/HD-4F9K-2M0A' })
  assert.equal(read.json().holder, 'cho-ban')
  const [first] = read.json().ask.speech
  // The token says what the server wrote, and what it wrote is the Sở's own message, from its first word.
  const words = signer.verify(first.token)
  assert.ok(words, 'the token verifies with the server key')
  assert.ok(asked[0].body.startsWith(words), words)
  assert.equal(asked[0].body.slice(first.start, first.end).trim(), words)
  const off = await app.inject({ method: 'DELETE', url: '/public/questions/HD-4F9K-2M0A/email' })
  assert.equal(off.statusCode, 200)
  assert.ok(asked[0].body.startsWith(signer.verify(off.json().ask.speech[0].token)))
})

test('the address sent with a question is dropped without SMTP and refused when bad with SMTP', async () => {
  const off = await build({ env: {} })
  assert.equal((await off.app.inject({ method: 'POST', url: '/public/questions', payload: { question: 'Ly hôn ở nước ngoài thì làm gì?', email: 'lan@example.com' } })).statusCode, 200)
  assert.ok(!JSON.stringify(off.posts).includes('lan@example.com'))
  const on = await build({ env: { SMTP_HOST: 'smtp.example.test', MAIL_FROM: 'no-reply@example.test' } })
  const bad = await on.app.inject({ method: 'POST', url: '/public/questions', payload: { question: 'Ly hôn ở nước ngoài thì làm gì?', email: 'a@b' } })
  assert.equal(bad.statusCode, 400)
  assert.equal(bad.json().message, 'Địa chỉ email không hợp lệ.')
  assert.ok(!on.posts.some((p) => p.path === '/data/questions'))
})

const SMTP = { SMTP_HOST: 'smtp.example.test', MAIL_FROM: 'no-reply@example.test' }

// A question with an address sends a mail, so one IP sends at most five such questions an hour (spec 6.6, as for setting the
// address later): the day's mails cannot be spent from one place. The clock moves a minute between sends, past the 5 a minute.
test('questions that give an address are limited to 5 an hour from one IP; questions without one are not counted', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-13T02:00:00Z') })
  const { app, posts } = await build({ env: SMTP, mailer: { send: async () => {} } })
  const send = (email) => app.inject({ method: 'POST', url: '/public/questions', payload: { question: 'Ly hôn ở nước ngoài thì làm gì?', ...(email === undefined ? {} : { email }) } })
  const stored = () => posts.filter((p) => p.path === '/data/questions').length
  for (const email of [undefined, '', '   ', undefined]) assert.equal((await send(email)).statusCode, 200)
  for (let i = 1; i <= 5; i++) {
    t.mock.timers.tick(61_000)
    assert.equal((await send(`lan${i}@example.com`)).statusCode, 200, `question ${i} with an address`)
  }
  t.mock.timers.tick(61_000)
  const before = stored()
  const refused = await send('lan6@example.com')
  assert.equal(refused.statusCode, 429)
  assert.equal(refused.json().message, 'Bạn đã gửi nhiều câu hỏi kèm email, hãy thử lại sau một giờ')
  assert.equal(stored(), before, 'nothing is stored for the refused question')
  assert.equal((await send()).statusCode, 200, 'a question without an address still goes')
  t.mock.timers.tick(3_600_000)
  assert.equal((await send('lan7@example.com')).statusCode, 200, 'an hour later an address is taken again')
})

// A pre-check question mails the address saved with the file, so it counts like a question that gives one; a file without an address does not.
test('pre-check questions of an addressed file share the 5 an hour limit and are refused like a plain one', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-13T02:00:00Z') })
  const { app } = await build({ env: SMTP, mailer: { send: async () => {} }, files: [{ code: 'PCB-7K2Q-9M', service_code: 'S1', notify_email: 'dan@example.test' }, { code: 'PCB-AAAA-BB', service_code: 'S1', notify_email: null }] })
  const ask = (checklist) => app.inject({ method: 'POST', url: '/public/questions', payload: { checklist } })
  for (let i = 1; i <= 5; i++) {
    t.mock.timers.tick(61_000)
    assert.notEqual((await ask('PCB-7K2Q-9M')).statusCode, 429, `question ${i}`)
  }
  t.mock.timers.tick(61_000)
  const refused = await ask('PCB-7K2Q-9M')
  assert.equal(refused.statusCode, 429)
  assert.equal(refused.json().message, 'Bạn đã gửi nhiều câu hỏi kèm email, hãy thử lại sau một giờ')
  assert.ok(!refused.body.includes('example.test'), 'the address stays out of the response')
  assert.notEqual((await ask('PCB-AAAA-BB')).statusCode, 429, 'a file without an address is not counted')
})

test('without SMTP the address of a question is dropped unread and does not count', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-13T02:00:00Z') })
  const { app } = await build({ env: {} })
  for (let i = 1; i <= 6; i++) {
    t.mock.timers.tick(61_000)
    assert.equal((await app.inject({ method: 'POST', url: '/public/questions', payload: { question: 'Ly hôn ở nước ngoài thì làm gì?', email: `lan${i}@example.com` } })).statusCode, 200)
  }
})

test('the draft route answers 200 with the fallback when the model fails', async () => {
  const { app } = await build({ chat: async () => { throw new Error('model down') } })
  const res = await app.inject({ method: 'POST', url: '/public/questions/draft', payload: { question: 'Còn cần giấy gì nữa?', turns: ['Con tôi sinh năm 2025'], papers: ['giay-to-khac'] } })
  assert.equal(res.statusCode, 200)
  assert.deepEqual(res.json(), { question: 'Còn cần giấy gì nữa?', summarized: false, paperNames: ['Giấy tờ khác'] })
})

test('the draft route asks for a token only for a form, and a token failure still gives the fallback', async () => {
  let asked = 0
  const { app } = await build({ chat: async () => { throw new Error('model down') }, bffToken: async () => { asked++; throw new Error('Keycloak down') } })
  const send = (papers) => app.inject({ method: 'POST', url: '/public/questions/draft', payload: { question: 'Còn cần giấy gì nữa?', turns: ['Con tôi sinh năm 2025'], papers } })
  const plain = await send(['giay-to-khac'])
  assert.equal(plain.statusCode, 200)
  assert.equal(asked, 0)
  const form = await send(['to-khai-1.001193'])
  assert.equal(form.statusCode, 200)
  assert.equal(asked, 1)
  assert.deepEqual(form.json(), { question: 'Còn cần giấy gì nữa?', summarized: false, paperNames: [] })
})

test('the draft route refuses a bad body with 400', async () => {
  const { app } = await build({ chat: async () => { throw new Error('never called') } })
  const res = await app.inject({ method: 'POST', url: '/public/questions/draft', payload: { question: '' } })
  assert.equal(res.statusCode, 400)
})

test('the draft route is limited to 10 a minute', async () => {
  const { app } = await build({ chat: async () => { throw new Error('model down') } })
  const send = () => app.inject({ method: 'POST', url: '/public/questions/draft', payload: { question: 'Còn cần giấy gì nữa?' } })
  for (let i = 0; i < 10; i++) assert.equal((await send()).statusCode, 200)
  assert.equal((await send()).statusCode, 429)
})

test('a public question drops a forged pre-check context', async () => {
  const { app, posts } = await build()
  const res = await app.inject({ method: 'POST', url: '/public/questions', payload: { question: 'Ly hôn ở nước ngoài thì làm gì?', context: { serviceCode: '1.001', precheck: { others: { a: 'Nguyễn Văn A 123456789' }, papers: [] } } } })
  assert.equal(res.statusCode, 200)
  assert.ok(!('precheck' in posts.find((p) => p.path === '/data/questions').body.context))
})
