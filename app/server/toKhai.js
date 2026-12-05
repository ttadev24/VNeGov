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

// Every field a layout prints: the rows of a generic layout, the lines, rows and table cells of an official one.
function fieldsOf(layout) {
  const out = (layout.rows ?? []).map((r) => r.field)
  for (const b of layout.blocks ?? []) {
    for (const seg of b.row ?? (b.line === undefined ? [] : [b])) out.push(...(seg.fields ?? []))
    for (const r of b.table?.rows ?? []) for (const cell of r.fields ?? []) out.push(...cell)
  }
  return out
}

/** The value fields of a layout, ids only: what a confirmed paper must hold for the form to come out prefilled. `@` rows are the system's. */
export const formFieldIds = (layout) => [...new Set(fieldsOf(layout).filter((f) => f && !f.startsWith('@')))]

// Control characters would stop the font encoder; a newline in a value is one space on the form.
export const clean = (text) => String(text ?? '').replace(/[\p{C}]/gu, ' ')

// A row's field is a fieldId or `docType.field` read from `values`; `@provider` reads the procedure's receiving agency.
const valueOf = (row, values, service) => {
  if (!row.field) return ''
  if (row.field === '@provider') return service.provider ?? ''
  return values[row.field] ?? ''
}

const joined = (fields = [], values) => clean(fields.map((f) => values[f] ?? '').filter((v) => String(v).trim()).join(', '))

// The words of `text` that fit in `width`, and the rest.
function fitFirst(text, font, size, width) {
  const words = text.split(/\s+/).filter(Boolean)
  let line = ''
  let i = 0
  for (; i < words.length; i++) {
    const next = line ? `${line} ${words[i]}` : words[i]
    if (font.widthOfTextAtSize(next, size) > width) break
    line = next
  }
  return [line, words.slice(i).join(' ')]
}

const WIDTH = PAGE.width - 2 * MARGIN
const NOTE_SIZE = 7
const DOTS = { thickness: 0.6, dashArray: [0.6, 2.4], color: rgb(0.3, 0.3, 0.3) }

// Where the next line goes, page by page.
class Pen {
  constructor(pdf, [regular, bold]) {
    Object.assign(this, { pdf, regular, bold })
    this.newPage()
  }

  newPage() {
    this.page = this.pdf.addPage([PAGE.width, PAGE.height])
    this.y = PAGE.height - MARGIN
  }

  room(need) {
    if (this.y - need < MARGIN) this.newPage()
  }

  text(text, x, y, { font = this.regular, size = SIZE } = {}) {
    if (text) this.page.drawText(text, { x, y, size, font })
    return x + font.widthOfTextAtSize(text, size)
  }

  center(text, size, font, gap) {
    this.room(gap)
    this.text(text, (PAGE.width - font.widthOfTextAtSize(text, size)) / 2, this.y, { font, size })
    this.y -= gap
  }

  dots(from, to, y) {
    if (to - from > 4) this.page.drawLine({ start: { x: from, y }, end: { x: to, y }, ...DOTS })
  }

  rule(from, to, y) {
    this.page.drawLine({ start: { x: from, y }, end: { x: to, y }, thickness: 0.6 })
  }

  // A label and its note number raised after it, as the annex prints "Nơi cư trú: ⁽²⁾".
  label(x, y, label, note, font = this.regular) {
    const end = this.text(label, x, y, { font })
    return note ? this.text(note, end + 1, y + 4, { size: NOTE_SIZE }) : end
  }

  box(x, y) {
    this.page.drawRectangle({ x, y: y - 1, width: 9, height: 9, borderWidth: 0.6, borderColor: rgb(0, 0, 0) })
    return x + 9
  }

  // Lines of dots across the page holding what did not fit before them; `at least` lines even when nothing is left.
  more(rest, atLeast = 0) {
    const lines = rest ? wrap(rest, this.bold, SIZE, WIDTH - 8) : []
    for (let i = 0; i < Math.max(atLeast, lines.length); i++) {
      this.room(LEAD)
      this.dots(MARGIN, MARGIN + WIDTH, this.y - 2)
      if (lines[i]) this.text(lines[i], MARGIN + 4, this.y + 1, { font: this.bold })
      this.y -= LEAD
    }
  }
}

// One label with its dotted answer between x0 and x1 on the current line; returns the words of the value that did not fit.
function segment(pen, seg, x0, x1, values) {
  const end = seg.line ? pen.label(x0, pen.y, seg.line, seg.note, seg.bold ? pen.bold : pen.regular) : x0
  pen.dots(end + 3, x1, pen.y - 2)
  const [first, rest] = fitFirst(joined(seg.fields, values), pen.bold, SIZE, x1 - end - 10)
  pen.text(first, end + 6, pen.y + 1, { font: pen.bold })
  return rest
}

function paragraph(pen, text, { font = pen.regular, size = SIZE, lead = LEAD, indent = 0 } = {}) {
  const [first, rest] = fitFirst(clean(text), font, size, WIDTH - indent)
  const lines = [first, ...(rest ? wrap(rest, font, size, WIDTH) : [])]
  lines.forEach((line, i) => {
    pen.room(lead)
    pen.text(line, MARGIN + (i ? 0 : indent), pen.y, { font, size })
    pen.y -= lead
  })
}

function table(pen, { head, rows }, values) {
  const first = WIDTH * 0.32
  const widths = [first, ...head.slice(1).map(() => (WIDTH - first) / (head.length - 1))]
  const xs = widths.map((_, i) => MARGIN + widths.slice(0, i).reduce((s, w) => s + w, 0))
  const row = (height, draw) => {
    pen.room(height)
    widths.forEach((width, i) => pen.page.drawRectangle({ x: xs[i], y: pen.y - height, width, height, borderWidth: 0.6, borderColor: rgb(0, 0, 0) }))
    draw(pen.y - LEAD + 3)
    pen.y -= height
  }
  row(LEAD + 6, (y) => head.forEach((t, i) => pen.text(t, xs[i] + (widths[i] - pen.bold.widthOfTextAtSize(t, SIZE)) / 2, y, { font: pen.bold })))
  for (const r of rows) {
    const cells = head.slice(1).map((_, i) => wrap(joined(r.fields?.[i], values), pen.bold, SIZE, widths[i + 1] - 8))
    const lines = Math.max(r.lines ?? 1, ...cells.map((c) => c.length))
    row(lines * LEAD + 6, (y) => {
      pen.label(xs[0] + 4, y, r.label, r.note)
      cells.forEach((cell, i) => cell.forEach((line, k) => pen.text(line, xs[i + 1] + 4, y - k * LEAD, { font: pen.bold })))
    })
  }
  pen.y -= LEAD
}

function signatures(pen, parties) {
  const centers = parties.length === 1 ? [0.75] : parties.map((_, i) => 0.45 + 0.35 * i)
  pen.room(LEAD * 2 + 64)
  parties.forEach(({ title, hint }, i) => {
    const cx = MARGIN + WIDTH * centers[i]
    pen.text(title, cx - pen.bold.widthOfTextAtSize(title, SIZE) / 2, pen.y, { font: pen.bold })
    pen.text(hint, cx - pen.regular.widthOfTextAtSize(hint, 10) / 2, pen.y - LEAD, { size: 10 })
    pen.dots(cx - 60, cx + 60, pen.y - LEAD - 56)
  })
  pen.y -= LEAD * 2 + 64
}

function copies(pen, note) {
  pen.room(LEAD * 2 + 12)
  pen.rule(MARGIN, MARGIN + 160, pen.y + 4)
  pen.y -= 10
  let x = pen.label(MARGIN, pen.y, 'Đề nghị cấp bản sao', note)
  x = pen.box(pen.text(': Có ', x, pen.y) + 1, pen.y)
  pen.box(pen.text(', Không ', x, pen.y) + 1, pen.y)
  pen.y -= LEAD
  pen.text('Số lượng:.......bản', MARGIN, pen.y)
  pen.y -= LEAD
}

// The blocks of an official layout (app/data/forms/<code>.json), drawn in the order of the annex.
function drawBlocks(pen, blocks, values) {
  for (const b of blocks) {
    if (b.row) {
      pen.room(LEAD)
      const part = WIDTH / b.row.length
      const rest = b.row.map((seg, i) => segment(pen, seg, MARGIN + i * part, MARGIN + (i + 1) * part - 4, values)).filter(Boolean)
      pen.y -= LEAD
      pen.more(rest.join('; '))
    } else if (b.line !== undefined) {
      pen.room(LEAD)
      const rest = segment(pen, b, MARGIN + (b.indent ?? 0), MARGIN + WIDTH, values)
      pen.y -= LEAD
      pen.more(rest, b.more)
    } else if (b.heading) {
      paragraph(pen, b.heading, { font: pen.bold })
    } else if (b.text && b.align === 'right') {
      pen.room(LEAD)
      pen.text(b.text, MARGIN + WIDTH - pen.regular.widthOfTextAtSize(b.text, SIZE), pen.y)
      pen.y -= LEAD
    } else if (b.text) {
      paragraph(pen, b.text, { indent: b.indent ?? 0 })
    } else if (b.table) {
      table(pen, b.table, values)
    } else if (b.sign) {
      signatures(pen, b.sign)
    } else if (b.copies) {
      copies(pen, b.copies)
    }
  }
}

function drawNotes(pen, notes) {
  pen.newPage()
  const end = pen.text('Chú thích:', MARGIN, pen.y, { font: pen.bold })
  pen.rule(MARGIN, end, pen.y - 2)
  pen.y -= LEAD
  for (const note of notes) paragraph(pen, note, { size: 10.5, lead: 14, indent: 24 })
}

// Where the template was copied from and what amended it, so whoever holds the paper can check it against the original.
function drawSource(pen, { title, pages = [], url, amendedBy }) {
  const small = { size: 8.5, lead: 11 }
  pen.room(small.lead * 3 + 20)
  pen.y -= 4
  pen.rule(MARGIN, MARGIN + 160, pen.y)
  pen.y -= 14
  paragraph(pen, `Nguồn mẫu: ${title}, trang ${pages.join('–')}: ${url}`, small)
  if (!amendedBy) return
  paragraph(pen, `Điều chỉnh theo ${amendedBy.title}: ${amendedBy.url}`, small)
  for (const point of amendedBy.points ?? []) paragraph(pen, `- ${point}`, small)
}

// A generic layout: one label and its answer per row, the label in a column on the left.
function drawRows(pen, layout, values, service) {
  for (const row of layout.rows) {
    const label = wrap(clean(row.label), pen.regular, SIZE, LABEL_WIDTH - 8)
    const value = wrap(clean(valueOf(row, values, service)), pen.bold, SIZE, WIDTH - LABEL_WIDTH)
    const lines = Math.max(label.length, value.length)
    pen.room(lines * LEAD + 6)
    label.forEach((l, i) => pen.text(l, MARGIN, pen.y - i * LEAD))
    value.forEach((l, i) => pen.text(l, MARGIN + LABEL_WIDTH, pen.y - i * LEAD, { font: pen.bold }))
    // A rule under the answer: where a blank form is filled by hand and where the typed value ends.
    const ruleY = pen.y - (lines - 1) * LEAD - 3
    pen.page.drawLine({ start: { x: MARGIN + LABEL_WIDTH, y: ruleY }, end: { x: MARGIN + WIDTH, y: ruleY }, thickness: 0.4, color: rgb(0.5, 0.5, 0.5) })
    pen.y -= lines * LEAD + 6
  }
}

/**
 * One A4 PDF of the declaration form. Nothing is kept: the bytes go back to the caller and the values stay in memory.
 * `values` is empty for the blank template. A layout with `blocks` is the official annex form; one marked `draft` (the
 * generic list of fields) always carries the draft note.
 */
export async function renderToKhai({ service, layout, values = {}, draft = false }) {
  const pdf = await PDFDocument.create()
  pdf.setTitle(clean(layout.title))
  pdf.setCreationDate(new Date(0)) // fixed, so the same input gives the same bytes
  pdf.setModificationDate(new Date(0))
  const pen = new Pen(pdf, await embedFonts(pdf))

  if (draft || layout.draft) pen.center(DRAFT_NOTE, 11, pen.bold, 22)
  // The annex's boxes for the photos of the two sides, beside the national header.
  if (layout.photos) {
    layout.photos.forEach((mark, i) => {
      const x = i ? MARGIN + WIDTH - 72 : MARGIN
      pen.page.drawRectangle({ x, y: pen.y - 70, width: 72, height: 80, borderWidth: 0.6, borderColor: rgb(0, 0, 0) })
      pen.text(mark, x + 36 - pen.regular.widthOfTextAtSize(mark, 10) / 2, pen.y - 32, { size: 10 })
    })
  }
  if (layout.nationalHeader) {
    pen.center('CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', 12, pen.bold, 16)
    const motto = 'Độc lập - Tự do - Hạnh phúc'
    const half = pen.bold.widthOfTextAtSize(motto, 12) / 2
    pen.rule(PAGE.width / 2 - half, PAGE.width / 2 + half, pen.y - 4)
    pen.center(motto, 12, pen.bold, 26)
  }
  for (const line of wrap(clean(layout.title), pen.bold, 14, WIDTH)) pen.center(line, 14, pen.bold, 20)
  pen.y -= 10

  if (layout.blocks) drawBlocks(pen, layout.blocks, values)
  else drawRows(pen, layout, values, service)
  if (layout.notes?.length) drawNotes(pen, layout.notes)
  if (layout.source?.url) drawSource(pen, layout.source)
  return pdf.save()
}

/** Renders the blank template of a published procedure and stores it under `mau/<code>.pdf`. */
export async function storeBlank({ service, putFile }) {
  const bytes = await renderToKhai({ service, layout: await layoutFor(service) })
  await putFile(`mau/${service.identifier}.pdf`, Buffer.from(bytes), 'application/pdf')
}
