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
import { numberLines } from './paperReader.js'
import { VISION_TOOL, checkReading, readWithVision } from './paperVision.js'

const docTypes = [
  { code: 'can-cuoc', name: 'Căn cước', fields: [{ id: 'holderName', label: 'Họ và tên' }, { id: 'id_number', label: 'Số định danh' }] },
  { code: 'to-khai-1.004873', name: 'Tờ khai cấp Giấy xác nhận tình trạng hôn nhân', form: '1.004873', fields: [{ id: 'purpose', label: 'Mục đích sử dụng', type: 'choice', required: true }] },
]
const pages = [{ width: 800, height: 1000, lines: [
  { text: 'Họ và tên: NGUYỄN VĂN BÌNH', box: [10, 20, 300, 30] },
  { text: 'Số định danh: 099900123456', box: [10, 60, 300, 30] },
] }]
const lines = numberLines(pages)
const call = (args) => async () => ({ role: 'assistant', content: '', tool_calls: [{ type: 'function', function: { name: 'paper_read', arguments: JSON.stringify(args) } }] })

test('VISION_TOOL offers only the catalog codes, field ids and line ids', () => {
  const { function: fn } = VISION_TOOL(docTypes, ['p1-l1'])
  assert.equal(fn.name, 'paper_read')
  const p = fn.parameters.properties
  assert.deepEqual(p.kind.enum, ['paper', 'not-paper', 'unreadable'])
  assert.deepEqual(p.docType.enum, ['can-cuoc', 'to-khai-1.004873'])
  assert.deepEqual(p.fields.items.properties.id.enum, ['holderName', 'id_number', 'purpose'])
  assert.deepEqual(p.fields.items.properties.line.enum, ['p1-l1'])
})

test('checkReading boxes a value found on its line', () => {
  const out = checkReading({ kind: 'paper', docType: 'can-cuoc', summary: 'Căn cước của một công dân.', fields: [{ id: 'holderName', value: 'NGUYỄN VĂN BÌNH', line: 'p1-l1' }] }, { lines, docTypes })
  assert.deepEqual(out, {
    kind: 'paper', docType: 'can-cuoc', name: 'Căn cước', summary: 'Căn cước của một công dân.',
    fields: [{ id: 'holderName', label: 'Họ và tên', value: 'NGUYỄN VĂN BÌNH', checked: true, lineId: 'p1-l1', page: 1, box: [10, 20, 300, 30] }],
  })
})

test('checkReading keeps a handwritten value without a line as unchecked', () => {
  const out = checkReading({ kind: 'paper', docType: 'to-khai-1.004873', summary: 'Tờ khai đã điền tay.', fields: [{ id: 'purpose', value: 'Đăng ký kết hôn' }] }, { lines, docTypes })
  assert.deepEqual(out.fields, [{ id: 'purpose', label: 'Mục đích sử dụng', value: 'Đăng ký kết hôn', checked: false }])
})

// norm() keeps letter case, as in paperReader.js: a lower-case reading of an upper-case line is not on that line.
test('checkReading never checks a value the cited line does not hold', () => {
  const out = checkReading({ kind: 'paper', docType: 'can-cuoc', fields: [
    { id: 'holderName', value: 'Nguyễn Văn Bình', line: 'p1-l1' },
    { id: 'id_number', value: '099900123456', line: 'p9-l9' },
  ] }, { lines, docTypes })
  assert.deepEqual(out.fields.map((f) => [f.id, f.checked, 'box' in f]), [['holderName', false, false], ['id_number', false, false]])
})

test('checkReading leaves unchecked a value that is only a piece of its line', () => {
  const out = checkReading({ kind: 'paper', docType: 'can-cuoc', fields: [
    { id: 'id_number', value: '9900', line: 'p1-l2' },
    { id: 'holderName', value: 'VĂN BÌNH', line: 'p1-l1' },
  ] }, { lines, docTypes })
  assert.deepEqual(out.fields.map((f) => [f.id, f.checked, 'box' in f]), [['id_number', false, false], ['holderName', true, true]])
})

test('checkReading takes the box, page and line id from the OCR line, never from the model', () => {
  const out = checkReading({ kind: 'paper', docType: 'can-cuoc', fields: [
    { id: 'holderName', value: 'NGUYỄN VĂN BÌNH', line: 'p1-l1', box: [0, 0, 999, 999], page: 7, lineId: 'p1-l2' },
    { id: 'id_number', value: 'không có trên ảnh', box: [5, 5, 5, 5], page: 1, lineId: 'p1-l2' },
  ] }, { lines, docTypes })
  assert.deepEqual(out.fields, [
    { id: 'holderName', label: 'Họ và tên', value: 'NGUYỄN VĂN BÌNH', checked: true, lineId: 'p1-l1', page: 1, box: [10, 20, 300, 30] },
    { id: 'id_number', label: 'Số định danh', value: 'không có trên ảnh', checked: false },
  ])
})

test('checkReading drops unknown field ids and duplicates', () => {
  const out = checkReading({ kind: 'paper', docType: 'can-cuoc', fields: [
    { id: 'holderName', value: 'NGUYỄN VĂN BÌNH', line: 'p1-l1' },
    { id: 'holderName', value: 'Trần Thị An' },
    { id: 'purpose', value: 'Đăng ký kết hôn' },
    { id: 'id_number', value: '   ' },
    'not a field',
  ] }, { lines, docTypes })
  assert.deepEqual(out.fields.map((f) => [f.id, f.value]), [['holderName', 'NGUYỄN VĂN BÌNH']])
})

test('checkReading cuts a long value to 200 characters and leaves it unchecked', () => {
  const value = 'NGUYỄN VĂN BÌNH '.repeat(20)
  const [field] = checkReading({ kind: 'paper', docType: 'can-cuoc', fields: [{ id: 'holderName', value, line: 'p1-l1' }] }, { lines, docTypes }).fields
  assert.equal(field.value.length, 200)
  assert.equal(field.checked, false)
  assert.equal('box' in field, false)
})

test('checkReading turns an unknown docType into a not-paper of unknown type', () => {
  assert.deepEqual(checkReading({ kind: 'paper', docType: 'hoa-don', summary: 'Hoá đơn.', fields: [] }, { lines, docTypes }), { kind: 'not-paper', unknown: true })
})

test('checkReading hides an id number in the summary', () => {
  const out = checkReading({ kind: 'paper', docType: 'can-cuoc', summary: 'Căn cước số 099900123456', fields: [] }, { lines, docTypes })
  assert.equal(out.summary.includes('099900123456'), false)
})

test('readWithVision sends the photo as an image block', async () => {
  const sent = []
  const chat = async (messages, tools, options) => {
    sent.push({ messages, tools, options })
    return call({ kind: 'paper', docType: 'can-cuoc', summary: 'Căn cước.', fields: [{ id: 'holderName', value: 'NGUYỄN VĂN BÌNH', line: 'p1-l1' }] })()
  }
  const buf = Buffer.from('jpeg bytes')
  const out = await readWithVision({ buf, type: 'image/jpeg', pages, docTypes, chat })
  assert.equal(out.fields[0].checked, true)
  const [{ messages, tools, options }] = sent
  assert.deepEqual(options, { toolName: 'paper_read' })
  assert.equal(tools[0].function.name, 'paper_read')
  assert.equal(messages[0].role, 'system')
  assert.match(messages[0].content, /can-cuoc \(Căn cước\): holderName = Họ và tên/)
  const user = messages[1]
  assert.deepEqual(user.content[0], { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: buf.toString('base64') } })
  assert.match(user.content.at(-1).text, /p1-l1: Họ và tên: NGUYỄN VĂN BÌNH/)
})

test('readWithVision sends each PDF page preview as a JPEG image block', async () => {
  let content
  const chat = async (messages) => { content = messages[1].content; return call({ kind: 'unreadable', summary: 'Giấy bị mờ.' })() }
  const pdfPages = [{ ...pages[0], preview: 'data:image/jpeg;base64,AAAA' }, { width: 800, height: 1000, lines: [], preview: 'data:image/jpeg;base64,BBBB' }]
  const out = await readWithVision({ buf: Buffer.from('%PDF'), type: 'application/pdf', pages: pdfPages, docTypes, chat })
  assert.deepEqual(out, { kind: 'unreadable', summary: 'Giấy bị mờ.' })
  assert.deepEqual(content.filter((b) => b.type === 'image').map((b) => [b.source.media_type, b.source.data]), [['image/jpeg', 'AAAA'], ['image/jpeg', 'BBBB']])
})

test('readWithVision returns null when the model answers without the tool', async () => {
  assert.equal(await readWithVision({ buf: Buffer.from('x'), type: 'image/png', pages, docTypes, chat: async () => ({ role: 'assistant', content: 'Đây là căn cước.' }) }), null)
  assert.equal(await readWithVision({ buf: Buffer.from('x'), type: 'image/png', pages, docTypes, chat: async () => null }), null)
})

test('readWithVision returns null for a kind outside the list', async () => {
  assert.equal(await readWithVision({ buf: Buffer.from('x'), type: 'image/webp', pages, docTypes, chat: call({ kind: 'photo' }) }), null)
})
