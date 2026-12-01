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
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const APP_NM = path.join(ROOT, 'app/node_modules')
const { PDFDocument } = await import(path.join(APP_NM, 'pdf-lib/cjs/index.js'))
const OUT = path.join(ROOT, 'app/eval/docs')

// Scanned: one page that is only a picture of qt1, rendered beforehand with ghostscript into edge-scan-page.png.
{
  const pdf = await PDFDocument.create()
  const png = await pdf.embedPng(fs.readFileSync(path.join(OUT, 'edge-scan-page.png')))
  const page = pdf.addPage([595.28, 841.89])
  page.drawImage(png, { x: 0, y: 0, width: 595.28, height: 841.89 })
  fs.writeFileSync(path.join(OUT, 'edge-scan.pdf'), await pdf.save())
}

// Empty: a page with nothing on it.
{
  const pdf = await PDFDocument.create()
  pdf.addPage([595.28, 841.89])
  fs.writeFileSync(path.join(OUT, 'edge-empty.pdf'), await pdf.save())
}

for (const f of ['edge-scan.pdf', 'edge-empty.pdf']) console.log(f, fs.statSync(path.join(OUT, f)).size)
