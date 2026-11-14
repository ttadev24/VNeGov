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
// Measures an OCR service (POST /read) on app/data/sample-papers: field accuracy and seconds per page.
// A field counts as right when its expected value appears verbatim (Unicode NFC, whitespace collapsed, diacritics kept) inside one OCR line.
// Usage: OCR_URL=http://127.0.0.1:18000 node scripts/eval-ocr.mjs [samples-dir]   Output: one JSON object on stdout.
// With --read-paper it runs the whole paper reader instead (OCR, then the model of LLM_URL/LLM_MODEL picks the lines) and scores the type and
// the fields it returns against expected.json: OCR_URL=... LLM_URL=... LLM_MODEL=... node scripts/eval-ocr.mjs --read-paper [samples-dir]
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const READ_PAPER = process.argv.includes('--read-paper')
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

const samples = JSON.parse(fs.readFileSync(path.join(DIR, 'expected.json'), 'utf8'))

if (READ_PAPER) {
  const { readPages } = await import('../app/server/ocr.js')
  const { readPaper } = await import('../app/server/paperReader.js')
  const { localChat: chat } = await import('../app/server/agent.js')
  const docTypes = JSON.parse(fs.readFileSync(path.join(ROOT, 'app/data/doc-types.json'), 'utf8'))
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
