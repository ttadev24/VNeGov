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
import { HttpError } from './forms.js'
import { catalogOf } from './paperCatalog.js'
import { draftBody, draftQuestion } from './officerDraft.js'

const CATALOG = catalogOf([])
const call = (question) => ({ role: 'assistant', content: '', tool_calls: [{ type: 'function', function: { name: 'tom_tat_cau_hoi', arguments: JSON.stringify({ question }) } }] })

// A stand-in for chat() that records what it was given.
function fakeChat(reply, { delay = 0 } = {}) {
  const f = async (messages, tools, options) => {
    f.calls.push({ messages, tools, options })
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay))
    return typeof reply === 'function' ? reply() : reply
  }
  f.calls = []
  return f
}

const base = { question: 'Đăng ký khai sinh cần gì?', turns: [], papers: [], catalog: CATALOG }

test('one question and no paper needs no model', async () => {
  const chat = fakeChat(call('không dùng'))
  assert.deepEqual(await draftQuestion({ ...base, chat }), { question: 'Đăng ký khai sinh cần gì?', summarized: false, paperNames: [] })
  assert.equal(chat.calls.length, 0)
})

test('earlier turns and papers give the model\'s question', async () => {
  const chat = fakeChat(call('Con tôi sinh 2025, cần giấy gì?'))
  const out = await draftQuestion({ ...base, turns: ['Con tôi sinh năm 2025'], papers: ['giay-to-khac', 'khong-co-ma-nay'], chat })
  assert.deepEqual(out, { question: 'Con tôi sinh 2025, cần giấy gì?', summarized: true, paperNames: ['Giấy tờ khác'] })
  assert.equal(chat.calls.length, 1)
  assert.equal(chat.calls[0].tools[0].function.name, 'tom_tat_cau_hoi')
  const user = chat.calls[0].messages.find((m) => m.role === 'user').content
  assert.match(user, /Giấy tờ khác/)
  assert.match(user, /Con tôi sinh năm 2025/)
  assert.match(user, /Đăng ký khai sinh cần gì\?/)
})

test('numbers are hidden on the way in and out', async () => {
  const chat = fakeChat(call('Số 0901234567 của tôi'))
  const out = await draftQuestion({ ...base, turns: ['CCCD 079123456789'], chat })
  assert.ok(!JSON.stringify(chat.calls[0].messages).includes('079123456789'))
  assert.ok(!out.question.includes('0901234567'))
  assert.equal(out.summarized, true)
})

test('a model slower than the cap gives the last question, unsummarised', async () => {
  const chat = fakeChat(call('Con tôi sinh 2025, cần giấy gì?'), { delay: 200 })
  const warns = []
  const started = performance.now()
  const out = await draftQuestion({ ...base, turns: ['Con tôi sinh năm 2025'], chat, timeoutMs: 50, log: { warn: (...a) => warns.push(a) } })
  assert.ok(performance.now() - started < 150)
  assert.deepEqual(out, { question: base.question, summarized: false, paperNames: [] })
  assert.equal(chat.calls[0].options.signal.aborted, true)
  assert.deepEqual(warns, [[{ errName: 'TimeoutError' }, 'officer draft not summarised']])
})

test('a wrong tool call or a too-short output falls back', async () => {
  for (const reply of [{ role: 'assistant', content: 'Xin chào' }, call('abc')]) {
    const out = await draftQuestion({ ...base, turns: ['Con tôi sinh năm 2025'], papers: ['giay-to-khac'], chat: fakeChat(reply) })
    assert.deepEqual(out, { question: base.question, summarized: false, paperNames: ['Giấy tờ khác'] })
  }
})

test('a question that is not text falls back', async () => {
  for (const question of [123456789, ['Con tôi sinh 2025, cần giấy gì?'], { text: 'Con tôi sinh 2025' }, null]) {
    const out = await draftQuestion({ ...base, turns: ['Con tôi sinh năm 2025'], chat: fakeChat(call(question)) })
    assert.deepEqual(out, { question: base.question, summarized: false, paperNames: [] }, JSON.stringify(question))
  }
})

test('a model that throws falls back and logs only the error class', async () => {
  const warns = []
  const chat = async () => { throw Object.assign(new TypeError('secret 079123456789'), { detail: 'x' }) }
  const out = await draftQuestion({ ...base, turns: ['a b c'], chat, log: { warn: (...a) => warns.push(a) } })
  assert.equal(out.summarized, false)
  assert.deepEqual(warns, [[{ errName: 'TypeError' }, 'officer draft not summarised']])
})

test('draftBody refuses a bad body', () => {
  for (const body of [undefined, {}, { question: '' }, { question: '   ' }, { question: 7 }, { question: 'x'.repeat(501) },
    { question: 'x', turns: Array(7).fill('a') }, { question: 'x', turns: ['a'.repeat(501)] }, { question: 'x', turns: 'a' }, { question: 'x', turns: [1] },
    { question: 'x', papers: ['../x'] }, { question: 'x', papers: Array(11).fill('cccd') }, { question: 'x', papers: 'cccd' }]) {
    assert.throws(() => draftBody(body), (err) => err instanceof HttpError && err.status === 400 && err.message === 'Câu hỏi chưa đúng dạng', JSON.stringify(body))
  }
})

test('draftBody keeps a good body and fills the missing lists', () => {
  assert.deepEqual(draftBody({ question: '  Hỏi gì đó  ' }), { question: 'Hỏi gì đó', turns: [], papers: [] })
  assert.deepEqual(draftBody({ question: 'x', turns: ['a'], papers: ['cccd', 'to-khai-1.001193'] }), { question: 'x', turns: ['a'], papers: ['cccd', 'to-khai-1.001193'] })
})

test('draftBody names each paper once', () => {
  assert.deepEqual(draftBody({ question: 'x', papers: ['cccd', 'giay-to-khac', 'cccd'] }).papers, ['cccd', 'giay-to-khac'])
})
