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
import { readFile } from 'node:fs/promises'
import { PDFDocument } from 'pdf-lib'
import fontkit from '@pdf-lib/fontkit'
import { wrap } from './documents.js'

const FONT_PATH = process.env.FONT_PATH ?? '/usr/share/fonts/truetype/noto/NotoSerif-Regular.ttf'
const FONT_BOLD_PATH = process.env.FONT_BOLD_PATH ?? FONT_PATH.replace(/Regular\.ttf$/, 'Bold.ttf')
const PAGE = { width: 595.28, height: 841.89 }
const MARGIN = 56
const SIZE = 10.5
const LEAD = 15
// The package keeps these names in manifest.yaml; the layout check allows `nguon/<name>.pdf`.
const slugOf = (s) => String(s).toLowerCase().replace(/[^a-z0-9.-]+/g, '-').replace(/^[^a-z0-9]+/, '').slice(0, 60)

// One PDF with the cited articles of a law, in the order of the law. It is an excerpt made from the knowledge base, not the
// official file, and says so; the official text stays at `law.source_url`.
export async function lawPdf(law, articles) {
  const pdf = await PDFDocument.create()
  pdf.registerFontkit(fontkit)
  pdf.setTitle(`${law.number} ${law.title}`)
  pdf.setCreationDate(new Date(0)) // fixed, so the same input gives the same bytes
  pdf.setModificationDate(new Date(0))
  const [regular, bold] = await Promise.all([
    pdf.embedFont(await readFile(FONT_PATH), { subset: true }),
    pdf.embedFont(await readFile(FONT_BOLD_PATH), { subset: true }),
  ])
  const width = PAGE.width - 2 * MARGIN
  let page = pdf.addPage([PAGE.width, PAGE.height])
  let y = PAGE.height - MARGIN
  const line = (text, font = regular, size = SIZE) => {
    if (y < MARGIN) { page = pdf.addPage([PAGE.width, PAGE.height]); y = PAGE.height - MARGIN }
    page.drawText(text, { x: MARGIN, y, size, font })
    y -= LEAD
  }
  const block = (text, font = regular, size = SIZE) => {
    for (const para of String(text).split('\n')) for (const l of wrap(para, font, size, width)) line(l, font, size)
  }
  block(`${law.number}: ${law.title}`, bold, 13)
  block(`Cơ quan ban hành: ${law.issuer}. Có hiệu lực từ ${law.effective_from}.`)
  block(`Bản trích các điều được thủ tục này dẫn, VNeGov lập từ cơ sở dữ liệu pháp luật. Văn bản gốc: ${law.source_url}`)
  y -= LEAD
  for (const a of articles) {
    block(a.number == null ? a.title : `Điều ${a.number}. ${a.title}`, bold)
    block(a.text)
    y -= LEAD / 2
  }
  return Buffer.from(await pdf.save())
}

// `nguon/<law>.pdf` for every law the procedure cites. Cited ids that are not in the knowledge base are skipped here:
// the layer check has already refused them.
export async function sourcePdfs(ids, articles, laws) {
  const cited = articles.filter((a) => ids.includes(a.id) && a.law_slug)
  const files = new Map()
  for (const slug of [...new Set(cited.map((a) => a.law_slug))].sort()) {
    const law = laws.find((l) => l.slug === slug)
    if (!law) continue
    const own = cited.filter((a) => a.law_slug === slug).sort((a, b) => (a.number ?? 1e9) - (b.number ?? 1e9))
    files.set(`nguon/${slugOf(slug)}.pdf`, await lawPdf(law, own))
  }
  return files
}
