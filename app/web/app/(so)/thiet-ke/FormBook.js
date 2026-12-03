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
import { X } from '@phosphor-icons/react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import Sheet from '../../../components/paper/Sheet.js'
import { useLargeText } from '../../../components/LargeTextContext.js'
import { api } from '../../../lib/api.js'
import {
  afterDecision, allDecided, bookCells, bookMode, decisionBody, firstOpen, linkPath, progress,
} from '../../../lib/formBook.js'
import { applyBody, confirm, confirmBlock, liveFlags, nextKey, readerHttpMessage, reject, renumberErrors, sayAgain, undo } from '../../../lib/reader.js'
import CellBar from './CellBar.js'
import { layoutRect } from '../../../lib/zoom.js'

// The width of the tab's content below which the two pages become one (DESIGN.md, Narrow window). A 1440px window leaves the
// tab about 1090px, so 1100 would show one page on a laptop; each page still has about 440px at 960.
const NARROW = 960
const NO_LINK = { d: null, seen: true }
const cellOf = (box, id) => (box ? [...box.querySelectorAll('[data-cell]')].find((el) => el.dataset.cell === String(id)) : null)
const rectOf = (el) => el.getClientRects()[0] ?? el.getBoundingClientRect()

function useWidth(ref) {
  const [width, setWidth] = useState(Infinity)
  useLayoutEffect(() => {
    const watch = new ResizeObserver(() => setWidth(ref.current?.clientWidth ?? Infinity))
    watch.observe(ref.current)
    setWidth(ref.current.clientWidth)
    return () => watch.disconnect()
  }, [ref])
  return width
}

function Book({ code, context, resume, onApply, onClose, onGone, onProgress, wait, title }) {
  const root = useRef(null)
  const heading = useRef(null)
  const pages = useRef(null)
  const left = useRef(null)
  const right = useRef(null)
  const mounted = useRef(true)
  const inFlight = useRef(false)
  const now = useRef({})
  const confirmed = useRef({})
  const chain = useRef(new Map())
  const seq = useRef(new Map())
  const [again, setAgain] = useState(0)
  const [reading, setReading] = useState(null)
  const [loadError, setLoadError] = useState(null)
  const [decisions, setDecisionsState] = useState({})
  const [selected, setSelected] = useState(null)
  const [editing, setEditing] = useState(false)
  const [inflight, setInflight] = useState(0)
  const [error, setError] = useState(null)
  const [said, setSaid] = useState('')
  const [applying, setApplying] = useState(false)
  const [applyError, setApplyError] = useState(null)
  const [asking, setAsking] = useState(false)
  const [dropping, setDropping] = useState(false)
  const [dropError, setDropError] = useState(null)
  const [applied, setApplied] = useState(null)
  const [side, setSide] = useState('original')
  const [link, setLink] = useState(NO_LINK)
  const width = useWidth(root)
  const big = useLargeText()
  const mode = bookMode({ narrow: width < NARROW, bigText: big })
  const base = `/designer/services/${encodeURIComponent(code)}/readings/${encodeURIComponent(resume)}`

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  // Focus moves to the heading when nobody is working elsewhere: after the page loads on its own, or from the button that opened the book.
  useEffect(() => {
    const at = document.activeElement
    if (!at || at === document.body || at.closest('.form-tab')) heading.current?.focus()
  }, [])

  const setDecisions = (next) => {
    now.current = next
    setDecisionsState(next)
  }

  // The reading is fetched when the screen opens, and again on «Thử lại».
  useEffect(() => {
    let current = true
    setLoadError(null)
    api(base).then(
      (r) => {
        if (!current) return
        const saved = r.decisions ?? {}
        confirmed.current = { ...saved }
        setDecisions(saved)
        setSelected(firstOpen(r.items, saved) ?? r.items.find((i) => i.kind === 'field')?.key ?? null)
        setReading(r)
      },
      (e) => {
        if (!current) return
        // Applied or dropped elsewhere: nothing to retry.
        if (e.status === 404 || e.status === 409) return (onGone ?? onClose)()
        setLoadError(readerHttpMessage(e))
      },
    )
    return () => { current = false }
  }, [base, again])

  const items = useMemo(() => (reading ? liveFlags(reading.items, decisions) : []), [reading, decisions])
  const fields = items.filter((i) => i.kind === 'field')
  const keys = fields.map((i) => i.key)
  const cells = useMemo(() => bookCells(items, decisions), [items, decisions])
  const count = progress(items, decisions)
  const done = reading !== null && allDecided(items, decisions)
  const picked = fields.find((i) => i.key === selected) ?? null
  const valueOf = (item) => (decisions[item.key]?.action === 'edit' ? decisions[item.key].value : item.value)
  const locked = applied !== null || applying
  const kept = fields.filter((i) => decisions[i.key]?.action !== 'reject').length

  useEffect(() => { if (reading) onProgress?.({ left: count.left, total: count.total }) }, [reading, count.left, count.total])

  // One request per cell at a time; the next decision of the same cell waits for the one before it.
  function save(key, decision, label) {
    const n = (seq.current.get(key) ?? 0) + 1
    seq.current.set(key, n)
    setInflight((c) => c + 1)
    const run = async () => {
      try {
        await api(`${base}/decisions/${encodeURIComponent(key)}`, { method: 'PUT', body: decisionBody(decision) })
        if (decision) confirmed.current[key] = decision
        else delete confirmed.current[key]
      } catch (e) {
        if (!mounted.current) return
        if (e.status === 404 || e.status === 409) return (onGone ?? onClose)()
        setError(`Chưa lưu được ô «${label}»: ${readerHttpMessage(e)}`)
        // Only the last decision of a cell settles what it shows: an earlier one that failed is overtaken by it.
        if (seq.current.get(key) === n) {
          const rest = { ...now.current }
          delete rest[key]
          setDecisions(confirmed.current[key] ? { ...rest, [key]: confirmed.current[key] } : rest)
        }
      } finally {
        if (mounted.current) setInflight((c) => c - 1)
      }
    }
    chain.current.set(key, (chain.current.get(key) ?? Promise.resolve()).then(run))
  }

  // The reading is dropped on the server; only then does the tab go back to the citizen's copy of the draft.
  async function dismiss() {
    setDropping(true)
    setDropError(null)
    try {
      await api(`${base}/dismiss`, { method: 'POST' })
      if (mounted.current) onClose()
    } catch (e) {
      if (!mounted.current) return
      if (e.status === 404 || e.status === 409) return (onGone ?? onClose)()
      setDropError(readerHttpMessage(e))
      setAsking(false)
      setDropping(false)
    }
  }

  function decide(item, change, text) {
    const next = change(now.current)
    setDecisions(next)
    setEditing(false)
    setError(null)
    setApplyError(null)
    setSaid((prev) => sayAgain(prev, `${text}. ${progress(items, next).text}`))
    save(item.key, next[item.key], valueOf(item).label)
    const to = afterDecision(items, next, item.key)
    if (to) setSelected(to)
    pages.current?.focus({ preventScroll: true })
  }
  const keep = (item, value = valueOf(item)) => {
    const why = confirmBlock(item, value)
    if (why) return setSaid((prev) => sayAgain(prev, why))
    decide(item, (d) => confirm(item, d, value), `Đã giữ ${value.label}`)
  }
  const drop = (item) => decide(item, (d) => reject(item.key, d), `Đã bỏ ${valueOf(item).label}`)
  const takeBack = (item) => decide(item, (d) => undo(item.key, d), `Đã hoàn tác ${valueOf(item).label}`)

  function onKeys(e) {
    if (locked || e.ctrlKey || e.altKey || e.metaKey || e.nativeEvent.isComposing || e.keyCode === 229) return
    if (e.target.closest('input, textarea, select, button, a, [contenteditable]')) return
    const own = { ArrowUp: 'up', ArrowDown: 'down', Enter: 'keep', e: 'edit', E: 'edit', Delete: 'drop', Backspace: 'drop' }[e.key]
    if (!own || !picked) return
    e.preventDefault()
    if (own === 'up' || own === 'down') return setSelected(nextKey(keys, picked.key, own))
    // A cell reached with Tab and not chosen yet is chosen by the key itself; nothing is decided on one the person has not seen chosen.
    const focused = e.target.closest?.('[data-cell]')?.dataset.cell
    if (focused && focused !== picked.key && keys.includes(focused)) return setSelected(focused)
    if (decisions[picked.key]) return
    if (own === 'keep') keep(picked)
    else if (own === 'edit') setEditing(true)
    else drop(picked)
  }

  // The apply starts by itself once the last cell is decided and every save has landed, and waits while the assistant is writing.
  useEffect(() => {
    if (!done || inflight > 0 || wait || applying || applyError || applied || inFlight.current) return
    inFlight.current = true
    setApplying(true)
    const send = async () => {
      try {
        const result = await api(`${base}/apply`, { method: 'POST', body: applyBody({ items: reading.items, decisions: now.current, context }) })
        if (mounted.current) {
          setApplied(result)
        }
        return result
      } catch (e) {
        if (e.status === 404 || e.status === 409) {
          if (mounted.current) (onGone ?? onClose)()
          return null
        }
        // A 422 lists what the server refused, in its own words; anything else is said the way the rest of the screen says it.
        if (mounted.current) setApplyError({ message: readerHttpMessage(e), list: e.status === 422 ? renumberErrors(e.errors ?? [], reading.items) : [] })
        return null
      } finally {
        inFlight.current = false
        if (mounted.current) setApplying(false)
      }
    }
    onApply(code, send, () => mounted.current, kept)
  }, [done, inflight, wait, applying, applyError, applied])

  // The link between the chosen cell on the two pages, drawn again when the choice, the scroll or the size changes.
  const draw = () => {
    const box = pages.current
    if (mode !== 'two' || !box || !picked || applied) return setLink((l) => (l === NO_LINK ? l : NO_LINK))
    const a = cellOf(left.current, picked.key)
    const b = cellOf(right.current, picked.key)
    const seen = Boolean(a) && picked.quoteStatus !== 'missing'
    // The path is drawn under the page zoom, in lengths before it (DESIGN.md section 4, Scale).
    const d = seen && b ? linkPath(layoutRect(rectOf(a)), layoutRect(rectOf(b)), layoutRect(box.getBoundingClientRect())) : null
    setLink((l) => (l.d === d && l.seen === seen ? l : { d, seen }))
  }
  useEffect(() => {
    draw()
    const box = pages.current
    if (mode !== 'two' || !box) return
    let frame = 0
    const redraw = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(draw)
    }
    const size = new ResizeObserver(redraw)
    size.observe(box)
    // The original paints its marks after the file is drawn, and the pages scroll inside their own boxes.
    const paint = new MutationObserver(redraw)
    paint.observe(box, { childList: true, subtree: true })
    box.addEventListener('scroll', redraw, true)
    window.addEventListener('scroll', redraw, true)
    return () => {
      cancelAnimationFrame(frame)
      size.disconnect()
      paint.disconnect()
      box.removeEventListener('scroll', redraw, true)
      window.removeEventListener('scroll', redraw, true)
    }
  }, [mode, picked, applied, cells, reading, width])

  const originalSheet = (
    <Sheet mode="original" source={{ readingId: resume }} cells={cells.original} selected={selected} onSelect={(id) => { setEditing(false); setSelected(id) }} />
  )
  const citizenSheet = (
    <Sheet mode="citizen" title={title} cells={cells.citizen} selected={selected} onSelect={(id) => { setEditing(false); setSelected(id) }} />
  )
  const front = (
    <>
      {mode === 'one' && (
        <div className="book-side" role="group" aria-label="Trang đang xem">
          <button type="button" className="btn" aria-pressed={side === 'original'} onClick={() => setSide('original')}>Bản gốc</button>
          <button type="button" className="btn" aria-pressed={side === 'citizen'} onClick={() => setSide('citizen')}>Bản người dân</button>
        </div>
      )}
      <div ref={pages} className="book-pages" data-mode={mode} role="group" aria-label="Tờ khai: bản gốc và bản người dân sẽ điền" tabIndex={-1} onKeyDown={onKeys}>
        {(mode === 'two' || side === 'original') && (
          <div ref={left} className="book-page">
            {mode === 'two' && <h4>Bản gốc</h4>}
            {originalSheet}
          </div>
        )}
        {(mode === 'two' || side === 'citizen') && (
          <div ref={right} className="book-page">
            {mode === 'two' && <h4>Bản người dân sẽ điền</h4>}
            {citizenSheet}
          </div>
        )}
        {mode === 'two' && <svg className="book-link" aria-hidden="true">{link.d && <path d={link.d} />}</svg>}
      </div>
      {!locked && picked && (
        <CellBar item={picked} value={valueOf(picked)} decision={decisions[picked.key]} flags={picked.flags} unseen={(!link.seen && mode === 'two') || picked.quoteStatus === 'missing'}
          editing={editing} onEditing={(on) => { setEditing(on); if (!on) pages.current?.focus({ preventScroll: true }) }} onKeep={() => keep(picked)} onEdit={(value) => keep(picked, value)}
          onDrop={() => drop(picked)} onUndo={() => takeBack(picked)} progress={count} />
      )}
    </>
  )

  return (
    <section ref={root} className="book" aria-labelledby="book-title">
      <div className="reader-head">
        <h3 id="book-title" ref={heading} tabIndex={-1}>Đọc từ tài liệu</h3>
        {asking ? (
          <span className="cell-actions">
            <span role="alert">Bỏ lần đọc này? Các ô chưa áp dụng sẽ mất.</span>
            <button type="button" className="btn btn-sm btn-danger" disabled={dropping} onClick={dismiss}>Bỏ</button>
            <button type="button" className="btn btn-sm btn-ghost" disabled={dropping} onClick={() => setAsking(false)}>Giữ lại</button>
          </span>
        ) : <button type="button" className="btn btn-ghost" disabled={locked} onClick={() => setAsking(true)}>Bỏ lần đọc này</button>}
      </div>
      <span className="sr-only" role="status">{said}</span>
      {loadError ? (
        <div className="error" role="alert">
          <p><X aria-hidden="true" /> {loadError}</p>
          <p><button type="button" className="btn" onClick={() => setAgain((n) => n + 1)}>Thử lại</button></p>
        </div>
      ) : !reading ? <p className="reader-wait">Đang mở lần đọc…</p> : (
        <>
          {front}
          {dropError && <p className="reader-error" role="alert"><X aria-hidden="true" /> {dropError}</p>}
          {error && <p className="reader-error" role="alert"><X aria-hidden="true" /> {error}</p>}
          {done && wait && !applied && <p className="reader-wait" role="status">{wait}</p>}
          {applying && <p className="reader-wait" role="status">Đang áp dụng…</p>}
          {applyError && (
            <div className="error" role="alert">
              <p><X aria-hidden="true" /> {applyError.message}</p>
              {applyError.list.length > 0 && <ul>{applyError.list.map((e, i) => <li key={i}>{e}</li>)}</ul>}
              <p><button type="button" className="btn" onClick={() => setApplyError(null)}>Thử áp dụng lại</button></p>
            </div>
          )}
        </>
      )}
    </section>
  )
}

/**
 * A reading kept under `resume`, reviewed on two pages: the original and the citizen's copy. Each decision is saved as it is
 * made, and the last one applies what was kept to the draft by itself. `wait` is why applying must wait (the assistant is
 * writing the procedure), or null. `onGone` is called when the reading no longer exists or was already applied or dropped.
 */
export default Book
