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
import { kc, api, login, publicApi } from '../../../lib/api.js'
import { fmtDate, moved, domainOf } from '../../../lib/helpers.js'
import { mergeApplied, provenanceOf, readerHttpMessage } from '../../../lib/reader.js'
import { useBusy } from '../../../lib/useBusy.js'
import { useViewDay } from '../../../lib/useViewDay.js'
import { viewedDay } from '../../../lib/viewDay.js'
import { blank, budgetLines, citationWarnings, draftCheckBody, fillFromLookup, focusIsFree, gateState, hasFlow, linkedCode, lookupCode, lookupFailure, lookupFor, lookupLine, lookupNext, lookupOnDay, lookupQuestion, publishRows, withCleanCode, withDefaultFlow, withoutLookupQuestion } from '../../../lib/workshop.js'
import { checkMessage, currentCheck, shownFlowErrors, withBranchStep, withOptional } from '../../../lib/workshopFlow.js'
import { editSaid, undoFor, undone, withFlow } from '../../../lib/flowOps.js'
import { useFlowCheck } from '../../../lib/useFlowCheck.js'
import { JURISDICTIONS, ON_FORM, DocumentList, FieldList, Locked, edited, labelOf, numberOf, same, shown } from './FormParts.js'
import { FlowList } from './FlowList.js'
import { Applied, FIELDS_CHANGED, MadeFrom, Provenance, ReadButton, UNIT, appliedElsewhere, readerFor } from './Reading.js'
import { BuildColumn, CitationWarnings, IngredientsColumn, Workshop } from './Workshop.js'
import { PreviewColumn } from './Preview.js'
import { WorkshopFooter } from './WorkshopFooter.js'
import { PublishResult } from './PublishResult.js'
import { WardMap } from './WardMap.js'
import { TryRun } from './TryRun.js'
import { BO_WORKSHOP_BANNER, workshopAccess } from '../../../lib/roles.js'

const STATUS = { 'xuat-ban': 'Đã xuất bản', nhap: 'Bản nháp' }
const LOOKUP_MS = 20000

export default function DesignerPage() {
  const [rows, setRows] = useState([])
  const [s, setS] = useState(null) // the service being edited
  const [isNew, setIsNew] = useState(false)
  const [errors, setErrors] = useState([])
  const [notice, setNotice] = useState('')
  const [asking, setAsking] = useState(null) // 'publish' | 'discard' | 'open-existing' | 'fill': the in-page confirmation being shown
  const [signer, setSigner] = useState(null) // the certificate a release is signed with: null while loading, false when unreadable
  const [saved, setSaved] = useState('') // the service as last opened or saved, to tell unsaved edits
  const [query, setQuery] = useState('')
  const [found, setFound] = useState([])
  const [articleLabels, setArticleLabels] = useState(new Map())
  const [reading, setReading] = useState(null) // 'flow' | 'form': which list the document reader is open in
  // Kept apart from `reading`: readerFor, the discard question and the workshop all read that one as «a reader is open».
  const [trying, setTrying] = useState(false) // the trial run is open
  const [applied, setApplied] = useState(null) // { kind, said, notes }: what the last apply of a reading did
  const [readings, setReadings] = useState({ rows: [], error: '' })
  const [flowCheck, setFlowCheck] = useState(null) // { key, code, check } | { key, code, error }: the last flow-check answer
  const [recheck, setRecheck] = useState(0) // «Kiểm lại» after a failed check: the same draft is asked about again
  const [looked, setLooked] = useState(null) // { code, lookup, day, undo, filled }: the last fill from «Tra mã», made for `day` (null: today); undo is the draft before it
  const [asked, setAsked] = useState(null) // { code, lookup, day }: a lookup's answer waiting on the footer question
  const [lookupError, setLookupError] = useState(null) // { code, message }: shown next to the code, not in the page's error box
  const [reveal, setReveal] = useState(null) // { tab, focus }: a tab to show below 1024px, and what to focus there
  const [areas, setAreas] = useState(undefined) // the instance's wards from /public/areas: undefined while loading, null when unreadable
  const [result, setResult] = useState(null) // the last publish answer that carried a file and a sha256, for the procedure on screen
  const [mapOpen, setMapOpen] = useState(false) // the static ward map opened from the publish confirmation
  const [flowUndo, setFlowUndo] = useState(null) // { code, before: { flow, xacMinh }, after }: the last structural flow edit
  const [flowSaid, setFlowSaid] = useState('') // what that edit did, for the flow editor's status line
  const lookupCall = useRef(null) // the AbortController of the lookup in flight
  const [openings, setOpenings] = useState(0) // counts procedures opened, so each opening moves focus to its heading
  const [lookingUp, setLookingUp] = useState(null) // { code, call }: the lookup in flight, for the slot's «Đang tra mã…» line
  const resultHeading = useRef(null)
  const opened = useRef(0) // counts procedures opened or left, so a publish answer is shown only where it was asked
  const appliedBox = useRef(null)
  const errorBox = useRef(null)
  const [failures, setFailures] = useState(0)
  const readingsAsk = useRef(0)
  // An apply answers after an await: it merges into the draft as it is then, not as it was when the request left.
  const latest = useRef({ s, isNew, reading })
  useLayoutEffect(() => { latest.current = { s, isNew, reading } })
  // The Bộ role reads and tries; the server refuses its writes, so the buttons that write are not drawn.
  const readOnly = workshopAccess(kc.tokenParsed?.realm_access?.roles) === 'bo'
  const { busy, error, run: track } = useBusy((e) => {
    setErrors(e.errors ?? [])
    setFailures((n) => n + 1)
  })

  const dirty = !!s && JSON.stringify(s) !== saved
  const row = s && !isNew ? rows.find((r) => r.code === s.identifier) : null
  const locked = new Set(row?.package?.locked ?? [])
  const lockedBy = (field, id) => (locked.has(field) ? { disabled: true, 'aria-describedby': `${id}-locked` } : {})
  const national = Boolean(row?.package?.nationalRef)
  const nationalValues = row?.package?.national ?? null
  const differs = nationalValues ? [...locked].filter((f) => !same(s[f], nationalValues[f])) : []
  const takeNational = (field) => setS((cur) => {
    const { [field]: _, ...rest } = cur
    return nationalValues[field] === undefined ? rest : { ...rest, [field]: structuredClone(nationalValues[field]) }
  })
  const offer = (field) => (differs.includes(field) ? { value: nationalValues[field], reset: () => takeNational(field) } : null)
  const lockNote = (field, id) => locked.has(field) && <Locked id={`${id}-locked`} field={field} offer={offer(field)} />
  const run = (label, fn) => {
    setNotice('')
    return track(label, fn)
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
  const addArticle = (id) => changeList('legislation', (list) => (list.includes(id) ? list : [...list, id]))

  /**
   * An edit from the flow editor, from the draft of this render: the undo and the sentence are worked out here, not in
   * a setS updater, which React may call twice. A rename records no undo and says nothing, so typing is not announced.
   */
  function editFlow(kind, change, at) {
    const before = s['x:flow']
    const after = change(before)
    if (after === before) {
      const said = editSaid(kind, before, after, at)
      if (said) setFlowSaid(said)
      return
    }
    const { s: next, note } = withFlow(s, after)
    setS(next)
    if (kind === 'name') return
    setFlowUndo({ code: s.identifier, before: { flow: before, xacMinh: s['x:xacMinh'] }, after: JSON.stringify([next['x:flow'], next['x:xacMinh']]) })
    setFlowSaid([editSaid(kind, before, after, at), note].filter(Boolean).join(' '))
  }
  // undoFor compares the draft with what the edit left, so any later change to the flow or the branch, another
  // procedure, an apply or a lookup fill takes the undo away without each of them having to clear it.
  const flowUndoNow = undoFor(flowUndo, s)
  function undoFlow() {
    if (!flowUndoNow) return
    setS(undone(s, flowUndoNow))
    setFlowUndo(null)
    setFlowSaid('Đã hoàn tác.')
  }

  // The flow is checked live as it is edited. The key leaves out the code, so a code typed into a new procedure asks
  // again too; an answer counts only for the body and the code it was asked about, so it never vouches for another draft.
  const checkKey = s && hasFlow(s) ? JSON.stringify(draftCheckBody(s)) : null
  useFlowCheck(checkKey, `${s?.identifier}|${recheck}`, ({ key, result, error }) => setFlowCheck(
    error ? { key, code: s.identifier, error: checkMessage(error) } : { key, code: s.identifier, check: result }))
  const { check: checked, error: checkError } = currentCheck(flowCheck, checkKey, s?.identifier)
  // A failed check is not asked again until the flow changes, so the footer says where the retry is, on every tab.
  const gate = gateState({ check: checked, error: checkError && `${checkError}. Bấm «Kiểm lại» ở mục Luồng xử lý, phần Thủ tục`, differs, hasFlow: hasFlow(s), capped: s?.['x:verificationTime'] !== undefined, processingTime: s?.processingTime, readOnly })
  const checking = hasFlow(s) && checked === null && checkError === null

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

  const rememberArticles = (list) => setArticleLabels((labels) => new Map([...labels, ...list.map((a) => [a.id, `${a.law} – ${a.article}. ${a.title}`])]))

  const edit = (row) => run('Đang mở…', async () => {
    setOpenings((n) => n + 1)
    stopLookup()
    opened.current++
    setResult(null)
    setMapOpen(false)
    // The workshop mounts again on the next open: a reveal left over would pick its tab and focus.
    setReveal(null)
    setLooked(null)
    setAsked(null)
    setLookupError(null)
    // Reopening a saved procedure after a removal gives the same flow as `after` again: the undo must not come back.
    setFlowUndo(null)
    setFlowSaid('')
    const service = row ? JSON.parse(JSON.stringify(row.draft ?? row.jsonld)) : blank() // a deep copy: the list rows stay as loaded
    // A service without its own flow gets the default one from the server, without counting as an unsaved edit.
    if (row && !service['x:flow']) service['x:flow'] = row.flow
    setS(service)
    setIsNew(!row)
    setSaved(JSON.stringify(service))
    setAsking(null)
    setErrors([])
    setQuery('')
    setFound([])
    setReading(null)
    setTrying(false)
    setApplied(null)
    setFlowCheck(null)
    loadReadings(row?.code ?? null)
    // undated: these are labels for the chips of the draft's own citations, which must not vanish when the day viewed is later.
    if (!articleLabels.size) rememberArticles(await api('/designer/articles', { undated: true }))
  })

  const search = () => run('Đang tìm…', async () => {
    const list = await api(`/designer/articles?q=${encodeURIComponent(query.trim())}`)
    setFound(list)
    rememberArticles(list)
  })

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
    const body = await save(service)
    setNotice('Đã lưu bản nháp. Bản đã xuất bản (nếu có) vẫn đang được dùng.')
    await refreshRows(body)
  })

  async function refreshRows(body) {
    const list = await api('/designer/services')
    setRows(list)
    // A new service gets its default flow once its deadline is saved. It goes into the draft as it is now, and `saved`
    // is what was saved plus that flow, so typing done while the save was out stays and still counts as unsaved.
    const flow = list.find((r) => r.code === body.identifier)?.flow
    if (!body['x:flow'] && flow) {
      setS((cur) => withDefaultFlow(cur, body.identifier, flow))
      setSaved(JSON.stringify({ ...body, 'x:flow': flow }))
    }
  }

  // Read each time the publish question opens, so a renewed certificate shows up without reloading the page.
  useEffect(() => {
    if (asking !== 'publish') return
    let live = true
    setSigner(null)
    api('/packages/signer').then((r) => live && setSigner(r), () => live && setSigner(false))
    return () => { live = false }
  }, [asking])
  // The static map belongs to the publish question: Hủy, Esc, a publish or leaving closes it with the question.
  useEffect(() => { if (asking !== 'publish') setMapOpen(false) }, [asking])
  // The articles offered were those in force on the day then viewed; after a change of day they are no longer an offer.
  const viewing = useViewDay()
  const shownDay = useRef(viewing)
  useEffect(() => {
    if (shownDay.current === viewing) return
    shownDay.current = viewing
    setFound([])
  }, [viewing])
  const wardMap = useRef(null)
  useEffect(() => {
    if (!mapOpen) return
    const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
    // 'start', not 'nearest': the region is taller than what the open footer leaves at 390px, and 'nearest' would align
    // its bottom and hide the heading. html's scroll-padding-top keeps the heading below the sticky nav.
    wardMap.current?.scrollIntoView({ block: 'start', behavior })
  }, [mapOpen])

  const publishNow = () => run('Đang xuất bản…', async () => {
    setAsking(null)
    // A refusal never leaves an earlier success on screen beside its error.
    setResult(null)
    const turn = opened.current
    const { identifier: code } = await save()
    const answer = await api(`/designer/services/${encodeURIComponent(code)}/publish`, { method: 'POST' })
    const ref = typeof answer?.ref === 'string' ? answer.ref : null
    const complete = publishRows(answer, null) !== null
    setNotice(`Đã xuất bản thủ tục ${code}${ref ? ` thành gói ${ref}` : ''}. Người dân có thể hỏi và nộp hồ sơ ngay.${complete ? '' : ' Máy chủ chưa trả đủ tên tệp và sha256 của gói nên chưa hiện bảng kết quả.'}`)
    // The save and the publish are awaited: the person may have left this procedure meanwhile, and the table is its own.
    if (complete && turn === opened.current) setResult(answer)
    setRows(await api('/designer/services'))
  })
  useEffect(() => { if (result) resultHeading.current?.focus() }, [result])
  // The heading holding focus goes away with the panel, so focus returns to the button that made it.
  const closeResult = () => {
    setResult(null)
    ;(document.getElementById('d-publish') ?? heading.current).focus()
  }

  /**
   * The reader's apply runs under the page's busy state, so the list, "Quay lại danh sách" and "Lưu nháp" wait for it.
   * The answer is merged only into the service it was asked for and only while that reader is still open; a flow
   * replaces the flow and its branch, a form takes the fields /apply built. A service not saved yet waits for
   * "Lưu nháp", like any other edit to it. `count` is how many fields the form reader kept; a flow counts its own.
   */
  const applyReading = (kind) => (code, send, readerOpen, count) => run('Đang áp dụng…', async () => {
    // /apply builds the fields from the list as it is now, so a change to it while the request is out must not be overwritten.
    const sent = JSON.stringify(latest.current.s?.['x:fields'])
    const result = await send()
    if (!result) return
    const { s: current, isNew: unsaved } = latest.current
    if (!readerOpen() || current?.identifier !== code) {
      setNotice(appliedElsewhere(kind))
      return
    }
    if (result.kind !== kind) throw new Error(`Kết quả áp dụng không phải ${kind === 'flow' ? 'luồng xử lý' : 'tờ khai'}; bản nháp không đổi.`)
    if (kind === 'form' && JSON.stringify(current['x:fields']) !== sent) {
      setNotice(FIELDS_CHANGED)
      return
    }
    const next = mergeApplied(current, result)
    const notes = result.notes ?? []
    const done = `${kind === 'flow' ? result.flow.length : count} ${UNIT[kind]}`
    setS(next)
    setFlowSaid('') // the edit line described the flow that was just replaced
    setReading(null)
    loadReadings(next.identifier)
    if (unsaved) return setApplied({ kind, said: 'Đã áp dụng. Bấm Lưu nháp để lưu thủ tục.', notes })
    // One sentence once the save is over, instead of one for the apply and another for the save.
    try {
      await save(next)
    } catch (e) {
      setApplied({ kind, said: `Đã áp dụng ${done}; chưa lưu được bản nháp.`, notes })
      throw e
    }
    setApplied({ kind, said: `Đã áp dụng ${done} và đã lưu bản nháp.`, notes })
    await refreshRows(next)
  })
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
      setTrying(false)
    }
    setApplied(null)
    setReading(kind)
  }
  // Pressed again while open, it shows the run's tab without starting the run again.
  const openTry = () => {
    if (reading !== null) return
    setTrying(true)
    setReveal({ tab: 'chay-thu', focus: 'h-try' })
  }
  // Only the run's own close button gives focus back to «Chạy thử»: a close caused by a reader, an opened procedure or
  // leaving has its own place for focus. The footer button is gone while a confirmation is open.
  const closeTry = () => {
    setTrying(false)
    ;(document.getElementById('d-try') ?? document.getElementById('h-procedure'))?.focus()
  }

  // Leaving unmounts the whole workshop, the pressed button with it: focus goes to the row just left, or the heading.
  const heading = useRef(null)
  const listFocus = useRef(null)
  function close() {
    stopLookup()
    opened.current++
    setResult(null)
    setMapOpen(false)
    setReveal(null)
    setLooked(null)
    setAsked(null)
    setLookupError(null)
    setFlowUndo(null)
    setFlowSaid('')
    listFocus.current = s?.identifier ?? ''
    setS(null)
    setErrors([])
    setAsking(null)
    setReading(null)
    setTrying(false)
    setApplied(null)
    setFlowCheck(null)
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
    setFlowSaid('')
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
    setFlowSaid('')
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

  useEffect(() => {
    if (!kc.authenticated) return
    // shortcut: read once per page load; a list that failed to load keeps the plain «Xuất bản» until the page is reloaded.
    publicApi('/areas').then(setAreas, () => setAreas(null))
    const linked = linkedCode(location.search)
    if (new URLSearchParams(location.search).has('ma')) history.replaceState(null, '', location.pathname)
    let list = null
    run('Đang tải…', async () => {
      list = await api('/designer/services')
      setRows(list)
    }).then(() => { if (linked && list) openLinked(linked, list) })
  }, [])

  return (
    <section aria-labelledby="h-designer">
      <h2 id="h-designer" ref={heading} tabIndex={-1}>Thiết kế thủ tục</h2>
      {readOnly && <p className="role-banner"><span aria-hidden="true">i </span>{BO_WORKSHOP_BANNER}</p>}
      {!kc.authenticated ? (
        <p>Đăng nhập bằng tài khoản quản trị quy trình. <button type="button" className="link" onClick={() => login(`${location.pathname}${location.search}`)}>Đăng nhập</button></p>
      ) : (
        <>
          {(error || errors.length > 0) && (
            <div ref={errorBox} className="error" role="alert" tabIndex={-1}>
              <p>{error}</p>
              {errors.length > 0 && <ul>{errors.map((e, i) => <li key={i}>{e}</li>)}</ul>}
            </div>
          )}
          {notice && <p className="status" role="status">{notice}</p>}
          {busy && <p className="status" role="status">{busy}</p>}

          {s ? (
            // Enter in a field must never publish: submit does nothing; publishing is a button plus a confirmation.
            <form className="sheet designer" onSubmit={(e) => e.preventDefault()}>
              <h3 id="h-procedure" tabIndex={-1}>{isNew ? 'Thủ tục mới' : s.name}</h3>
              {result && <PublishResult rows={publishRows(result, areas)} signer={result.signer} heading={resultHeading} onClose={closeResult} areas={areas} />}
              {/* Also gated on the question: the effect that closes the map runs after paint, a frame too late. */}
              {mapOpen && asking === 'publish' && (
                // Esc here is Esc in the confirmation it belongs to; the footer then returns focus to «Xuất bản».
                <section id="ws-ward-map" ref={wardMap} className="ward-map-panel" aria-labelledby="h-ward-map"
                  onKeyDown={(e) => { if (e.key === 'Escape' && !busy) { e.preventDefault(); setAsking(null) } }}>
                  <h4 id="h-ward-map">Các phường sẽ nhận gói</h4>
                  <WardMap areas={areas} phase="sap-nhan" animate={false} />
                </section>
              )}
              <Workshop isNew={isNew} reading={reading} reveal={reveal} trying={trying}
                tryRun={trying && <TryRun s={s} check={checked} gate={gate} readOnly={readOnly} onClose={closeTry} />} marked={codeSlot.error ? 'nguyen-lieu' : null} reader={reading && readerFor(reading, s, () => openReader(null), applyReading(reading))}
                ingredients={
                  <IngredientsColumn
                    codeLabel={<label htmlFor="d-code">Mã thủ tục<span className="req" aria-label="bắt buộc">*</span></label>}
                    codeState={codeSlot.state}
                    code={
                      <>
                        <div className="ask-line">
                          {/* The open reader filed its reading under this code, so the code waits until the reader is closed. */}
                          <input id="d-code" value={s.identifier} readOnly={!isNew || reading !== null} required maxLength={40} pattern="[a-z0-9.\-]{3,40}" placeholder="ví dụ 2.000635"
                            aria-describedby={isNew && !codeNow ? 'd-code-hint' : undefined} onChange={(e) => typeCode(e.target.value)}
                            onKeyDown={(e) => { if (e.key === 'Enter' && isNew) { e.preventDefault(); askCode() } }} />
                          {isNew && (
                            <button id="d-lookup" type="button" className="secondary" disabled={!codeNow} aria-disabled={busy ? true : undefined}
                              aria-describedby={codeNow ? undefined : 'd-code-hint'} onClick={askCode}>Tra mã</button>
                          )}
                        </div>
                        {isNew && !codeNow && <small id="d-code-hint" className="comment">Nhập mã dạng 1.000894</small>}
                        {lookingUp?.code === codeNow && <p className="slot-line" data-tone="info">Đang tra mã…</p>}
                        {codeSlot.error && (
                          <p id="d-lookup-error" className="slot-line" data-tone="error" role="alert"><span aria-hidden="true">✕ </span>{codeSlot.error}</p>
                        )}
                        {codeSlot.line && (
                          <>
                            <p className="slot-line" data-tone={codeSlot.line.state}><span aria-hidden="true">{codeSlot.line.state === 'done' ? '✓' : '!'} </span>{codeSlot.line.text}</p>
                            <CitationWarnings lines={codeWarnings} />
                            {codeSlot.line.missing.length > 0 && <p className="comment">Xuất bản sẽ bị từ chối cho tới khi các Điều này được nạp vào kho điều luật.</p>}
                            {codeSlot.undo && <p className="slot-undo"><button type="button" className="secondary" onClick={undoFill}>Hoàn tác</button></p>}
                          </>
                        )}
                      </>
                    }
                    // Readings belong to each person and the Bộ role cannot read a document, so it has none to show here.
                    flow={readOnly ? null : (
                      <>
                        <ReadButton kind="flow" s={s} open={reading} setOpen={openReader} />
                        {applied?.kind === 'flow' && <Applied applied={applied} box={appliedBox} />}
                        <Provenance readings={readings} />
                      </>
                    )}
                    form={readOnly ? null : (
                      <>
                        <ReadButton kind="form" s={s} open={reading} setOpen={openReader} />
                        {applied?.kind === 'form' && <Applied applied={applied} box={appliedBox} />}
                        {!readings.error && provenanceOf(readings.rows, 'form') && <div className="reader-provenance"><MadeFrom rows={readings.rows} kind="form" /></div>}
                      </>
                    )}
                    documents={<DocumentList s={s} locked={locked.has('documentsRequired')} offer={offer('documentsRequired')} {...listActions('documentsRequired')} add={() => changeList('documentsRequired', (list) => [...list, { name: '', required: true }])} />}
                  />
                }
                build={
                  <BuildColumn
                    warning={
                      differs.length > 0 && (
                        <div className="comment warn" role="status">
                          <p>Khác lớp quốc gia: {differs.map(labelOf).join(', ')}. Xuất bản sẽ bị từ chối cho tới khi dùng lại giá trị quốc gia cho các mục này.</p>
                          {differs.filter((f) => !ON_FORM.includes(f)).map((f) => (
                            <p key={f}>
                              {labelOf(f)}, giá trị quốc gia: {shown(f, nationalValues[f])}{' '}
                              <button type="button" className="secondary" aria-label={`Dùng giá trị quốc gia cho ${labelOf(f)}`} onClick={() => takeNational(f)}>Dùng giá trị quốc gia</button>
                            </p>
                          ))}
                        </div>
                      )
                    }
                    general={
                      <fieldset>
                        <legend>Thông tin chung</legend>
                        <div className="grid">
                          <div className="field">
                            <label htmlFor="d-type">Lĩnh vực</label>
                            <input id="d-type" value={s.serviceType ?? ''} maxLength={100} placeholder="ví dụ Hộ tịch" onChange={(e) => set('serviceType', e.target.value)} {...lockedBy('serviceType', 'd-type')} />
                            {lockNote('serviceType', 'd-type')}
                          </div>
                          <div className="field wide">
                            <label htmlFor="d-name">Tên thủ tục<span className="req" aria-label="bắt buộc">*</span></label>
                            <input id="d-name" value={s.name} required minLength={5} maxLength={200} onChange={(e) => set('name', e.target.value)} {...lockedBy('name', 'd-name')} />
                            {lockNote('name', 'd-name')}
                          </div>
                          <div className="field">
                            <label htmlFor="d-time">Thời hạn giải quyết (ISO 8601)<span className="req" aria-label="bắt buộc">*</span></label>
                            <input id="d-time" value={s.processingTime} required placeholder="P3D = 3 ngày" onChange={(e) => set('processingTime', e.target.value)} {...lockedBy('processingTime', 'd-time')} />
                            {lockNote('processingTime', 'd-time')}
                          </div>
                          <div className="field">
                            <label htmlFor="d-vtime">Thời hạn khi có xác minh (ISO 8601, nếu luật quy định)</label>
                            {/* Left empty, the key goes: an empty string is no duration, and the national layer may set none. */}
                            <input id="d-vtime" value={s['x:verificationTime'] ?? ''} placeholder="P5D = 5 ngày"
                              onChange={(e) => setS((cur) => withOptional(cur, 'x:verificationTime', e.target.value === '' ? undefined : e.target.value))} {...lockedBy('x:verificationTime', 'd-vtime')} />
                            {lockNote('x:verificationTime', 'd-vtime')}
                          </div>
                          <div className="field">
                            <label htmlFor="d-price">Lệ phí (đồng)<span className="req" aria-label="bắt buộc">*</span></label>
                            <input id="d-price" value={s.offers.price ?? ''} type="number" min="0" step="1" inputMode="numeric" required aria-describedby={national ? 'd-fee-rule' : undefined} onChange={(e) => setOffer('price', numberOf(e.target.value))} />
                          </div>
                          <div className="field wide">
                            <label htmlFor="d-fee">Mô tả lệ phí, kèm căn cứ<span className="req" aria-label="bắt buộc">*</span></label>
                            <textarea id="d-fee" value={s.offers.description} rows={2} maxLength={2000} required aria-describedby={national ? 'd-fee-rule' : undefined} onChange={(e) => setOffer('description', e.target.value)} />
                            {national && <p id="d-fee-rule" className="comment">Lệ phí khác lớp quốc gia thì phải thêm ít nhất một căn cứ của tỉnh ở mục Căn cứ pháp lý.</p>}
                          </div>
                          <div className="field wide">
                            <label htmlFor="d-note">Ghi chú thời hạn</label>
                            <textarea id="d-note" value={s['x:processingTimeNote'] ?? ''} rows={2} maxLength={2000} onChange={(e) => set('x:processingTimeNote', e.target.value)} {...lockedBy('x:processingTimeNote', 'd-note')} />
                            {lockNote('x:processingTimeNote', 'd-note')}
                          </div>
                        </div>
                      </fieldset>
                    }
                    place={
                      <>
                        <fieldset {...lockedBy('x:jurisdiction', 'd-place')}>
                          <legend>Nơi nộp hồ sơ</legend>
                          {Object.entries(JURISDICTIONS).map(([id, label]) => (
                            <label key={id} className="radio">
                              <input type="radio" name="jurisdiction" value={id} checked={s['x:jurisdiction'] === id} onChange={() => set('x:jurisdiction', id)} /> {label}
                            </label>
                          ))}
                        </fieldset>
                        {lockNote('x:jurisdiction', 'd-place')}
                      </>
                    }
                    form={
                      <FieldList s={s} setS={setS} {...listActions('x:fields')} add={() => changeList('x:fields', (list) => [...list, { id: '', label: '', type: 'text', required: true }])} />
                    }
                    flow={
                      <FlowList flow={s['x:flow']} branch={s['x:xacMinh']} saved={saved} readOnly={readOnly}
                        lines={withBranchStep(budgetLines(checked, s, { readOnly }), s['x:flow'], s['x:xacMinh'])} errors={shownFlowErrors(checked?.errors)} checkError={checkError}
                        checkAgain={() => { setFlowCheck(null); setRecheck((n) => n + 1) }}
                        setHours={(i, hours) => changeList('x:flow', (flow) => flow.map((step, j) => (j === i ? { ...step, so_gio: hours } : step)))}
                        setBranch={(branch) => setS((cur) => withOptional(cur, 'x:xacMinh', branch))}
                        edit={editFlow} undo={flowUndoNow} onUndo={undoFlow} said={flowSaid} />
                    }
                    legislation={
                      <fieldset>
                        <legend>Căn cứ pháp lý</legend>
                        <ul className="chips">
                          {s.legislation.map((id) => (
                            <li key={id} className="chip">
                              {articleLabels.get(id) ?? id}{' '}
                              <button type="button" className="link danger" aria-label={`Bỏ căn cứ ${articleLabels.get(id) ?? id}`} onClick={() => changeList('legislation', (list) => list.filter((x) => x !== id))}>×</button>
                            </li>
                          ))}
                        </ul>
                        <CitationWarnings lines={pendingWarnings} />
                        <div className="field">
                          <label htmlFor="d-law">Tìm Điều luật (số văn bản, số Điều hoặc tiêu đề)</label>
                          <div className="ask-line">
                            <input id="d-law" value={query} maxLength={100} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); search() } }} />
                            <button type="button" className="secondary" disabled={!!busy} onClick={search}>Tìm</button>
                          </div>
                        </div>
                        {found.length > 0 && (
                          <ul className="picker" aria-label="Kết quả tìm Điều luật">
                            {found.map((a) => (
                              <li key={a.id}>
                                <span>{a.law} – {a.article}. {a.title}</span>
                                <button type="button" className="secondary" disabled={s.legislation.includes(a.id)} onClick={() => addArticle(a.id)}>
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
                preview={<PreviewColumn s={s} areas={areas} readOnly={readOnly} />}
                footer={<WorkshopFooter asking={asking} setAsking={setAsking} busy={busy} row={row} signer={signer} publishNow={publishNow} close={close} back={back} saveDraft={saveDraft} dirty={dirty} reading={reading} gate={gate} checking={checking} checkKey={checkKey} areas={areas} warnings={pendingWarnings} trying={trying} openTry={openTry} mapOpen={mapOpen} setMapOpen={setMapOpen} readOnly={readOnly}
                  lookup={{ question: lookupQuestion(asking, asked), go: lookupGo }} />}
              />
            </form>
          ) : (
            <>
              <p><button type="button" className="primary" onClick={() => edit(null)}>Thêm thủ tục mới</button></p>
              {rows.map((r) => (
                <button key={r.code} id={`d-row-${r.code}`} type="button" className="row as-button" data-domain={domainOf(r.code, (r.draft ?? r.jsonld)?.name ?? r.name)} disabled={!!busy} onClick={() => edit(r)}>
                  <div>
                    <p className="doc-meta">{r.code} · sửa ngày {fmtDate(r.updated_at)} bởi {r.updated_by ?? '—'}</p>
                    <h3>{(r.draft ?? r.jsonld)?.name ?? r.name}</h3>
                    {r.draft && r.status === 'xuat-ban' && <p className="comment warn">Có bản nháp chưa xuất bản</p>}
                  </div>
                  <span className="stamp" data-status={r.status === 'xuat-ban' ? 'Đã duyệt' : undefined}>{STATUS[r.status] ?? r.status}</span>
                </button>
              ))}
            </>
          )}
        </>
      )}
    </section>
  )
}
