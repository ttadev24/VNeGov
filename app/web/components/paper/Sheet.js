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
'use client'
import { useEffect, useRef, useState } from 'react'
import { api } from '../../lib/api.js'
import { markWords } from '../../lib/marks.js'
import { citizenCopy, placeCells } from '../../lib/sheet.js'
import { MarkAi, MarkKept, Seal } from './Marks.js'

const TINT = { ai: 'mark-ai', kept: 'mark-kept', approved: 'seal-tint' }

function Citizen({ title, cells, selected, onSelect }) {
  const rows = citizenCopy(cells)
  const all = cells.length > 0 && cells.every((c) => c.mark === 'approved')
  return (
    <div className="sheet-citizen">
      {all && <Seal date={cells.find((c) => c.date)?.date} />}
      <h3 className="sheet-title">{title}</h3>
      <p className="sheet-sample">Người mẫu</p>
      {rows.map((row, i) => {
        const cell = cells[i]
        const value = row.value || ' '
        return (
          <div
            key={row.id}
            className="sheet-row"
            role="button"
            tabIndex={0}
            data-selected={selected === row.id ? '' : undefined}
            onClick={() => onSelect?.(row.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onSelect?.(row.id)
              }
            }}
          >
            <span className="sheet-label">{row.label}{row.required ? ' *' : ''}</span>
            <span className="sheet-value">
              {cell.mark === 'ai' ? <MarkAi>{value}</MarkAi> : value}
              {cell.mark === 'kept' && <MarkKept edited={cell.edited} />}
            </span>
          </div>
        )
      })}
    </div>
  )
}

// Paints each placed cell onto the PDF's text spans or the DOCX's text nodes, in the cell's mark class.
function paintPdf(box, spans, placed, byId) {
  for (const el of box.querySelectorAll('[data-cell]')) {
    el.classList.remove('mark-ai', 'mark-kept', 'seal-tint')
    for (const a of ['data-cell', 'tabindex', 'role', 'aria-label']) el.removeAttribute(a)
  }
  for (const p of placed) {
    const cell = byId.get(p.id)
    for (let i = p.from.chunk; i <= p.to.chunk; i++) {
      const el = spans[i]
      if (!el || el.dataset.cell) continue
      el.classList.add(TINT[cell.mark] ?? 'mark-ai')
      el.dataset.cell = cell.id
      el.tabIndex = 0
      el.setAttribute('role', 'button')
      el.setAttribute('aria-label', cell.label)
    }
  }
}

function paintDoc(box, html, placed, byId) {
  box.innerHTML = html
  const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT)
  const nodes = []
  for (let n = walker.nextNode(); n; n = walker.nextNode()) nodes.push(n)
  const segs = new Map()
  for (const p of placed) {
    for (let c = p.from.chunk; c <= p.to.chunk; c++) {
      const len = nodes[c].data.length
      const s = c === p.from.chunk ? p.from.offset : 0
      const e = c === p.to.chunk ? p.to.offset + 1 : len
      if (e > s) segs.set(c, [...(segs.get(c) ?? []), { s, e, id: p.id }])
    }
  }
  for (const [c, list] of segs) {
    // From the end of the node, so earlier offsets stay valid; a span that overlaps a later one is dropped.
    let limit = Infinity
    for (const { s, e, id } of list.sort((a, b) => b.s - a.s)) {
      if (e > limit) continue
      limit = s
      const cell = byId.get(id)
      const mark = document.createElement('mark')
      mark.className = TINT[cell.mark] ?? 'mark-ai'
      mark.dataset.cell = id
      mark.tabIndex = 0
      mark.setAttribute('role', 'button')
      mark.setAttribute('aria-label', cell.label)
      const range = document.createRange()
      range.setStart(nodes[c], s)
      range.setEnd(nodes[c], e)
      range.surroundContents(mark)
    }
  }
}

function Original({ source, cells, size, selected, onSelect, setMissing }) {
  const box = useRef(null)
  const pdfRef = useRef({ spans: [], chunks: [] })
  const pick = useRef(onSelect)
  pick.current = onSelect
  const thumb = size === 'thumb'
  const [file, setFile] = useState(null)
  const [error, setError] = useState(false)
  const [drawn, setDrawn] = useState(0)

  useEffect(() => {
    let dead = false
    let doc
    const ctl = new AbortController()
    setFile(null)
    setError(false)
    setDrawn(0)
    setMissing([])
    pdfRef.current = { spans: [], chunks: [] }
    ;(async () => {
      try {
        const blob = await api(`/readings/${source.readingId}/source`)
        const src = await import('./sheetSource.js')
        if (source.kind === 'docx') {
          const html = await src.loadDocx(blob)
          if (!dead) setFile({ kind: 'docx', html })
        } else {
          doc = await src.loadPdf(blob, ctl.signal)
          if (dead) return doc.destroy()
          setFile({ kind: 'pdf', doc })
        }
      } catch {
        if (!dead) {
          setError(true)
          setMissing([])
        }
      }
    })()
    return () => {
      dead = true
      ctl.abort()
      doc?.destroy()
    }
  }, [source.readingId, source.kind])

  // PDF: draw the pages, then keep their text spans for painting.
  useEffect(() => {
    if (file?.kind !== 'pdf') return
    let dead = false
    ;(async () => {
      try {
        const width = thumb ? 160 : box.current.clientWidth || 600
        const chunks = []
        const spans = []
        const pages = thumb ? 1 : file.doc.pages
        for (let i = 0; i < pages; i++) {
          const page = box.current.children[i]
          const text = await file.doc.render(i + 1, page.querySelector('canvas'), thumb ? null : page.querySelector('.sheet-text'), width)
          if (dead) return
          chunks.push(...text)
          spans.push(...text.divs)
        }
        pdfRef.current = { spans, chunks }
        setDrawn((n) => n + 1)
      } catch {
        if (!dead) setError(true)
      }
    })()
    return () => {
      dead = true
      file.doc.cancel()
    }
  }, [file, thumb])

  const key = JSON.stringify(cells.map((c) => [c.id, c.label, c.quote, c.mark]))
  useEffect(() => {
    if (!file || thumb || error) return
    const byId = new Map(cells.map((c) => [c.id, c]))
    if (file.kind === 'pdf') {
      if (!drawn) return
      const { chunks, spans } = pdfRef.current
      const { placed, missing } = placeCells(cells, chunks)
      paintPdf(box.current, spans, placed, byId)
      setMissing(missing)
    } else {
      const walker = document.createTreeWalker(Object.assign(document.createElement('div'), { innerHTML: file.html }), NodeFilter.SHOW_TEXT)
      const chunks = []
      for (let n = walker.nextNode(); n; n = walker.nextNode()) chunks.push(n.data)
      const { placed, missing } = placeCells(cells, chunks)
      paintDoc(box.current, file.html, placed, byId)
      setMissing(missing)
    }
  }, [file, drawn, key, thumb, error])

  useEffect(() => {
    if (!box.current) return
    for (const el of box.current.querySelectorAll('[data-selected]')) el.removeAttribute('data-selected')
    if (selected == null) return
    const hit = [...box.current.querySelectorAll('[data-cell]')].filter((el) => el.dataset.cell === selected)
    for (const el of hit) el.setAttribute('data-selected', '')
    hit[0]?.scrollIntoView({ block: 'nearest' })
  }, [selected, drawn, key, file])

  if (error) {
    return (
      <div className="sheet-page">
        <p className="notice" role="alert">Không mở được tệp gốc</p>
        <ul className="sheet-fallback">{cells.map((c) => <li key={c.id}>{c.label}</li>)}</ul>
      </div>
    )
  }
  const pick1 = (e) => {
    const id = e.target.closest?.('[data-cell]')?.dataset.cell
    if (id != null && !thumb) pick.current?.(id)
  }
  const common = {
    ref: box,
    onClick: pick1,
    onKeyDown: (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        if (e.target.closest?.('[data-cell]')) e.preventDefault()
        pick1(e)
      }
    },
  }
  if (file?.kind === 'docx') return <div className="sheet-page sheet-doc" {...common} />
  if (file?.kind === 'pdf') {
    return (
      <div {...common}>
        {Array.from({ length: thumb ? 1 : file.doc.pages }, (_, i) => (
          <div className="sheet-page" key={i}>
            <canvas />
            {!thumb && <div className="sheet-text" />}
          </div>
        ))}
      </div>
    )
  }
  return <div className="sheet-page" aria-busy="true" />
}

export default function Sheet({ mode, title, source, cells = [], scanning = false, selected = null, onSelect, size = 'full' }) {
  const [missing, setMissing] = useState([])
  const thumb = size === 'thumb'
  const original = mode === 'original' && source
  const gone = original ? cells.filter((c) => missing.includes(c.id)) : []
  return (
    <div className="sheet" data-size={size} data-scanning={scanning ? '' : undefined}>
      <div className={scanning ? 'sheet-body sheet-scan' : 'sheet-body'}>
        {scanning && <p className="sheet-reading">Đang đọc</p>}
        {original ? (
          <Original source={source} cells={cells} size={size} selected={selected} onSelect={thumb ? undefined : onSelect} setMissing={setMissing} />
        ) : (
          <div className="sheet-page"><Citizen title={title} cells={cells} selected={selected} onSelect={thumb ? undefined : onSelect} /></div>
        )}
      </div>
      {gone.length > 0 && <p className="sheet-missing">Không thấy trong bản gốc: {gone.map((c) => c.label).join(', ')}</p>}
      <ul role="list" className="sr-only">
        {cells.map((c) => (
          <li key={c.id}>
            {c.label}: {markWords(c.mark, { edited: c.edited, date: c.date })}
            {gone.some((g) => g.id === c.id) ? ', không thấy trong bản gốc' : ''}
          </li>
        ))}
      </ul>
    </div>
  )
}
