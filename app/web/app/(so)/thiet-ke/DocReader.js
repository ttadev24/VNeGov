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
import { Check, X } from '@phosphor-icons/react'
import { useEffect, useId, useReducer, useRef, useState } from 'react'
import { api } from '../../../lib/api.js'
import {
  QUOTE, READER_IDLE, applyBody, canApply, confirm, confirmClean, doneSentence, emptySentence, excerptRef, itemAtLine,
  keptFields, litLines, liveFlags, nextKey, readerHttpMessage, readerReducer, reject, renumberErrors, sayAgain, showResultNow, tabStop, undo,
} from '../../../lib/reader.js'
import { FieldCard } from './ReaderCards.js'
import SourceText from './SourceText.js'

const UNIT = 'trường'
const NOTHING = new Set()
const SKELETONS = [1, 2, 3]
const TABS = [['text', 'Văn bản'], ['result', 'Kết quả']]
// The same width as the CSS rule that shows one pane at a time.
const NARROW = '(max-width: 1023px)'
const announcement = (item, number) => `Đã đọc ${UNIT} ${number}: ${item.value.label}`

function Tabs({ tab, setTab }) {
  const move = (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    const next = tab === 'text' ? 'result' : 'text'
    setTab(next)
    e.currentTarget.querySelector(`#reader-tab-${next}`).focus()
  }
  return (
    <div role="tablist" aria-label="Văn bản và kết quả" onKeyDown={move}>
      {TABS.map(([id, label]) => (
        <button key={id} id={`reader-tab-${id}`} type="button" role="tab" aria-selected={tab === id} aria-controls={`reader-pane-${id}`}
          tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)}>{label}</button>
      ))}
    </div>
  )
}

/**
 * A reading of the form kept under `resume` (its id), the one «Rà tiếp» reopens: its text beside the fields read from it, for
 * the officer to confirm and apply. Reading a new file is the assistant's job, so this screen never starts one. `wait` is why
 * applying must wait (the assistant is writing the procedure), or null.
 */
export default function DocReader({ code, context, onClose, onApply, resume, wait = null }) {
  const heading = useRef(null)
  // Two readers could be on one page, so the hint's id is made per screen.
  const keysId = `${useId()}-keys`
  const [state, dispatch] = useReducer(readerReducer, READER_IDLE)
  const [again, setAgain] = useState(0)
  const [tab, setTab] = useState('text')
  const shownResult = useRef(false)
  const [decisions, setDecisions] = useState({})
  const [selected, setSelected] = useState(null)
  const [editing, setEditing] = useState(null)
  // A card picked from a lit source line is focused once the result pane is shown. State, not a ref: picking the card
  // that is already selected changes nothing else, and the focus must still happen.
  const [focusKey, setFocusKey] = useState(null)
  // The card focused last is the list's one Tab stop.
  const [stopKey, setStopKey] = useState(null)
  // Bumped to open the source at the selected card's lines on a narrow screen, even when that card was already selected.
  const [seek, setSeek] = useState(0)
  const back = useRef(null)
  // Said once in the polite line after a decision undid something the person did not touch.
  const [notice, setNotice] = useState('')
  // Cards holding an unsaved draft, which bulk confirm must not touch.
  const [drafts, setDrafts] = useState(NOTHING)
  const [applying, setApplying] = useState(false)
  const [applyError, setApplyError] = useState(null)
  // A second click before the first apply has re-rendered must not send a second request.
  const inFlight = useRef(false)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  // The narrow layout moves to the results by itself once, for the first card or an empty result, and on every error.
  useEffect(() => {
    if (!showResultNow({ status: state.status, items: state.items.length, shown: shownResult.current })) return
    shownResult.current = true
    // Focus in the pane about to hide would be lost. An error also empties the cards, so "Về thẻ" may already have gone
    // and taken focus to the body; either way the heading takes it, right above the alert.
    const text = document.getElementById('reader-pane-text')
    const lost = document.activeElement === document.body || text?.contains(document.activeElement)
    if (matchMedia(NARROW).matches && lost) heading.current?.focus()
    setTab('result')
  }, [state.items.length, state.status])

  useEffect(() => {
    if (!focusKey) return
    document.getElementById(`reader-card-${focusKey}`)?.focus()
    setFocusKey(null)
  }, [focusKey])

  // The pressed "Xem trong văn bản" went away with its pane; "Về thẻ" takes focus without undoing the scroll to the lines.
  useEffect(() => { if (seek) back.current?.focus({ preventScroll: true }) }, [seek])

  // The reading is fetched when the screen opens, and again on «Thử lại».
  useEffect(() => {
    let current = true
    api(`/designer/services/${encodeURIComponent(code)}/readings/${encodeURIComponent(resume)}`).then(
      (r) => { if (current) dispatch({ t: 'restore', id: r.id, name: r.name, pages: r.pages, lines: r.lines, items: r.items }) },
      (e) => { if (current) dispatch({ t: 'error', code: 'reading-failed', message: readerHttpMessage(e) }) },
    )
    return () => { current = false }
  }, [resume, again])

  // Until the reading is here, and when it could not be fetched, there is nothing to split into text and cards.
  const opening = state.status === 'idle' || (state.status === 'error' && !state.id)
  // The button that opened the screen is hidden with its column, so focus goes to the heading.
  useEffect(() => { heading.current?.focus() }, [])
  const count = state.items.length
  const numbers = state.items.map((_, i) => i + 1)
  const latest = count ? announcement(state.items.at(-1), count) : ''
  const done = state.status === 'done'
  const keys = state.items.map((item) => item.key)
  const tabAt = tabStop(keys, stopKey)

  // The end of a reading is said once by the polite line, which no pane hides.
  useEffect(() => {
    if (done) setNotice(doneSentence({ count, unit: UNIT }))
  }, [done])
  // The cards' flags as they stand after the person's changes: a duplicate label renamed or dropped no longer counts.
  const cards = liveFlags(state.items, decisions)
  const picked = state.items.find((i) => i.key === selected)
  const pickedAt = state.items.indexOf(picked)
  const lit = picked ? litLines(picked) : NOTHING

  // Cards are decided only once the reading is done; until then an item can still be replaced.
  const decide = (change, said = '') => {
    setNotice((n) => (said ? sayAgain(n, said) : ''))
    setDecisions(change(decisions))
    setApplyError(null)
  }
  const say = (text) => setNotice((n) => sayAgain(n, text))
  const handlersOf = (item) => {
    // `said` comes from a key pressed on the card itself, where focus stays and nothing else tells what happened.
    const settle = (value, said) => decide((d) => confirm(item, d, value), said)
    return {
      onSelect: () => setSelected(item.key),
      onStop: () => setStopKey(item.key),
      onMove: (direction) => {
        const to = nextKey(keys, item.key, direction)
        if (to !== item.key) document.getElementById(`reader-card-${to}`)?.focus()
      },
      onSay: say,
      onSeek: () => showSource(item.key),
      onEditing: (on) => setEditing((key) => (on ? item.key : key === item.key ? null : key)),
      onPending: (on) => setDrafts((keys) => {
        if (on === keys.has(item.key)) return keys
        const next = new Set(keys)
        if (on) next.add(item.key)
        else next.delete(item.key)
        return next
      }),
      onConfirm: settle,
      onEdit: settle,
      onReject: (said) => decide((d) => reject(item.key, d), said),
      onUndo: () => decide((d) => undo(item.key, d)),
    }
  }
  function pick(n) {
    const key = picked && lit.has(n) ? picked.key : itemAtLine(state.items, n)
    if (!key) return
    setSelected(key)
    setTab('result')
    setFocusKey(key)
  }
  // Narrow screens only (the button is hidden from 1024px): the source tab, scrolled to the card's lit lines.
  function showSource(key) {
    setSelected(key)
    setTab('text')
    setSeek((n) => n + 1)
  }
  function backToCard() {
    setTab('result')
    setFocusKey(picked.key)
  }
  // The apply buttons are drawn only when a page took the screen to apply into.
  const applies = done && count > 0 && Boolean(onApply)
  const held = new Set([...drafts, ...(editing ? [editing] : [])])
  const cleaned = applies ? confirmClean(cards, decisions, held) : decisions
  const bulk = Object.keys(cleaned).filter((key) => !(key in decisions)).length
  const keptCount = keptFields(state.items, decisions).length
  const gate = applying
    ? { ok: false, reason: 'Đang áp dụng…' }
    : wait ? { ok: false, reason: wait }
    : canApply({ state, decisions, held: held.size })

  function confirmAll() {
    if (bulk && !applying) decide(() => cleaned, `Đã xác nhận ${bulk} mục khớp và không có cờ`)
  }

  function apply() {
    if (!gate.ok || inFlight.current) return
    inFlight.current = true
    setApplying(true)
    setApplyError(null)
    const url = `/designer/services/${encodeURIComponent(code)}/readings/${encodeURIComponent(state.id)}/apply`
    const body = applyBody({ items: state.items, decisions, context })
    const { items } = state
    // Only the request's own failure is caught here and shown beside the button. The page runs this under its busy
    // state and merges the answer itself, so a fault there is reported as what it is, never as a lost connection.
    const send = async () => {
      try {
        return await api(url, { method: 'POST', body })
      } catch (e) {
        // A 422 lists what the server refused, in its own words; anything else is said the way the rest of the screen says it.
        if (mounted.current) setApplyError({ message: readerHttpMessage(e), list: e.status === 422 ? renumberErrors(e.errors, items, decisions) : [] })
        return null
      } finally {
        inFlight.current = false
        if (mounted.current) setApplying(false)
      }
    }
    onApply(code, send, () => mounted.current, keptCount)
  }

  function cardOf(item, i) {
    const common = {
      // While apply is out, a decision could no longer reach it, so the cards wait.
      item, decision: decisions[item.key], selected: selected === item.key, ready: done && !applying, editing: editing === item.key, stop: tabAt === item.key,
      hint: state.items.length > 1 ? keysId : null,
      where: excerptRef(item.span, state.lines), ...handlersOf(item),
    }
    return <li key={item.key}><FieldCard {...common} number={numbers[i]} /></li>
  }

  return (
    <section className="reader" aria-labelledby="reader-title">
      <div className="reader-head">
        <h3 id="reader-title" ref={heading} tabIndex={-1}>Đọc từ tài liệu</h3>
        <button type="button" className="btn btn-ghost" onClick={onClose}>Đóng</button>
      </div>
      {/* Outside the panes, so a card or a notice is still heard while its pane is hidden on a narrow screen; and in the
          page before the reading starts, because a live region inserted with its text already in it is often not read. */}
      <span className="sr-only" aria-live="polite">{state.status === 'reading' ? latest || 'AI đang đọc…' : notice}</span>
      {opening ? (
        state.status === 'error' ? (
          <div className="error" role="alert">
            <p><X aria-hidden="true" /> {state.error.message}</p>
            <p><button type="button" className="btn" onClick={() => setAgain((n) => n + 1)}>Thử lại</button></p>
          </div>
        ) : <p className="reader-wait">Đang mở lần đọc…</p>
      ) : (
        <div className="reader-split" data-tab={tab}>
          <Tabs tab={tab} setTab={setTab} />
          <div id="reader-pane-text" className="reader-pane" data-pane="text" role="region" aria-label="Văn bản gốc">
            {picked && (
              // Sticky, so the way back stays in reach once the text has scrolled to the lines; hidden from 1024px.
              <p className="reader-back">
                <button ref={back} type="button" className="btn btn-ghost" onClick={backToCard}>
                  Về thẻ<span className="sr-only"> {UNIT} {numbers[pickedAt]}</span>
                </button>
              </p>
            )}
            {state.lines.length
              ? <SourceText lines={state.lines} lit={lit} tone={picked ? QUOTE[picked.quoteStatus]?.tone ?? null : null}
                  card={picked ? numbers[pickedAt] : ''} selectedLine={picked?.span?.from ?? null} seek={seek} onPick={pick} />
              : <p className="reader-wait">Đang lấy chữ từ {state.name}…</p>}
          </div>
          <div id="reader-pane-result" className="reader-pane" data-pane="result" role="region" aria-label="Kết quả AI đọc">
            {/* An empty result has no strip: its one sentence and action say it (DESIGN 6, Empty result). */}
            {state.status !== 'error' && !(done && !count) && (
              // Not live: the polite line outside the panes says the start, each card and the end, even while this pane is hidden.
              <p className="reader-strip" data-done={state.status === 'done' || undefined}>
                {state.status === 'done' && <Check aria-hidden="true" />}
                <span>{state.status === 'done' ? `Đã đọc xong ${count} ${UNIT}` : 'AI đang đọc…'}</span>
                {state.status !== 'done' && count > 0 && <span className="reader-count">Đã đọc {count} {UNIT}</span>}
              </p>
            )}
            {state.status === 'error' && (
              <div className="error" role="alert">
                <p><X aria-hidden="true" /> {state.error.message}</p>
              </div>
            )}
            {state.status === 'reading' && !state.items.length && (
              <ol className="reader-list" aria-hidden="true">
                {SKELETONS.map((n) => <li key={n} className="reader-card" data-state="loading" />)}
              </ol>
            )}
            {state.items.length > 1 && (
              // Each card's description, so it is heard on focus; the list itself is never focused.
              <p id={keysId} className="reader-keys">Phím tắt: mũi tên lên, xuống để chuyển thẻ; Tab để vào các nút của thẻ; Enter xác nhận, E sửa, Esc huỷ sửa, Delete bỏ.</p>
            )}
            {state.items.length > 0 && <ol className="reader-list">{cards.map(cardOf)}</ol>}
            {state.status === 'done' && !count && (
              <div className="reader-empty">
                <p>{emptySentence({ unit: UNIT })}.</p>
              </div>
            )}
            {applies && (
              <div className="reader-apply">
                <p className="reader-actions">
                  <button type="button" className="btn" aria-disabled={!bulk || applying || undefined} aria-describedby={bulk && !applying ? undefined : 'reader-bulk-why'} onClick={confirmAll}>
                    Xác nhận các mục khớp và không có cờ
                  </button>
                  {(!bulk || applying) && (
                    <span id="reader-bulk-why" className="reader-why">{applying ? 'Đang áp dụng…' : 'Không còn mục nào khớp và không có cờ để xác nhận cùng lúc'}</span>
                  )}
                </p>
                {context.fields.length > 0 && <p className="reader-replace">Gộp vào {context.fields.length} trường hiện có: trường mới thêm vào cuối</p>}
                <p className="reader-actions">
                  <button type="button" className="btn btn-primary" aria-disabled={!gate.ok || undefined} aria-describedby={gate.ok ? undefined : 'reader-apply-why'} onClick={apply}>
                    Áp dụng {keptCount} {UNIT} vào bản nháp
                  </button>
                  {!gate.ok && <span id="reader-apply-why" className="reader-why">{gate.reason}</span>}
                </p>
                {applyError && (
                  <div className="error" role="alert">
                    <p><X aria-hidden="true" /> {applyError.message}</p>
                    {applyError.list.length > 0 && <ul>{applyError.list.map((e, i) => <li key={i}>{e}</li>)}</ul>}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
