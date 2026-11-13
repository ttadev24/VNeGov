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
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DIR = path.resolve(process.argv[2] || path.join(ROOT, 'app/data/sample-papers'))
const URL_BASE = process.env.OCR_URL || 'http://127.0.0.1:8000'
const TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.pdf': 'application/pdf' }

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
await read(samples[0].file) // warm-up: the first request pays for lazy allocations
const files = []
for (const sample of samples) {
  const result = await read(sample.file)
  const lines = result.pages.flatMap((page) => page.lines.map((line) => norm(line.text)))
  const ids = Object.keys(sample.fields)
  const right = ids.filter((id) => lines.some((line) => line.includes(norm(sample.fields[id]))))
  files.push({ file: sample.file, engine: result.engine, fields: ids.length, right: right.length, missed: ids.filter((id) => !right.includes(id)), pages: result.pages.length, seconds: result.seconds })
}
const sum = (list, key) => list.reduce((total, item) => total + item[key], 0)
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
