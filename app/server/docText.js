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
import { Worker } from 'node:worker_threads'
import { createHash } from 'node:crypto'
import { ReadError } from './readErrors.js'

// Points. A wider horizontal gap between two items on one line is a table cell border and becomes " | ".
const CELL_GAP = 10
// Points. Items whose baselines differ by less are one line.
const LINE_TOL = 2
const WORKER_CODES = new Set(['no-text', 'encrypted', 'bad-file', 'too-many-pages'])
const MEMORY_POLL_MS = 50
// Measured: a worker needs about 100 MB to load the parser, and 30-page PDFs of 10 to 15 MB peak at 60 to 90 MB of growth,
// while a 1 MB decompression bomb grows the process by 2 GB.
const DEFAULT_MAX_MEMORY_MB = 768
const LARGEST_MAX_MEMORY_MB = 8192

/** READER_MAX_MEMORY_MB -> megabytes. A value that would fail every read (0, negative) or disable the cap (huge) gets the default. */
export function memoryCeilingMb(raw) {
  const mb = Number(raw)
  return Number.isFinite(mb) && mb > 0 && mb <= LARGEST_MAX_MEMORY_MB ? mb : DEFAULT_MAX_MEMORY_MB
}

/** A worker that ran out of heap needed more memory than a read may use, like the RSS ceiling; any other crash is an unreadable file. */
export function workerErrorCode(err) {
  return err?.code === 'ERR_WORKER_OUT_OF_MEMORY' ? 'too-heavy' : 'bad-file'
}

/** pdfjs text items of one page -> text lines, top to bottom, left to right. */
export function itemsToLines(items) {
  const its = items.filter((i) => typeof i.str === 'string' && i.str.length).map((i) => ({ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width }))
  its.sort((a, b) => b.y - a.y || a.x - b.x)
  const lines = []
  for (const it of its) {
    const last = lines.at(-1)
    if (last && Math.abs(last.y - it.y) < LINE_TOL) last.items.push(it)
    else lines.push({ y: it.y, items: [it] })
  }
  return lines.map((l) => {
    l.items.sort((a, b) => a.x - b.x)
    let out = ''
    let end = null
    for (const it of l.items) {
      if (end !== null) out += it.x - end > CELL_GAP ? ' | ' : it.x - end > 1 ? ' ' : ''
      out += it.s
      end = it.x + it.w
    }
    return out
  }).filter((line) => line.trim())
}

/** HTML from mammoth -> text lines: each table row becomes one line with cells joined by " | ", paragraphs and list items one line each. */
export function htmlToLines(html) {
  const dec = (s) => s.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim()
  const lines = []
  const re = /<table>([\s\S]*?)<\/table>|<li>([\s\S]*?)<\/li>|<(p|h\d)>([\s\S]*?)<\/\3>|<ol>([\s\S]*?)<\/ol>/g
  let m
  while ((m = re.exec(html))) {
    // Word's automatic numbering is not text, so an ordered list gets its numbers back here.
    if (m[5] !== undefined) {
      ;[...m[5].matchAll(/<li>([\s\S]*?)<\/li>/g)].forEach((li, i) => lines.push(`${i + 1}. ${dec(li[1])}`))
      continue
    }
    if (m[1] !== undefined) {
      // A vertically merged cell (rowspan) is repeated in the rows it covers, so every row keeps its columns aligned.
      const carry = [] // column index -> { text, left }
      for (const tr of m[1].match(/<tr>[\s\S]*?<\/tr>/g) ?? []) {
        const cells = [...tr.matchAll(/<t[dh]([^>]*)>([\s\S]*?)<\/t[dh]>/g)].map((c) => ({
          text: dec(c[2]), rowspan: Number(/rowspan="(\d+)"/.exec(c[1])?.[1] ?? 1), colspan: Number(/colspan="(\d+)"/.exec(c[1])?.[1] ?? 1),
        }))
        const out = []
        let col = 0
        const takeCarried = () => {
          while (carry[col]?.left > 0) { out.push(carry[col].text); carry[col].left--; col++ }
        }
        for (const c of cells) {
          takeCarried()
          out.push(c.text)
          if (c.rowspan > 1) carry[col] = { text: c.text, left: c.rowspan - 1 }
          col += c.colspan
        }
        takeCarried()
        lines.push(out.join(' | '))
      }
    } else if (m[2] !== undefined) lines.push(`- ${dec(m[2])}`)
    else lines.push(dec(m[4]))
  }
  return lines.filter((l) => l.replace(/[|\s]/g, ''))
}

const toResult = (kind, buffer, { pages, pageLines }) => {
  const lines = []
  pageLines.forEach((texts, i) => texts.forEach((text) => lines.push({ n: lines.length + 1, p: i + 1, text })))
  const text = lines.map((l) => l.text).join('\n')
  return { kind, pages, lines, text, sha256: createHash('sha256').update(buffer).digest('hex'), chars: text.length }
}

/**
 * Reads the text lines of an uploaded PDF or Word file in a worker thread. The worker shares the server's process, so the limits
 * are enforced from outside it: a V8 heap cap, a time limit, and a ceiling on how much the process memory (RSS) grows while it runs.
 * A hostile file can still take up to that ceiling, plus what it allocates within one poll interval, before the worker is stopped.
 * Rejects with a ReadError.
 */
export async function extractText(buffer, kind, { timeoutMs, maxPages }) {
  if (kind !== 'pdf' && kind !== 'docx') throw new TypeError(`Unknown document kind: ${kind}`)
  // An undefined delay would make setTimeout fire at once and turn every read into a timeout.
  if (!(timeoutMs > 0) || !(maxPages > 0)) throw new TypeError('extractText needs timeoutMs and maxPages')
  // The heap cap does not cover decoded PDF streams, which pdfjs keeps in ArrayBuffers outside the V8 heap.
  const maxGrowth = memoryCeilingMb(process.env.READER_MAX_MEMORY_MB) * 1024 * 1024
  // Fastify may hand over a Buffer that is a slice of a shared pool, so the worker gets its own copy and never the pool.
  const data = new Uint8Array(buffer)
  return new Promise((resolve, reject) => {
    const startRss = process.memoryUsage.rss()
    const worker = new Worker(new URL('./docTextWorker.js', import.meta.url), { resourceLimits: { maxOldGenerationSizeMb: 512 } })
    let settled = false
    const settle = (outcome) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      clearInterval(watch)
      worker.terminate()
      outcome()
    }
    const badFile = (cause) => settle(() => reject(Object.assign(new ReadError('bad-file'), { cause })))
    const timer = setTimeout(() => settle(() => reject(new ReadError('timeout', { seconds: timeoutMs / 1000 }))), timeoutMs)
    // shortcut: RSS is the whole process, so other requests' memory counts against this read; upgrade to a child process with its
    // own memory limit if reads are ever refused while the server is busy.
    const watch = setInterval(() => {
      const growth = process.memoryUsage.rss() - startRss
      if (growth <= maxGrowth) return
      const cause = new Error(`Text worker grew the process by ${Math.round(growth / 1048576)} MB, over the ceiling`)
      settle(() => reject(Object.assign(new ReadError('too-heavy'), { cause })))
    }, MEMORY_POLL_MS)
    watch.unref()
    worker.once('message', (msg) => {
      if (msg?.ok) {
        let result
        try {
          result = toResult(kind, buffer, msg)
        } catch (e) {
          badFile(e)
          return
        }
        settle(() => resolve(result))
      } else if (WORKER_CODES.has(msg?.code)) settle(() => reject(new ReadError(msg.code, msg.params)))
      else badFile(new Error(`Unexpected worker reply: ${JSON.stringify(msg)}`))
    })
    worker.once('error', (e) => settle(() => reject(Object.assign(new ReadError(workerErrorCode(e)), { cause: e }))))
    worker.once('messageerror', badFile)
    worker.once('exit', (code) => badFile(new Error(`Text worker exited with code ${code} before replying`)))
    worker.postMessage({ data, kind, maxPages }, [data.buffer])
  })
}
