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
import { numberLines, readPaper, norm, onLine, PAPER_TOOL, withoutLabel } from './paperReader.js'

const docTypes = [
  { code: 'quyet-dinh-ly-hon', name: 'Bản án/Quyết định ly hôn', fields: [{ id: 'number', label: 'Số' }, { id: 'partyName', label: 'Người yêu cầu' }] },
  { code: 'can-cuoc', name: 'Căn cước', fields: [{ id: 'holderName', label: 'Họ và tên' }] },
]
const pages = [{ width: 800, height: 1000, lines: [
  { text: 'Số: 125/2024/QĐST-HNGĐ', box: [10, 20, 300, 30] },
  { text: 'Họ tên: Nguyễn Văn Bình', box: [10, 60, 300, 30] },
] }]
const call = (args) => async () => ({ tool_calls: [{ function: { name: 'doc_fields', arguments: JSON.stringify(args) } }] })

test('numbers lines p<page>-l<n>', () => {
  const lines = numberLines(pages)
  assert.deepEqual(lines.map((l) => l.id), ['p1-l1', 'p1-l2'])
  assert.deepEqual({ page: lines[1].page, n: lines[1].n, box: lines[1].box }, { page: 1, n: 2, box: [10, 60, 300, 30] })
})

test('keeps a field whose value is on its line', async () => {
  const out = await readPaper({ pages, docTypes, chat: call({ docType: 'quyet-dinh-ly-hon', fields: [{ id: 'number', line: 'p1-l1', value: '125/2024/QĐST-HNGĐ' }] }) })
  assert.equal(out.docType, 'quyet-dinh-ly-hon')
  assert.equal(out.name, 'Bản án/Quyết định ly hôn')
  assert.equal(out.dropped, 0)
  assert.deepEqual(out.fields, [{ id: 'number', label: 'Số', value: '125/2024/QĐST-HNGĐ', lineId: 'p1-l1', page: 1, box: [10, 20, 300, 30] }])
})

test('drops a field whose value is not on the cited line', async () => {
  const out = await readPaper({ pages, docTypes, chat: call({ docType: 'quyet-dinh-ly-hon', fields: [{ id: 'number', line: 'p1-l2', value: '125/2024/QĐST-HNGĐ' }, { id: 'partyName', line: 'p9-l9', value: 'Nguyễn Văn Bình' }] }) })
  assert.deepEqual(out.fields, [])
  assert.equal(out.dropped, 2)
})

test('unknown docType from the model is rejected', async () => {
  await assert.rejects(readPaper({ pages, docTypes, chat: call({ docType: 'hoa-don', fields: [] }) }), (err) => err.status === 422)
})

test('Vietnamese diacritics must match', async () => {
  const out = await readPaper({ pages, docTypes, chat: call({ docType: 'quyet-dinh-ly-hon', fields: [{ id: 'partyName', line: 'p1-l2', value: 'Nguyễn Văn Binh' }] }) })
  assert.deepEqual(out.fields, [])
  assert.equal(out.dropped, 1)
  assert.notEqual(norm('Bình'), norm('Binh'))
})

test('punctuation at the ends and spacing do not matter', async () => {
  const out = await readPaper({ pages, docTypes, chat: call({ docType: 'can-cuoc', fields: [{ id: 'holderName', line: 'p1-l2', value: ' Nguyễn  Văn Bình. ' }] }) })
  assert.equal(out.fields.length, 1)
})

test('onLine takes a value only as whole words of the line, never a piece of a longer word or number', () => {
  assert.equal(onLine('0123456789', '12'), false)
  assert.equal(onLine('Số: 0123456789', '0123456789'), true)
  assert.equal(onLine('Số: 125/2024/QĐST-HNGĐ', '125/2024'), false, 'a part of a number with its slashes')
  assert.equal(onLine('Ngày sinh: 14/03/1985', '03/1985'), false)
  assert.equal(onLine('Ngày sinh: 14/03/1985.', '14/03/1985'), true)
  assert.equal(onLine('Họ tên: Nguyễn Văn Bình', 'Văn Bình'), true)
  assert.equal(onLine('Họ tên: Nguyễn Văn Bình', 'Văn Bì'), false)
})

test('onLine reads a dot or comma between letters as the end of a word, and between digits as part of a number', () => {
  assert.equal(onLine('Nơi sinh: TP.Hồ Chí Minh', 'Hồ Chí Minh'), true)
  assert.equal(onLine('Nơi cấp: UBND P.Bến Nghé', 'Bến Nghé'), true)
  assert.equal(onLine('Địa chỉ: 12 Lê Lợi,Phường Sài Gòn', 'Phường Sài Gòn'), true)
  assert.equal(onLine('Lệ phí: 1.000.000', '000'), false)
  assert.equal(onLine('Số: 079.185.001234', '079.185'), false)
  assert.equal(onLine('Tỷ lệ 12,5', '12'), false)
  assert.equal(onLine('1.Họ và tên: An', 'Họ và tên'), true, 'a numbered line still gives its words')
})

test('onLine is Unicode-aware: a Vietnamese letter ends no word, and a decomposed value matches its composed line', () => {
  assert.equal(onLine('Phường Hàng Bạc', 'Hà'), false, 'an ASCII word boundary would find "Hà" in "Hàng"')
  assert.equal(onLine('Quê quán: Hà Nội', 'Hà'), true)
  assert.equal(onLine('Bến Nghé', 'Bế'), false)
  assert.equal(onLine('Họ tên: Nguyễn Văn Bình', 'Nguyễn Văn Bình'.normalize('NFD')), true)
})

test('a value that is only a piece of the cited line is dropped', async () => {
  const lines = [{ width: 800, height: 1000, lines: [{ text: 'Số định danh: 079185001234', box: [10, 20, 300, 30] }] }]
  const out = await readPaper({ pages: lines, docTypes, chat: call({ docType: 'can-cuoc', fields: [{ id: 'holderName', line: 'p1-l1', value: '1850' }] }) })
  assert.deepEqual(out.fields, [])
})

test('the box, page and line id come from the OCR line, never from the model', async () => {
  const out = await readPaper({ pages, docTypes, chat: call({ docType: 'can-cuoc', fields: [{ id: 'holderName', line: 'p1-l2', value: 'Nguyễn Văn Bình', box: [0, 0, 999, 999], page: 7, lineId: 'p1-l1' }] }) })
  assert.deepEqual(out.fields, [{ id: 'holderName', label: 'Họ và tên', value: 'Nguyễn Văn Bình', lineId: 'p1-l2', page: 1, box: [10, 60, 300, 30] }])
})

test('a field of another document type is dropped, and an id is kept once', async () => {
  const out = await readPaper({ pages, docTypes, chat: call({ docType: 'quyet-dinh-ly-hon', fields: [{ id: 'holderName', line: 'p1-l2', value: 'Nguyễn Văn Bình' }, { id: 'number', line: 'p1-l1', value: '125/2024/QĐST-HNGĐ' }, { id: 'number', line: 'p1-l1', value: '125/2024' }] }) })
  assert.deepEqual(out.fields.map((f) => f.id), ['number'])
  assert.equal(out.dropped, 2)
})

test('expected types go into the prompt, and the tool lists the line ids', async () => {
  let seen
  const chat = async (messages, tools) => { seen = { messages, tools }; return call({ docType: 'can-cuoc', fields: [] })() }
  await readPaper({ pages, docTypes, expected: ['can-cuoc'], chat })
  assert.match(seen.messages[0].content, /can-cuoc\./)
  assert.match(seen.messages[1].content, /p1-l1: Số: 125/)
  assert.deepEqual(seen.tools[0].function.parameters.properties.fields.items.properties.line.enum, ['p1-l1', 'p1-l2'])
  assert.deepEqual(PAPER_TOOL(docTypes, ['p1-l1']).function.parameters.properties.docType.enum, ['quyet-dinh-ly-hon', 'can-cuoc'])
})

test('a broken tool call gives 422 and a failed model gives 503', async () => {
  await assert.rejects(readPaper({ pages, docTypes, chat: async () => ({ content: 'xin chào' }) }), (err) => err.status === 422)
  await assert.rejects(readPaper({ pages, docTypes, chat: async () => { throw new Error('LLM HTTP 500') } }), (err) => err.status === 503)
})

// The error handler logs `detail` of a 5xx; a JSON parse error quotes the start of the body, which could be model or OCR text.
test('a failed model call puts only the error class or the HTTP status into detail, never the body', async () => {
  const body = 'Họ tên: Nguyễn Văn Bình, số 079123456789'
  const parse = async () => { JSON.parse(body) }
  await assert.rejects(readPaper({ pages, docTypes, chat: parse }), (err) => {
    assert.equal(err.status, 503)
    assert.equal(err.detail, 'SyntaxError')
    assert.ok(!JSON.stringify({ ...err, message: err.message }).includes('Họ tên'))
    return true
  })
  await assert.rejects(readPaper({ pages, docTypes, chat: async () => { throw new Error('LLM HTTP 500') } }), (err) => err.detail === 'LLM HTTP 500')
  await assert.rejects(readPaper({ pages, docTypes, chat: async () => { throw new Error(`model said ${body}`) } }), (err) => err.detail === 'Error')
})

test('a value copied with its label keeps only what follows the label', () => {
  assert.equal(withoutLabel('Họ và tên: TRẦN THỊ BÍCH PHƯỢNG', 'Họ và tên: TRẦN THỊ BÍCH PHƯỢNG'), 'TRẦN THỊ BÍCH PHƯỢNG')
  assert.equal(withoutLabel('Số định danh: 099900123456', 'Số định danh: 099900123456'), '099900123456')
})

test('a value whose colon belongs to it is kept whole', () => {
  assert.equal(withoutLabel('08:30', 'Giờ hẹn: 08:30'), '08:30')
  assert.equal(withoutLabel('47/2024/QĐST-HNGĐ', 'Số: 47/2024/QĐST-HNGĐ'), '47/2024/QĐST-HNGĐ')
  assert.equal(withoutLabel('Họ và tên:', 'Họ và tên:'), 'Họ và tên:', 'nothing after the label: left for the line check to judge')
})

test('readPaper returns a value without the label the model copied with it', async () => {
  const out = await readPaper({ pages, docTypes, chat: call({ docType: 'can-cuoc', fields: [{ id: 'holderName', line: 'p1-l2', value: 'Họ tên: Nguyễn Văn Bình' }] }) })
  assert.equal(out.fields[0].value, 'Nguyễn Văn Bình')
})
