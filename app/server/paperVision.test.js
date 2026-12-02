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
import { numberLines } from './paperReader.js'
import { VISION_TOOL, checkReading, readWithVision } from './paperVision.js'
import { GENERIC } from './paperCatalog.js'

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

test('VISION_TOOL lets the model give the title and printed labels of a paper of no catalogue type', () => {
  const { function: fn } = VISION_TOOL([...docTypes, GENERIC], [])
  const p = fn.parameters.properties
  assert.ok(p.docType.enum.includes('giay-to-khac'))
  assert.equal(p.name.type, 'string')
  assert.equal(p.fields.items.properties.label.type, 'string')
  assert.deepEqual(p.fields.items.required, ['value'], 'a generic field has a label and no id')
  assert.deepEqual(p.fields.items.properties.id.enum, ['holderName', 'id_number', 'purpose'], 'catalogue ids stay closed')
})

const generic = [...docTypes, GENERIC]

test('checkReading keeps a generic paper with its printed title and labels, and server-made field ids', () => {
  const out = checkReading({ kind: 'paper', docType: 'giay-to-khac', name: '  Bằng tốt nghiệp   trung học phổ thông ', summary: 'Một văn bằng.', fields: [
    { id: 'holderName', label: 'Họ và tên:', value: 'NGUYỄN VĂN BÌNH', line: 'p1-l1' },
    { label: 'Ngày sinh', value: '01/01/2000', line: 'p1-l2' },
    { label: 'họ và  TÊN', value: 'Trần Thị An' },
    { label: '  ', value: 'không nhãn' },
    { label: 'Số hiệu', value: '   ' },
    { value: 'không nhãn' },
    'not a field',
  ] }, { lines, docTypes: generic })
  assert.deepEqual(out, {
    kind: 'paper', docType: 'giay-to-khac', name: 'Bằng tốt nghiệp trung học phổ thông', summary: 'Một văn bằng.',
    fields: [
      { id: 'f1', label: 'Họ và tên', value: 'NGUYỄN VĂN BÌNH', checked: true, lineId: 'p1-l1', page: 1, box: [10, 20, 300, 30] },
      { id: 'f2', label: 'Ngày sinh', value: '01/01/2000', checked: false },
    ],
  })
})

test('checkReading caps a generic paper: title, labels, fifteen fields, and no id number in the title or a label', () => {
  const fields = Array.from({ length: 20 }, (_, i) => ({ label: `Mục ${i + 1}`, value: `giá trị ${i + 1}` }))
  fields[0].label = 'Mục '.repeat(40)
  fields[1].label = 'Số 099900123456'
  const out = checkReading({ kind: 'paper', docType: 'giay-to-khac', name: 'Giấy '.repeat(40) + '099900123456', fields }, { lines, docTypes: generic })
  assert.ok(out.name.length <= 120)
  assert.equal(out.fields.length, 15)
  assert.deepEqual(out.fields.map((f) => f.id), Array.from({ length: 15 }, (_, i) => `f${i + 1}`))
  assert.ok(out.fields[0].label.length <= 80)
  assert.equal(out.fields[1].label.includes('099900123456'), false)
  assert.equal(checkReading({ kind: 'paper', docType: 'giay-to-khac', name: 'Số 099900123456', fields: [] }, { lines, docTypes: generic }).name.includes('099900123456'), false)
})

test('checkReading names a generic paper "Giấy tờ khác" when the model gives no title', () => {
  for (const name of [undefined, '', '  ', 42]) {
    assert.equal(checkReading({ kind: 'paper', docType: 'giay-to-khac', name, fields: [] }, { lines, docTypes: generic }).name, 'Giấy tờ khác')
  }
})

test('checkReading keeps catalogue labels for a catalogue type, whatever label the model sends', () => {
  const out = checkReading({ kind: 'paper', docType: 'can-cuoc', name: 'Thẻ gì đó', fields: [{ id: 'holderName', label: 'Tên giả', value: 'NGUYỄN VĂN BÌNH', line: 'p1-l1' }, { label: 'Không có id', value: 'x' }] }, { lines, docTypes: generic })
  assert.equal(out.name, 'Căn cước')
  assert.deepEqual(out.fields.map((f) => [f.id, f.label]), [['holderName', 'Họ và tên']])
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

// Seen on claude-haiku-5-5 with the diploma sample: every field filled, `kind` left out although the schema requires it.
test('checkReading takes a reading with a catalogue docType and no kind as a paper, and anything less as no reading', () => {
  const out = checkReading({ docType: 'can-cuoc', fields: [{ id: 'holderName', value: 'NGUYỄN VĂN BÌNH', line: 'p1-l1' }] }, { lines, docTypes })
  assert.deepEqual([out.kind, out.docType, out.fields.length], ['paper', 'can-cuoc', 1])
  assert.equal(checkReading({ summary: 'Không rõ.', fields: [] }, { lines, docTypes }), null)
  assert.equal(checkReading({ kind: 'giay', docType: 'can-cuoc', fields: [] }, { lines, docTypes }), null, 'a kind outside the list is still no reading')
  // Without a kind, an unknown code is no reading to stand behind: the photo is read again locally, as before the fallback.
  for (const docType of ['', 'hoa-don']) assert.equal(checkReading({ docType, fields: [] }, { lines, docTypes: generic }), null, docType)
  assert.equal(checkReading({ docType: 'giay-to-khac', fields: [{ label: '  ', value: 'x' }] }, { lines, docTypes: generic }), null, 'a generic paper with no title and no field')
  assert.equal(checkReading({ docType: 'giay-to-khac', name: 'Biên lai', fields: [] }, { lines, docTypes: generic }).name, 'Biên lai')
  assert.equal(checkReading({ docType: 'giay-to-khac', fields: [{ label: 'Số', value: '1' }] }, { lines, docTypes: generic }).fields.length, 1)
  assert.equal(checkReading({ kind: 'paper', docType: 'giay-to-khac', fields: [] }, { lines, docTypes: generic }).name, 'Giấy tờ khác', 'with kind paper an empty generic paper is still a paper')
})

test('checkReading labels a generic field the model sent with a catalogue id and no label, and drops one with neither', () => {
  const out = checkReading({ kind: 'paper', docType: 'giay-to-khac', name: 'Bằng', fields: [
    { id: 'holderName', value: 'NGUYỄN VĂN BÌNH', line: 'p1-l1' },
    { id: 'khong-co', value: 'x' },
    { value: 'y' },
    { id: 'holderName', label: 'Họ và tên', value: 'Trần Thị An' },
  ] }, { lines, docTypes: generic })
  assert.deepEqual(out.fields.map((f) => [f.id, f.label, f.value, f.checked]), [['f1', 'Họ và tên', 'NGUYỄN VĂN BÌNH', true]])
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
  assert.match(messages[0].content, /not-paper/)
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

test('readWithVision tells the model to take any Vietnamese paper, and a paper of no catalogue type as giay-to-khac', async () => {
  let system
  const chat = async (messages) => { system = messages[0].content; return call({ kind: 'not-paper' })() }
  await readWithVision({ buf: Buffer.from('jpeg'), type: 'image/jpeg', pages, docTypes: generic, chat })
  assert.match(system, /giay-to-khac \(Giấy tờ khác\)/)
  assert.match(system, /văn bằng/)
  assert.match(system, /not-paper chỉ khi/)
  assert.match(system, /Không đoán, không sửa chính tả/)
})

test('checkReading drops the label a model copied into a value on its line', () => {
  const out = checkReading({ kind: 'paper', docType: 'can-cuoc', summary: 'Căn cước.', fields: [{ id: 'id_number', value: 'Số định danh: 099900123456', line: 'p1-l2' }] }, { lines, docTypes })
  assert.equal(out.fields[0].value, '099900123456')
  assert.equal(out.fields[0].checked, true)
})
