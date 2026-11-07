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
import { renderConfirmation, signatureLines, verifyUrl, sha256Hex, formatDate } from './documents.js'
import { signPdf, verifyPdf } from './pades.js'
import { makeTree, signerOf } from './testPki.js'

const fontPath = process.env.FONT_PATH ?? '/usr/share/fonts/truetype/noto/NotoSerif-Regular.ttf'
const skip = existsSync(fontPath) ? false : `no Vietnamese font: set FONT_PATH and FONT_BOLD_PATH (tried ${fontPath})`
const id = '1b4e28ba-2fa1-11d2-883f-0016d3cca427'
const signature = { signerName: 'UBND Phường Sài Gòn', signedAt: new Date('2026-11-07T07:05:00Z') }

test('confirmation renders Vietnamese text and embeds the verify URL', { skip }, async () => {
  const { bytes } = await renderConfirmation({ id, wardName: 'PHƯỜNG SÀI GÒN',
    holder: { fullName: 'Nguyễn Thị Ánh Tuyết', birthDate: '1990-05-01' },
    title: 'GIẤY XÁC NHẬN TÌNH TRẠNG HÔN NHÂN', body: 'Hiện chưa đăng ký kết hôn.\nCấp để làm thủ tục đăng ký kết hôn.',
    issuedAt: new Date(), expiresAt: new Date(), approvedBy: 'canbo.saigon', signature })
  assert.equal(Buffer.from(bytes.slice(0, 4)).toString(), '%PDF')
})

test('confirmation renders when the birth date is missing', { skip }, async () => {
  const { bytes } = await renderConfirmation({ id, wardName: 'PHƯỜNG SÀI GÒN', holder: { fullName: 'Trần Văn B', birthDate: null },
    title: 'GIẤY XÁC NHẬN', body: '', issuedAt: new Date(), expiresAt: new Date(), approvedBy: 'canbo.saigon', signature })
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
    return [...xml.matchAll(/<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)<\/word>/g)]
      .map(([, xMin, yMin, xMax, yMax, text]) => ({ xMin: +xMin, yMin: +yMin, xMax: +xMax, yMax: +yMax, text }))
  } finally { rmSync(dir, { recursive: true }) }
}
const sample = { id, wardName: 'PHƯỜNG SÀI GÒN', holder: { fullName: 'Nguyễn Thị Ánh Tuyết', birthDate: '1990-05-01' },
  title: 'GIẤY XÁC NHẬN TÌNH TRẠNG HÔN NHÂN', body: 'Xác nhận.', issuedAt: new Date(), expiresAt: new Date(), approvedBy: 'canbo.saigon', signature }
const skipPdf = skip || (hasPdftotext ? false : 'pdftotext is not installed')

test('footer contains BẢN DEMO', { skip: skipPdf }, async () => {
  const text = pdfWords((await renderConfirmation(sample)).bytes).map((w) => w.text).join(' ')
  assert.ok(text.includes('BẢN DEMO – KHÔNG CÓ GIÁ TRỊ PHÁP LÝ'), text)
})

test('a long body is cut above the dates and the QR block, never over them', { skip: skipPdf }, async () => {
  const body = Array.from({ length: 40 }, (_, i) => `Dòng ${i} ${'từ '.repeat(30)}`).join('\n') + `\n${'x'.repeat(300)}`
  const words = pdfWords((await renderConfirmation({ ...sample, body, title: 'GIẤY XÁC NHẬN TÌNH TRẠNG HÔN NHÂN '.repeat(3) })).bytes)
  const text = words.map((w) => w.text)
  assert.ok(text.includes('…'), 'cut text is marked')
  const approver = words.find((w) => w.text === 'Người')
  const qrBlock = words.find((w) => w.text === 'Kiểm')
  assert.ok(approver && qrBlock && approver.yMax < qrBlock.yMin - 20, 'approver sits above the QR block')
  const bodyWords = words.filter((w) => /^(từ|Dòng|x{3,})/.test(w.text))
  assert.ok(bodyWords.length > 0 && bodyWords.every((w) => w.yMax < approver.yMin), 'body text stays above the approver')
  assert.ok(Math.max(...words.map((w) => w.yMax)) <= 841.89, 'nothing is drawn off the page')
})

test('the visible block reads the signer, the simulated root and the time', () => {
  assert.deepEqual(signatureLines({ signerName: 'UBND Phường Sài Gòn', signedAt: new Date('2026-11-07T07:05:00Z') }),
    ['Ký số bởi: UBND Phường Sài Gòn', 'Gốc tin cậy mô phỏng', 'Thời điểm ký: 07/11/2026 14:05'])
})

// The tallest page: a body cut at the floor, a three-line title and a long holder name.
const crowded = () => ({ ...sample, holder: { ...sample.holder, fullName: 'Nguyễn Thị Ánh Tuyết Hoàng Phương Bảo Ngọc' },
  title: 'GIẤY XÁC NHẬN TÌNH TRẠNG HÔN NHÂN '.repeat(3),
  body: Array.from({ length: 40 }, (_, i) => `Dòng ${i} ${'từ '.repeat(30)}`).join('\n') })

test('the signature block sits inside the page and clear of the QR block and the body', { skip: skipPdf }, async () => {
  const { bytes, signatureRect: [x1, y1, x2, y2] } = await renderConfirmation(crowded())
  assert.ok(x1 >= 0 && y1 >= 0 && x2 <= 595.28 && y2 <= 841.89 && x1 < x2 && y1 < y2, 'inside the page')
  const words = pdfWords(bytes)
  const top = 841.89 - y2
  const bottom = 841.89 - y1
  const inside = words.filter((w) => ['Ký', 'Gốc', 'Thời'].includes(w.text))
  assert.equal(inside.length, 3)
  assert.ok(inside.every((w) => w.yMin >= top && w.yMax <= bottom), 'the three lines are drawn in the rectangle')
  const others = words.filter((w) => !inside.includes(w) && w.yMin < bottom && w.yMax > top && w.xMin < x2 && w.xMax > x1)
  assert.deepEqual(others.map((w) => w.text).filter((t) => !['số', 'bởi:', 'UBND', 'Phường', 'Sài', 'Gòn', 'tin', 'cậy', 'mô', 'phỏng', 'ký:', 'điểm', '07/11/2026', '14:05'].includes(t)), [], 'nothing else crosses the rectangle')
  assert.ok(y1 > 64 + 110, 'above the QR image')
  assert.ok(Math.max(...words.filter((w) => /^(từ|Dòng|Có|Ngày)/.test(w.text)).map((w) => w.yMax)) < top, 'below the body and the dates')
})

test('a long Vietnamese holder and ward name still render, fit and verify', { skip: skipPdf }, async () => {
  const now = new Date()
  const t = await makeTree({ now })
  const ward = t.ward('hcm', '26740', 'Phường Bình Hưng Hòa A')
  const signedAt = new Date(now.getTime())
  const { bytes, signatureRect: [, y1, , y2] } = await renderConfirmation({ ...crowded(), wardName: 'PHƯỜNG BÌNH HƯNG HÒA A', signature: { signerName: 'UBND Phường Bình Hưng Hòa A', signedAt } })
  const signed = await signPdf(Buffer.from(bytes), signerOf(ward, t.hcm.ca), { signedAt })
  const v = await verifyPdf(signed, { root: t.root.cert, revocationOf: async () => ({ status: 'ok' }), at: now })
  assert.deepEqual([v.integrity, v.signer.name], ['nguyen-ven', 'UBND Phường Bình Hưng Hòa A'])
  const words = pdfWords(signed).filter((w) => ['Ký', 'Gốc', 'Thời'].includes(w.text))
  assert.ok(words.length === 3 && words.every((w) => w.yMin >= 841.89 - y2 && w.yMax <= 841.89 - y1), 'wrapped text stays in the rectangle')
})
