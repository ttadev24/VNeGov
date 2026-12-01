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
import { Check, PencilSimple, Trash, ArrowUUpLeft, X } from '@phosphor-icons/react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { api } from '../../../lib/api.js'
import { afterDecision, allDecided, decisionBody, firstOpen, editedValue, listApplyBody, listCells, progress } from '../../../lib/suggestionList.js'
import { confirm, nextKey, readerHttpMessage, reject, sayAgain, undo } from '../../../lib/reader.js'

/** The fields of a step a citizen reads; Task 8's papers pass their own through `fields` or replace the editor. */
export const STEP_FIELDS = [
  { key: 'title', label: 'Tiêu đề', max: 120, required: true },
  { key: 'note', label: 'Ghi chú (không bắt buộc)', max: 300 },
]
const STATE = { ai: 'AI đề xuất', kept: 'Đã giữ', edit: 'Đã sửa và giữ', drop: 'Đã bỏ' }

function StepText({ value }) {
  return <>{value.title}{value.note ? <small className="sg-note">{value.note}</small> : null}</>
}

// Text boxes for the editable keys of an item; a key left empty stays out of the value.
function TextEdit({ value, fields, onSave, onCancel }) {
  const id = useId()
  const first = useRef(null)
  const [draft, setDraft] = useState(() => Object.fromEntries(fields.map((f) => [f.key, value[f.key] ?? ''])))
  useEffect(() => { first.current?.focus() }, [])
  const bad = fields.some((f) => f.required && !draft[f.key].trim())
  const save = () => {
    if (bad) return
    const next = editedValue(value, fields, draft)
    onSave(next)
  }
  return (
    <div className="cell-edit" onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onCancel() } }}>
      {fields.map((f, i) => (
        <div className="field" key={f.key}>
          <label htmlFor={`${id}-${f.key}`}>{f.label}</label>
          <input ref={i === 0 ? first : undefined} id={`${id}-${f.key}`} type="text" maxLength={f.max} value={draft[f.key]}
            onChange={(e) => setDraft((d) => ({ ...d, [f.key]: e.target.value }))}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.keyCode !== 229) { e.preventDefault(); save() } }} />
        </div>
      ))}
      <p className="cell-actions">
        <button type="button" className="btn btn-primary" aria-disabled={bad ? 'true' : undefined} onClick={save}>Lưu</button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>Hủy</button>
        {bad && <span className="reader-why">Cần nhập {fields.find((f) => f.required && !draft[f.key].trim()).label.toLowerCase()}</span>}
      </p>
    </div>
  )
}

/**
 * A stored reading of `kind` ('steps' or 'papers') as a list of cards, each kept, edited or dropped. A decision is sent
 * as it is made, one request per item; the last one applies the reading by itself and calls `onApplied(result, kept, context)`.
 * Props: `code` (procedure), `readingId`, `kind`, `context` (what /apply merges into: { steps } or { documentsRequired }),
 * `label` (name of the list), `render(item, value, cell)` (the card's text, default shows a step), `fields` (editable
 * text keys, default a step's title and note) or `editor({ value, onSave, onCancel })` to replace the editor,
 * `onProgress({ left, total })`, `wait` (a sentence while applying must wait, or null), `onGone()` (the reading is gone,
 * applied elsewhere, or dropped here). Keys: arrows move, Enter keeps, E edits, Delete drops.
 */
export default function SuggestionList({ code, readingId, kind, context, label, render, fields = STEP_FIELDS, editor, onProgress, wait, onApplied, onGone }) {
  const box = useRef(null)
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
  const [applied, setApplied] = useState(false)
  const [asking, setAsking] = useState(false)
  const [dropping, setDropping] = useState(false)
  const [dropError, setDropError] = useState(null)
  const base = `/designer/services/${encodeURIComponent(code)}/readings/${encodeURIComponent(readingId)}`

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  const setDecisions = (next) => {
    now.current = next
    setDecisionsState(next)
  }

  useEffect(() => {
    let current = true
    setLoadError(null)
    api(base).then(
      (r) => {
        if (!current) return
        if (r.kind !== kind) return onGone()
        const saved = r.decisions ?? {}
        confirmed.current = { ...saved }
        setDecisions(saved)
        setSelected(firstOpen(r.items, saved) ?? r.items[0]?.key ?? null)
        setReading(r)
      },
      (e) => {
        if (!current) return
        if (e.status === 404 || e.status === 409) return onGone()
        setLoadError(readerHttpMessage(e))
      },
    )
    return () => { current = false }
  }, [base, again])

  const items = reading?.items ?? []
  const keys = items.map((i) => i.key)
  const cells = useMemo(() => listCells(items, decisions), [reading, decisions])
  const count = progress(items, decisions)
  const done = reading !== null && items.length > 0 && allDecided(items, decisions)
  const locked = applied || applying
  const valueOf = (item) => (decisions[item.key]?.action === 'edit' ? decisions[item.key].value : item.value)
  const nameOf = (item) => String(valueOf(item).title ?? valueOf(item).name ?? '')
  const kept = cells.filter((c) => c.mark !== null).length

  useEffect(() => { if (reading) onProgress?.({ left: count.left, total: count.total }) }, [reading, count.left, count.total])

  // One request per item at a time; the next decision of the same item waits for the one before it.
  function save(key, decision, name) {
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
        if (e.status === 404 || e.status === 409) return onGone()
        setError(`Chưa lưu được «${name}»: ${readerHttpMessage(e)}`)
        // Only the last decision of an item settles what it shows.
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

  async function dismiss() {
    setDropping(true)
    setDropError(null)
    try {
      await api(`${base}/dismiss`, { method: 'POST' })
      if (mounted.current) onGone()
    } catch (e) {
      if (!mounted.current) return
      if (e.status === 404 || e.status === 409) return onGone()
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
    save(item.key, next[item.key], nameOf(item))
    const to = afterDecision(items, next, item.key)
    if (to) setSelected(to)
    box.current?.focus({ preventScroll: true })
  }
  const keep = (item, value = valueOf(item)) => decide(item, (d) => confirm(item, d, value), `Đã giữ ${value.title ?? value.name ?? ''}`)
  const drop = (item) => decide(item, (d) => reject(item.key, d), `Đã bỏ ${nameOf(item)}`)
  const takeBack = (item) => decide(item, (d) => undo(item.key, d), `Đã hoàn tác ${nameOf(item)}`)

  function onKeys(e) {
    if (locked || e.ctrlKey || e.altKey || e.metaKey || e.nativeEvent.isComposing || e.keyCode === 229) return
    if (e.target.closest('input, textarea, select, button, a, [contenteditable]')) return
    const own = { ArrowUp: 'up', ArrowDown: 'down', Enter: 'keep', e: 'edit', E: 'edit', Delete: 'drop', Backspace: 'drop' }[e.key]
    const picked = items.find((i) => i.key === selected)
    if (!own || !picked) return
    e.preventDefault()
    if (own === 'up' || own === 'down') return setSelected(nextKey(keys, picked.key, own))
    if (decisions[picked.key]) return
    if (own === 'keep') keep(picked)
    else if (own === 'edit') setEditing(true)
    else drop(picked)
  }

  // The apply starts by itself once the last item is decided and every save has landed, and waits while the assistant is writing.
  useEffect(() => {
    if (!done || inflight > 0 || wait || applying || applyError || applied || inFlight.current) return
    inFlight.current = true
    setApplying(true)
    ;(async () => {
      try {
        const result = await api(`${base}/apply`, { method: 'POST', body: listApplyBody({ items: reading.items, decisions: now.current, context }) })
        if (!mounted.current) return
        setApplied(true)
        onApplied(result, kept, context)
      } catch (e) {
        if (!mounted.current) return
        if (e.status === 404 || e.status === 409) return onGone()
        setApplyError({ message: readerHttpMessage(e), list: e.status === 422 ? (e.errors ?? []).map(String) : [] })
      } finally {
        inFlight.current = false
        if (mounted.current) setApplying(false)
      }
    })()
  }, [done, inflight, wait, applying, applyError, applied])

  return (
    <section className="sg" aria-label={label}>
      <div className="reader-head">
        <p className="cell-count" role="status">{reading ? count.text : ''}</p>
        {asking ? (
          <span className="cell-actions">
            <span role="alert">Bỏ lần đọc này? Các mục chưa áp dụng sẽ mất.</span>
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
          <div ref={box} className="sg-box" tabIndex={0} aria-label={`${label}. Phím mũi tên chọn, Enter giữ, E sửa, Delete bỏ`} onKeyDown={onKeys}>
            <ol className="sg-list">
              {items.map((item, at) => {
                const cell = cells[at]
                const d = decisions[item.key]
                const state = !d ? 'ai' : d.action === 'reject' ? 'drop' : cell.edited ? 'edit' : 'kept'
                const on = item.key === selected
                return (
                  <li key={item.key} className="sg-card" data-key={item.key} data-state={state} data-selected={on || undefined} aria-current={on || undefined}
                    onClick={() => { if (!locked && !on) { setEditing(false); setSelected(item.key) } }}>
                    <p className="sg-text">
                      <span className={state === 'ai' ? 'mark-ai' : state === 'drop' ? 'sg-struck' : 'mark-kept'}>{render ? render(item, cell.value, cell) : <StepText value={cell.value} />}</span>
                      <span className="chip sg-state" data-tone={state === 'ai' ? 'warn' : state === 'drop' ? 'muted' : 'ok'}>{STATE[state]}</span>
                    </p>
                    {on && !locked && (editing ? (
                      editor ? editor({ value: cell.value, onSave: (v) => keep(item, v), onCancel: () => { setEditing(false); box.current?.focus({ preventScroll: true }) } })
                        : <TextEdit value={cell.value} fields={fields} onSave={(v) => keep(item, v)} onCancel={() => { setEditing(false); box.current?.focus({ preventScroll: true }) }} />
                    ) : (
                      <p className="cell-actions">
                        {!d && <button type="button" className="btn btn-primary" aria-keyshortcuts="Enter" onClick={() => keep(item)}><Check aria-hidden="true" />Giữ<kbd aria-hidden="true">⏎</kbd></button>}
                        {state !== 'drop' && <button type="button" className="btn" aria-keyshortcuts="E" onClick={() => setEditing(true)}><PencilSimple aria-hidden="true" />Sửa<kbd aria-hidden="true">E</kbd></button>}
                        {!d && <button type="button" className="btn btn-ghost" aria-keyshortcuts="Delete" onClick={() => drop(item)}><Trash aria-hidden="true" />Bỏ<kbd aria-hidden="true">⌫</kbd></button>}
                        {d && <button type="button" className="btn btn-ghost" onClick={() => takeBack(item)}><ArrowUUpLeft aria-hidden="true" />Hoàn tác</button>}
                      </p>
                    ))}
                  </li>
                )
              })}
            </ol>
          </div>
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
