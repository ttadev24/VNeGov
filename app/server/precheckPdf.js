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
import QRCode from 'qrcode'
import { PDFDocument, rgb } from 'pdf-lib'
import { clean, embedFonts, wrap } from './toKhai.js'
import { dateOf } from './mail.js'
import { resultText } from './precheck.js'

export const PDF_NOTE = 'Bản điền sẵn từ VNeGov, kiểm lại trước khi ký. Không phải giấy do cơ quan cấp.'
const PAGE = { width: 595.28, height: 841.89 }
const MARGIN = 56
const LABEL_WIDTH = 200
const SIZE = 11
const LEAD = 16
const QR_SIZE = 120
const WIDTH = PAGE.width - 2 * MARGIN

/**
 * The pre-check file as two A4 pages to bring when filing: the declaration cells the citizen confirmed, then the papers, the
 * place, the machine's reading and the code with a QR. No emblem, motto, stamp or office box: it is never a paper from an office.
 * A part that does not fit its page goes on a further page; a file that fits is exactly two pages.
 */
export async function renderPrecheckPdf({ service, fields, form = {}, checklist, result, code, expiresAt, publicUrl }) {
  const pdf = await PDFDocument.create()
  pdf.setTitle(clean(`Hồ sơ ${code}: ${service.name}`))
  pdf.setCreationDate(new Date(0)) // fixed, so the same input gives the same bytes
  pdf.setModificationDate(new Date(0))
  const [regular, bold] = await embedFonts(pdf)
  let page
  let y
  const start = () => {
    page = pdf.addPage([PAGE.width, PAGE.height])
    y = PAGE.height - MARGIN
  }
  const room = (need) => {
    if (y - need < MARGIN) start()
  }
  const line = (text, { font = regular, size = SIZE, indent = 0, gap = LEAD } = {}) => {
    for (const l of wrap(clean(text), font, size, WIDTH - indent)) {
      room(gap)
      page.drawText(l, { x: MARGIN + indent, y, size, font })
      y -= gap
    }
  }

  start()
  line(PDF_NOTE, { font: bold })
  y -= 10
  line(`Tờ khai: ${service.name}`, { font: bold, size: 14, gap: 20 })
  y -= 10
  for (const field of fields) {
    const label = wrap(clean(field.label), regular, SIZE, LABEL_WIDTH - 8)
    const value = wrap(clean(form[field.id]), bold, SIZE, WIDTH - LABEL_WIDTH)
    const lines = Math.max(label.length, value.length)
    room(lines * LEAD + 6)
    label.forEach((l, i) => page.drawText(l, { x: MARGIN, y: y - i * LEAD, size: SIZE, font: regular }))
    value.forEach((l, i) => page.drawText(l, { x: MARGIN + LABEL_WIDTH, y: y - i * LEAD, size: SIZE, font: bold }))
    const ruleY = y - (lines - 1) * LEAD - 3
    page.drawLine({ start: { x: MARGIN + LABEL_WIDTH, y: ruleY }, end: { x: MARGIN + WIDTH, y: ruleY }, thickness: 0.4, color: rgb(0.5, 0.5, 0.5) })
    y -= lines * LEAD + 6
  }

  start()
  line('Giấy tờ mang theo', { font: bold, size: 14, gap: 22 })
  const papers = (title, items) => {
    line(`${title}:`, { font: bold })
    if (!items.length) line('Không có.', { indent: 12 })
    for (const item of items) line(`- ${item.title}`, { indent: 12 })
    y -= 8
  }
  const wanted = checklist.items.filter((i) => i.docType !== 'to-khai')
  papers('Bắt buộc', wanted.filter((i) => i.required === 'yes'))
  papers('Tuỳ trường hợp', wanted.filter((i) => i.required !== 'yes'))
  if (checklist.place) line(`Nơi nộp: ${checklist.place}`)
  y -= 8
  line(`Kết quả kiểm trước của máy: ${resultText(result)}.`, { font: bold })
  y -= 14

  const until = dateOf(expiresAt)
  room(QR_SIZE + 14)
  const qr = QRCode.create(`${publicUrl}/phieu?ma=${code}`).modules
  const cell = QR_SIZE / qr.size
  for (let row = 0; row < qr.size; row += 1) {
    for (let col = 0; col < qr.size; col += 1) {
      if (qr.get(row, col)) page.drawRectangle({ x: MARGIN + col * cell, y: y - (row + 1) * cell, width: cell, height: cell, color: rgb(0, 0, 0) })
    }
  }
  const side = MARGIN + QR_SIZE + 16
  const text = (t, font = regular, offset = 0) => page.drawText(clean(t), { x: side, y: y - 14 - offset, size: SIZE, font })
  text(`Mã hồ sơ: ${code}`, bold)
  text('Quét mã QR hoặc nhập mã để mở lại hồ sơ.', regular, LEAD)
  if (until) text(`Hồ sơ được giữ đến ${until}.`, regular, 2 * LEAD)
  return pdf.save()
}
