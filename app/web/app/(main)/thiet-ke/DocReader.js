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
import { useEffect, useId, useReducer, useRef, useState } from 'react'
import { api, apiStream } from '../../../lib/api.js'
import {
  HOLDER_NAMES, QUOTE, READER_IDLE, answerHolder, applyBody, branchDefault, branchSteps, canApply, confirm, confirmClean, docType, doneSentence, fileLooksLike,
  dropStaleBranch, emptySentence, liveFlags, excerptRef, flowCheckBody, guessKind, holderBody, itemAtLine, keptFields, keptFlow, litLines, nextKey, overLimit, peopleOf,
  readerHttpMessage, readerReducer, reject, renumberErrors, restoreHolder, restatedErrors, ruleText, sayAgain, setHolder, showResultNow, shownRules, tabStop,
  totalHours, undo, vnNumber,
} from '../../../lib/reader.js'
import { BranchCard, FieldCard, StepCard } from './ReaderCards.js'
import SourceText from './SourceText.js'

const MAX_BYTES = 10 * 1024 * 1024
const KINDS = { flow: 'Quy trình', form: 'Tờ khai' }
const UNIT = { flow: 'bước', form: 'trường' }
const NOTHING = new Set()
const SKELETONS = [1, 2, 3]
const CUT = 'Kết nối bị ngắt trước khi đọc xong. Hãy thử lại.'
const NOT_REAL = 'Nội dung tệp không phải PDF hoặc Word thật (có thể đã đổi đuôi). Hãy chọn đúng tệp PDF hoặc Word (.docx).'
const BRANCH_BACK = 'Nhánh xác minh trở lại chưa xác nhận vì bước gắn nhánh đã bị bỏ hoặc không còn là Công chức'
const TABS = [['text', 'Văn bản'], ['result', 'Kết quả']]
// The same width as the CSS rule that shows one pane at a time.
const NARROW = '(max-width: 1023px)'
// DESIGN: the rules follow the cards; the wait keeps a burst of edits to one call.
const CHECK_MS = 300
const NO_CHECK = { key: null, rules: null, errors: [], error: null, limitHours: null, steps: 0 }
const FLOW_ELSEWHERE = 'Quy trình đọc ở đây không áp dụng được vào tờ khai. Hãy đóng màn hình này và bấm "Đọc từ tài liệu" ở mục Luồng xử lý.'
const FORM_ELSEWHERE = 'Tờ khai đọc ở đây không áp dụng được vào luồng xử lý. Hãy đóng màn hình này và bấm "Đọc từ tài liệu" ở mục Thông tin người dân khai.'
const NO_HOLDER = {}
const both = (...said) => said.filter(Boolean).join('. ')

// Back to the drop phase; the shared reducer has no such event because only this screen needs it.
const reduce = (state, event) => (event.t === 'idle' ? READER_IDLE : readerReducer(state, event))
const TITLES = { step: (v) => v.ten, field: (v) => v.label, branch: () => 'Nhánh xác minh' }
const titleOf = (item) => TITLES[item.kind]?.(item.value) ?? ''
// The verification branch is extra to the steps, so it is neither numbered nor counted as one.
const counted = (item) => item.kind !== 'branch'

const NO_LIMIT = { hours: null, error: null, ready: false }
// The legal limit in hours comes from the server, which owns the working-day calendar; the empty flow only asks for it.
const limitOf = (processingTime) => api('/designer/flow-check', { method: 'POST', body: { flow: [], processingTime } })
  .then((r) => ({ hours: r.limitHours ?? null, error: null, ready: true }))
  .catch((e) => ({ hours: null, error: readerHttpMessage(e), ready: true }))

function announcement(item, number, unit) {
  return item.kind === 'branch' ? 'Đã đọc nhánh xác minh' : `Đã đọc ${unit} ${number}: ${titleOf(item)}`
}

// The rule rows and errors come from flow-check once the reading is done; the hours bar grows from the first step.
function Rules({ items, decisions, limit: readLimit, done, check }) {
  // The live check answers the limit for the deadline as it is now; until it has, the one read with the document.
  const limit = check.rules ? { hours: check.limitHours, error: null, ready: true } : readLimit
  const total = totalHours(keptFlow(items, decisions))
  // A sentence that restates a row or the bar is said there only.
  const errors = restatedErrors(check.errors)
  const over = limit.hours != null && total > limit.hours
  const share = limit.hours ? Math.min(100, (total / limit.hours) * 100) : 0
  const tone = over ? 'bad' : 'ok'
  let sentence = `Tổng ${vnNumber(total)} giờ`
  if (limit.hours != null) sentence += ` trên ${vnNumber(limit.hours)} giờ cho phép`
  else if (limit.ready) sentence += limit.error ? `; chưa lấy được thời hạn: ${limit.error}` : '; thời hạn chưa quy ra giờ được'
  return (
    // Live only once the reading is done, not at every streamed step; not atomic, so a changed rule is said alone.
    <div className="reader-rules" role={done ? 'status' : undefined} aria-live={done ? 'polite' : 'off'} aria-atomic="false">
      {done && check.rules && (
        <ul className="reader-rule-list">
          {/* The bar, its sentence and chip say the hours rule (DESIGN 6), so it is not a row as well. */}
          {shownRules(check.rules).filter((rule) => rule.id !== 'hours').map((rule) => (
            // The count is the one this answer was about, so a result still on its way never borrows the new count.
            <li key={rule.id} data-ok={rule.ok}><span aria-hidden="true">{rule.ok ? '✓' : '✕'}</span> {ruleText(rule, check.steps)}</li>
          ))}
        </ul>
      )}
      {done && errors.length > 0 && (
        <div className="reader-rule-errors">
          <p>Lỗi cần sửa trước khi áp dụng:</p>
          <ul>{renumberErrors(errors, items, decisions).map((e, i) => <li key={i}>{e}</li>)}</ul>
        </div>
      )}
      {done && check.error && <p className="reader-rule-errors">Chưa kiểm được luật: {check.error}</p>}
      <div className="reader-bar" data-tone={tone} aria-hidden="true"><span style={{ width: `${share}%` }} /></div>
      <p className="reader-total">
        <span>{sentence}</span>
        {limit.hours != null && (
          <span className="reader-chip" data-tone={tone}><span aria-hidden="true">{over ? '✕' : '✓'}</span> {over ? 'Quá hạn' : 'Đúng hạn'}</span>
        )}
      </p>
    </div>
  )
}

// "Ai nhận giấy chứng nhận?": asked when a certificate form names two people; the answer only proposes holder slots.
function HolderQuestion({ people, person, ready, said, onPerson }) {
  return (
    <fieldset className="reader-kind" disabled={!ready}>
      <legend>Ai nhận giấy chứng nhận?</legend>
      {people.map((p) => (
        <label key={p} className="card-choice">
          <input type="radio" name="reader-person" value={p} checked={person === p} onChange={() => onPerson(p)} /> {p}
        </label>
      ))}
      {(said || !person) && <p className="reader-why">{said || 'Chọn một bên để gợi ý trường họ tên và ngày sinh người được cấp giấy.'}</p>}
    </fieldset>
  )
}

function Drop({ kind, setKind, file, choose, error, onRead, zone }) {
  const picker = useRef(null)
  const [over, setOver] = useState(false)
  const open = () => picker.current.click()
  const take = (list) => { if (list?.length) choose(list[0]) }
  return (
    <div className="reader-start">
      <fieldset className="reader-kinds">
        <legend>Tài liệu là</legend>
        {Object.entries(KINDS).map(([id, label]) => (
          <label key={id} className="card-choice">
            <input type="radio" name="reader-kind" value={id} checked={kind === id} onChange={() => setKind(id)} /> {label}
          </label>
        ))}
      </fieldset>
      <div
        ref={zone} className="reader-drop" data-over={over || undefined} role="group" tabIndex={0} aria-labelledby="reader-drop-say" aria-describedby="reader-drop-limit reader-drop-error"
        onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open() } }}
        onDragOver={(e) => { e.preventDefault(); setOver(true) }}
        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(false) }}
        onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files) }}
      >
        <p id="reader-drop-say" className="reader-say">
          {over ? 'Thả tệp để đọc' : file ? `Đã chọn: ${file.name}` : 'Kéo tệp quy trình hoặc tờ khai vào đây'}
        </p>
        <button type="button" className="secondary" onClick={open}>{file ? 'Chọn tệp khác' : 'Chọn tệp'}</button>
        <p id="reader-drop-limit" className="reader-limit">PDF có lớp chữ hoặc Word .docx, tối đa 10 MB, 50 trang</p>
        <input ref={picker} type="file" accept=".pdf,.docx" className="sr-only" tabIndex={-1} aria-hidden="true"
          onChange={(e) => { take(e.target.files); e.target.value = '' }} />
      </div>
      <p id="reader-drop-error" className="reader-error" role="alert">{error && <><span aria-hidden="true">✕</span> {error}</>}</p>
      {file && <p><button type="button" className="primary" onClick={onRead}>Đọc {KINDS[kind].toLowerCase()}</button></p>}
      <p className="reader-samples">
        <a href="/mau/quy-trinh-khai-sinh-mau.pdf" download>Tải tài liệu mẫu: quy trình</a>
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
export default function DocReader({ kind: initialKind, code, context, onClose, onApply }) {
  // initialKind is the list that opened the screen, and onApply applies to that list only.
  const zone = useRef(null)
  const heading = useRef(null)
  // Two readers could be on one page, so the hint's id is made per screen.
  const keysId = `${useId()}-keys`
  const [limit, setLimit] = useState(NO_LIMIT)
  const [state, dispatch] = useReducer(reduce, READER_IDLE)
  const [kind, setKind] = useState(initialKind)
  const [readKind, setReadKind] = useState(initialKind)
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
  const [check, setCheck] = useState(NO_CHECK)
  const [recheck, setRecheck] = useState(0)
  const [applying, setApplying] = useState(false)
  const [applyError, setApplyError] = useState(null)
  // Form only: which field fills each holder slot, and who the person said gets the certificate.
  const [holder, setHolderMap] = useState(NO_HOLDER)
  const [person, setPerson] = useState(null)
  const [proposal, setProposal] = useState('')
  // What the last answer to the question proposed, so a new answer moves it instead of leaving it on the other person.
  const [proposed, setProposed] = useState(NO_HOLDER)
  // The slot each dropped field held, given back by its Hoàn tác.
  const freed = useRef(new Map())
  // Each reading gets a number; lines of a reading that was replaced or stopped are dropped.
  const run = useRef({ id: 0, controller: null })
  // A second click before the first apply has re-rendered must not send a second request.
  const inFlight = useRef(false)
  // Counts file choices, since checking a file's first bytes waits on the browser.
  const picking = useRef(0)
  const mounted = useRef(true)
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
    setCheck(NO_CHECK)
    setApplyError(null)
    setHolderMap(NO_HOLDER)
    setPerson(null)
    setProposal('')
    setProposed(NO_HOLDER)
    freed.current = new Map()
  }

  // The server refuses a file whose first bytes do not match its type, with no way to tell it apart from other refusals;
  // checking here first gives the person the fix as well.
  async function choose(next) {
    if (!docType(next)) return setPickError('Chỉ nhận tệp PDF hoặc Word (.docx)')
    if (next.size > MAX_BYTES) return setPickError(readerHttpMessage({ status: 413 }))
    const pick = ++picking.current
    let head
    try {
      head = new Uint8Array(await next.slice(0, 5).arrayBuffer())
    } catch {
      if (pick === picking.current) setPickError('Không mở được tệp này. Hãy chọn lại tệp.')
      return
    }
    // A later choice made while this file was being opened wins.
    if (pick !== picking.current) return
    if (!fileLooksLike(head, docType(next))) return setPickError(NOT_REAL)
    setPickError('')
    dispatch({ t: 'idle' })
    clearCards()
    setFile(next)
    setKind(guessKind(next.name))
  }

  async function read() {
    stop()
    const id = run.current.id
    const controller = new AbortController()
    run.current.controller = controller
    const live = () => run.current.id === id
    const send = (event) => { if (live()) dispatch(event) }
    shownResult.current = false
    setTab('text')
    setReadKind(kind)
    clearCards()
    send({ t: 'start', name: file.name })
    // The button that started this reading disappears with its phase, so focus moves to the screen heading.
    heading.current?.focus()
    setLimit(NO_LIMIT)
    if (kind === 'flow') limitOf(context.processingTime).then((next) => { if (live()) setLimit(next) })
    let ended = false
    try {
      await apiStream(`/designer/services/${encodeURIComponent(code)}/readings?kind=${kind}`, {
        body: file, headers: { 'Content-Type': docType(file), 'X-File-Name': encodeURI(file.name) }, signal: controller.signal,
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
  const unit = UNIT[readKind]
  const count = state.items.filter(counted).length
  let shown = 0
  const numbers = state.items.map((item) => (counted(item) ? ++shown : null))
  const numberOf = new Map(state.items.map((item, i) => [item.key, numbers[i]]))
  const latest = state.items.length ? announcement(state.items.at(-1), numbers.at(-1), unit) : ''
  const done = state.status === 'done'
  const over = readKind === 'flow' ? overLimit(state.items, decisions) : NOTHING
  const keys = state.items.map((item) => item.key)
  const tabAt = tabStop(keys, stopKey)

  const branchOnly = count === 0 && state.items.length > 0
  // The end of a reading is said once by the polite line, which no pane hides.
  useEffect(() => {
    if (done) setNotice(doneSentence({ count, unit, over: over.size, branch: branchOnly }))
  }, [done])
  // The cards' flags as they stand after the person's changes: a duplicate label renamed or dropped no longer counts.
  const cards = liveFlags(state.items, decisions)
  const picked = state.items.find((i) => i.key === selected)
  const pickedAt = state.items.indexOf(picked)
  const lit = picked ? litLines(picked) : NOTHING

  // Cards are decided only once the reading is done; until then an item can still be replaced. A kept branch whose
  // step went away is undone in the same change, so it never reaches /apply, and the polite line says so.
  const decide = (change, said = '') => {
    const asked = change(decisions)
    const next = dropStaleBranch(state.items, asked)
    const text = Object.keys(asked).some((key) => !(key in next)) ? both(said, BRANCH_BACK) : said
    setNotice((n) => (text ? sayAgain(n, text) : ''))
    setDecisions(next)
    setApplyError(null)
  }
  const say = (text) => setNotice((n) => sayAgain(n, text))
  const handlersOf = (item, number) => {
    // `said` comes from a key pressed on the card itself, where focus stays and nothing else tells what happened.
    const settle = (value, said) => decide((d) => confirm(item, d, value), said)
    // A dropped field gives its holder slot back, said in the polite line, since /apply refuses a slot on a dropped field.
    const dropField = (said) => {
      const slot = Object.keys(holder).find((id) => holder[id] === item.key)
      if (slot) {
        freed.current.set(item.key, slot)
        setHolderMap((h) => setHolder(h, item.key, null))
      }
      decide((d) => reject(item.key, d), both(said, slot && `Trường ${number} đã bị bỏ nên không còn là ${HOLDER_NAMES[slot].toLowerCase()}`))
    }
    const undoField = () => {
      const slot = freed.current.get(item.key)
      freed.current.delete(item.key)
      if (!slot) return decide((d) => undo(item.key, d))
      const back = restoreHolder(holder, item.key, slot)
      setHolderMap(back.holder)
      const name = HOLDER_NAMES[slot].toLowerCase()
      decide((d) => undo(item.key, d), back.heldBy
        ? `Trường ${number} trở lại nhưng ${name} đã gán cho trường ${numberOf.get(back.heldBy)}`
        : `Trường ${number} trở lại là ${name}`)
    }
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
      onReject: item.kind === 'field' ? dropField : (said) => decide((d) => reject(item.key, d), said),
      onUndo: item.kind === 'field' ? undoField : () => decide((d) => undo(item.key, d)),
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
  // Each list applies only its own kind: a procedure read from the form list, or a form read from the flow list, says
  // where to read it instead. Rules are asked for only for a procedure that can be applied; a form is checked by /apply.
  const here = readKind === initialKind && Boolean(onApply)
  const flowRead = done && readKind === 'flow' && count > 0
  const formRead = done && readKind === 'form' && count > 0
  const checked = flowRead && here
  const formApply = formRead && here
  const applies = checked || formApply
  const checkKey = checked
    ? JSON.stringify(flowCheckBody({ items: state.items, decisions, processingTime: context.processingTime, verificationTime: context.verificationTime, xacMinh: context.xacMinh }))
    : null
  useEffect(() => {
    if (!checkKey) return undefined
    // Each call has its own token and controller: an answer for a flow that has changed since, or for a screen that has
    // closed, is dropped, so a slow old answer never replaces a newer one.
    let live = true
    const controller = new AbortController()
    const timer = setTimeout(() => {
      api('/designer/flow-check', { method: 'POST', body: JSON.parse(checkKey), signal: controller.signal })
        .then((r) => {
          if (live) setCheck({ key: checkKey, rules: r.rules, errors: r.errors, error: null, limitHours: r.limitHours ?? null, steps: JSON.parse(checkKey).flow.length })
        })
        .catch((e) => { if (live && e.name !== 'AbortError') setCheck({ ...NO_CHECK, key: checkKey, error: readerHttpMessage(e) }) })
    }, CHECK_MS)
    return () => {
      live = false
      clearTimeout(timer)
      controller.abort()
    }
  }, [checkKey, recheck])
  // Rules shown while a newer check is on its way are the last ones known, but only rules for this very flow open Áp dụng.
  const fresh = checkKey !== null && check.key === checkKey
  const held = new Set([...drafts, ...(editing ? [editing] : [])])
  const cleaned = applies ? confirmClean(cards, decisions, held) : decisions
  const bulk = Object.keys(cleaned).filter((key) => !(key in decisions)).length
  const keptCount = readKind === 'form' ? keptFields(state.items, decisions).length : keptFlow(state.items, decisions).length
  // The holder slots as /apply would get them; canApply judges each field with its slot.
  const picks = holderBody({ items: state.items, decisions, holder, issuesCertificate: context.issuesCertificate === true })
  const gate = applying
    ? { ok: false, reason: 'Đang áp dụng…' }
    : canApply({ state, decisions, rules: fresh ? check.rules : null, errors: fresh ? check.errors : [], kind: readKind, holder: picks, held: held.size })
  const why = !gate.ok && fresh && check.error && !check.rules && gate.reason === 'Đang kiểm luật…' ? `Chưa kiểm được luật: ${check.error}` : gate.reason

  function confirmAll() {
    if (bulk && !applying) decide(() => cleaned, `Đã xác nhận ${bulk} mục khớp và không có cờ`)
  }

  function apply() {
    if (!gate.ok || inFlight.current) return
    inFlight.current = true
    setApplying(true)
    setApplyError(null)
    const url = `/designer/services/${encodeURIComponent(code)}/readings/${encodeURIComponent(state.id)}/apply`
    const body = applyBody({ items: state.items, decisions, holder: picks, context })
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

  // The holder slots exist only for a certificate form applied from the form list.
  const showHolder = readKind === 'form' && here && context.issuesCertificate === true
  const people = showHolder ? peopleOf(state.items) : []
  const takenFor = (key) => Object.fromEntries(Object.entries(holder).filter(([, k]) => k !== key).map(([id, k]) => [id, numberOf.get(k)]))
  const cardName = (key) => `trường ${numberOf.get(key)}`
  const slotList = (slots) => Object.entries(slots).map(([id, key]) => `${cardName(key)} là ${HOLDER_NAMES[id].toLowerCase()}`).join(', ')
  function answer(next) {
    setPerson(next)
    const result = answerHolder(state.items, decisions, holder, proposed, next)
    setHolderMap(result.holder)
    setProposed(result.proposed)
    const moved = Object.keys(result.freed).length > 0
    let said
    const from = (id) => (result.freed[id] ? ` (thay ${cardName(result.freed[id])})` : '')
    const list = Object.entries(result.proposed).map(([id, key]) => `${cardName(key)} là ${HOLDER_NAMES[id].toLowerCase()}${from(id)}`).join(', ')
    if (list) said = `${moved ? 'Đã đổi gợi ý' : 'Đã gợi ý'}: ${list}; xem ô "Trường này là" trên thẻ.`
    else said = `${moved ? `Đã bỏ gợi ý ${slotList(result.freed)}. ` : ''}Không có trường họ tên hoặc ngày sinh nào của ${next} để gợi ý thêm; hãy chọn ở ô "Trường này là" trên thẻ.`
    setProposal(said)
    setNotice(said)
  }
  // A slot set by hand is the person's: it is no longer the answer's to move, and the proposal sentence no longer holds.
  function chooseSlot(key, choice) {
    setHolderMap((h) => setHolder(h, key, choice))
    setProposed((p) => Object.fromEntries(Object.entries(p).filter(([id, k]) => k !== key && id !== choice)))
    setProposal('')
  }

  function cardOf(item, i) {
    const common = {
      // While apply is out, a decision could no longer reach it, so the cards wait.
      item, decision: decisions[item.key], selected: selected === item.key, ready: done && !applying, editing: editing === item.key, stop: tabAt === item.key,
      hint: state.items.length > 1 ? keysId : null,
      where: excerptRef(item.span, state.lines), ...handlersOf(item, numbers[i]),
    }
    if (item.kind === 'step') return <li key={item.key}><StepCard {...common} number={numbers[i]} overLimit={over.has(item.key)} /></li>
    if (item.kind === 'branch') {
      return <li key={item.key}><BranchCard {...common} steps={branchSteps(state.items, decisions)} suggested={branchDefault(item, state.items, decisions)} /></li>
    }
    if (item.kind === 'field') {
      return (
        <li key={item.key}>
          <FieldCard {...common} number={numbers[i]} showHolder={showHolder} holderChoice={Object.keys(holder).find((id) => holder[id] === item.key) ?? null}
            holderTaken={takenFor(item.key)} onHolder={(choice) => chooseSlot(item.key, choice)} />
        </li>
      )
    }
    return null
  }

  return (
    <section className="reader" aria-labelledby="reader-title">
      <div className="reader-head">
        <h4 id="reader-title" ref={heading} tabIndex={-1}>Đọc từ tài liệu</h4>
        <button type="button" className="link" onClick={close}>Đóng</button>
      </div>
      {/* Outside the panes, so a card or a notice is still heard while its pane is hidden on a narrow screen; and in the
          page before the reading starts, because a live region inserted with its text already in it is often not read. */}
      <span className="sr-only" aria-live="polite">{state.status === 'reading' ? latest || 'AI đang đọc…' : notice}</span>
      {dropping ? (
        <Drop kind={kind} setKind={setKind} file={file} choose={choose} error={pickError || state.error?.message || ''} onRead={read} zone={zone} />
      ) : (
        <div className="reader-split" data-tab={tab}>
          <Tabs tab={tab} setTab={setTab} />
          <div id="reader-pane-text" className="reader-pane" data-pane="text" role="region" aria-label="Văn bản gốc">
            {picked && (
              // Sticky, so the way back stays in reach once the text has scrolled to the lines; hidden from 1024px.
              <p className="reader-back">
                <button ref={back} type="button" className="ghost" onClick={backToCard}>
                  Về thẻ<span className="sr-only"> {picked.kind === 'branch' ? 'nhánh xác minh' : `${unit} ${numbers[pickedAt]}`}</span>
                </button>
              </p>
            )}
            {state.lines.length
              ? <SourceText lines={state.lines} lit={lit} tone={picked ? QUOTE[picked.quoteStatus]?.tone ?? null : null}
                  card={picked ? numbers[pickedAt] ?? 'nhánh xác minh' : ''} selectedLine={picked?.span?.from ?? null} seek={seek} onPick={pick} />
              : <p className="reader-wait">Đang lấy chữ từ {state.name}…</p>}
          </div>
          <div id="reader-pane-result" className="reader-pane" data-pane="result" role="region" aria-label="Kết quả AI đọc">
            {/* An empty result has no strip: its one sentence and action say it (DESIGN 6, Empty result). */}
            {state.status !== 'error' && !(done && !count) && (
              // Not live: the polite line outside the panes says the start, each card and the end, even while this pane is hidden.
              <p className="reader-strip" data-done={state.status === 'done' || undefined}>
                <span aria-hidden="true" className={state.status === 'done' ? undefined : 'reader-dot'}>{state.status === 'done' ? '✓' : ''}</span>
                <span>{state.status === 'done' ? `Đã đọc xong ${count} ${unit}` : 'AI đang đọc…'}</span>
                {state.status !== 'done' && count > 0 && <span className="reader-count">Đã đọc {count} {unit}</span>}
              </p>
            )}
            {state.status === 'error' && (
              <div className="error" role="alert">
                <p><span aria-hidden="true">✕</span> {state.error.message}</p>
                <p className="choices">
                  <button type="button" className="secondary" onClick={read}>Thử lại</button>
                  <button type="button" className="link" onClick={again}>Chọn tệp khác</button>
                </p>
              </div>
            )}
            {state.status === 'reading' && !state.items.length && (
              <ol className="reader-list" aria-hidden="true">
                {SKELETONS.map((n) => <li key={n} className="reader-card" data-state="loading" />)}
              </ol>
            )}
            {state.items.length > 0 && readKind === 'flow' && (
              // Said by the polite line when the reading ends and by the step-count rule after that, so not live itself.
              <p className="reader-over-say">{done && over.size ? <><span aria-hidden="true">!</span> Còn {over.size} bước vượt quá 12; hãy bỏ bớt trước khi áp dụng</> : ''}</p>
            )}
            {done && people.length === 2 && <HolderQuestion people={people} person={person} ready={done && !applying} said={proposal} onPerson={answer} />}
            {state.items.length > 1 && (
              // Each card's description, so it is heard on focus; the list itself is never focused.
              <p id={keysId} className="reader-keys">Phím tắt: mũi tên lên, xuống để chuyển thẻ; Tab để vào các nút của thẻ; Enter xác nhận, E sửa, Esc huỷ sửa, Delete bỏ.</p>
            )}
            {state.items.length > 0 && <ol className="reader-list">{cards.map(cardOf)}</ol>}
            {state.status === 'done' && !count && (
              <div className="reader-empty">
                <p>{emptySentence({ unit, branch: branchOnly })}.</p>
                <button type="button" className="secondary" onClick={again}>Thử tệp khác</button>
              </div>
            )}
            {readKind === 'flow' && count > 0 && <Rules items={state.items} decisions={decisions} limit={limit} done={done} check={check} />}
            {flowRead && !here && <p className="reader-replace">{FLOW_ELSEWHERE}</p>}
            {formRead && !here && <p className="reader-replace">{FORM_ELSEWHERE}</p>}
            {applies && (
              <div className="reader-apply">
                <p className="reader-actions">
                  <button type="button" className="secondary" aria-disabled={!bulk || applying || undefined} aria-describedby={bulk && !applying ? undefined : 'reader-bulk-why'} onClick={confirmAll}>
                    Xác nhận các mục khớp và không có cờ
                  </button>
                  {(!bulk || applying) && (
                    <span id="reader-bulk-why" className="reader-why">{applying ? 'Đang áp dụng…' : 'Không còn mục nào khớp và không có cờ để xác nhận cùng lúc'}</span>
                  )}
                  {fresh && check.error && (
                    // Back to "Đang kiểm luật…" at once, so the retry is seen to run.
                    <button type="button" className="ghost" onClick={() => { setCheck({ ...NO_CHECK, key: checkKey }); setRecheck((n) => n + 1) }}>Kiểm lại luật</button>
                  )}
                </p>
                {checked && context.steps.length > 0 && <p className="reader-replace">Thay luồng hiện có ({context.steps.length} bước)</p>}
                {formApply && context.fields.length > 0 && (
                  <p className="reader-replace">
                    Gộp vào {context.fields.length} trường hiện có: trường mới thêm vào cuối
                    {showHolder && ', trường chọn là họ tên hoặc ngày sinh người được cấp thay trường cùng mã'}
                  </p>
                )}
                <p className="reader-actions">
                  <button type="button" className="primary" aria-disabled={!gate.ok || undefined} aria-describedby={gate.ok ? undefined : 'reader-apply-why'} onClick={apply}>
                    Áp dụng {keptCount} {unit} vào bản nháp
                  </button>
                  {!gate.ok && <span id="reader-apply-why" className="reader-why">{why}</span>}
                </p>
                {applyError && (
                  <div className="error" role="alert">
                    <p><span aria-hidden="true">✕</span> {applyError.message}</p>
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
