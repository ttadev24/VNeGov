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
import { readFile } from 'node:fs/promises'
import { PDFDocument, rgb } from 'pdf-lib'
import fontkit from '@pdf-lib/fontkit'

const FONT_PATH = process.env.FONT_PATH ?? '/usr/share/fonts/truetype/noto/NotoSerif-Regular.ttf'
const FONT_BOLD_PATH = process.env.FONT_BOLD_PATH ?? FONT_PATH.replace(/Regular\.ttf$/, 'Bold.ttf')
const FORMS = new URL('../data/forms/', import.meta.url)
const PAGE = { width: 595.28, height: 841.89 }
const MARGIN = 56
const LABEL_WIDTH = 200
const SIZE = 11
const LEAD = 16
export const DRAFT_NOTE = 'Bản nháp, chép sang mẫu chính thức khi nộp'
const CODE = /^[\w.-]{1,40}$/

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

let fonts
const fontBytes = () => (fonts ??= Promise.all([readFile(FONT_PATH), readFile(FONT_BOLD_PATH)]).catch((err) => { fonts = undefined; throw err }))

/** Registers fontkit on a new document and embeds the regular and bold Vietnamese fonts whole: [regular, bold]. Subsetting with fontkit 1.1.1 drops most Vietnamese glyphs from the drawn text. */
export async function embedFonts(pdf) {
  const [regularBytes, boldBytes] = await fontBytes()
  pdf.registerFontkit(fontkit)
  return Promise.all([pdf.embedFont(regularBytes, { subset: false }), pdf.embedFont(boldBytes, { subset: false })])
}

/** The official layout of a procedure, or null when the repository holds none for it. */
export async function officialLayout(code) {
  if (!CODE.test(code)) return null
  try {
    return JSON.parse(await readFile(new URL(`${code}.json`, FORMS), 'utf8'))
  } catch (err) {
    if (err.code === 'ENOENT') return null
    throw err
  }
}

/** A plain list of the procedure's own declared fields: used where no official layout exists, so always a draft. */
export function genericLayout(service) {
  return {
    code: service.identifier,
    draft: true,
    title: `Tờ khai: ${service.name}`,
    rows: (service['x:fields'] ?? []).map((f) => ({ label: f.label, field: f.id })),
  }
}

export async function layoutFor(service) {
  return (await officialLayout(service.identifier)) ?? genericLayout(service)
}

/** The value fields of a layout, ids only: what a confirmed paper must hold for the form to come out prefilled. `@` rows are the system's. */
export const formFieldIds = (layout) => [...new Set(layout.rows.map((r) => r.field).filter((f) => f && !f.startsWith('@')))]

// Control characters would stop the font encoder; a newline in a value is one space on the form.
export const clean = (text) => String(text ?? '').replace(/[\p{C}]/gu, ' ')

// A row's field is a fieldId or `docType.field` read from `values`; `@provider` reads the procedure's receiving agency.
const valueOf = (row, values, service) => {
  if (!row.field) return ''
  if (row.field === '@provider') return service.provider ?? ''
  return values[row.field] ?? ''
}

/**
 * One A4 PDF of the declaration form. Nothing is kept: the bytes go back to the caller and the values stay in memory.
 * `values` is empty for the blank template. A layout marked `draft` always carries the draft note.
 */
export async function renderToKhai({ service, layout, values = {}, draft = false }) {
  const pdf = await PDFDocument.create()
  pdf.setTitle(clean(layout.title))
  pdf.setCreationDate(new Date(0)) // fixed, so the same input gives the same bytes
  pdf.setModificationDate(new Date(0))
  const [regular, bold] = await embedFonts(pdf)
  const width = PAGE.width - 2 * MARGIN
  let page = pdf.addPage([PAGE.width, PAGE.height])
  let y = PAGE.height - MARGIN
  const room = (need) => {
    if (y - need >= MARGIN) return
    page = pdf.addPage([PAGE.width, PAGE.height])
    y = PAGE.height - MARGIN
  }
  const center = (text, size, font, gap) => {
    room(gap)
    page.drawText(text, { x: (PAGE.width - font.widthOfTextAtSize(text, size)) / 2, y, size, font })
    y -= gap
  }

  if (draft || layout.draft) center(DRAFT_NOTE, 11, bold, 22)
  if (layout.nationalHeader) {
    center('CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', 12, bold, 16)
    center('Độc lập - Tự do - Hạnh phúc', 12, bold, 26)
  }
  for (const line of wrap(clean(layout.title), bold, 14, width)) center(line, 14, bold, 20)
  y -= 10

  for (const row of layout.rows) {
    const label = wrap(clean(row.label), regular, SIZE, LABEL_WIDTH - 8)
    const value = wrap(clean(valueOf(row, values, service)), bold, SIZE, width - LABEL_WIDTH)
    const lines = Math.max(label.length, value.length)
    room(lines * LEAD + 6)
    label.forEach((l, i) => page.drawText(l, { x: MARGIN, y: y - i * LEAD, size: SIZE, font: regular }))
    value.forEach((l, i) => page.drawText(l, { x: MARGIN + LABEL_WIDTH, y: y - i * LEAD, size: SIZE, font: bold }))
    // A rule under the answer: where a blank form is filled by hand and where the typed value ends.
    const ruleY = y - (lines - 1) * LEAD - 3
    page.drawLine({ start: { x: MARGIN + LABEL_WIDTH, y: ruleY }, end: { x: MARGIN + width, y: ruleY }, thickness: 0.4, color: rgb(0.5, 0.5, 0.5) })
    y -= lines * LEAD + 6
  }
  return pdf.save()
}

/** Renders the blank template of a published procedure and stores it under `mau/<code>.pdf`. */
export async function storeBlank({ service, putFile }) {
  const bytes = await renderToKhai({ service, layout: await layoutFor(service) })
  await putFile(`mau/${service.identifier}.pdf`, Buffer.from(bytes), 'application/pdf')
}
