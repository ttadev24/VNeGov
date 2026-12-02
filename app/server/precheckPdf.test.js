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
import { existsSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PDFDocument } from 'pdf-lib'
import { renderPrecheckPdf, PDF_NOTE } from './precheckPdf.js'

const fontPath = process.env.FONT_PATH ?? '/usr/share/fonts/truetype/noto/NotoSerif-Regular.ttf'
const skipFont = existsSync(fontPath) ? false : `no Vietnamese font: set FONT_PATH and FONT_BOLD_PATH (tried ${fontPath})`
const hasPdftotext = spawnSync('pdftotext', ['-v']).error === undefined
const skip = skipFont || (hasPdftotext ? false : 'pdftotext not installed')
const textOf = (bytes, page) => {
  const dir = mkdtempSync(join(tmpdir(), 'pdf-'))
  try {
    writeFileSync(join(dir, 'a.pdf'), bytes)
    const pages = page ? ['-f', String(page), '-l', String(page)] : []
    return spawnSync('pdftotext', [...pages, join(dir, 'a.pdf'), '-'], { encoding: 'utf8' }).stdout.replace(/\s+/g, ' ')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const input = () => ({
  service: { name: 'Đăng ký kết hôn' },
  fields: [
    { id: 'holderName', label: 'Họ và tên người khai', type: 'text', required: true },
    { id: 'purpose', label: 'Mục đích sử dụng', type: 'text', required: false },
  ],
  form: { holderName: 'Nguyễn Văn Á' },
  checklist: {
    place: 'UBND phường Bến Nghé',
    items: [
      { key: 'a', title: 'Căn cước của hai bên', required: 'yes', status: 'have' },
      { key: 'b', title: 'Giấy xác nhận cư trú', required: 'maybe', status: 'missing' },
    ],
  },
  result: { outcome: 'thieu', missing: [{ text: 'x' }] },
  code: 'PCB-7K2Q-9M',
  expiresAt: '2026-12-31T20:00:00.000Z',
  publicUrl: 'http://example.test',
})

test('the file has two pages and opens with the note', { skip }, async () => {
  const bytes = await renderPrecheckPdf(input())
  const pdf = await PDFDocument.load(bytes)
  assert.equal(pdf.getPageCount(), 2)
  assert.deepEqual(pdf.getPage(0).getSize(), { width: 595.28, height: 841.89 })
  const one = textOf(bytes, 1)
  assert.ok(one.trimStart().startsWith(PDF_NOTE))
  assert.match(one, /Đăng ký kết hôn/)
  assert.match(one, /Họ và tên người khai/)
})

test('only confirmed fields are printed', { skip }, async () => {
  const text = textOf(await renderPrecheckPdf({ ...input(), form: { holderName: 'Nguyễn Văn Á', ghost: 'Bí mật 123' } }))
  assert.match(text, /Nguyễn Văn Á/)
  assert.match(text, /Mục đích sử dụng/)
  assert.doesNotMatch(text, /Bí mật/)
})

test('page two lists required and optional papers, the place, the outcome and the code', { skip }, async () => {
  const two = textOf(await renderPrecheckPdf(input()), 2)
  assert.match(two, /Giấy tờ mang theo/)
  assert.match(two, /Bắt buộc.*Căn cước của hai bên.*Tuỳ trường hợp.*Giấy xác nhận cư trú/)
  assert.match(two, /UBND phường Bến Nghé/)
  assert.match(two, /Còn thiếu 1 việc/)
  assert.match(two, /PCB-7K2Q-9M/)
  assert.match(two, /31\/12\/2026|01\/01\/2027/)
})

test('nothing looks like a paper issued by an office', { skip }, async () => {
  const text = textOf(await renderPrecheckPdf(input()))
  for (const word of ['CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', 'ĐÃ DUYỆT', 'KIỂM TRƯỚC']) assert.ok(!text.includes(word), word)
})

test('the same input gives the same bytes', { skip }, async () => {
  const [a, b] = [await renderPrecheckPdf(input()), await renderPrecheckPdf(input())]
  assert.deepEqual(Buffer.from(a), Buffer.from(b))
})

test('a long form goes on further pages and loses nothing', { skip }, async () => {
  const fields = Array.from({ length: 25 }, (_, i) => ({ id: `f${i}`, label: `Ô số ${i} của tờ khai`, type: 'text', required: false }))
  const form = Object.fromEntries(fields.map((f, i) => [f.id, `Giá trị dài ${i} ${'chữ '.repeat(40)}cuối${i}`]))
  const bytes = await renderPrecheckPdf({ ...input(), fields, form })
  assert.ok((await PDFDocument.load(bytes)).getPageCount() > 2)
  const text = textOf(bytes)
  for (let i = 0; i < 25; i += 1) {
    assert.ok(text.includes(`Ô số ${i} của tờ khai`), `label ${i}`)
    assert.ok(text.includes(`cuối${i}`), `value ${i}`)
  }
  assert.match(text, /Giấy tờ mang theo/)
  assert.match(text, /PCB-7K2Q-9M/)
})
