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
import { api, apiStream } from '../../../lib/api.js'
import {
  QUOTE, READER_IDLE, applyBody, canApply, confirm, confirmClean, docType, doneSentence, emptySentence, excerptRef, fileLooksLike, itemAtLine,
  keptFields, litLines, liveFlags, nextKey, readerHttpMessage, readerReducer, reject, renumberErrors, sayAgain, showResultNow, tabStop, undo,
} from '../../../lib/reader.js'
import { FieldCard } from './ReaderCards.js'
import SourceText from './SourceText.js'

const MAX_BYTES = 10 * 1024 * 1024
const UNIT = 'trường'
const NOTHING = new Set()
const SKELETONS = [1, 2, 3]
const BUSY_READER = 'Bộ đọc đang có kết quả, hãy áp dụng hoặc đóng nó trước.'
const BUSY_READER_EMPTY = 'Bộ đọc đang có kết quả, hãy đóng nó trước.' // a finished reading with no card has nothing to apply
const CUT = 'Kết nối bị ngắt trước khi đọc xong. Hãy thử lại.'
const NOT_REAL = 'Nội dung tệp không phải PDF hoặc Word thật (có thể đã đổi đuôi). Hãy chọn đúng tệp PDF hoặc Word (.docx).'
const TABS = [['text', 'Văn bản'], ['result', 'Kết quả']]
// The same width as the CSS rule that shows one pane at a time.
const NARROW = '(max-width: 1023px)'
// Back to the drop phase; the shared reducer has no such event because only this screen needs it.
const reduce = (state, event) => (event.t === 'idle' ? READER_IDLE : readerReducer(state, event))

const announcement = (item, number) => `Đã đọc ${UNIT} ${number}: ${item.value.label}`

function Drop({ file, choose, error, onRead, zone }) {
  const picker = useRef(null)
  const [over, setOver] = useState(false)
  const open = () => picker.current.click()
  const take = (list) => { if (list?.length) choose(list[0]) }
  return (
    <div className="reader-start">
      <div
        ref={zone} className="reader-drop" data-over={over || undefined} role="group" tabIndex={0} aria-labelledby="reader-drop-say" aria-describedby="reader-drop-limit reader-drop-error"
        onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open() } }}
        onDragOver={(e) => { e.preventDefault(); setOver(true) }}
        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(false) }}
        onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files) }}
      >
        <p id="reader-drop-say" className="reader-say">
          {over ? 'Thả tệp để đọc' : file ? `Đã chọn: ${file.name}` : 'Kéo tệp tờ khai vào đây'}
        </p>
        <button type="button" className="btn" onClick={open}>{file ? 'Chọn tệp khác' : 'Chọn tệp'}</button>
        <p id="reader-drop-limit" className="reader-limit">PDF có lớp chữ hoặc Word .docx, tối đa 10 MB, 50 trang</p>
        <input ref={picker} type="file" accept=".pdf,.docx" className="sr-only" tabIndex={-1} aria-hidden="true"
          onChange={(e) => { take(e.target.files); e.target.value = '' }} />
      </div>
      <p id="reader-drop-error" className="reader-error" role="alert">{error && <><X aria-hidden="true" /> {error}</>}</p>
      {file && <p><button type="button" className="btn" onClick={onRead}>Đọc tờ khai</button></p>}
      <p className="reader-samples">
        <a href="/mau/to-khai-khai-sinh-mau.pdf" download>Tải tài liệu mẫu: tờ khai</a>
      </p>
    </div>
  )
}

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

/** "Đọc từ tài liệu": drop a PDF or Word file, then watch its text and the items the AI reads from it stream in. */
export default function DocReader({ code, context, onClose, onApply, start = null, resume = null, onJob }) {
  const zone = useRef(null)
  const heading = useRef(null)
  // Two readers could be on one page, so the hint's id is made per screen.
  const keysId = `${useId()}-keys`
  const [state, dispatch] = useReducer(reduce, READER_IDLE)
  const [file, setFile] = useState(null)
  const [pickError, setPickError] = useState('')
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
  // Each reading gets a number; lines of a reading that was replaced or stopped are dropped.
  const run = useRef({ id: 0, controller: null })
  // A second click before the first apply has re-rendered must not send a second request.
  const inFlight = useRef(false)
  // Counts file choices, since checking a file's first bytes waits on the browser.
  const picking = useRef(0)
  const mounted = useRef(true)
  // True while the reading on screen was handed in through `start`; its progress is told to `onJob`.
  const job = useRef(false)
  const told = useRef(onJob)
  told.current = onJob
  const startedId = useRef(0)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  const stop = () => {
    run.current.id += 1
    run.current.controller?.abort()
    run.current.controller = null
  }
  useEffect(() => stop, [])

  // A file dropped beside the area would open in the tab and lose the unsaved draft.
  useEffect(() => {
    // Only file drags: text dragged into a field elsewhere on the page must still drop.
    const keep = (e) => { if (e.dataTransfer?.types?.includes('Files')) e.preventDefault() }
    window.addEventListener('dragover', keep)
    window.addEventListener('drop', keep)
    return () => {
      window.removeEventListener('dragover', keep)
      window.removeEventListener('drop', keep)
    }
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

  const clearCards = () => {
    setDecisions({})
    setSelected(null)
    setStopKey(null)
    setEditing(null)
    setNotice('')
    setDrafts(NOTHING)
    setApplyError(null)
  }

  // The server refuses a file whose first bytes do not match its type, with no way to tell it apart from other refusals;
  // checking here first gives the person the fix as well.
  async function choose(next, fromStart = false) {
    // A file chosen by hand takes the reading over: the sketch that handed one in is no longer waiting for it.
    if (job.current && !fromStart) told.current?.({ status: 'empty', text: 'Bạn đã chọn tệp khác trong bộ đọc' })
    job.current = fromStart
    const fail = (message) => {
      setPickError(message)
      if (fromStart) told.current?.({ status: 'error', text: message })
      return false
    }
    if (!docType(next)) return fail('Chỉ nhận tệp PDF hoặc Word (.docx)')
    if (next.size > MAX_BYTES) return fail(readerHttpMessage({ status: 413 }))
    const pick = ++picking.current
    let head
    try {
      head = new Uint8Array(await next.slice(0, 5).arrayBuffer())
    } catch {
      return pick === picking.current && fail('Không mở được tệp này. Hãy chọn lại tệp.')
    }
    // A later choice made while this file was being opened wins.
    if (pick !== picking.current) return false
    if (!fileLooksLike(head, docType(next))) return fail(NOT_REAL)
    setPickError('')
    dispatch({ t: 'idle' })
    clearCards()
    setFile(next)
    return true
  }

  // Each `start.id` is run once; a newer id replaces the older run the way a new manual choice does.
  useEffect(() => {
    if (!start || start.id === startedId.current) return
    startedId.current = start.id
    // A reading with cards on screen is the officer's work: a command never clears it, it says so.
    if (state.status !== 'idle' && state.status !== 'error') return told.current?.({ status: 'error', text: state.items.length ? BUSY_READER : BUSY_READER_EMPTY })
    ;(async () => {
      if (await choose(start.file, true) && mounted.current) read(start.file)
    })()
  }, [start?.id])

  // A reading kept from before, fetched once when the screen opens; a file chosen or sketched meanwhile wins.
  useEffect(() => {
    if (!resume || start) return
    let current = true
    api(`/designer/services/${encodeURIComponent(code)}/readings/${encodeURIComponent(resume)}`).then(
      (r) => { if (current) dispatch({ t: 'restore', id: r.id, name: r.name, pages: r.pages, lines: r.lines, items: r.items }) },
      (e) => { if (current) dispatch({ t: 'error', code: 'reading-failed', message: readerHttpMessage(e) }) },
    )
    return () => { current = false }
  }, [resume])

  // Said to `onJob` from the screen's own state, so the count is the one the person sees.
  useEffect(() => {
    if (!job.current) return
    if (state.status === 'error') told.current?.({ status: 'error', text: state.error.message })
    else if (state.status === 'done') {
      told.current?.(state.items.length
        ? { status: 'done', text: `${state.items.length} ${UNIT} chờ bạn xác nhận` }
        : { status: 'empty', text: emptySentence({ unit: UNIT }) })
    }
  }, [state.status])

  async function read(target = file) {
    stop()
    // Also a read the officer starts by hand («Thử lại») in a reader the sketch opened: its line follows it.
    if (job.current) told.current?.({ status: 'busy' })
    const id = run.current.id
    const controller = new AbortController()
    run.current.controller = controller
    const live = () => run.current.id === id
    const send = (event) => { if (live()) dispatch(event) }
    shownResult.current = false
    setTab('text')
    clearCards()
    send({ t: 'start', name: target.name })
    // The button that started this reading disappears with its phase, so focus moves to the screen heading.
    heading.current?.focus()
    let ended = false
    try {
      await apiStream(`/designer/services/${encodeURIComponent(code)}/readings?kind=form`, {
        body: target, headers: { 'Content-Type': docType(target), 'X-File-Name': encodeURI(target.name) }, signal: controller.signal,
      }, (event) => {
        if (event.t === 'done' || event.t === 'error') ended = true
        send(event)
      })
      if (!ended) send({ t: 'error', code: 'cut', message: CUT })
    } catch (err) {
      // Our own abort: the screen was closed or a new reading replaced this one, so there is nothing to show.
      if (!live() || err.name === 'AbortError') return
      send({ t: 'error', code: 'http', message: readerHttpMessage(err) })
    } finally {
      if (live()) run.current.controller = null
    }
  }

  function again() {
    stop()
    dispatch({ t: 'idle' })
    clearCards()
    setFile(null)
    setPickError('')
  }
  const close = () => { stop(); onClose() }

  const dropping = state.status === 'idle' || (state.status === 'error' && !state.id)
  // Opening the screen and coming back to the drop phase both remove the focused button.
  useEffect(() => { if (dropping) zone.current?.focus() }, [dropping])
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
        <button type="button" className="btn btn-ghost" onClick={close}>Đóng</button>
      </div>
      {/* Outside the panes, so a card or a notice is still heard while its pane is hidden on a narrow screen; and in the
          page before the reading starts, because a live region inserted with its text already in it is often not read. */}
      <span className="sr-only" aria-live="polite">{state.status === 'reading' ? latest || 'AI đang đọc…' : notice}</span>
      {dropping ? (
        <Drop file={file} choose={(f) => choose(f)} error={pickError || state.error?.message || ''} onRead={() => read()} zone={zone} />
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
                <p className="choices">
                  <button type="button" className="btn" onClick={() => read()}>Thử lại</button>
                  <button type="button" className="btn btn-ghost" onClick={again}>Chọn tệp khác</button>
                </p>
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
                <button type="button" className="btn" onClick={again}>Thử tệp khác</button>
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
