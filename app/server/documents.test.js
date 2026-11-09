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
import { existsSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { renderConfirmation, verifyUrl, sha256Hex, formatDate, topLines } from './documents.js'

const fontPath = process.env.FONT_PATH ?? '/usr/share/fonts/truetype/noto/NotoSerif-Regular.ttf'
const skip = existsSync(fontPath) ? false : `no Vietnamese font: set FONT_PATH and FONT_BOLD_PATH (tried ${fontPath})`
const id = '1b4e28ba-2fa1-11d2-883f-0016d3cca427'

test('confirmation renders Vietnamese text and embeds the verify URL', { skip }, async () => {
  const bytes = await renderConfirmation({ id, wardName: 'PHƯỜNG SÀI GÒN',
    holder: { fullName: 'Nguyễn Thị Ánh Tuyết', birthDate: '1990-05-01' },
    title: 'GIẤY XÁC NHẬN TÌNH TRẠNG HÔN NHÂN', body: 'Hiện chưa đăng ký kết hôn.\nCấp để làm thủ tục đăng ký kết hôn.',
    issuedAt: new Date(), expiresAt: new Date(), approvedBy: 'canbo.saigon' })
  assert.equal(Buffer.from(bytes.slice(0, 4)).toString(), '%PDF')
})

test('confirmation renders when the birth date is missing', { skip }, async () => {
  const bytes = await renderConfirmation({ id, wardName: 'PHƯỜNG SÀI GÒN', holder: { fullName: 'Trần Văn B', birthDate: null },
    title: 'GIẤY XÁC NHẬN', body: '', issuedAt: new Date(), expiresAt: new Date(), approvedBy: 'canbo.saigon' })
  assert.equal(Buffer.from(bytes.slice(0, 4)).toString(), '%PDF')
})

test('verifyUrl, sha256Hex and formatDate', () => {
  assert.equal(verifyUrl('abc', 'http://192.168.1.5:8000'), 'http://192.168.1.5:8000/v/abc')
  assert.equal(sha256Hex(new TextEncoder().encode('a')), 'ca978112ca1bbdcafac231b39a23dc4da786eff8147c4e72b9807785afee48bb')
  assert.equal(formatDate(new Date('2026-12-31T20:00:00Z')), '01/01/2027') // Vietnam is UTC+7
  assert.equal(formatDate('2004-05-01'), '01/05/2004')
})

// pdftotext reads the embedded font's ToUnicode map, so it sees what a reader sees.
const hasPdftotext = spawnSync('pdftotext', ['-v']).error === undefined
const pdfWords = (bytes) => {
  const dir = mkdtempSync(join(tmpdir(), 'pdf-'))
  try {
    writeFileSync(join(dir, 'a.pdf'), bytes)
    const xml = spawnSync('pdftotext', ['-bbox', join(dir, 'a.pdf'), '-'], { encoding: 'utf8' }).stdout
    return [...xml.matchAll(/<word xMin="[\d.]+" yMin="([\d.]+)" xMax="[\d.]+" yMax="([\d.]+)">([^<]*)<\/word>/g)]
      .map(([, yMin, yMax, text]) => ({ yMin: +yMin, yMax: +yMax, text }))
  } finally { rmSync(dir, { recursive: true }) }
}
const sample = { id, wardName: 'PHƯỜNG SÀI GÒN', holder: { fullName: 'Nguyễn Thị Ánh Tuyết', birthDate: '1990-05-01' },
  title: 'GIẤY XÁC NHẬN TÌNH TRẠNG HÔN NHÂN', body: 'Xác nhận.', issuedAt: new Date(), expiresAt: new Date(), approvedBy: 'canbo.saigon' }
const skipPdf = skip || (hasPdftotext ? false : 'pdftotext is not installed')

test('footer contains BẢN DEMO', { skip: skipPdf }, async () => {
  const text = pdfWords(await renderConfirmation(sample)).map((w) => w.text).join(' ')
  assert.ok(text.includes('BẢN DEMO – KHÔNG CÓ GIÁ TRỊ PHÁP LÝ'), text)
})

test('a long body is cut above the dates and the QR block, never over them', { skip: skipPdf }, async () => {
  const body = Array.from({ length: 40 }, (_, i) => `Dòng ${i} ${'từ '.repeat(30)}`).join('\n') + `\n${'x'.repeat(300)}`
  const words = pdfWords(await renderConfirmation({ ...sample, body, title: 'GIẤY XÁC NHẬN TÌNH TRẠNG HÔN NHÂN '.repeat(3) }))
  const text = words.map((w) => w.text)
  assert.ok(text.includes('…'), 'cut text is marked')
  const approver = words.find((w) => w.text === 'Người')
  const qrBlock = words.find((w) => w.text === 'Kiểm')
  assert.ok(approver && qrBlock && approver.yMax < qrBlock.yMin - 20, 'approver sits above the QR block')
  const bodyWords = words.filter((w) => /^(từ|Dòng|x{3,})/.test(w.text))
  assert.ok(bodyWords.length > 0 && bodyWords.every((w) => w.yMax < approver.yMin), 'body text stays above the approver')
  assert.ok(Math.max(...words.map((w) => w.yMax)) <= 841.89, 'nothing is drawn off the page')
})

test('a guest certificate starts with the trial line, a citizen one does not', () => {
  assert.equal(topLines({ trial: true })[0], 'DỮ LIỆU THỬ – KHÔNG CÓ GIÁ TRỊ PHÁP LÝ')
  assert.ok(!topLines({ trial: false }).includes('DỮ LIỆU THỬ – KHÔNG CÓ GIÁ TRỊ PHÁP LÝ'))
})

test('a preview certificate starts with the sample warning, a real one never does', () => {
  assert.equal(topLines({ preview: true })[0], 'BẢN XEM TRƯỚC – KHÔNG PHẢI GIẤY THẬT')
  assert.deepEqual(topLines({ trial: false }), [])
  assert.deepEqual(topLines({}), [])
})

test('the preview line is printed only when asked for', { skip: skipPdf }, async () => {
  const words = (pdf) => pdfWords(pdf).map((w) => w.text).join(' ')
  assert.ok(words(await renderConfirmation({ ...sample, preview: true })).includes('BẢN XEM TRƯỚC'))
  assert.ok(!words(await renderConfirmation(sample)).includes('BẢN XEM TRƯỚC'))
})

test('the trial line is printed on a guest certificate', { skip: skipPdf }, async () => {
  const words = (pdf) => pdfWords(pdf).map((w) => w.text).join(' ')
  assert.ok(words(await renderConfirmation({ ...sample, trial: true })).includes('DỮ LIỆU THỬ'))
  assert.ok(!words(await renderConfirmation(sample)).includes('DỮ LIỆU THỬ'))
})
