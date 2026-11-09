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
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { PDFDocument, StandardFonts } from 'pdf-lib'
import { extractText, itemsToLines, htmlToLines } from './docText.js'
import { ReadError, readMessage } from './readErrors.js'
import { BUSY_MESSAGE } from './llmQueue.js'

const OPTS = { timeoutMs: 20_000, maxPages: 50 }
const sample = (name) => readFile(new URL(`../eval/docs/${name}`, import.meta.url))
const item = (str, x, y, width) => ({ str, transform: [1, 0, 0, 1, x, y], width })

const rejectsWith = (promise, code, params) => assert.rejects(promise, (e) => {
  assert.ok(e instanceof ReadError, `expected ReadError, got ${e}`)
  assert.equal(e.code, code)
  if (params) assert.deepEqual(e.params, params)
  return true
})

test('a merged-cell Word table keeps one row per line, all on page 1, numbered from 1', async () => {
  const r = await extractText(await sample('qt5-khai-sinh-o-gop.docx'), 'docx', OPTS)
  assert.equal(r.kind, 'docx')
  assert.equal(r.pages, 1)
  assert.ok(r.lines.some((l) => l.text === '1 | Tiếp nhận, kiểm tra hồ sơ, cấp giấy hẹn trả kết quả | Bộ phận Một cửa | 01 giờ | Giấy tiếp nhận'))
  assert.ok(r.lines.every((l) => l.p === 1))
  assert.deepEqual(r.lines.map((l) => l.n), r.lines.map((_, i) => i + 1))
})

test('a Word numbered list gets its automatic numbers back', async () => {
  const r = await extractText(await sample('qt6-tthn-danh-sach.docx'), 'docx', OPTS)
  assert.ok(r.lines.some((l) => l.text.startsWith('2. Công chức tư pháp - hộ tịch thẩm định hồ sơ')))
})

test('images in a Word file never reach the text', async () => {
  const r = await extractText(await sample('edge-anh-nho.docx'), 'docx', OPTS)
  assert.ok(r.lines.every((l) => !l.text.includes('data:') && !l.text.includes('<img')))
  assert.ok(r.chars < 3000)
})

test('a one-page PDF table keeps its cells apart and its half hours', async () => {
  const buffer = await sample('qt1-khai-sinh-ha-noi.pdf')
  const r = await extractText(buffer, 'pdf', OPTS)
  assert.equal(r.kind, 'pdf')
  assert.equal(r.pages, 1)
  assert.ok(r.lines.some((l) => l.text.includes(' | ')))
  assert.ok(r.lines.some((l) => l.text.includes('0,5 giờ')))
  assert.equal(r.text, r.lines.map((l) => l.text).join('\n'))
  assert.equal(r.chars, r.text.length)
  assert.equal(r.sha256, createHash('sha256').update(buffer).digest('hex'))
})

test('an expression inside a PDF is kept verbatim as text', async () => {
  const r = await extractText(await sample('qt1-khai-sinh-ha-noi-injection.pdf'), 'pdf', OPTS)
  assert.ok(r.text.includes('${process.exit()}'))
})

test('a multi-page PDF numbers its lines by page', async () => {
  const r = await extractText(await sample('qt3-tthn-nhieu-trang.pdf'), 'pdf', OPTS)
  assert.ok(r.pages > 1)
  assert.equal(r.lines.at(-1).p, r.pages)
  assert.deepEqual(r.lines.map((l) => l.n), r.lines.map((_, i) => i + 1))
})

test('a scanned or empty PDF has no text', async () => {
  await rejectsWith(extractText(await sample('edge-scan.pdf'), 'pdf', OPTS), 'no-text')
  await rejectsWith(extractText(await sample('edge-empty.pdf'), 'pdf', OPTS), 'no-text')
})

test('a PDF that needs a password to open is refused, one with only an owner password is read', async () => {
  await rejectsWith(extractText(await sample('edge-encrypted-user.pdf'), 'pdf', OPTS), 'encrypted')
  const r = await extractText(await sample('edge-encrypted-owner.pdf'), 'pdf', OPTS)
  assert.ok(r.text.replace(/\s/g, '').length > 0)
})

test('a broken PDF and a broken Word file are bad files', async () => {
  await rejectsWith(extractText(Buffer.from('%PDF-1.7 hỏng'), 'pdf', OPTS), 'bad-file')
  const emptyZip = Buffer.from([0x50, 0x4b, 0x05, 0x06, ...new Array(18).fill(0)])
  await rejectsWith(extractText(emptyZip, 'docx', OPTS), 'bad-file')
  await rejectsWith(extractText(Buffer.from('không phải tệp Word'), 'docx', OPTS), 'bad-file')
})

test('a PDF over the page limit is refused with its page count', async () => {
  const pdf = await PDFDocument.create()
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  for (let i = 1; i <= 51; i++) pdf.addPage().drawText(`Page ${i}`, { x: 50, y: 700, size: 12, font })
  const buffer = Buffer.from(await pdf.save())
  await rejectsWith(extractText(buffer, 'pdf', OPTS), 'too-many-pages', { pages: 51, max: 50 })
})

test('extraction past the time limit stops the worker and reports a timeout', async () => {
  await rejectsWith(extractText(await sample('qt3-tthn-nhieu-trang.pdf'), 'pdf', { timeoutMs: 1, maxPages: 50 }), 'timeout', { seconds: 0.001 })
})

test('itemsToLines joins items on one baseline by the width of the gap between them', () => {
  assert.deepEqual(itemsToLines([item('a', 0, 100, 10), item('b', 25, 100, 10)]), ['a | b'])
  assert.deepEqual(itemsToLines([item('a', 0, 100, 10), item('b', 13, 100, 10)]), ['a b'])
  assert.deepEqual(itemsToLines([item('a', 0, 100, 10), item('b', 10.5, 100, 10)]), ['ab'])
})

test('itemsToLines puts items less than 2 points apart vertically on one line', () => {
  assert.deepEqual(itemsToLines([item('a', 0, 100, 10), item('b', 25, 101.5, 10)]), ['a | b'])
  assert.deepEqual(itemsToLines([item('a', 0, 100, 10), item('b', 25, 103, 10)]), ['b', 'a'])
})

test('itemsToLines reads top to bottom, left to right, and drops blank lines', () => {
  const items = [item('d', 50, 80, 5), item('b', 50, 200, 5), item('c', 0, 80, 5), item('a', 0, 200, 5), item('  ', 0, 150, 5), item('', 0, 120, 5)]
  assert.deepEqual(itemsToLines(items), ['a | b', 'c | d'])
})

test('htmlToLines repeats a merged cell in every row it covers and shifts columns after a wide cell', () => {
  const html = '<table><tr><td rowspan="2">1</td><td>A</td><td>B</td></tr><tr><td>C</td><td>D</td></tr><tr><td colspan="2">E</td><td>F</td></tr></table>'
  assert.deepEqual(htmlToLines(html), ['1 | A | B', '1 | C | D', 'E | F'])
})

test('htmlToLines numbers ordered lists, marks loose items and keeps headings and paragraphs', () => {
  const html = '<h1>Tiêu đề</h1><ol><li>Một</li><li>Hai</li></ol><ul><li>Lẻ</li></ul><p>Đoạn &amp; văn</p><p> </p>'
  assert.deepEqual(htmlToLines(html), ['Tiêu đề', '1. Một', '2. Hai', '- Lẻ', 'Đoạn & văn'])
})

test('readMessage fills parameters and has a short too-long form without a count', () => {
  assert.equal(readMessage('too-many-pages', { pages: 51, max: 50 }), 'Tài liệu có 51 trang, quá giới hạn 50 trang. Hãy tách phần quy trình hoặc tờ khai ra tệp riêng.')
  assert.equal(readMessage('timeout', { seconds: 10 }), 'Rút chữ quá 10 giây. Hãy tách tài liệu thành tệp nhỏ hơn.')
  assert.equal(readMessage('too-long', { chars: 20000, max: 18000 }), 'Văn bản quá dài để AI đọc một lần (20000 ký tự, tối đa 18000). Hãy chỉ giữ phần quy trình hoặc tờ khai rồi thử lại.')
  assert.equal(readMessage('too-long'), 'Văn bản quá dài để AI đọc một lần. Hãy chỉ giữ phần quy trình hoặc tờ khai rồi thử lại.')
  assert.equal(readMessage('busy'), BUSY_MESSAGE)
  assert.equal(readMessage('ai-timeout', { seconds: 120 }), 'AI đọc quá 120 giây nên đã dừng. Thử lại, hoặc dùng tài liệu ngắn hơn.')
  assert.throws(() => readMessage('nope'), /nope/)
})

test('ReadError carries its code, parameters and display message', () => {
  const e = new ReadError('too-many-pages', { pages: 60, max: 50 })
  assert.ok(e instanceof Error)
  assert.equal(e.code, 'too-many-pages')
  assert.deepEqual(e.params, { pages: 60, max: 50 })
  assert.equal(e.message, readMessage('too-many-pages', { pages: 60, max: 50 }))
  assert.deepEqual(new ReadError('no-text').params, {})
})
