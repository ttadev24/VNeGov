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
import { safeDocHtml } from '../../lib/sheet.js'

let pdfLib
function pdfjs() {
  pdfLib ??= import('pdfjs-dist').then((m) => {
    if (!m.GlobalWorkerOptions.workerPort) {
      m.GlobalWorkerOptions.workerPort = new Worker(new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url), { type: 'module' })
    }
    return m
  })
  pdfLib.catch(() => { pdfLib = undefined })
  return pdfLib
}

export async function loadPdf(blob, signal) {
  const lib = await pdfjs()
  const task = lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) })
  signal?.addEventListener('abort', () => task.destroy())
  const doc = await task.promise
  const running = new Set()
  return {
    pages: doc.numPages,
    cancel: () => { for (const t of running) t.cancel() },
    destroy: () => task.destroy(),
    // Draws one page; resolves to the text of the text layer's spans in order (`.divs` holds the spans).
    async render(number, canvas, textBox, width) {
      const page = await doc.getPage(number)
      const base = page.getViewport({ scale: 1 })
      const viewport = page.getViewport({ scale: width / base.width })
      const ratio = window.devicePixelRatio || 1
      canvas.width = Math.floor(viewport.width * ratio)
      canvas.height = Math.floor(viewport.height * ratio)
      canvas.parentElement.style.aspectRatio = `${base.width} / ${base.height}`
      const job = page.render({ canvas, viewport, transform: ratio === 1 ? null : [ratio, 0, 0, ratio, 0, 0] })
      running.add(job)
      try { await job.promise } finally { running.delete(job) }
      if (!textBox) return Object.assign([], { divs: [] })
      textBox.replaceChildren()
      textBox.style.setProperty('--total-scale-factor', String(viewport.scale))
      const layer = new lib.TextLayer({ textContentSource: page.streamTextContent(), container: textBox, viewport })
      running.add(layer)
      try { await layer.render() } finally { running.delete(layer) }
      return Object.assign([...layer.textContentItemsStr], { divs: layer.textDivs })
    },
  }
}

const GONE = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'SVG', 'MATH', 'TEMPLATE', 'NOSCRIPT'])
const KEEP = new Set('P H1 H2 H3 H4 H5 H6 STRONG B EM I U S SUB SUP BR UL OL LI TABLE THEAD TBODY TR TH TD A IMG SPAN'.split(' '))
const CELL_ATTRS = ['colspan', 'rowspan']

// Second pass in the browser, on the parsed tree: only mammoth's tags and a few attributes survive; every other tag is unwrapped
// (its text stays), script-like ones are removed with their content. Ids and names go, so a bookmark cannot shadow a page global.
export function sanitizeDom(html) {
  const body = new DOMParser().parseFromString(String(html ?? ''), 'text/html').body
  for (const el of [...body.querySelectorAll('*')]) {
    const tag = el.tagName.toUpperCase()
    if (GONE.has(tag)) el.remove()
    else if (!KEEP.has(tag)) el.replaceWith(...el.childNodes)
    else {
      for (const { name } of [...el.attributes]) {
        const n = name.toLowerCase()
        const v = el.getAttribute(name).trim().toLowerCase()
        const ok =
          (tag === 'A' && n === 'href' && /^https?:/.test(v)) ||
          (tag === 'IMG' && ((n === 'src' && v.startsWith('data:image/')) || n === 'alt')) ||
          ((tag === 'TD' || tag === 'TH') && CELL_ATTRS.includes(n))
        if (!ok) el.removeAttribute(name)
      }
      if (tag === 'A') {
        el.setAttribute('rel', 'noopener noreferrer')
        el.setAttribute('target', '_blank')
        el.setAttribute('tabindex', '-1')
      }
    }
  }
  return body.innerHTML
}

// Which loader a source needs: the caller's word, else the file name, else the blob type, else its first bytes.
export async function kindOf(blob, { kind, name } = {}) {
  if (kind) return kind
  const ext = /\.(pdf|docx)$/i.exec(name ?? '')?.[1]?.toLowerCase()
  if (ext) return ext
  if (blob.type === 'application/pdf') return 'pdf'
  if (blob.type.includes('wordprocessingml')) return 'docx'
  const head = new Uint8Array(await blob.slice(0, 4).arrayBuffer())
  const sig = String.fromCharCode(...head)
  if (sig.startsWith('%PDF')) return 'pdf'
  if (sig.startsWith('PK')) return 'docx'
  return 'pdf'
}

export async function loadDocx(blob) {
  const mammoth = await import('mammoth/mammoth.browser.js')
  const api = mammoth.default ?? mammoth
  const { value } = await api.convertToHtml({ arrayBuffer: await blob.arrayBuffer() })
  return sanitizeDom(safeDocHtml(value))
}
