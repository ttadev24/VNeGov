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
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { PDFDocument, rgb } from 'pdf-lib'
import fontkit from '@pdf-lib/fontkit'
import QRCode from 'qrcode'
import { addSignaturePlaceholder } from './pades.js'
import { instance } from './instance.js'
import { SIMULATED_LABEL } from './trust.js'

const FONT_PATH = process.env.FONT_PATH ?? '/usr/share/fonts/truetype/noto/NotoSerif-Regular.ttf'
const FONT_BOLD_PATH = process.env.FONT_BOLD_PATH ?? FONT_PATH.replace(/Regular\.ttf$/, 'Bold.ttf')
const TIME_ZONE = 'Asia/Ho_Chi_Minh'
const PAGE = { width: 595.28, height: 841.89 } // A4 in points
const MARGIN = 64

export const verifyUrl = (id, publicUrl = process.env.PUBLIC_URL ?? 'http://localhost:8000') => `${publicUrl}/v/${id}`

export const sha256Hex = (bytes) => createHash('sha256').update(bytes).digest('hex')

// A 'YYYY-MM-DD' string is a calendar date; a Date is an instant shown in Vietnam time.
export function formatDate(value) {
  if (typeof value === 'string') return value.slice(0, 10).split('-').reverse().join('/')
  return new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, day: '2-digit', month: '2-digit', year: 'numeric' }).format(value)
}

// Greedy word wrap; a single word wider than the line is split by character.
function wrap(text, font, size, maxWidth) {
  const fits = (t) => font.widthOfTextAtSize(t, size) <= maxWidth
  const lines = []
  let line = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word
    if (fits(next)) { line = next; continue }
    if (line) lines.push(line)
    line = ''
    for (const ch of word) {
      if (line && !fits(line + ch)) { lines.push(line); line = '' }
      line += ch
    }
  }
  return [...lines, line]
}

const dateTime = (value) => new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  .format(value).replace(',', '')

export const signatureLines = ({ signerName, signedAt }) =>
  [`Ký số bởi: ${signerName}`, SIMULATED_LABEL, `Thời điểm ký: ${dateTime(signedAt)}`]

export const DEMO_FOOTER = 'BẢN DEMO – KHÔNG CÓ GIÁ TRỊ PHÁP LÝ'
const QR_SIZE = 110
// The body may not run into the dates, the approver and the QR block below it.
const BODY_FLOOR = 310
const LINE = 17
// Left of the approver and between the dates above and the QR image below, for any body length (the dates end at y 256 at worst).
const SIGNATURE_RECT = [MARGIN, 184, MARGIN + 290, 244]

export async function renderConfirmation({ id, wardName, holder, title, body, issuedAt, expiresAt, approvedBy, signature }) {
  const pdf = await PDFDocument.create()
  pdf.registerFontkit(fontkit)
  const [regular, bold] = await Promise.all([
    pdf.embedFont(await readFile(FONT_PATH), { subset: true }),
    pdf.embedFont(await readFile(FONT_BOLD_PATH), { subset: true })
  ])
  const page = pdf.addPage([PAGE.width, PAGE.height])
  const center = (text, y, size, font = regular) =>
    page.drawText(text, { x: (PAGE.width - font.widthOfTextAtSize(text, size)) / 2, y, size, font })
  const contentWidth = PAGE.width - 2 * MARGIN

  center('CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', 780, 12, bold)
  center('Độc lập - Tự do - Hạnh phúc', 763, 12, bold)
  page.drawLine({ start: { x: 215, y: 756 }, end: { x: 380, y: 756 }, thickness: 0.7 })
  center(`ỦY BAN NHÂN DÂN ${wardName}`, 725, 13, bold)
  const titleLines = wrap(String(title ?? ''), bold, 18, contentWidth).slice(0, 2)
  titleLines.forEach((l, i) => center(l, 670 - i * 22, 18, bold))

  let y = 620 - (titleLines.length - 1) * 22
  const row = (label, value) => {
    page.drawText(label, { x: MARGIN, y, size: 12, font: regular })
    // The holder's birth date may be unknown: print an empty value.
    const lines = wrap(String(value ?? ''), bold, 12, contentWidth - 150)
    lines.forEach((l, i) => page.drawText(l, { x: MARGIN + 150, y: y - i * 17, size: 12, font: bold }))
    y -= 24 + (lines.length - 1) * 17
  }
  page.drawText(`Ủy ban nhân dân ${wardName} xác nhận:`, { x: MARGIN, y: y + 6, size: 12, font: regular })
  y -= 22
  row('Họ và tên:', holder.fullName)
  row('Ngày sinh:', holder.birthDate && formatDate(holder.birthDate))
  // shortcut: a body longer than the space above the dates is cut with "…"; add pages if longer texts are needed.
  const bodyLines = String(body ?? '').split('\n').filter(Boolean).flatMap((p) => [...wrap(p, regular, 12, contentWidth), null])
  for (const line of bodyLines) {
    if (line === null) { y -= 7; continue }
    const full = y < BODY_FLOOR
    page.drawText(full ? '…' : line, { x: MARGIN, y, size: 12, font: regular })
    y -= LINE
    if (full) break
  }
  y -= 10
  row('Ngày cấp:', formatDate(issuedAt))
  row('Có giá trị đến hết ngày:', formatDate(expiresAt))
  y -= 10
  page.drawText('Người duyệt:', { x: PAGE.width - MARGIN - 160, y, size: 12, font: regular })
  page.drawText(approvedBy, { x: PAGE.width - MARGIN - 160, y: y - 20, size: 12, font: bold })

  const url = verifyUrl(id)
  const qr = await pdf.embedPng(await QRCode.toBuffer(url, { margin: 1, width: 320, errorCorrectionLevel: 'M' }))
  const qrSize = QR_SIZE
  page.drawImage(qr, { x: MARGIN, y: MARGIN, width: qrSize, height: qrSize })
  const textX = MARGIN + qrSize + 14
  page.drawText('Kiểm tra tính xác thực tại:', { x: textX, y: MARGIN + 80, size: 10, font: regular })
  wrap(url, regular, 10, PAGE.width - MARGIN - textX).forEach((l, i) =>
    page.drawText(l, { x: textX, y: MARGIN + 64 - i * 13, size: 10, font: bold, color: rgb(0.1, 0.2, 0.6) }))
  page.drawText(`Mã giấy: ${id}`, { x: textX, y: MARGIN + 14, size: 9, font: regular })

  center(DEMO_FOOTER, 36, 9, bold)

  const [x1, y1, x2, y2] = SIGNATURE_RECT
  page.drawRectangle({ x: x1, y: y1, width: x2 - x1, height: y2 - y1, borderColor: rgb(0.1, 0.2, 0.6), borderWidth: 0.8 })
  // shortcut: a signer name wrapping past four lines leaves the rectangle; ward names are far shorter, split the block if that changes.
  signatureLines(signature).flatMap((l) => wrap(l, regular, 9, x2 - x1 - 16))
    .forEach((l, i) => page.drawText(l, { x: x1 + 8, y: y2 - 16 - i * 11, size: 9, font: i === 0 ? bold : regular }))
  addSignaturePlaceholder(pdf, { signerName: signature.signerName, location: instance().place, signedAt: signature.signedAt, rect: SIGNATURE_RECT })

  return { bytes: Buffer.from(await pdf.save()), signatureRect: SIGNATURE_RECT }
}
