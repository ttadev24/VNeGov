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
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowClockwise, Check, FlowArrow, Info, ListChecks, Notebook, Warning, X } from '@phosphor-icons/react'
import { kc, api, login } from '../../../lib/api.js'
import { fmtDate, moved } from '../../../lib/helpers.js'
import { mergeApplied, readerHttpMessage } from '../../../lib/reader.js'
import { useBusy } from '../../../lib/useBusy.js'
import { useViewDay } from '../../../lib/useViewDay.js'
import { viewedDay } from '../../../lib/viewDay.js'
import { blank, citationWarnings, fillFromLookup, focusIsFree, linkedCode, lookupCode, lookupFailure, lookupFor, lookupLine, lookupNext, lookupOnDay, lookupQuestion, withCleanCode, withOptional, withoutLookupQuestion } from '../../../lib/workshop.js'
import { JURISDICTIONS, DocumentList, DurationField, FieldList, Req, StepList, edited, newDocument, newField, numberOf } from './FormParts.js'
import { Applied, FIELDS_CHANGED, Provenance, ReadButton, UNIT, appliedElsewhere, readerFor } from './Reading.js'
import { BuildColumn, CitationWarnings, IngredientsColumn, Workshop } from './Workshop.js'
import RulesTab from './RulesTab.js'
import WorkflowTab from './WorkflowTab.js'
import Skeleton from '../../../components/ui/Skeleton.js'
import { WorkshopFooter } from './WorkshopFooter.js'
import { workshopAccess } from '../../../lib/roles.js'
import { todayVN } from '../../../lib/asOf.js'
import { citeLabel } from '../../../lib/checklistView.js'
import { useLawLabels } from '../../../lib/useLawLabels.js'

const STATUS = { 'xuat-ban': 'Đang dùng', nhap: 'Bản nháp' }
const LOOKUP_MS = 20000

export default function DesignerPage() {
  const [rows, setRows] = useState([])
  const [s, setS] = useState(null) // the service being edited
  const [isNew, setIsNew] = useState(false)
  const [errors, setErrors] = useState([])
  const [notice, setNotice] = useState('')
  const [asking, setAsking] = useState(null) // 'submit' | 'discard' | 'open-existing' | 'fill': the in-page confirmation being shown
  const [saved, setSaved] = useState('') // the service as last opened or saved, to tell unsaved edits
  const [query, setQuery] = useState('')
  const [found, setFound] = useState(null) // the articles of the last search; null before any
  const [articleLabels, setArticleLabels] = useState(new Map())
  const lawLabels = useLawLabels()
  // Until the article titles arrive, a chip still reads as a person names the law, never as its slug (DESIGN.md section 5).
  const basisLabel = (id) => articleLabels.get(id) ?? citeLabel(id, lawLabels)
  const [reading, setReading] = useState(null) // 'form' while the document reader is open, else null
  const [applied, setApplied] = useState(null) // { said, notes }: what the last apply of a reading did
  const [readings, setReadings] = useState({ rows: [], error: '' })
  const [looked, setLooked] = useState(null) // { code, lookup, day, undo, filled }: the last fill from «Tra mã», made for `day` (null: today); undo is the draft before it
  const [asked, setAsked] = useState(null) // { code, lookup, day }: a lookup's answer waiting on the footer question
  const [lookupError, setLookupError] = useState(null) // { code, message }: shown next to the code, not in the page's error box
  const [reveal, setReveal] = useState(null) // { tab, focus }: a tab to show below 1024px, and what to focus there
  const [view, setView] = useState('thong-tin') // 'thong-tin' | 'quy-tac' | 'quy-trinh': the tab of the procedure on screen
  const [effective, setEffective] = useState(() => todayVN()) // the effective day asked in the submit question
  const [docTypes, setDocTypes] = useState([])
  const lookupCall = useRef(null) // the AbortController of the lookup in flight
  const [openings, setOpenings] = useState(0) // counts procedures opened, so each opening moves focus to its heading
  const [lookingUp, setLookingUp] = useState(null) // { code, call }: the lookup in flight, for the slot's «Đang tra mã…» line
  const appliedBox = useRef(null)
  const errorBox = useRef(null)
  const [failures, setFailures] = useState(0)
  const [again, setAgain] = useState(null) // the action «Thử lại» runs again, by name, so it runs on the draft as it is then
  const readingsAsk = useRef(0)
  // An apply answers after an await: it merges into the draft as it is then, not as it was when the request left.
  const latest = useRef({ s, isNew, reading })
  useLayoutEffect(() => { latest.current = { s, isNew, reading } })
  // The Bộ role only reads; the server refuses its writes, so the buttons that write are not drawn.
  const readOnly = workshopAccess(kc.tokenParsed?.realm_access?.roles) === 'ld'
  const { busy, error, run: track } = useBusy((e) => {
    setErrors(e.errors ?? [])
    setFailures((n) => n + 1)
  })

  const dirty = !!s && JSON.stringify(s) !== saved
  const run = (label, fn, retry = null) => {
    setNotice('')
    setAgain(null)
    return track(label, async () => {
      try {
        await fn()
      } catch (e) {
        setAgain(retry)
        throw e
      }
    })
  }

  const set = (key, value) => setS((cur) => ({ ...cur, [key]: value }))
  const setOffer = (key, value) => setS((cur) => ({ ...cur, offers: { ...cur.offers, [key]: value } }))
  const changeList = (name, change) => setS((cur) => ({ ...cur, [name]: change(cur[name]) }))
  // The two reorderable lists, by their key in the service.
  const listActions = (name) => ({
    move: (from, to) => changeList(name, (list) => moved(list, from, to)),
    remove: (i) => changeList(name, (list) => list.filter((_, j) => j !== i)),
    patch: (i, change) => changeList(name, (list) => list.map((x, j) => (j === i ? edited(x, typeof change === 'function' ? change(x) : { ...x, ...change }) : x))),
  })
  // The steps a citizen meets, from the workflow, added after the ones already there (at most ten); the officer saves them like any edit.
  const addWorkflowSteps = (list) => changeList('x:steps', (cur) => [...cur, ...list.slice(0, Math.max(0, 10 - cur.length)).map((x) => ({ title: x.title.slice(0, 120), ...(x.note ? { note: x.note.slice(0, 300) } : {}) }))])
  const addArticle = (id) => changeList('legislation', (list) => (list.includes(id) ? list : [...list, id]))

  // Each load has a number, so a slow answer for another service, or an older answer, never replaces the newer one.
  function loadReadings(code) {
    const ask = ++readingsAsk.current
    setReadings({ rows: [], error: '' })
    if (!code) return
    api(`/designer/services/${encodeURIComponent(code)}/readings`).then(
      (rows) => { if (ask === readingsAsk.current) setReadings({ rows, error: '' }) },
      (e) => { if (ask === readingsAsk.current) setReadings({ rows: [], error: readerHttpMessage(e) }) },
    )
  }

  const rememberArticles = (list) => setArticleLabels((labels) => new Map([...labels, ...list.map((a) => [a.id, `${a.law}, ${a.article}. ${a.title}`])]))

  const edit = (row) => run('Đang mở…', async () => {
    setOpenings((n) => n + 1)
    stopLookup()
    setView('thong-tin')
    setEffective(todayVN())
    // The workshop mounts again on the next open: a reveal left over would pick its tab and focus.
    setReveal(null)
    setLooked(null)
    setAsked(null)
    setLookupError(null)
    const service = row ? JSON.parse(JSON.stringify(row.draft ?? row.jsonld)) : blank() // a deep copy: the list rows stay as loaded
    setS(service)
    setIsNew(!row)
    setSaved(JSON.stringify(service))
    setAsking(null)
    setErrors([])
    setQuery('')
    setFound(null)
    setReading(null)
    setApplied(null)
    loadReadings(row?.code ?? null)
    if (!articleLabels.size) await loadLabels()
  }, 'labels')

  // undated: these are labels for the chips of the draft's own citations, which must not vanish when the day viewed is later.
  async function loadLabels() {
    rememberArticles(await api('/designer/articles', { undated: true }))
  }

  const search = () => run('Đang tìm…', async () => {
    const list = await api(`/designer/articles?q=${encodeURIComponent(query.trim())}`)
    setFound(list)
    rememberArticles(list)
  }, 'search')

  // Takes the draft to save, so a caller that has just built it never saves the state of the previous render.
  async function save(service = s) {
    const body = { ...service, identifier: service.identifier.trim() }
    setS(body)
    // Read when sent, not from the render that made this function: a save started earlier may have created the service.
    await api(`/designer/services/${encodeURIComponent(body.identifier)}${latest.current.isNew ? '?new=1' : ''}`, { method: 'PUT', body })
    setIsNew(false)
    setErrors([])
    setSaved(JSON.stringify(body))
    // Once saved, Hoàn tác would undo a saved draft: the summary stays, the way back goes.
    setLooked((l) => l && { ...l, undo: null })
    return body
  }

  const saveDraft = (service = s) => run('Đang lưu…', async () => {
    await save(service)
    setNotice('Đã lưu bản nháp. Bản đang dùng (nếu có) vẫn không đổi.')
    await refreshRows()
  }, 'save')

  async function refreshRows() {
    setRows(await api('/designer/services'))
  }

  // The articles offered were those in force on the day then viewed; after a change of day they are no longer an offer.
  const viewing = useViewDay()
  const shownDay = useRef(viewing)
  useEffect(() => {
    if (shownDay.current === viewing) return
    shownDay.current = viewing
    setFound(null)
  }, [viewing])
  // The procedure goes to the Lãnh đạo Sở as a draft of kind thu-tuc; it reaches the citizens only when they approve it.
  const submitNow = () => run('Đang trình duyệt…', async () => {
    setAsking(null)
    const code = s.identifier.trim()
    // Refused before anything is saved: a draft under review cannot be replaced.
    const open = (await api('/drafts')).find((d) => d.kind === 'thu-tuc' && d.ref === code && d.status !== 'da-duyet')
    if (open?.status === 'cho-duyet') throw new Error(`Thủ tục ${code} đã có một bản đang chờ duyệt. Hãy chờ Lãnh đạo Sở duyệt hoặc trả về.`)
    const body = await save()
    const send = { body, effectiveFrom: effective || null }
    const row = open ? await api(`/drafts/${open.id}`, { method: 'PUT', body: send }) : await api('/drafts', { method: 'POST', body: { kind: 'thu-tuc', ref: code, ...send } })
    await api(`/drafts/${row.id}/submit`, { method: 'POST' })
    setNotice(`Đã trình duyệt thủ tục ${code}. Lãnh đạo Sở duyệt xong, bản này có hiệu lực ${effective ? `từ ngày ${fmtDate(effective)}` : 'từ ngày duyệt'}.`)
    await refreshRows()
  }, 'submit')

  /**
   * The reader's apply runs under the page's busy state, so the list, "Quay lại danh sách" and "Lưu nháp" wait for it.
   * The answer is merged only into the service it was asked for and only while that reader is still open. A service not
   * saved yet waits for "Lưu nháp", like any other edit to it. `count` is how many fields the reader kept.
   */
  const applyReading = (code, send, readerOpen, count) => run('Đang áp dụng…', async () => {
    // /apply builds the fields from the list as it is now, so a change to it while the request is out must not be overwritten.
    const sent = JSON.stringify(latest.current.s?.['x:fields'])
    const result = await send()
    if (!result) return
    const { s: current, isNew: unsaved } = latest.current
    if (!readerOpen() || current?.identifier !== code) {
      setNotice(appliedElsewhere())
      return
    }
    if (result.kind !== 'form') throw new Error('Kết quả áp dụng không phải tờ khai; bản nháp không đổi.')
    if (JSON.stringify(current['x:fields']) !== sent) {
      setNotice(FIELDS_CHANGED)
      return
    }
    const next = mergeApplied(current, result)
    const done = `${count} ${UNIT}`
    setS(next)
    setReading(null)
    loadReadings(next.identifier)
    if (unsaved) return setApplied({ said: 'Đã áp dụng. Bấm Lưu nháp để lưu thủ tục.' })
    // One sentence once the save is over, instead of one for the apply and another for the save.
    try {
      await save(next)
    } catch (e) {
      setApplied({ said: `Đã áp dụng ${done}; chưa lưu được bản nháp.` })
      throw e
    }
    setApplied({ said: `Đã áp dụng ${done} và đã lưu bản nháp.` })
    await refreshRows()
  }, 'save')
  // Runs after ReadButton's own effect has put focus back on its button, so the result of the apply is what gets focus.
  useEffect(() => { if (applied) appliedBox.current?.focus() }, [applied])
  // The error box sits above the tabs, but the person may be on another tab or far down the page: focus takes it to them.
  // Counted, not keyed on the message, so the same error twice in a row still moves focus. Declared after the effect
  // above, so when an apply is followed by a failed save in the same commit, the error is what gets focus.
  useEffect(() => { if (failures) errorBox.current?.focus() }, [failures])
  const openReader = (kind) => {
    // The code is read-only while a reader is open, and the reader holds work a fill or an opened row would throw away.
    if (kind) {
      stopLookup()
      closeLookupQuestion()
      // The reader files its reading under the code and keeps it read-only, so it gets the code as the server takes it.
      setS(withCleanCode)
    }
    setApplied(null)
    setReading(kind)
  }
  // Leaving unmounts the whole workshop, the pressed button with it: focus goes to the row just left, or the heading.
  const heading = useRef(null)
  const listFocus = useRef(null)
  function close() {
    stopLookup()
    setReveal(null)
    setLooked(null)
    setAsked(null)
    setLookupError(null)
    listFocus.current = s?.identifier ?? ''
    setS(null)
    setErrors([])
    setAsking(null)
    setReading(null)
    setApplied(null)
    loadReadings(null)
  }
  // An open reading is unsaved work too: its confirmed and corrected cards are not in the draft until applied.
  const back = () => (dirty || reading !== null ? setAsking('discard') : close())
  // The button that opened the procedure is gone with the list: focus goes to the procedure's heading instead of the page.
  useEffect(() => { if (openings) document.getElementById('h-procedure')?.focus() }, [openings])
  useEffect(() => {
    if (s !== null || listFocus.current === null) return
    const left = document.getElementById(`d-row-${listFocus.current}`)
    listFocus.current = null
    ;(left && !left.disabled ? left : heading.current).focus()
  }, [s])

  // A lookup's answer belongs to the draft it was asked from: a new lookup, opening or leaving a procedure, opening a
  // reader and leaving the page all stop it, and lookupNext drops an answer that arrives anyway.
  function stopLookup() {
    lookupCall.current?.abort()
    lookupCall.current = null
    setLookingUp(null)
  }
  function closeLookupQuestion() {
    setAsking(withoutLookupQuestion)
    setAsked(null)
  }
  useEffect(() => stopLookup, [])

  const openedNotice = (code, r) => `Mã ${code} đã có trong danh sách (${STATUS[r.status] ?? r.status}), đã mở thủ tục đó thay vì tạo mới.`

  // Never from the lookup's `service` or `current`: the row is opened as the list holds it, like a click on it.
  async function openRow(code, list) {
    const r = list.find((x) => x.code === code)
    if (!r) {
      setLookupError({ code, message: `Mã ${code} đã có nhưng chưa thấy trong danh sách; hãy tải lại trang.` })
      if (focusIsFree(document.activeElement)) setReveal({ tab: 'nguyen-lieu', focus: 'd-lookup' })
      return
    }
    await edit(r)
    // After the open: its run clears the notice when it starts. «Tra mã» went with the new draft, so focus goes to the code.
    setNotice(openedNotice(code, r))
    setReveal({ tab: 'nguyen-lieu', focus: 'd-code' })
  }

  // `day` is the day the lookup was made for: its citation statuses are true for that day only.
  function fill(code, lookup, day) {
    const undo = latest.current.s
    const next = fillFromLookup(undo, lookup)
    setS(next)
    setLooked({ code, lookup, day, undo, filled: JSON.stringify(next) })
    setNotice(`Đã điền thủ tục mới từ mã ${code}${lookupLine(lookup).state === 'done' ? '.' : '; có điều cần xem ở ô Mã thủ tục.'}`)
  }

  const rememberCitations = (lookup) => setArticleLabels((labels) => new Map([
    ...labels, ...(Array.isArray(lookup.citations) ? lookup.citations : []).filter((c) => typeof c?.label === 'string').map((c) => [c.id, c.label]),
  ]))

  /**
   * The run only fetches and keeps the answer (and, for a code that has a row, the list to open it from). Filling,
   * opening or asking happens once it has ended, from the draft as it is then: opening is a run of its own, and a run
   * clears the notice when it starts. A failure is shown next to the code instead of in the page's error box.
   */
  async function lookUp(code) {
    stopLookup()
    const call = new AbortController()
    lookupCall.current = call
    setLookingUp({ code, call })
    // The page waits for the lookup (run), so it must end: a server that does not answer is given up on.
    const signal = AbortSignal.any([call.signal, AbortSignal.timeout(LOOKUP_MS)])
    // The last fill, its Hoàn tác and its missing-citation list stay until a new fill or an opened row replaces them:
    // a lookup that fails, times out or is cancelled at its question leaves the draft exactly as that fill left it.
    closeLookupQuestion()
    setLookupError(null)
    let answer = null
    await run('Đang tra mã…', async () => {
      try {
        const lookup = await api(`/designer/lookup/${encodeURIComponent(code)}`, { signal })
        // Read at once: api() has just confirmed the day did not change since the call was made, which the next call cannot.
        const day = viewedDay()
        const list = lookup.existing === true ? await api('/designer/services', { signal }) : null
        if (lookupCall.current === call) answer = { lookup, list, day }
      } catch (e) {
        // Stopped (aborted, or replaced by a newer lookup) is not a failure: nothing is said.
        if (lookupCall.current !== call) return
        if (!lookupFor(latest.current, code)) return
        setLookupError({ code, message: lookupFailure(e) })
        // The error is an alert, so it is read once wherever focus is. Focus (and, below 1024px, the tab) moves to «Tra mã»
        // only when nobody is using it; someone typing elsewhere keeps their place, and the tab carries a mark instead.
        if (focusIsFree(document.activeElement)) setReveal({ tab: 'nguyen-lieu', focus: 'd-lookup' })
      } finally {
        if (lookupCall.current === call) lookupCall.current = null
        setLookingUp((l) => (l?.call === call ? null : l))
      }
    })
    if (!answer) return
    const { lookup, list, day } = answer
    if (list) setRows(list)
    const next = lookupNext(latest.current, code, lookup)
    if (next === 'drop') return
    rememberCitations(lookup)
    if (next === 'open') return openRow(code, list)
    if (next === 'fill') return fill(code, lookup, day)
    setAsked({ code, lookup, day })
    setAsking(next === 'ask-open' ? 'open-existing' : 'fill')
    setReveal({ tab: 'nguyen-lieu' })
  }

  // The footer question's «Thay» or «Mở thủ tục đó». The draft may have changed while it waited, so it is checked again.
  function lookupGo() {
    const pending = asked
    setAsking(null)
    setAsked(null)
    if (!pending || !lookupFor(latest.current, pending.code)) {
      setNotice('Chưa điền gì: mã đã đổi hoặc đang đọc tài liệu. Hãy tra mã lại.')
      return
    }
    if (pending.lookup.existing === true) return openRow(pending.code, rows)
    fill(pending.code, pending.lookup, pending.day)
  }

  function undoFill() {
    setS(looked.undo)
    setLooked(null)
    setNotice(`Đã bỏ các giá trị vừa điền từ mã ${looked.code}.`)
    setReveal({ tab: 'nguyen-lieu', focus: 'd-lookup' })
  }

  const codeNow = s ? lookupCode(s.identifier) : null
  const askCode = () => { if (codeNow && !busy) lookUp(codeNow) }
  // A lookup still running, and the question about its answer, are about the code as it was.
  const typeCode = (value) => {
    if (lookupCode(value) !== codeNow) {
      stopLookup()
      closeLookupQuestion()
    }
    set('identifier', value)
  }
  // What the code slot shows is for the code as typed now: a summary or an error of another code is not shown.
  // A lookup made for another day than the one viewed is shown as such, not as done and without its citation warnings.
  const shownLook = looked && looked.code === codeNow ? lookupOnDay(looked, viewing) : null
  const codeLine = shownLook?.line ?? null
  // The lookup's citations as the code slot shows them; the legislation slot and the publish question show only the ones
  // still in the draft, since removing a chip is the way to drop a reference.
  const lookedCitations = shownLook?.citations ?? []
  const codeWarnings = citationWarnings(lookedCitations, articleLabels)
  const pendingWarnings = citationWarnings(lookedCitations.filter((c) => (c?.status === 'pending' || c?.status === 'expired') && s.legislation.includes(c.id)), articleLabels)
  const codeError = isNew && lookupError && lookupError.code === codeNow ? lookupError.message : null
  const codeSlot = {
    state: codeError ? 'error' : codeLine?.state ?? 'empty',
    error: codeError,
    line: codeLine,
    // Only while the draft is still exactly as filled: after more typing, Hoàn tác would silently drop that typing too.
    undo: Boolean(codeLine && looked.undo && JSON.stringify(s) === looked.filled),
  }

  // /thiet-ke?ma=<code>, from Kho: the code's row, or a new draft with the code looked up once. The parameter is taken
  // off the address before anything else, so neither a reload nor a second run of this effect opens it again.
  async function openLinked(code, list) {
    // The person may have opened something while the list loaded.
    if (latest.current.s !== null) return
    const r = list.find((x) => x.code === code)
    if (r) {
      await edit(r)
      setNotice(openedNotice(code, r))
      return
    }
    await edit(null)
    set('identifier', code)
    await lookUp(code)
  }

  const loadList = () => {
    let list = null
    return run('Đang tải danh sách thủ tục…', async () => {
      list = await api('/designer/services')
      setRows(list)
      setDocTypes(await api('/doc-types'))
    }, 'list').then(() => list)
  }
  useEffect(() => {
    if (!kc.authenticated) return
    const linked = linkedCode(location.search)
    if (new URLSearchParams(location.search).has('ma')) history.replaceState(null, '', location.pathname)
    loadList().then((list) => { if (linked && list) openLinked(linked, list) })
  }, [])
  // Named, not kept as a function: a retried save or submit must send the draft on screen now, not the one that failed.
  const retries = {
    list: loadList,
    labels: () => run('Đang tải tên các điều luật…', loadLabels, 'labels'),
    search,
    save: () => saveDraft(),
    submit: submitNow,
  }

  // Arrow keys move between the two tabs, which wrap; focus follows, as in the Workshop's own tabs.
  const moveView = (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
    e.preventDefault()
    const order = ['thong-tin', 'quy-tac', 'quy-trinh']
    const at = order.indexOf(view)
    const next = { Home: order[0], End: order.at(-1), ArrowLeft: order.at((at - 1) % order.length), ArrowRight: order[(at + 1) % order.length] }[e.key]
    setView(next)
    e.currentTarget.querySelector(`#pt-${next}`).focus()
  }

  return (
    <section aria-labelledby="h-designer">
      <h1 id="h-designer" ref={heading} tabIndex={-1}>Thiết kế thủ tục</h1>
      {!kc.authenticated ? (
        <p>Đăng nhập bằng tài khoản quản trị quy trình. <button type="button" className="btn btn-ghost" onClick={() => login(`${location.pathname}${location.search}`)}>Đăng nhập</button></p>
      ) : (
        <>
          {readOnly && (
            <p className="role-banner"><Info aria-hidden="true" /> Vai trò Lãnh đạo Sở chỉ xem thủ tục, quy tắc và thử hoàn cảnh. Việc soạn và trình duyệt là của Chuyên viên Sở.</p>
          )}
          {(error || errors.length > 0) && (
            <div ref={errorBox} className="error" role="alert" tabIndex={-1}>
              <p>{error}</p>
              {errors.length > 0 && <ul>{errors.map((e, i) => <li key={i}>{e}</li>)}</ul>}
              {s && <p>Bản đang soạn vẫn còn trên màn hình.</p>}
              {again && retries[again] && (
                <p><button type="button" className="btn btn-sm" disabled={!!busy} onClick={retries[again]}><ArrowClockwise aria-hidden="true" />Thử lại</button></p>
              )}
            </div>
          )}
          {/* With a procedure open these lines are in its sticky footer, beside the buttons that caused them. */}
          {!s && notice && <p className="status" role="status">{notice}</p>}
          {!s && busy && <p className="status" role="status">{busy}</p>}

          {s ? (
            // Enter in a field must never submit: the form's submit does nothing; submitting is a button plus a confirmation.
            <form className="sheet designer" onSubmit={(e) => e.preventDefault()}>
              <h2 id="h-procedure" tabIndex={-1}>{isNew ? 'Thủ tục mới' : s.name}</h2>
              <div className="proc-tabs" role="tablist" aria-label="Các phần của thủ tục" onKeyDown={moveView}>
                <button id="pt-thong-tin" type="button" role="tab" aria-selected={view === 'thong-tin'} aria-controls="pp-thong-tin" tabIndex={view === 'thong-tin' ? 0 : -1} onClick={() => setView('thong-tin')}>
                  <Notebook aria-hidden="true" />Thông tin thủ tục
                </button>
                <button id="pt-quy-tac" type="button" role="tab" aria-selected={view === 'quy-tac'} aria-controls="pp-quy-tac" tabIndex={view === 'quy-tac' ? 0 : -1}
                  onClick={() => setView('quy-tac')}>
                  <ListChecks aria-hidden="true" />Quy tắc tính hồ sơ
                </button>
                <button id="pt-quy-trinh" type="button" role="tab" aria-selected={view === 'quy-trinh'} aria-controls="pp-quy-trinh" tabIndex={view === 'quy-trinh' ? 0 : -1}
                  onClick={() => setView('quy-trinh')}>
                  <FlowArrow aria-hidden="true" />Quy trình
                </button>
              </div>
              <div id="pp-quy-trinh" role="tabpanel" aria-labelledby="pt-quy-trinh" hidden={view !== 'quy-trinh'}>
                {isNew ? (
                  <p className="rule-note" role="status">Lưu nháp thủ tục trước. Quy trình gắn với một thủ tục đã có mã, nên tab này mở sau lần lưu đầu tiên.</p>
                ) : (
                  <WorkflowTab key={s.identifier} code={s.identifier} name={s.name} readOnly={readOnly} onUseSteps={addWorkflowSteps} />
                )}
              </div>
              <div id="pp-quy-tac" role="tabpanel" aria-labelledby="pt-quy-tac" hidden={view !== 'quy-tac'}>
                {isNew ? (
                  <p className="rule-note" role="status">Lưu nháp thủ tục trước. Quy tắc gắn với một thủ tục đã có mã, nên tab này mở sau lần lưu đầu tiên.</p>
                ) : (
                  <RulesTab key={s.identifier} code={s.identifier} service={s} readOnly={readOnly} onBack={() => { setView('thong-tin'); back() }} />
                )}
              </div>
              <div id="pp-thong-tin" role="tabpanel" aria-labelledby="pt-thong-tin" hidden={view !== 'thong-tin'}>
              <Workshop isNew={isNew} reading={reading} reveal={reveal} marked={codeSlot.error ? 'nguyen-lieu' : null} reader={reading && readerFor(reading, s, () => openReader(null), applyReading)}
                ingredients={
                  <IngredientsColumn
                    codeLabel={<label htmlFor="d-code">Mã thủ tục<Req /></label>}
                    codeState={codeSlot.state}
                    code={
                      <>
                        <div className="ask-line">
                          {/* The open reader filed its reading under this code, so the code waits until the reader is closed. */}
                          <input id="d-code" value={s.identifier} readOnly={!isNew || reading !== null} required maxLength={40} pattern="[a-z0-9.\-]{3,40}" placeholder="ví dụ 2.000635"
                            aria-describedby={isNew && !codeNow ? 'd-code-hint' : undefined} onChange={(e) => typeCode(e.target.value)}
                            onKeyDown={(e) => { if (e.key === 'Enter' && isNew) { e.preventDefault(); askCode() } }} />
                          {isNew && (
                            <button id="d-lookup" type="button" className="btn" disabled={!codeNow} aria-disabled={busy ? true : undefined}
                              aria-describedby={codeNow ? undefined : 'd-code-hint'} onClick={askCode}>Tra mã</button>
                          )}
                        </div>
                        {isNew && !codeNow && <small id="d-code-hint" className="comment">Nhập mã dạng 1.000894</small>}
                        {lookingUp?.code === codeNow && <p className="slot-line" data-tone="info">Đang tra mã…</p>}
                        {codeSlot.error && (
                          <p id="d-lookup-error" className="slot-line" data-tone="error" role="alert"><X aria-hidden="true" /> {codeSlot.error}</p>
                        )}
                        {codeSlot.line && (
                          <>
                            <p className="slot-line" data-tone={codeSlot.line.state}>{codeSlot.line.state === 'done' ? <Check aria-hidden="true" /> : <Warning aria-hidden="true" />} {codeSlot.line.text}</p>
                            <CitationWarnings lines={codeWarnings} />
                            {codeSlot.line.missing.length > 0 && <p className="comment">Trình duyệt sẽ bị từ chối cho tới khi các Điều này được nạp vào kho điều luật.</p>}
                            {codeSlot.undo && <p className="slot-undo"><button type="button" className="btn" onClick={undoFill}>Hoàn tác</button></p>}
                          </>
                        )}
                      </>
                    }
                    // Readings belong to each person and the Bộ role cannot read a document, so it has none to show here.
                    form={readOnly ? null : (
                      <>
                        <ReadButton kind="form" s={s} open={reading} setOpen={openReader} />
                        {applied && <Applied applied={applied} box={appliedBox} />}
                        <Provenance readings={readings} onRetry={() => loadReadings(s.identifier)} />
                      </>
                    )}
                    documents={<DocumentList s={s} docTypes={docTypes} locked={readOnly} {...listActions('documentsRequired')} add={() => changeList('documentsRequired', (list) => [...list, newDocument(list)])} />}
                    locked={readOnly}
                  />
                }
                build={
                  <BuildColumn
                    locked={readOnly}
                    general={
                      <fieldset>
                        <legend>Thông tin chung</legend>
                        <div className="grid">
                          <div className="field">
                            <label htmlFor="d-type">Lĩnh vực</label>
                            <input id="d-type" value={s.serviceType ?? ''} maxLength={100} placeholder="ví dụ Hộ tịch" onChange={(e) => set('serviceType', e.target.value)} />
                          </div>
                          <div className="field wide">
                            <label htmlFor="d-name">Tên thủ tục<Req /></label>
                            <input id="d-name" value={s.name} required minLength={5} maxLength={200} onChange={(e) => set('name', e.target.value)} />
                          </div>
                          <DurationField id="d-time" label={<>Thời hạn giải quyết<Req /></>} required value={s.processingTime} onChange={(iso) => set('processingTime', iso)} />
                          {/* Left empty, the key goes: an empty string is no duration. */}
                          <DurationField id="d-vtime" label="Thời hạn khi có xác minh (nếu luật quy định)" value={s['x:verificationTime']}
                            onChange={(iso) => setS((cur) => withOptional(cur, 'x:verificationTime', iso === '' ? undefined : iso))} />
                          <div className="field">
                            <label htmlFor="d-price">Lệ phí (đồng)<Req /></label>
                            <input id="d-price" value={s.offers.price ?? ''} type="number" min="0" step="1" inputMode="numeric" required onChange={(e) => setOffer('price', numberOf(e.target.value))} />
                          </div>
                          <div className="field wide">
                            <label htmlFor="d-fee">Mô tả lệ phí, kèm căn cứ<Req /></label>
                            <textarea id="d-fee" value={s.offers.description} rows={2} maxLength={2000} required onChange={(e) => setOffer('description', e.target.value)} />
                          </div>
                          <div className="field wide">
                            <label htmlFor="d-note">Ghi chú thời hạn</label>
                            <textarea id="d-note" value={s['x:processingTimeNote'] ?? ''} rows={2} maxLength={2000} onChange={(e) => set('x:processingTimeNote', e.target.value)} />
                          </div>
                        </div>
                      </fieldset>
                    }
                    place={
                      <fieldset>
                        <legend>Nơi nộp hồ sơ</legend>
                        {Object.entries(JURISDICTIONS).map(([id, label]) => (
                          <label key={id} className="radio">
                            <input type="radio" name="jurisdiction" value={id} checked={s['x:jurisdiction'] === id} onChange={() => set('x:jurisdiction', id)} /> {label}
                          </label>
                        ))}
                      </fieldset>
                    }
                    form={
                      <FieldList s={s} locked={readOnly} {...listActions('x:fields')} add={() => changeList('x:fields', (list) => [...list, newField()])} />
                    }
                    steps={
                      <StepList s={s} locked={readOnly} {...listActions('x:steps')} add={() => changeList('x:steps', (list) => [...list, { title: '' }])} />
                    }
                    legislation={
                      <fieldset>
                        <legend>Căn cứ pháp lý</legend>
                        <ul className="chips">
                          {s.legislation.map((id) => (
                            <li key={id} className="chip">
                              {basisLabel(id)}
                              {!readOnly && (
                                <>
                                  {' '}<button type="button" className="btn btn-ghost btn-sm" aria-label={`Bỏ căn cứ ${basisLabel(id)}`} onClick={() => changeList('legislation', (list) => list.filter((x) => x !== id))}><X aria-hidden="true" /></button>
                                </>
                              )}
                            </li>
                          ))}
                        </ul>
                        <CitationWarnings lines={pendingWarnings} />
                        {!readOnly && <div className="field">
                          <label htmlFor="d-law">Tìm Điều luật (số văn bản, số Điều hoặc tiêu đề)</label>
                          <div className="ask-line">
                            <input id="d-law" value={query} maxLength={100} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); search() } }} />
                            <button type="button" className="btn" disabled={!!busy} onClick={search}>Tìm</button>
                          </div>
                        </div>}
                        <p className="help-line" role="status">{found?.length === 0 ? 'Không thấy điều luật nào khớp. Thử số Điều hoặc một từ trong tiêu đề.' : ''}</p>
                        {!readOnly && found?.length > 0 && (
                          <ul className="picker" aria-label="Kết quả tìm Điều luật">
                            {found.map((a) => (
                              <li key={a.id}>
                                <span>{a.law}, {a.article}. {a.title}</span>
                                <button type="button" className="btn" disabled={s.legislation.includes(a.id)} onClick={() => addArticle(a.id)}>
                                  {s.legislation.includes(a.id) ? 'Đã chọn' : 'Thêm'}
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </fieldset>
                    }
                  />
                }
                footer={<WorkshopFooter status={busy || notice} asking={asking} setAsking={setAsking} busy={busy} submitNow={submitNow} effective={effective} setEffective={setEffective} close={close} back={back} saveDraft={saveDraft} dirty={dirty} reading={reading} warnings={pendingWarnings} readOnly={readOnly}
                  lookup={{ question: lookupQuestion(asking, asked), go: lookupGo }} />}
              />
              </div>
            </form>
          ) : (
            <>
              {!readOnly && rows.length > 0 && <p><button type="button" className="btn btn-primary" onClick={() => edit(null)}>Thêm thủ tục mới</button></p>}
              {busy && rows.length === 0 && <div aria-busy="true"><Skeleton lines={3} height={88} /></div>}
              {!busy && !error && rows.length === 0 && (
                <div className="empty-block">
                  <p>{readOnly ? 'Chưa có thủ tục nào. Chuyên viên Sở thêm thủ tục đầu tiên.' : 'Chưa có thủ tục nào. Thêm thủ tục đầu tiên.'}</p>
                  {!readOnly && <button type="button" className="btn btn-primary" onClick={() => edit(null)}>Thêm thủ tục mới</button>}
                </div>
              )}
              <ul className="xw-list" aria-label="Các thủ tục">
                {rows.map((r) => {
                  const name = (r.draft ?? r.jsonld)?.name ?? r.name
                  return (
                    <li key={r.code} className="card xw-row">
                      <div className="xw-row-body">
                        <p className="doc-meta">{r.code} · sửa ngày {fmtDate(r.updated_at)}</p>
                        <h2 className="xw-row-name">{name}</h2>
                        <ul className="chips">
                          <li className="chip" data-tone={r.status === 'xuat-ban' ? 'ok' : 'muted'}>{STATUS[r.status] ?? r.status}</li>
                          {r.draft && r.status === 'xuat-ban' && <li className="chip" data-tone="warn">Có bản nháp chưa được duyệt</li>}
                        </ul>
                      </div>
                      <button id={`d-row-${r.code}`} type="button" className="btn btn-sm" aria-label={`Mở ${name}`} disabled={!!busy} onClick={() => edit(r)}>Mở</button>
                    </li>
                  )
                })}
              </ul>
            </>
          )}
        </>
      )}
    </section>
  )
}
