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
'use client'
import { useEffect, useRef, useState } from 'react'
import { api } from '../../lib/api.js'
import { markWords } from '../../lib/marks.js'
import { citizenCopy, placeCells } from '../../lib/sheet.js'
import { MarkAi, MarkKept, Seal } from './Marks.js'

const TINT = { ai: 'mark-ai', kept: 'mark-kept', approved: 'seal-tint' }

// The words a cell is known by: its label, then its mark in words when it has one.
const words = (c) => (c.mark ? markWords(c.mark, { edited: c.edited, date: c.date }) : '')
const nameOf = (c) => (c.mark ? `${c.label}, ${words(c)}` : c.label)

function Citizen({ title, cells, values, sample, selected, onSelect }) {
  const rows = sample
    ? citizenCopy(cells, { values })
    : cells.map(({ id, label, type, required }) => ({ id, label, type, required, value: typeof values?.[id] === 'string' ? values[id] : '' }))
  const all = cells.length > 0 && cells.every((c) => c.mark === 'approved')
  return (
    <div className="sheet-citizen">
      {all && <Seal date={cells.find((c) => c.date)?.date} />}
      <h3 className="sheet-title">{title}</h3>
      {sample && <p className="sheet-sample">Người mẫu</p>}
      {rows.map((row, i) => {
        const cell = cells[i]
        const value = row.value || ' '
        const live = onSelect
          ? {
              role: 'button',
              tabIndex: 0,
              'aria-pressed': selected === row.id,
              onClick: () => onSelect(row.id),
              onKeyDown: (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  onSelect(row.id)
                }
              },
            }
          : {}
        return (
          <div key={row.id} className="sheet-row" data-cell={row.id} data-selected={selected === row.id ? '' : undefined} {...live}>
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

// Wraps each placed cell's text in a <mark>, node by node, and says which cells got at least one.
// `nodeOf(chunk)` is the text node of a chunk; `lengths[chunk]` its length.
function wrapCells(placed, byId, nodeOf, lengths) {
  const segs = new Map()
  for (const p of placed) {
    for (let c = p.from.chunk; c <= p.to.chunk; c++) {
      const s = c === p.from.chunk ? p.from.offset : 0
      const e = c === p.to.chunk ? p.to.offset + 1 : lengths[c]
      if (e > s) segs.set(c, [...(segs.get(c) ?? []), { s, e, id: p.id }])
    }
  }
  const painted = new Set()
  for (const [c, list] of segs) {
    const node = nodeOf(c)
    if (!node) continue
    // From the end of the node, so earlier offsets stay valid; a span that overlaps a later one is dropped.
    let limit = Infinity
    for (const { s, e, id } of list.sort((a, b) => b.s - a.s)) {
      if (e > limit) continue
      limit = s
      const cell = byId.get(id)
      const mark = document.createElement('mark')
      mark.className = TINT[cell.mark] ?? 'sheet-plain'
      mark.dataset.cell = id
      if (cell.fresh) mark.dataset.fresh = ''
      mark.setAttribute('role', 'button')
      mark.setAttribute('aria-label', nameOf(cell))
      const range = document.createRange()
      range.setStart(node, s)
      range.setEnd(node, e)
      range.surroundContents(mark)
      painted.add(id)
    }
  }
  return painted
}

// A cell over several pieces of text has one Tab stop (its first piece); the pieces tell which cell is chosen.
function settle(box, selected) {
  const seen = new Set()
  for (const el of box.querySelectorAll('[data-cell]')) {
    if (el.classList.contains('sheet-row')) continue
    const id = el.dataset.cell
    el.tabIndex = seen.has(id) ? -1 : 0
    seen.add(id)
    el.setAttribute('aria-pressed', String(selected != null && id === String(selected)))
    if (selected != null && id === String(selected)) el.setAttribute('data-selected', '')
    else el.removeAttribute('data-selected')
  }
}

function paintPdf(box, spans, chunks, placed, byId) {
  for (const el of box.querySelectorAll('mark[data-cell]')) {
    const host = el.parentElement
    el.replaceWith(...el.childNodes)
    host.normalize()
  }
  const painted = wrapCells(placed, byId, (c) => (spans[c]?.firstChild?.nodeType === 3 ? spans[c].firstChild : null), chunks.map((t) => t.length))
  return placed.filter((p) => !painted.has(p.id)).map((p) => p.id)
}

function paintDoc(box, html, placed, byId) {
  box.innerHTML = html
  const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT)
  const nodes = []
  for (let n = walker.nextNode(); n; n = walker.nextNode()) nodes.push(n)
  const painted = wrapCells(placed, byId, (c) => nodes[c], nodes.map((n) => n.data.length))
  return placed.filter((p) => !painted.has(p.id)).map((p) => p.id)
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
  const { readingId, blob: given, name, kind } = source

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
        const blob = given ?? (await api(`/readings/${readingId}/source`, { signal: ctl.signal }))
        const src = await import('./sheetSource.js')
        if ((await src.kindOf(blob, { kind, name })) === 'docx') {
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
  }, [readingId, given, name, kind])

  // PDF: draw the pages, then keep their text spans for painting; draw again when the sheet's width changes (the stage resizes it).
  useEffect(() => {
    if (file?.kind !== 'pdf') return
    let dead = false
    let gen = 0
    let last = 0
    let timer
    const draw = async () => {
      const mine = ++gen
      file.doc.cancel()
      try {
        const width = thumb ? 160 : box.current.clientWidth || 600
        last = width
        const chunks = []
        const spans = []
        const pages = thumb ? 1 : file.doc.pages
        for (let i = 0; i < pages; i++) {
          const page = box.current.children[i]
          const text = await file.doc.render(i + 1, page.querySelector('canvas'), thumb ? null : page.querySelector('.sheet-text'), width)
          if (dead || mine !== gen) return
          chunks.push(...text)
          spans.push(...text.divs)
        }
        pdfRef.current = { spans, chunks }
        setDrawn((n) => n + 1)
      } catch {
        if (!dead && mine === gen) setError(true)
      }
    }
    draw()
    const watch = thumb
      ? null
      : new ResizeObserver(() => {
          if (Math.abs(box.current.clientWidth - last) <= 8) return
          clearTimeout(timer)
          timer = setTimeout(draw, 150)
        })
    watch?.observe(box.current)
    return () => {
      dead = true
      clearTimeout(timer)
      watch?.disconnect()
      file.doc.cancel()
    }
  }, [file, thumb])

  const key = JSON.stringify(cells.map((c) => [c.id, c.label, c.quote, c.mark, c.edited, c.date, c.fresh]))
  useEffect(() => {
    if (!file || error) return
    if (thumb) {
      if (file.kind === 'docx') box.current.innerHTML = file.html
      return
    }
    const byId = new Map(cells.map((c) => [c.id, c]))
    let placed, missing, lost
    if (file.kind === 'pdf') {
      if (!drawn) return
      const { chunks, spans } = pdfRef.current
      ;({ placed, missing } = placeCells(cells, chunks))
      lost = paintPdf(box.current, spans, chunks, placed, byId)
    } else {
      const walker = document.createTreeWalker(Object.assign(document.createElement('div'), { innerHTML: file.html }), NodeFilter.SHOW_TEXT)
      const chunks = []
      for (let n = walker.nextNode(); n; n = walker.nextNode()) chunks.push(n.data)
      ;({ placed, missing } = placeCells(cells, chunks))
      lost = paintDoc(box.current, file.html, placed, byId)
    }
    setMissing([...missing, ...lost])
  }, [file, drawn, key, thumb, error])

  useEffect(() => {
    if (!box.current || thumb) return
    settle(box.current, selected)
    box.current.querySelector('[data-selected]')?.scrollIntoView({ block: 'nearest' })
  }, [selected, drawn, key, file, thumb])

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

// source: { readingId } (a saved reading) or { blob, name? } (a local file); `kind` ('pdf' or 'docx') is read from the name or bytes when absent.
// Citizen mode: `values` ({ [cellId]: string }) fills the rows; `sample` (default true) adds the sample person and its label.
export default function Sheet({ mode, title, source, cells = [], values, sample = true, scanning = false, selected = null, onSelect, size = 'full' }) {
  const [missing, setMissing] = useState([])
  const thumb = size === 'thumb'
  const original = mode === 'original' && source
  const gone = original ? cells.filter((c) => missing.includes(c.id)) : []
  // A thumbnail is a picture: out of the Tab order and the reader's tree.
  const still = thumb ? { inert: true, 'aria-hidden': 'true' } : {}
  return (
    <div className="sheet" data-size={size} data-scanning={scanning ? '' : undefined} {...still}>
      <div className={scanning ? 'sheet-body sheet-scan' : 'sheet-body'}>
        <p className="sheet-reading" role="status">{scanning ? 'Đang đọc' : ''}</p>
        {original ? (
          <Original source={source} cells={cells} size={size} selected={selected} onSelect={thumb ? undefined : onSelect} setMissing={setMissing} />
        ) : (
          <div className="sheet-page">
            <Citizen title={title} cells={cells} values={values} sample={sample} selected={selected} onSelect={thumb ? undefined : onSelect} />
          </div>
        )}
      </div>
      {gone.length > 0 && <p className="sheet-missing">Không thấy trong bản gốc: {gone.map((c) => c.label).join(', ')}</p>}
      {!thumb && (
        <ul role="list" className="sr-only">
          {cells.map((c) => (
            <li key={c.id}>
              {c.mark ? `${c.label}: ${words(c)}` : c.label}
              {gone.some((g) => g.id === c.id) ? ', không thấy trong bản gốc' : ''}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
