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
import { createHash } from 'node:crypto'
import { fieldIds, hasExpression } from './readerChecks.js'
import { ReadError } from './readErrors.js'
import { PROMPT_C, PROMPT_P, SCHEMA_C, userC, readDocument } from './docReader.js'

const sha256 = (s) => createHash('sha256').update(s).digest('hex')
const toLines = (...texts) => texts.map((text, i) => ({ n: i + 1, p: 1, text }))

// Mimics readerChat: streams the answer in small chunks through onContent, lets onContent throw through, and
// answers the way readerChat does. An Error in `answers` is thrown instead of answering.
function fakeChat(answers, { chunk = 3, log = [] } = {}) {
  const calls = []
  const chat = async (messages, { schema, signal, onContent }) => {
    const answer = answers[Math.min(calls.length, answers.length - 1)]
    const call = { messages, schema, signal, sent: 0, chunks: 0 }
    calls.push(call)
    if (answer instanceof Error) throw answer
    call.chunks = Math.ceil(answer.length / chunk)
    for (let i = 0; i < answer.length; i += chunk) {
      onContent(answer.slice(i, i + chunk))
      call.sent++
      await new Promise(setImmediate)
    }
    log.push(['end'])
    return { content: answer, model: 'fake-model', seconds: 1.5, promptTokens: 321, evalTokens: 99, doneReason: 'stop' }
  }
  return { chat, calls }
}

function recorder() {
  const log = []
  return {
    log,
    onItem: (item) => log.push(['item', item.key, item]),
    onReset: () => log.push(['reset']),
    items: () => log.filter((e) => e[0] === 'item').map((e) => e[2]),
    last: (key) => log.filter((e) => e[0] === 'item' && e[1] === key).at(-1)[2],
  }
}

const FORM = toLines(
  'Họ, chữ đệm, tên: ......',
  'Ngày, tháng, năm sinh: ......',
  'Giới tính: ☐ Nam ☐ Nữ',
  'Nơi cư trú: ......',
)
const FIELDS = [
  { id: 'ma-cua-mo-hinh', label: 'Họ, chữ đệm, tên', type: 'text', required: true, quote: 'Họ, chữ đệm, tên' },
  { id: 'b2', label: 'Ngày, tháng, năm sinh', type: 'date', required: true, quote: 'Ngày, tháng, năm sinh' },
  { id: 'b3', label: 'Giới tính', type: 'choice', required: false, options: ['Nam', 'Nữ'], quote: 'Giới tính' },
  { id: 'b4', label: 'Nơi cư trú', type: 'text', required: false, quote: 'Nơi cư trú' },
]
const GOOD = JSON.stringify({ fields: FIELDS })
const FIRST = `{"fields":[${JSON.stringify(FIELDS[0])},`

test('the frozen prompt and schema are unchanged', () => {
  assert.equal(sha256(PROMPT_C), '9dc82e6e822925db779fd1020f0584cec9ad4b856947f591863b4bc0699bbe40')
  assert.equal(sha256(JSON.stringify(SCHEMA_C)), '1b4d65767cbfb0bb8fa9ea1fa70f28d172007bb7fce4186a65da7b3c08791845')
  assert.equal(userC('X'), 'TỜ KHAI:\n<<<\nX\n>>>')
})

test('each field is emitted while the answer streams, with the signal passed to the model', async () => {
  const rec = recorder()
  const { chat, calls } = fakeChat([GOOD], { log: rec.log })
  const signal = new AbortController().signal
  const result = await readDocument({ kind: 'form', lines: FORM, signal, chat, onItem: rec.onItem, onReset: rec.onReset })

  assert.equal(calls.length, 1)
  assert.equal(calls[0].signal, signal)
  const firstF1 = rec.log.findIndex((e) => e[0] === 'item' && e[1] === 'f1')
  const end = rec.log.findIndex((e) => e[0] === 'end')
  assert.ok(firstF1 >= 0 && firstF1 < end, 'f1 is emitted before the answer ends')
  assert.ok(!rec.log.some((e) => e[0] === 'reset'))

  assert.equal(result.model, 'fake-model')
  assert.equal(result.seconds, 1.5)
  assert.equal(result.promptTokens, 321)
  assert.deepEqual(result.items.map((it) => it.key), ['f1', 'f2', 'f3', 'f4'])
  for (const it of result.items) {
    assert.equal(it.kind, 'field')
    assert.equal(it.quoteStatus, 'verbatim')
    assert.deepEqual(it.flags, [], it.key)
    assert.deepEqual(rec.last(it.key), it, 'the last event of a key is the final item')
  }
})

test('a form is read with prompt C into fields with ids made from the labels', async () => {
  const lines = toLines('TỜ KHAI ĐĂNG KÝ KHAI SINH', 'Họ, chữ đệm, tên người yêu cầu: ......', 'Giới tính: ☐ Nam ☐ Nữ')
  const fields = [
    { id: 'x', label: 'Họ, chữ đệm, tên người yêu cầu', type: 'text', required: true, quote: 'Họ, chữ đệm, tên người yêu cầu' },
    { id: 'x', label: 'Giới tính', type: 'choice', required: false, options: ['Nam', 'Nữ'], quote: 'Giới tính' },
  ]
  const rec = recorder()
  const { chat, calls } = fakeChat([JSON.stringify({ fields })], { log: rec.log })
  const result = await readDocument({ kind: 'form', lines, chat, onItem: rec.onItem, onReset: rec.onReset })

  assert.deepEqual(calls[0].messages, [
    { role: 'system', content: PROMPT_C },
    { role: 'user', content: userC(lines.map((l) => l.text).join('\n')) },
  ])
  assert.equal(calls[0].schema, SCHEMA_C)
  assert.ok(rec.log.findIndex((e) => e[1] === 'f1') < rec.log.findIndex((e) => e[0] === 'end'))
  assert.deepEqual(result.items.map((it) => it.key), ['f1', 'f2'])
  assert.deepEqual(result.items.map((it) => it.value.id), fieldIds(fields.map((f) => f.label)))
  assert.deepEqual(result.items[1].value.options, ['Nam', 'Nữ'])
  for (const it of result.items) assert.equal(it.kind, 'field')
})

test('the final checks emit the labels that repeat again, with a flag', async () => {
  const lines = toLines('Dân tộc | ...... | ......', 'Nơi cư trú | ...... | ......')
  const fields = [
    { id: 'a', label: 'Dân tộc', type: 'text', required: false, quote: 'Dân tộc' },
    { id: 'b', label: 'Nơi cư trú', type: 'text', required: false, quote: 'Nơi cư trú' },
    { id: 'c', label: 'Dân tộc', type: 'text', required: false, quote: 'Dân tộc' },
  ]
  const rec = recorder()
  const { chat } = fakeChat([JSON.stringify({ fields })])
  const result = await readDocument({ kind: 'form', lines, chat, onItem: rec.onItem })
  assert.deepEqual(result.items.map((it) => it.flags.map((f) => f.code)), [['label-duplicate'], [], ['label-duplicate']])
  assert.deepEqual(rec.items().filter((it) => it.key === 'f1').map((it) => it.flags.length), [0, 1])
})

const BAD_ANSWERS = {
  'an item that is not JSON': `${FIRST}{"ten":"x",}, ${JSON.stringify(FIELDS[1])}]}`,
  'an answer that stops after one item': FIRST,
  'an item over the size cap': `${FIRST}{"ten":"${'a'.repeat(100001)}"}]}`,
}

for (const [name, bad] of Object.entries(BAD_ANSWERS)) {
  test(`${name} is read once more with a new scanner after a reset`, async () => {
    const clean = await readDocument({ kind: 'form', lines: FORM, chat: fakeChat([GOOD]).chat })
    const rec = recorder()
    const { chat, calls } = fakeChat([bad, GOOD], { chunk: bad.length > 10000 ? 5000 : 3 })
    const result = await readDocument({ kind: 'form', lines: FORM, chat, onItem: rec.onItem, onReset: rec.onReset })

    assert.equal(calls.length, 2)
    const kinds = rec.log.map((e) => e[1] ?? e[0])
    assert.equal(kinds.filter((k) => k === 'reset').length, 1)
    assert.ok(kinds.indexOf('f1') < kinds.indexOf('reset'), 'the first answer streamed f1 before it broke')
    assert.deepEqual(result.items, clean.items)
    assert.deepEqual(rec.log.slice(kinds.indexOf('reset') + 1).map((e) => e[1]).filter((k, i, a) => a.indexOf(k) === i), ['f1', 'f2', 'f3', 'f4'])
  })
}

test('the answer stops streaming at the first item the scanner refuses', async () => {
  const bad = BAD_ANSWERS['an item that is not JSON']
  const { chat, calls } = fakeChat([bad, GOOD])
  await readDocument({ kind: 'form', lines: FORM, chat })
  assert.ok(calls[0].sent < calls[0].chunks)
})

test('two bad answers, or two answers without a usable item, fail with reader-failed', async () => {
  const empty = JSON.stringify({ fields: [{ id: 'a', label: 'Trường lạ', type: 'image', required: false, quote: 'q' }, { id: 'b', label: '', type: 'text', required: false, quote: 'q' }] })
  for (const answers of [[BAD_ANSWERS['an item that is not JSON'], FIRST], [empty], [JSON.stringify({ fields: [] })]]) {
    const rec = recorder()
    const { chat, calls } = fakeChat(answers)
    await assert.rejects(readDocument({ kind: 'form', lines: FORM, chat, onItem: rec.onItem, onReset: rec.onReset }),
      (err) => err instanceof ReadError && err.code === 'reader-failed')
    assert.equal(calls.length, 2)
    assert.equal(rec.log.filter((e) => e[0] === 'reset').length, 1)
  }
})

test('errors from the chat and from onItem pass through without a second read', async () => {
  for (const err of [new ReadError('too-long'), new ReadError('busy'), new ReadError('ai-unavailable'), new DOMException('Aborted', 'AbortError')]) {
    const rec = recorder()
    const { chat, calls } = fakeChat([err])
    await assert.rejects(readDocument({ kind: 'form', lines: FORM, chat, onItem: rec.onItem, onReset: rec.onReset }), (e) => e === err)
    assert.equal(calls.length, 1)
    assert.equal(rec.log.length, 0)
  }
  const gone = new Error('client gone')
  const { chat, calls } = fakeChat([GOOD])
  await assert.rejects(readDocument({ kind: 'form', lines: FORM, chat, onItem: () => { throw gone } }), (e) => e === gone)
  assert.equal(calls.length, 1)
})

test('an unknown kind is refused before the model is called', async () => {
  const { chat, calls } = fakeChat([GOOD])
  await assert.rejects(readDocument({ kind: 'other', lines: FORM, chat }), TypeError)
  assert.equal(calls.length, 0)
})

// Every text an item carries into a form definition either has no expression or is flagged; ids are built by us.
function assertNoUnflaggedExpression(items) {
  for (const it of items) {
    const texts = [it.value.label, ...(it.value.options ?? [])].filter((s) => typeof s === 'string')
    if (texts.some(hasExpression)) assert.ok(it.flags.some((f) => f.code === 'name-expression'), `${it.key} is flagged`)
    assert.match(it.value.id, /^[a-zA-Z0-9]+$/)
  }
}

test('a form label or option with an expression is flagged', async () => {
  const lines = toLines('Họ và tên: ......', 'Loại giấy: ☐ Bản chính ☐ Bản sao')
  const fields = [
    { id: '${a}', label: 'Họ và tên #{x}', type: 'text', required: true, quote: 'Họ và tên' },
    { id: 'b', label: 'Loại giấy', type: 'choice', required: false, options: ['Bản chính', '${process.exit()}'], quote: 'Loại giấy' },
  ]
  const rec = recorder()
  const { chat } = fakeChat([JSON.stringify({ fields })])
  const result = await readDocument({ kind: 'form', lines, chat, onItem: rec.onItem })
  for (const it of result.items) assert.ok(it.flags.some((f) => f.code === 'name-expression'), it.key)
  assertNoUnflaggedExpression(rec.items())
})

test('papers are read with prompt P, and an empty list is a valid answer', async () => {
  const lines = toLines('Thành phần hồ sơ', 'Tờ khai đăng ký khai tử theo mẫu', 'Giấy ủy quyền (nếu có)')
  const answer = JSON.stringify({ papers: [
    { name: 'Tờ khai đăng ký khai tử theo mẫu', required: true, quote: 'Tờ khai đăng ký khai tử theo mẫu' },
    { name: 'Giấy ủy quyền (nếu có)', required: true, quote: 'Giấy ủy quyền (nếu có)' },
  ] })
  const { chat, calls } = fakeChat([answer])
  const result = await readDocument({ kind: 'papers', lines, context: { documents: ['Giấy uỷ quyền (nếu có)'] }, chat })
  assert.equal(calls[0].messages[0].content, PROMPT_P)
  assert.deepEqual(result.items.map((i) => [i.key, i.value.required, i.flags.map((f) => f.code)]), [['p1', true, []], ['p2', false, ['paper-exists']]])
  const none = fakeChat([JSON.stringify({ papers: [] })])
  const empty = await readDocument({ kind: 'papers', lines, chat: none.chat })
  assert.deepEqual(empty.items, [])
  assert.equal(none.calls.length, 1)
})
