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
// Measures an OCR service (POST /read) on app/data/sample-papers: field accuracy and seconds per page.
// A field counts as right when its expected value appears verbatim (Unicode NFC, whitespace collapsed, diacritics kept) inside one OCR line.
// Usage: OCR_URL=http://127.0.0.1:18000 node scripts/eval-ocr.mjs [samples-dir]   Output: one JSON object on stdout.
// With --read-paper it runs the whole paper reader instead (OCR, then the model of LLM_URL/LLM_MODEL picks the lines) and scores the type and
// the fields it returns against expected.json: OCR_URL=... LLM_URL=... LLM_MODEL=... node scripts/eval-ocr.mjs --read-paper [samples-dir]
// With --vision it runs the reader of PAPER_PROVIDER=anthropic (Claude sees the photo, the server checks the answer against the OCR lines)
// on every sample and prints the right fields, the checked fields and the mean seconds per file. It needs ANTHROPIC_API_KEY and sends the
// sample photos to Anthropic; ANTHROPIC_DAILY_CALLS (default 2000, counted in this process) must be at least the number of samples:
// OCR_URL=... ANTHROPIC_API_KEY=... ANTHROPIC_DAILY_CALLS=100 node scripts/eval-ocr.mjs --vision [samples-dir]
// Samples marked "pending" in expected.json (photographed by the team) are skipped with a reminder on stderr.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const READ_PAPER = process.argv.includes('--read-paper')
const VISION = process.argv.includes('--vision')
const DIR = path.resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) || path.join(ROOT, 'app/data/sample-papers'))
const URL_BASE = process.env.OCR_URL || 'http://127.0.0.1:8000'
const TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.pdf': 'application/pdf' }

const sum = (list, key) => list.reduce((total, item) => total + item[key], 0)
const norm = (s) => s.normalize('NFC').replace(/\s+/g, ' ').trim()

async function read(file) {
  const body = fs.readFileSync(path.join(DIR, file))
  const started = performance.now()
  const res = await fetch(`${URL_BASE}/read?maxPages=2`, { method: 'POST', headers: { 'Content-Type': TYPES[path.extname(file)] }, body })
  const seconds = (performance.now() - started) / 1000
  if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`)
  return { seconds, ...(await res.json()) }
}

const all = JSON.parse(fs.readFileSync(path.join(DIR, 'expected.json'), 'utf8'))
for (const sample of all.filter((s) => s.pending)) console.error(`pending: ${sample.file} is not in ${path.relative(ROOT, DIR)} yet; the team photographs it (design 2026-11-16, section 6.7)`)
const kindOf = (sample) => sample.kind ?? 'paper'
const readable = all.filter((s) => !s.pending)

if (VISION) {
  if (!process.env.ANTHROPIC_API_KEY) {
    console.error('--vision needs ANTHROPIC_API_KEY (and sends the sample photos to Anthropic)')
    process.exit(2)
  }
  process.env.PAPER_PROVIDER = 'anthropic'
  const { readPages } = await import('../app/server/ocr.js')
  const { readWithVision } = await import('../app/server/paperVision.js')
  const { paperCatalog } = await import('../app/server/paperCatalog.js')
  const docTypes = JSON.parse(fs.readFileSync(path.join(ROOT, 'app/data/doc-types.json'), 'utf8'))
  const services = fs.readdirSync(path.join(ROOT, 'app/data/services')).filter((f) => f.endsWith('.jsonld')).map((f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'app/data/services', f), 'utf8')))
  const formCodes = fs.readdirSync(path.join(ROOT, 'app/data/forms')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -'.json'.length))
  const catalog = paperCatalog(docTypes, services, formCodes)
  const rows = []
  for (const sample of readable) {
    const row = { file: sample.file, kind: kindOf(sample), kindRight: false, fields: Object.keys(sample.fields).length, right: 0, checked: 0, wrong: [], missed: [], fellBack: false }
    const started = performance.now()
    try {
      const type = TYPES[path.extname(sample.file)]
      const buf = fs.readFileSync(path.join(DIR, sample.file))
      const { pages } = await readPages(buf, type, { maxPages: 2, allowBlank: true })
      const reading = await readWithVision({ buf, type, pages, docTypes: catalog })
      row.fellBack = reading === null // no key budget left, a model error or an answer that was not one valid reading
      // A paper of no catalogue type has server-made ids (f1, f2...), so its expected fields are keyed by the label printed.
      const key = sample.docType === 'giay-to-khac' ? (f) => norm(f.label) : (f) => f.id
      const got = new Map((reading?.fields ?? []).map((f) => [key(f), f]))
      row.kindRight = reading?.kind === kindOf(sample) && (kindOf(sample) !== 'paper' || reading.docType === sample.docType)
      row.checked = [...got.values()].filter((f) => f.checked).length
      for (const [id, value] of Object.entries(sample.fields)) {
        const field = got.get(sample.docType === 'giay-to-khac' ? norm(id) : id)
        if (!field) row.missed.push(id)
        else if (norm(field.value) === norm(value)) row.right++
        else row.wrong.push(id)
      }
    } catch (err) {
      row.error = err.message
      row.missed = Object.keys(sample.fields)
    }
    row.seconds = Math.round((performance.now() - started) / 10) / 100
    rows.push(row)
  }
  const total = sum(rows, 'fields')
  console.log(JSON.stringify({
    mode: 'vision',
    model: process.env.ANTHROPIC_MODEL ?? 'claude-haiku-5-5',
    kindAccuracy: Math.round((1000 * rows.filter((r) => r.kindRight).length) / rows.length) / 10,
    fieldAccuracy: Math.round((1000 * sum(rows, 'right')) / total) / 10,
    rightFields: sum(rows, 'right'),
    checkedFields: sum(rows, 'checked'),
    totalFields: total,
    meanSeconds: Math.round((100 * sum(rows, 'seconds')) / rows.length) / 100,
    fellBack: rows.filter((r) => r.fellBack).length,
    files: rows,
  }, null, 2))
  process.exit(0)
}

if (READ_PAPER) {
  const { readPages } = await import('../app/server/ocr.js')
  const { readPaper } = await import('../app/server/paperReader.js')
  const { localChat: chat } = await import('../app/server/agent.js')
  const docTypes = JSON.parse(fs.readFileSync(path.join(ROOT, 'app/data/doc-types.json'), 'utf8'))
  // The local reader only knows the kinds of doc-types.json: a declaration form and a photo that is no paper are for --vision.
  const samples = readable.filter((s) => kindOf(s) === 'paper' && docTypes.some((t) => t.code === s.docType))
  const rows = []
  for (const sample of samples) {
    const started = performance.now()
    const row = { file: sample.file, fields: Object.keys(sample.fields).length, right: 0, wrong: [], missed: [], dropped: 0, typeRight: false }
    try {
      const { pages } = await readPages(fs.readFileSync(path.join(DIR, sample.file)), TYPES[path.extname(sample.file)], { maxPages: 2 })
      const paper = await readPaper({ pages, docTypes, expected: null, chat })
      const got = new Map(paper.fields.map((f) => [f.id, f.value]))
      row.typeRight = paper.docType === sample.docType
      row.dropped = paper.dropped
      for (const [id, value] of Object.entries(sample.fields)) {
        if (!got.has(id)) row.missed.push(id)
        else if (norm(got.get(id)) === norm(value)) row.right++
        else row.wrong.push(id)
      }
    } catch (err) {
      row.error = err.message
      row.missed = Object.keys(sample.fields)
    }
    row.seconds = Math.round((performance.now() - started) / 10) / 100
    rows.push(row)
  }
  const total = sum(rows, 'fields')
  console.log(JSON.stringify({
    mode: 'read-paper',
    llm: { url: process.env.LLM_URL ?? 'http://ollama:11434/v1', model: process.env.LLM_MODEL ?? 'qwen3:4b-instruct' },
    typeAccuracy: Math.round((1000 * rows.filter((r) => r.typeRight).length) / rows.length) / 10,
    fieldAccuracy: Math.round((1000 * sum(rows, 'right')) / total) / 10,
    wrongFields: rows.reduce((n, r) => n + r.wrong.length, 0),
    files: rows,
  }, null, 2))
  process.exit(0)
}

const samples = readable.filter((s) => kindOf(s) === 'paper')
await read(samples[0].file) // warm-up: the first request pays for lazy allocations
const files = []
for (const sample of samples) {
  const result = await read(sample.file)
  const lines = result.pages.flatMap((page) => page.lines.map((line) => norm(line.text)))
  const ids = Object.keys(sample.fields)
  const right = ids.filter((id) => lines.some((line) => line.includes(norm(sample.fields[id]))))
  files.push({ file: sample.file, engine: result.engine, fields: ids.length, right: right.length, missed: ids.filter((id) => !right.includes(id)), pages: result.pages.length, seconds: result.seconds })
}
const group = (match) => {
  const part = files.filter((f) => match(f.file))
  return part.length ? Math.round((1000 * sum(part, 'right')) / sum(part, 'fields')) / 10 : null
}
console.log(JSON.stringify({
  engine: files[0].engine,
  fieldAccuracy: Math.round((1000 * sum(files, 'right')) / sum(files, 'fields')) / 10,
  plainAccuracy: group((f) => f.endsWith('.png') && !f.includes('-nghieng')),
  tiltedAccuracy: group((f) => f.includes('-nghieng')),
  pdfAccuracy: group((f) => f.endsWith('.pdf')),
  secondsPerPage: Math.round((100 * sum(files, 'seconds')) / sum(files, 'pages')) / 100,
  files,
}, null, 2))
