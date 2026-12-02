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
import { FILL_TOOL, GUESS_TOOL, NAME_TOOL, fillForm, guessFacts, maskNames, officePreview, plausibleName, saidVerbatim } from './precheckAi.js'

const SAID = ['tôi ly hôn ở Hàn Quốc năm 2019', 'tôi sinh ngày 5/3/1985, xin giấy để đăng ký kết hôn']
const QUOTE = SAID[0]
const QUESTIONS = [
  { id: 'tinh-trang-truoc', question: 'Trước đây bạn đã từng kết hôn chưa?', options: [{ value: 'chua', label: 'Chưa từng' }, { value: 'ly-hon', label: 'Đã ly hôn' }] },
  { id: 'cap-lai', question: 'Bạn xin cấp lại giấy đã được cấp trước đó?', options: [{ value: 'khong', label: 'Không' }, { value: 'co', label: 'Có' }] },
]
const FIELDS = [
  { id: 'holderName', label: 'Họ, chữ đệm và tên', type: 'text', required: true },
  { id: 'holderBirthDate', label: 'Ngày, tháng, năm sinh', type: 'date', required: true },
  { id: 'purpose', label: 'Mục đích sử dụng', type: 'choice', required: true, options: ['Đăng ký kết hôn', 'Mục đích khác'] },
]

const tool = (name, args) => ({ tool_calls: [{ function: { name, arguments: args } }] })

function model(message) {
  const calls = []
  const chat = async (messages, tools, options) => {
    calls.push({ messages, tools, options })
    if (message instanceof Error) throw message
    return message
  }
  return { chat, calls }
}
const guess = (guesses, said = SAID) => guessFacts({ chat: model(tool('doan_hoan_canh', { guesses })).chat, questions: QUESTIONS, said })
const fill = (values, said = SAID) => fillForm({ chat: model(tool('dien_to_khai', { values })).chat, fields: FIELDS, said })

test('a quote matches across Unicode forms and extra spaces', () => {
  assert.equal(saidVerbatim(QUOTE.normalize('NFD'), SAID), true)
  assert.equal(saidVerbatim(QUOTE, [QUOTE.normalize('NFD')]), true)
  assert.equal(saidVerbatim('  ly   hôn ở\nHàn Quốc ', SAID), true)
})

test('a quote that changes case, joins two sentences or is too short does not match', () => {
  assert.equal(saidVerbatim('Tôi ly hôn', SAID), false)
  assert.equal(saidVerbatim('năm 2019 tôi sinh ngày', SAID), false)
  assert.equal(saidVerbatim('tôi', SAID), false)
  assert.equal(saidVerbatim('tôi'.normalize('NFD'), SAID), false)
  assert.equal(saidVerbatim(undefined, SAID), false)
})

test("a guess with the citizen's own words is kept", async () => {
  const kept = { fact: 'tinh-trang-truoc', value: 'ly-hon', quote: QUOTE }
  assert.deepEqual(await guess([{ ...kept, other: 'thừa', extra: 'thừa' }]), { guesses: [kept], down: false })
})

test('a value outside the options, an unknown question and words the citizen did not say are dropped', async () => {
  const res = await guess([
    { fact: 'tinh-trang-truoc', value: 'doc-than', quote: QUOTE },
    { fact: 'constructor', value: 'khac', other: 'x', quote: QUOTE },
    { fact: 'cap-lai', value: 'co', quote: 'tôi xin cấp lại' },
    null,
    'cap-lai',
  ])
  assert.deepEqual(res, { guesses: [], down: false })
})

test('"khac" without its sentence is dropped, with it is kept and cut to 200', async () => {
  for (const other of [undefined, '   ', 7]) {
    assert.deepEqual((await guess([{ fact: 'tinh-trang-truoc', value: 'khac', other, quote: QUOTE }])).guesses, [], String(other))
  }
  const res = await guess([{ fact: 'tinh-trang-truoc', value: 'khac', other: `  ${'a'.repeat(250)}`, quote: QUOTE }])
  assert.deepEqual(res.guesses, [{ fact: 'tinh-trang-truoc', value: 'khac', other: 'a'.repeat(200), quote: QUOTE }])
})

test('the first guess of a question wins', async () => {
  const res = await guess([
    { fact: 'tinh-trang-truoc', value: 'doc-than', quote: QUOTE },
    { fact: 'tinh-trang-truoc', value: 'ly-hon', quote: QUOTE },
    { fact: 'tinh-trang-truoc', value: 'chua', quote: QUOTE },
  ])
  assert.deepEqual(res.guesses.map((g) => g.value), ['ly-hon'])
})

test('a guess that carries a hidden part is dropped', async () => {
  const said = ['tôi ly hôn, tên trong giấy là [đã ẩn]']
  const res = await guess([
    { fact: 'tinh-trang-truoc', value: 'ly-hon', quote: said[0] },
    { fact: 'cap-lai', value: 'khac', other: `Số giấy ${'[đã ẩn]'.normalize('NFD')}`, quote: 'tôi ly hôn' },
    { fact: 'cap-lai', value: 'khac', other: `${'a'.repeat(198)} [đã ẩn]`, quote: 'tôi ly hôn' },
  ], said)
  assert.deepEqual(res.guesses, [])
})

test('a model that fails or answers without the tool gives no guess and says it is down', async () => {
  const answers = [
    new Error('LLM HTTP 500'),
    new HttpError(503, 'Hệ thống đang bận'),
    { content: 'không biết' },
    tool('dien_to_khai', { guesses: [] }),
    tool('doan_hoan_canh', '{"guesses": ['),
    tool('doan_hoan_canh', { guesses: 'ly-hon' }),
  ]
  for (const answer of answers) {
    const res = await guessFacts({ chat: model(answer).chat, questions: QUESTIONS, said: SAID })
    assert.deepEqual(res, { guesses: [], down: true }, JSON.stringify(answer))
    assert.deepEqual(await fillForm({ chat: model(answer).chat, fields: FIELDS, said: SAID }), { values: [], down: true }, JSON.stringify(answer))
  }
})

test('a failed call is logged by its kind and status, never by its message', async () => {
  const warned = []
  const log = { warn: (...args) => warned.push(args) }
  for (const answer of [new HttpError(503, `bận: ${QUOTE}`), tool('doan_hoan_canh', `{"guesses": "${QUOTE}`), tool('doan_hoan_canh', { guesses: QUOTE })]) {
    await guessFacts({ chat: model(answer).chat, questions: QUESTIONS, said: SAID, log })
  }
  await fillForm({ chat: model(new Error(QUOTE)).chat, fields: FIELDS, said: SAID, log })
  assert.deepEqual(warned.map(([{ tool: name, error }]) => [name, error]), [
    ['doan_hoan_canh', 'HttpError 503'],
    ['doan_hoan_canh', 'SyntaxError'],
    ['doan_hoan_canh', 'no list'],
    ['dien_to_khai', 'Error'],
  ])
  assert.ok(!JSON.stringify(warned).includes('ly hôn'))
})

test('nothing said asks no model', async () => {
  const { chat, calls } = model(new Error('must not be called'))
  for (const said of [[], ['', '   ']]) {
    assert.deepEqual(await guessFacts({ chat, questions: QUESTIONS, said }), { guesses: [], down: false })
    assert.deepEqual(await fillForm({ chat, fields: FIELDS, said }), { values: [], down: false })
  }
  assert.equal(calls.length, 0)
})

test('the model is told the questions, their values and what was said', async () => {
  const { chat, calls } = model(tool('doan_hoan_canh', { guesses: [] }))
  await guessFacts({ chat, questions: QUESTIONS, said: SAID })
  const [{ messages, tools, options }] = calls
  assert.deepEqual(tools, [GUESS_TOOL])
  assert.deepEqual(options, { maxTokens: 1024 })
  assert.deepEqual(messages.map((m) => m.role), ['system', 'user'])
  for (const part of ['tinh-trang-truoc', QUESTIONS[0].question, 'ly-hon', 'Đã ly hôn', ...SAID]) assert.ok(messages[1].content.includes(part), part)
  // Only user content is redacted on its way to a model outside this machine.
  for (const sentence of SAID) assert.ok(!messages[0].content.includes(sentence))
})

test('the model is told the cells, their types, their options and what was said', async () => {
  const { chat, calls } = model(tool('dien_to_khai', { values: [] }))
  await fillForm({ chat, fields: FIELDS, said: SAID })
  const [{ messages, tools, options }] = calls
  assert.deepEqual(tools, [FILL_TOOL])
  assert.deepEqual(options, { maxTokens: 1024 })
  assert.deepEqual(messages.map((m) => m.role), ['system', 'user'])
  for (const part of ['holderBirthDate', 'Ngày, tháng, năm sinh', 'date', 'Mục đích khác', ...SAID]) assert.ok(messages[1].content.includes(part), part)
  for (const sentence of SAID) assert.ok(!messages[0].content.includes(sentence))
})

test('fillForm keeps a date in dd/mm/yyyy and drops what is not a date', async () => {
  const quote = 'sinh ngày 5/3/1985'
  assert.deepEqual(await fill([{ field: 'holderBirthDate', value: '5-3-1985', quote, extra: 'thừa' }]), { values: [{ field: 'holderBirthDate', value: '05/03/1985', quote }], down: false })
  for (const value of ['1985', '31/02/1985', '', 19850305]) {
    assert.deepEqual((await fill([{ field: 'holderBirthDate', value, quote }])).values, [], String(value))
  }
})

test('a choice must be one of the options', async () => {
  const quote = 'xin giấy để đăng ký kết hôn'
  assert.deepEqual((await fill([{ field: 'purpose', value: 'Đi du lịch', quote }])).values, [])
  const res = await fill([{ field: 'purpose', value: 'Đăng ký kết hôn', quote }, { field: 'purpose', value: 'Mục đích khác', quote }])
  assert.deepEqual(res.values, [{ field: 'purpose', value: 'Đăng ký kết hôn', quote }])
})

test('a text cell is kept only when its words are inside its own quote, case, spacing and Unicode form aside', async () => {
  const said = ['tên tôi là  nguyễn văn an, số định danh tôi quên', 'tôi quê ở Huế']
  const quote = 'tên tôi là nguyễn văn an'
  const kept = await fill([{ field: 'holderName', value: 'Nguyễn   Văn An'.normalize('NFD'), quote: quote.normalize('NFD') }], said)
  assert.deepEqual(kept.values, [{ field: 'holderName', value: 'Nguyễn Văn An', quote }])
  for (const value of ['Nguyễn Văn Bình', '001085012345', 'Huế']) {
    assert.deepEqual((await fill([{ field: 'holderName', value, quote }], said)).values, [], value)
  }
})

test('a date or a choice need not be written in its quote', async () => {
  const quote = 'tôi sinh ngày 5/3/1985'
  const res = await fill([{ field: 'holderBirthDate', value: '05/03/1985', quote }, { field: 'purpose', value: 'Mục đích khác', quote }])
  assert.deepEqual(res.values.map((v) => v.value), ['05/03/1985', 'Mục đích khác'])
})

test('a quote the citizen did not say drops the value', async () => {
  const res = await fill([
    { field: 'holderName', value: 'Nguyễn Văn An', quote: 'tôi tên là Nguyễn Văn An' },
    { field: 'holderName', value: 'Nguyễn Văn An' },
  ])
  assert.deepEqual(res, { values: [], down: false })
})

test('an unknown cell, a long text and anything hidden are dropped', async () => {
  const long = 'a'.repeat(201)
  const said = ['tên tôi là An, số định danh [đã ẩn]', long]
  const res = await fill([
    { field: 'constructor', value: 'An', quote: 'tên tôi là An' },
    { field: 'holderName', value: long, quote: long },
    { field: 'holderName', value: '[đã ẩn]', quote: 'tên tôi là An' },
    { field: 'holderName', value: 'An', quote: said[0] },
    null,
  ], said)
  assert.deepEqual(res.values, [])
})

const TEXT = 'Tôi và chồng cũ Park Min Ho ly hôn, Park Min Ho ở Seoul'
const mask = (names, text = TEXT) => maskNames({ chat: model(tool('che_ten_nguoi', { names })).chat, text })

test('the name tool has the contract the prompt names', () => {
  assert.equal(NAME_TOOL.function.name, 'che_ten_nguoi')
  assert.deepEqual(NAME_TOOL.function.parameters.required, ['names'])
})

test('every occurrence of a name is hidden and the spans say where', async () => {
  const res = await mask(['Park Min Ho'])
  assert.equal(res.text, 'Tôi và chồng cũ [đã ẩn] ly hôn, [đã ẩn] ở Seoul')
  assert.equal(res.down, false)
  assert.equal(res.spans.length, 2)
  assert.deepEqual(res.spans.map(({ start, length }) => TEXT.slice(start, start + length)), ['Park Min Ho', 'Park Min Ho'])
})

test('a name that is not in the text, or is too short or too long, is ignored', async () => {
  const res = await mask(['Kim Soo', 'A', 'x'.repeat(61), 7, null, ''])
  assert.deepEqual(res, { text: TEXT, spans: [], down: false })
})

test('the longer of two overlapping names is hidden first', async () => {
  const res = await mask(['Min', 'Park Min Ho'])
  assert.equal(res.text, 'Tôi và chồng cũ [đã ẩn] ly hôn, [đã ẩn] ở Seoul')
  assert.equal(res.spans.length, 2)
})

test('a part already hidden is left alone', async () => {
  const res = await mask(['ẩn', 'đã', 'Lan'], 'Lan gửi [đã ẩn] cho Lan')
  assert.equal(res.text, '[đã ẩn] gửi [đã ẩn] cho [đã ẩn]')
  assert.equal(res.spans.length, 2)
})

test('a reply with no tool call means no names to hide', async () => {
  const res = await maskNames({ chat: model({ content: 'Không có tên người.' }).chat, text: 'Tôi ly hôn, CCCD 079123456789' })
  assert.deepEqual(res, { text: 'Tôi ly hôn, CCCD [đã ẩn]', spans: [], down: false })
})

test('a model that fails leaves the text and says it is down', async () => {
  for (const chat of [model(new Error('LLM HTTP 500')).chat, model(tool('dien_to_khai', { names: [] })).chat, model(tool('che_ten_nguoi', { names: 'Park' })).chat]) {
    assert.deepEqual(await maskNames({ chat, text: TEXT }), { text: TEXT, spans: [], down: true })
  }
})

test('numbers and addresses are hidden before the model sees the text', async () => {
  const m = model(tool('che_ten_nguoi', { names: [] }))
  const res = await maskNames({ chat: m.chat, text: 'Lan, CCCD 079123456789, thư lan@example.com' })
  assert.ok(m.calls.every((c) => c.messages.every((x) => !x.content.includes('079123456789') && !x.content.includes('lan@example.com'))))
  assert.equal(res.text, 'Lan, CCCD [đã ẩn], thư [đã ẩn]')
})

test('spans point into the original text even when a number comes before the name', async () => {
  const text = 'CCCD 079123456789 của Park Min Ho'
  const res = await mask(['Park Min Ho'], text)
  assert.equal(res.text, 'CCCD [đã ẩn] của [đã ẩn]')
  assert.deepEqual(res.spans.map(({ start, length }) => text.slice(start, start + length)), ['Park Min Ho'])
})

test('a name is hidden only where it stands alone', async () => {
  const text = 'Anh An đi làm, An về'
  const res = await mask(['An'], text)
  assert.equal(res.text, 'Anh [đã ẩn] đi làm, [đã ẩn] về')
  assert.deepEqual(res.spans.map(({ start }) => start), [4, 15])
})

test('an empty text asks no model', async () => {
  const chat = async () => { throw new Error('must not be called') }
  assert.deepEqual(await maskNames({ chat, text: '  ' }), { text: '  ', spans: [], down: false })
})

const RULES = { facts: QUESTIONS, rules: [{ when: { all: [{ fact: 'tinh-trang-truoc' }, { fact: 'cap-lai' }] } }] }

test('the preview words the answers as the rules do and hides what the citizen typed', async () => {
  const m = model(tool('che_ten_nguoi', { names: ['Park Min Ho'] }))
  const res = await officePreview({
    chat: m.chat,
    ruleSet: RULES,
    facts: { 'tinh-trang-truoc': 'ly-hon' },
    others: { 'cap-lai': 'Cấp lại sau khi Park Min Ho mất' },
    unknownPapers: [{ source: 'anh-1', name: 'Giấy của Park Min Ho' }],
  })
  assert.deepEqual(res, {
    lines: [
      { kind: 'fact', id: 'tinh-trang-truoc', label: 'Trước đây bạn đã từng kết hôn chưa?', text: 'Đã ly hôn' },
      { kind: 'other', id: 'cap-lai', label: 'Bạn xin cấp lại giấy đã được cấp trước đó?', text: 'Cấp lại sau khi [đã ẩn] mất' },
      { kind: 'paper', id: 'anh-1', label: 'Giấy chưa biết loại', text: 'Giấy của [đã ẩn]' },
    ],
    named: true,
  })
  assert.equal(m.calls.length, 2, 'the answers are not sent to the model')
})

test('named is false when the model is down, and the text still has no number', async () => {
  const res = await officePreview({ chat: model(new Error('LLM HTTP 500')).chat, ruleSet: RULES, others: { 'cap-lai': 'Số 079123456789 của Lan' } })
  assert.equal(res.named, false)
  assert.equal(res.lines[0].text, 'Số [đã ẩn] của Lan')
})

test('a pronoun or a one-word value is not a name', () => {
  assert.equal(plausibleName('Tôi'), false)
  assert.equal(plausibleName('chị'), false)
  assert.equal(plausibleName('Phượng'), false)
  assert.equal(plausibleName('nguyễn văn an'), true)
  assert.equal(plausibleName('TRẦN THỊ BÍCH PHƯỢNG'), true)
})

test('fillForm drops a name the citizen never gave', async () => {
  const said = ['Tôi ở phường Bến Nghé cũ, xin giấy xác nhận tình trạng hôn nhân để kết hôn']
  const r = await fill([{ field: 'holderName', value: 'Tôi', quote: said[0] }], said)
  assert.deepEqual(r.values.filter((v) => v.field === 'holderName'), [])
})

test('fillForm keeps a full name the citizen said', async () => {
  const said = ['tôi tên là nguyễn văn an, sinh năm 1985']
  const r = await fill([{ field: 'holderName', value: 'nguyễn văn an', quote: said[0] }], said)
  assert.deepEqual(r.values.map((v) => v.field), ['holderName'])
})
