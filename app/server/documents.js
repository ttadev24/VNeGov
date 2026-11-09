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
import { PDFDocument, degrees, rgb } from 'pdf-lib'
import fontkit from '@pdf-lib/fontkit'
import QRCode from 'qrcode'
import { addSignatureFields } from './pades.js'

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
export function wrap(text, font, size, maxWidth) {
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

export const DEMO_FOOTER = 'BẢN DEMO – KHÔNG CÓ GIÁ TRỊ PHÁP LÝ'
const QR_SIZE = 110
// The body may not run into the dates, the approver and the QR block below it.
const BODY_FLOOR = 310
const LINE = 17

// Phụ lục I, Nghị định 30/2020/NĐ-CP: the person's name in blue italics between the position and the printed name,
// the agency's stamp (a simulation, no national emblem) over the left third of it.
const SIGNATURE = { width: 160, stampRadius: 40 }
const BLUE = rgb(0.1, 0.2, 0.6)
const RED = rgb(0.8, 0.1, 0.1)

function drawStamp(page, { x, y }, wardName, font) {
  const r = SIGNATURE.stampRadius
  page.drawCircle({ x, y, size: r, borderColor: RED, borderWidth: 1.6 })
  page.drawCircle({ x, y, size: r - 4, borderColor: RED, borderWidth: 0.6 })
  const lines = ['UBND', ...wrap(wardName, font, 8, 2 * r - 18).slice(0, 2), 'MÔ PHỎNG']
  lines.forEach((text, i) => {
    const size = i === 0 || i === lines.length - 1 ? 7 : 8
    page.drawText(text, { x: x - font.widthOfTextAtSize(text, size) / 2, y: y + (lines.length / 2 - i - 0.8) * 10, size, font, color: RED })
  })
}

// `signing` ({ approver: { name, title }, signedAt }) adds the two signature fields and their pictures; the
// caller signs the returned bytes with pades.signPdf.
// Lines printed above the national motto. A guest's certificate says it is trial data, before it is signed; the
// designer's sample says it is not a certificate at all.
export const PREVIEW_LINE = 'BẢN XEM TRƯỚC – KHÔNG PHẢI GIẤY THẬT'
export const topLines = ({ trial, preview }) => [
  ...(preview ? [PREVIEW_LINE] : []),
  ...(trial ? ['DỮ LIỆU THỬ – KHÔNG CÓ GIÁ TRỊ PHÁP LÝ'] : []),
]

export async function renderConfirmation({ id, wardName, holder, title, body, issuedAt, expiresAt, approvedBy, signing, trial = false, preview = false }) {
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

  topLines({ trial, preview }).forEach((text, i) =>
    page.drawText(text, { x: (PAGE.width - bold.widthOfTextAtSize(text, 12)) / 2, y: 808 - i * 15, size: 12, font: bold, color: rgb(0.7, 0, 0) }))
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
  const signX = PAGE.width - MARGIN - SIGNATURE.width
  page.drawText('Người duyệt:', { x: signX, y, size: 12, font: regular })
  if (signing) {
    const { approver } = signing
    if (approver.title) page.drawText(approver.title, { x: signX, y: y - 18, size: 11, font: regular })
    page.drawText(approver.name, { x: signX + 6, y: y - 44, size: 15, font: regular, color: BLUE, xSkew: degrees(12) })
    page.drawText(approver.name, { x: signX, y: y - 66, size: 12, font: bold })
    const stamp = { x: signX - 2, y: y - 40 }
    drawStamp(page, stamp, wardName, bold)
    const r = SIGNATURE.stampRadius
    addSignatureFields(pdf, page, {
      person: { name: approver.name, rect: [signX, y - 72, signX + SIGNATURE.width, y - 30] },
      agency: { name: `UBND ${wardName}`, rect: [stamp.x - r, stamp.y - r, stamp.x + r, stamp.y + r] },
      signedAt: signing.signedAt,
    })
  } else {
    page.drawText(approvedBy, { x: signX, y: y - 20, size: 12, font: bold })
  }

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

  // Signatures are added as incremental updates, which need a plain cross-reference table.
  return pdf.save({ useObjectStreams: false })
}
