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
      await layer.render()
      return Object.assign([...layer.textContentItemsStr], { divs: layer.textDivs })
    },
  }
}

const DROPPED_ATTRS = new Set(['style', 'srcset', 'formaction'])
const GONE = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'SVG'])

// Second pass in the browser, on the parsed tree: the regex pass of safeDocHtml is not trusted alone.
export function sanitizeDom(html) {
  const body = new DOMParser().parseFromString(String(html ?? ''), 'text/html').body
  for (const el of [...body.querySelectorAll('*')]) {
    if (GONE.has(el.tagName.toUpperCase())) {
      el.remove()
      continue
    }
    for (const { name, value } of [...el.attributes]) {
      const n = name.toLowerCase()
      const v = value.trim().toLowerCase()
      if (n.startsWith('on') || DROPPED_ATTRS.has(n)) el.removeAttribute(name)
      else if (n === 'href' || n === 'src' || n === 'xlink:href') {
        const ok = /^https?:/.test(v) || (n === 'src' && el.tagName === 'IMG' && v.startsWith('data:image/'))
        if (!ok) el.removeAttribute(name)
      }
    }
  }
  return body.innerHTML
}

export async function loadDocx(blob) {
  const mammoth = await import('mammoth/mammoth.browser.js')
  const api = mammoth.default ?? mammoth
  const { value } = await api.convertToHtml({ arrayBuffer: await blob.arrayBuffer() })
  return sanitizeDom(safeDocHtml(value))
}
