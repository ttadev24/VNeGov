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
import { parentPort } from 'node:worker_threads'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import mammoth from 'mammoth'
import { itemsToLines, htmlToLines } from './docText.js'

class Refusal extends Error {
  constructor(code, params = {}) {
    super(code)
    this.code = code
    this.params = params
  }
}

async function pdfPages(data, maxPages) {
  const task = getDocument({ data, isEvalSupported: false, disableFontFace: true, verbosity: 0 })
  try {
    const doc = await task.promise
    if (doc.numPages > maxPages) throw new Refusal('too-many-pages', { pages: doc.numPages, max: maxPages })
    const pages = []
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p)
      const { items } = await page.getTextContent()
      pages.push(itemsToLines(items))
      page.cleanup()
    }
    return pages
  } finally {
    await task.destroy()
  }
}

export async function docxHtml(data) {
  // Images are dropped: an inline data: URL would be thousands of useless characters in front of the AI.
  const options = { convertImage: mammoth.images.imgElement(() => Promise.resolve({ src: '' })) }
  const { value } = await mammoth.convertToHtml({ buffer: Buffer.from(data.buffer, data.byteOffset, data.byteLength) }, options)
  return value
}

async function read({ data, kind, maxPages }) {
  try {
    const pageLines = kind === 'pdf' ? await pdfPages(data, maxPages) : [htmlToLines(await docxHtml(data))]
    if (!pageLines.flat().join('').replace(/\s/g, '')) return { ok: false, code: 'no-text', params: {} }
    return { ok: true, pages: pageLines.length, pageLines }
  } catch (e) {
    if (e instanceof Refusal) return { ok: false, code: e.code, params: e.params }
    // pdfjs raises PasswordException both when a password is needed (code 1) and when the given one is wrong (code 2).
    if (e?.name === 'PasswordException') return { ok: false, code: 'encrypted', params: {} }
    return { ok: false, code: 'bad-file', params: {} }
  }
}

// parentPort is null when a test imports this module on the main thread to check docxHtml.
parentPort?.once('message', async (msg) => parentPort.postMessage(await read(msg)))
