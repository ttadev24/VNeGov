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
import { ArrowClockwise, Info, X } from '@phosphor-icons/react'
import { kc, api, login } from '../../../lib/api.js'
import { moved } from '../../../lib/helpers.js'
import { mergeApplied, openReading, readerHttpMessage } from '../../../lib/reader.js'
import { useBusy } from '../../../lib/useBusy.js'
import { useAutosave } from '../../../lib/useAutosave.js'
import { useViewDay } from '../../../lib/useViewDay.js'
import { viewedDay } from '../../../lib/viewDay.js'
import { canStart, jobParts, jobTodo, sketchArticles } from '../../../lib/sketchStart.js'
import { autosaveReady, effectiveText, nothingChanged, submitText, unsavedStep } from '../../../lib/wizard.js'
import { CARDS, LIST_STATES, screenFromUrl, todoItems, urlFor } from '../../../lib/board.js'
import { trialWarning } from '../../../lib/trialView.js'
import { blank, citationWarnings, discardQuestion, fillFromLookup, focusIsFree, linkedCode, lookupCode, lookupFailure, lookupFor, lookupLine, lookupNext, lookupOnDay, lookupQuestion, withCleanCode, withOptional, withoutLookupQuestion } from '../../../lib/workshop.js'
import { CitationWarnings, JURISDICTIONS, DocumentList, DurationField, FieldList, Req, StepList, edited, newDocument, newField, numberOf } from './FormParts.js'
import { Applied, FIELDS_CHANGED, Provenance, ReadButton, ResumeReading, UNIT, appliedElsewhere, readerFor } from './Reading.js'
import StartScreen, { Slot } from './StartScreen.js'
import ServiceList, { sampleFiles } from './ServiceList.js'
import Board from './Board.js'
import BoardHeader, { Question } from './BoardHeader.js'
import PartScreen from './PartScreen.js'
import RulesTab from './RulesTab.js'
import WorkflowTab from './WorkflowTab.js'
import TrialStep from './TrialStep.js'
import { workshopAccess } from '../../../lib/roles.js'
import { citeLabel } from '../../../lib/checklistView.js'
import { useLawLabels } from '../../../lib/useLawLabels.js'

const STATUS = { 'xuat-ban': 'Đang dùng', nhap: 'Bản nháp' }
const LOOKUP_MS = 20000
const SAMPLE = '2.000635' // the code «Thử với tài liệu mẫu» sketches, with the two sample files of ServiceList
const hhmm = (d) => d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })

// The Bộ role reads only: every box of a step is disabled at once, since the server refuses what it would save.
const Locked = ({ locked, children }) => <fieldset className="edit-lock" disabled={locked}>{children}</fieldset>

export default function DesignerPage() {
  const [rows, setRows] = useState([])
  const [submits, setSubmits] = useState(0)
  const [s, setS] = useState(null) // the service being edited
  const [isNew, setIsNew] = useState(false)
  const [errors, setErrors] = useState([])
  const [notice, setNotice] = useState('')
  const [asking, setAsking] = useState(null) // 'submit' | 'discard' | 'open-existing' | 'fill' | 'sketch-existing' | 'sample-reset': the confirmation shown in place of the button that asked it
  const [saved, setSaved] = useState('') // the service as last opened or saved, to tell unsaved edits
  const savedNow = useRef('') // the same, readable right after a save, before the page has drawn again
  const markSaved = (text) => { savedNow.current = text; setSaved(text) }
  const [query, setQuery] = useState('')
  const [found, setFound] = useState(null) // the articles of the last search; null before any
  const [articleLabels, setArticleLabels] = useState(new Map())
  const lawLabels = useLawLabels()
  // Until the article titles arrive, a chip still reads as a person names the law, never as its slug (DESIGN.md section 5).
  const basisLabel = (id) => articleLabels.get(id) ?? citeLabel(id, lawLabels)
  const [reading, setReading] = useState(null) // 'form' while the document reader is open, else null
  const [resume, setResume] = useState(null) // id of the stored reading «Rà tiếp» reopened, else null
  const [applied, setApplied] = useState(null) // { said, notes }: what the last apply of a reading did
  const [readings, setReadings] = useState({ rows: [], error: '' })
  const [looked, setLooked] = useState(null) // { code, lookup, day, undo, filled }: the last fill from «Tra mã», made for `day` (null: today); undo is the draft before it
  const [asked, setAsked] = useState(null) // { code, lookup, day }: a lookup's answer waiting on the bar's question
  const [lookupError, setLookupError] = useState(null) // { code, message }: shown next to the code, not in the page's error box
  const [reveal, setReveal] = useState(null) // { step, focus }: a part to show (step is its id), and what to focus there
  const [fresh, setFresh] = useState(false) // opened with «Thêm thủ tục»: not autosaved before the start screen is left
  const [leftStart, setLeftStart] = useState(false) // a new procedure is not autosaved until the person has left the start screen
  const [focusNext, setFocusNext] = useState(null) // the id to focus once the screen holding it is shown
  const [kids, setKids] = useState({}) // the autosave status each of the rules and workflow steps reports
  const [effective, setEffective] = useState('') // the effective day asked in the submit question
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
  const [startFiles, setStartFiles] = useState([]) // the start screen: [{ file, name, label }] the sketch reads from
  const [jobs, setJobs] = useState({}) // the four jobs of the sketch: { status, text }
  const [commands, setCommands] = useState({}) // what each part is told to do: { id, ... }, null once it has ended
  const [part, setPart] = useState(null) // the screen on show: null is the board, else the id of a part (?phan= in the address)
  const [infoOpen, setInfoOpen] = useState(false) // the card «Thông tin» is open on the board
  const [askInfo, setAskInfo] = useState(null) // the code outside the catalogue whose name and place the start screen asks
  const [moreAfterOpen, setMoreAfterOpen] = useState(null) // «Mở và phác thêm»: the code whose three jobs start once that procedure is drawn
  const [autoSketch, setAutoSketch] = useState(false) // the sample: «Phác thủ tục» is pressed once its code and files are drawn
  const latest = useRef({ s, isNew, reading, startFiles, jobs, part, startOpen: false })
  useLayoutEffect(() => { latest.current = { s, isNew, reading, startFiles, jobs, part, startOpen } })
  const commandNo = useRef(0)
  const commandIds = useRef({}) // the command each job is waiting on; a report from any other is stale
  const sketchRun = useRef(0) // the sketch on its way; a new code or opening drops the one before
  const ownReader = useRef(false) // the open reader was opened by this sketch's form command, so a retry may hand it the file again
  const askWait = useRef(null) // resolves with how the lookup question ended, while the sketch waits for it
  const [hold, setHold] = useState(false) // the sketch's own save is on its way: the autosave waits, so two saves of a new procedure never race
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

  // The address of a screen: the code once the procedure is saved, and the part on show.
  const address = (code, at) => `${location.pathname}${code || at ? urlFor({ code, part: at }) : ''}`
  // `at` is the part a reload comes back to; a new procedure opens on its start screen.
  // keepFiles: the files dropped on the start screen stay, for the sketch to read into the opened procedure.
  const edit = (row, { part: at = null, keepFiles = false } = {}) => run('Đang mở…', async () => {
    setOpenings((n) => n + 1)
    stopLookup()
    resetSketch(!keepFiles)
    setEffective('')
    // A reveal left over would pick its step and focus.
    setReveal(null)
    setFocusNext(null)
    setKids({})
    setLooked(null)
    setAsked(null)
    setLookupError(null)
    const service = row ? JSON.parse(JSON.stringify(row.draft ?? row.jsonld)) : blank() // a deep copy: the list rows stay as loaded
    setS(service)
    setIsNew(!row)
    setFresh(!row)
    setLeftStart(false)
    const first = row ? (at === 'bat-dau' ? null : at) : 'bat-dau'
    setPart(first)
    setInfoOpen(false)
    history.replaceState(null, '', address(row?.code ?? null, row ? first : null))
    markSaved(JSON.stringify(service))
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
    if (body.identifier !== service.identifier) setS(body)
    // Read when sent, not from the render that made this function: a save started earlier may have created the service.
    const first = latest.current.isNew
    await api(`/designer/services/${encodeURIComponent(body.identifier)}${first ? '?new=1' : ''}`, { method: 'PUT', body })
    latest.current.isNew = false // a save that follows at once must not ask for a new service again
    // Saved once, the procedure has an address: a reload opens it again instead of the list.
    if (first && latest.current.s?.identifier === body.identifier) history.replaceState(null, '', address(body.identifier, latest.current.part))
    setIsNew(false)
    setErrors([])
    markSaved(JSON.stringify(body))
    // The list is refreshed after a save and may fail: reopening a row must not start from the older draft.
    setRows((rs) => rs.map((r) => (r.code === body.identifier ? { ...r, draft: body } : r)))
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

  // Saves the draft by itself a moment after the last edit; never while a reader is open, a role only reads, or the code is not valid yet.
  // A new procedure waits until the start screen is left (its code is still being typed), and a fill from «Tra mã» waits for
  // the first edit after it, so «Hoàn tác» (which belongs to the start screen) is not cleared by a save of what the officer has not looked at.
  useEffect(() => { if (s && part !== 'bat-dau') setLeftStart(true) }, [part])
  const holdFill = part === 'bat-dau' && Boolean(looked?.undo) && JSON.stringify(s) === looked.filled
  // A bundle waiting for the Lãnh đạo Sở is read only, like the Bộ role: nothing saves, edits or sketches into it.
  const listed = rows.find((r) => r.code === s?.identifier)
  const waiting = !isNew && listed?.state === 'cho-duyet'
  const locked = readOnly || waiting
  const startOpen = !locked
  const auto = useAutosave({ value: s, ready: !locked && reading === null && autosaveReady(s) && (!fresh || leftStart) && !holdFill && !hold, dirty, save: (v) => save(v) })

  // The articles offered were those in force on the day then viewed; after a change of day they are no longer an offer.
  const viewing = useViewDay()
  const shownDay = useRef(viewing)
  useEffect(() => {
    if (shownDay.current === viewing) return
    shownDay.current = viewing
    setFound(null)
  }, [viewing])
  // Every autosave settles before the bundle is checked or sent: what the officer sees is what goes.
  const flushAll = () => Promise.all([auto.flush(), ...Object.values(kids).map((k) => k?.flush())])
  // The check of the whole procedure (what changed, what blocks, why a part came back), asked again on coming back to the
  // board and after each autosave.
  const [check, setCheck] = useState({ parts: [], blockers: [], returnReason: null })
  const checkNo = useRef(0)
  const loadCheck = async () => {
    const no = ++checkNo.current
    try {
      const result = await api(`/designer/services/${s.identifier}/check`)
      if (no === checkNo.current) setCheck(result)
    } catch {} // the last check stays on screen; submitting asks the server again
  }
  const savedStamp = [auto.savedAt, kids['quy-tac']?.savedAt, kids['quy-trinh']?.savedAt].map((d) => d?.getTime() ?? 0).join()
  useEffect(() => {
    if (s && !isNew) loadCheck()
  }, [part === null, savedStamp, s?.identifier, isNew])
  // The newest finished trial run, and whether it ran the workflow now in the draft: the state of the card «Chạy thử» and a warning on the board.
  const [lastTrial, setLastTrial] = useState(null)
  const trialNo = useRef(0)
  const loadLatest = async () => {
    const no = ++trialNo.current
    try {
      // The hash of the workflow a run would play now; no workflow is a 204, an empty body, and then no run can match.
      const hash = (await api(`/designer/services/${s.identifier}/trials/source`))?.luongHash
      const answer = await api(`/designer/services/${s.identifier}/trials/latest${hash ? `?hash=${hash}` : ''}`)
      // No run yet is a 204, which comes back as an empty body.
      if (no === trialNo.current) setLastTrial(answer?.run ? answer : null)
    } catch {} // the last answer stays on screen: it is a hint, and coming back to the board asks again
  }
  const workflowSaved = kids['quy-trinh']?.savedAt?.getTime()
  useEffect(() => {
    if (s && !isNew) loadLatest()
    else setLastTrial(null)
  }, [s?.identifier, isNew, part === null, workflowSaved])
  // The whole procedure goes to the Lãnh đạo Sở as one bundle; it reaches the citizens only when they approve it.
  // Flushes every autosave, then refuses (true) when an edit is still unsaved: that edit must not be left out of the bundle.
  const refuseUnsaved = async () => {
    try {
      await flushAll()
    } catch {
      return true // the failed save is in the save status with «Thử lại»
    }
    // A flush saves nothing when the code is not valid, a rule set has gaps or a reading is open.
    const left = unsavedStep({ unsaved: JSON.stringify(latest.current.s) !== savedNow.current, blocked: Object.values(kids).some((k) => k?.blocked), reading: latest.current.reading })
    if (!left) return false
    setErrors([`Chưa trình: còn thay đổi chưa lưu ở phần ${labelOf(left)}. Hãy hoàn tất rồi trình lại.`])
    setReveal({ step: left })
    return true
  }
  const askSubmit = async () => {
    if (running(latest.current.jobs)) return
    if (await refuseUnsaved()) return
    await loadCheck()
    setAsking('submit')
  }
  const submitNow = () => run('Đang trình duyệt…', async () => {
    setAsking(null)
    // The parts stay open while the question is: an edit made since is flushed, or the bundle is not sent.
    if (await refuseUnsaved()) return
    const code = s.identifier.trim()
    await api(`/designer/services/${code}/submit`, { method: 'POST', body: { effectiveFrom: effective || null } })
    setSubmits((n) => n + 1) // the parts reload, so they see the draft as waiting for approval
    setNotice(`Đã trình gói thủ tục ${code}. Lãnh đạo Sở duyệt xong, cả gói có hiệu lực ${effectiveText(effective)}.`)
    await Promise.all([refreshRows(), loadCheck()])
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
    ownReader.current = false
    if (latest.current.jobs['to-khai']?.status === 'done') setJob('to-khai', { status: 'done', text: `đã áp dụng ${done} vào bản nháp` })
    loadReadings(next.identifier)
    if (unsaved) return setApplied({ said: 'Đã áp dụng. Thủ tục tự lưu khi có mã và tên hợp lệ.' })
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
  // The error box sits above the parts, but the person may be on another screen or far down the page: focus takes it to them.
  // Counted, not keyed on the message, so the same error twice in a row still moves focus. Declared after the effect
  // above, so when an apply is followed by a failed save in the same commit, the error is what gets focus.
  useEffect(() => { if (failures) errorBox.current?.focus() }, [failures])
  const openReader = (kind) => {
    // The code is read-only while a reader is open, and the reader holds work a fill or an opened row would throw away.
    if (kind) {
      stopLookup()
      closeLookupQuestion()
      ownReader.current = false // opened by hand; the sketch sets it again when it opens one
      // The reader files its reading under the code and keeps it read-only, so it gets the code as the server takes it.
      setS(withCleanCode)
    }
    setApplied(null)
    setResume(null)
    setReading(kind)
    // The reading just left may now be applied or dropped, so the reminder is asked again.
    if (!kind) loadReadings(latest.current.s?.identifier ?? null)
    // Closing the reader takes the reading away, so the sketch's form job is not running any more.
    if (!kind) ownReader.current = false
    if (!kind && ['busy', 'error', 'done'].includes(latest.current.jobs['to-khai']?.status)) endJob('to-khai', { status: 'empty', text: 'Đã đóng bộ đọc, chưa áp dụng thẻ nào' })
  }
  // Leaving unmounts the whole workshop, the pressed button with it: focus goes to the row just left, or the heading.
  const heading = useRef(null)
  const listFocus = useRef(null)
  function close() {
    stopLookup()
    resetSketch(true)
    setReveal(null)
    setLooked(null)
    setAsked(null)
    setLookupError(null)
    listFocus.current = s?.identifier ?? ''
    setS(null)
    setKids({})
    setCheck({ parts: [], blockers: [], returnReason: null })
    setFocusNext(null)
    setErrors([])
    setAsking(null)
    setReading(null)
    setApplied(null)
    loadReadings(null)
    setInfoOpen(false)
    history.replaceState(null, '', location.pathname)
    // The autosave may have changed the list while the procedure was open.
    run('Đang tải danh sách thủ tục…', refreshRows, 'list')
  }
  // Leaving first saves what is waiting. A save that fails, a draft that cannot be saved yet (no valid code, a rule set with gaps)
  // and an open reading are unsaved work: the question names it. The reading's cards are not in the draft until applied.
  const back = async () => {
    const waiting = Object.values(kids).some((k) => k?.blocked)
    try {
      await flushAll()
    } catch {
      return setAsking('discard')
    }
    const unsaved = JSON.stringify(latest.current.s) !== savedNow.current
    if (unsaved || waiting || latest.current.reading !== null || running(latest.current.jobs)) return setAsking('discard')
    close()
  }
  // The button that opened the procedure is gone with the list: focus goes to the procedure's heading instead of the page.
  useEffect(() => { if (openings) document.getElementById(latest.current.part ? `xs-h-${latest.current.part}` : 'h-procedure')?.focus() }, [openings])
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
    settleAsk({ kind: 'cancelled' })
  }

  // --- the sketch of the start screen ---
  const running = (list) => Object.values(list).some((j) => j?.status === 'busy' || j?.status === 'wait')
  const setJob = (id, job) => setJobs((cur) => ({ ...cur, [id]: job }))
  const settleAsk = (how) => {
    const done = askWait.current
    askWait.current = null
    done?.(how)
  }
  // A job ended: its command is spent, so a rebuilt part does not run it again and a late report is not heard.
  const endJob = (id, job) => {
    commandIds.current[id] = null
    setCommands((cur) => ({ ...cur, [id]: null }))
    setJob(id, job)
  }
  // The onJob of one command: only the command each job waits on now is heard.
  const reportJob = (id, cmdId) => (job) => {
    if (cmdId == null || commandIds.current[id] !== cmdId) return
    if (job.status === 'busy') return setJob(id, job)
    endJob(id, job)
  }
  // The form job's reader reports on its own too once its command has ended: a read the officer starts by hand in the
  // sketch's reader (its «Thử lại») still tells the ① line how it ended.
  const formJob = (job) => {
    const cmd = commands['to-khai']?.id
    if (cmd != null && commandIds.current['to-khai'] === cmd) return reportJob('to-khai', cmd)(job)
    if (!ownReader.current) return
    setJob('to-khai', job)
  }
  const resetSketch = (withFiles) => {
    sketchRun.current += 1
    settleAsk({ kind: 'stopped' })
    commandIds.current = {}
    ownReader.current = false
    setHold(false)
    setJobs({})
    setCommands({})
    setAskInfo(null)
    setMoreAfterOpen(null)
    setAutoSketch(false)
    if (withFiles) setStartFiles([])
  }
  const newCommand = (id, command) => {
    const cmd = { id: ++commandNo.current, ...command }
    commandIds.current[id] = cmd.id
    setCommands((cur) => ({ ...cur, [id]: cmd }))
    setJob(id, { status: 'busy' })
    return cmd
  }
  // One of the three jobs that read the saved draft; the part it is told to is built (or already is) by now.
  function runJob(id, service) {
    const files = latest.current.startFiles
    if (id === 'to-khai') {
      const form = files.find((f) => f.label === 'to-khai')
      if (!form) return setJob(id, { status: 'empty', text: 'Không có tệp mẫu tờ khai' })
      // A reader left open by a failed form job holds no card (an error empties them), so it takes the file again.
      const again = ownReader.current && latest.current.reading === 'form' && latest.current.jobs[id]?.status === 'error'
      if (latest.current.reading !== null && !again) return setJob(id, { status: 'error', text: 'Bộ đọc tài liệu đang mở ở bước Giấy tờ và tờ khai. Hãy đóng nó rồi thử lại.' })
      newCommand(id, { file: form.file })
      if (!again) {
        openReader('form')
        ownReader.current = true
      }
    } else if (id === 'quy-trinh') {
      const docs = files.filter((f) => f.label !== 'to-khai').map((f) => f.file)
      if (!docs.length) return setJob(id, { status: 'empty', text: 'Không có tài liệu quy trình' })
      newCommand(id, { files: docs, prompt: `Tạo quy trình giải quyết thủ tục ${service.name}` })
    } else runRules(service)
  }
  // The status of the draft's articles is asked again each time: the legislation may have changed since the code was looked up.
  async function runRules(service) {
    const mine = sketchRun.current
    setJob('quy-tac', { status: 'busy' })
    let citations = []
    try {
      const lookup = await api(`/designer/lookup/${encodeURIComponent(service.identifier)}`, { signal: AbortSignal.timeout(LOOKUP_MS) })
      if (Array.isArray(lookup.citations)) citations = lookup.citations
    } catch (e) {
      if (sketchRun.current !== mine) return
      // A code the snapshot does not hold has no citation status to read: it is the same as an empty list.
      if (e?.status !== 404) return setJob('quy-tac', { status: 'error', text: lookupFailure(e) })
    }
    if (sketchRun.current !== mine) return
    const articles = sketchArticles(citations, latest.current.s?.legislation ?? service.legislation)
    if (!articles.length) return setJob('quy-tac', { status: 'empty', text: 'Căn cứ pháp lý chưa có Điều nào đang có hiệu lực trong kho điều luật' })
    newCommand('quy-tac', { articles })
  }
  const afterSave = ['to-khai', 'quy-trinh', 'quy-tac']
  const startable = (list, id) => ['idle', 'blocked'].includes(list[id]?.status ?? 'idle')
  const blockedText = 'Cần tên thủ tục và nơi nộp hồ sơ ở bước Thông tin để AI phác phần này'
  const blockAfterSave = (text) => setJobs((cur) => ({ ...cur, ...Object.fromEntries(afterSave.map((id) => [id, { status: 'blocked', text }])) }))

  // «Phác thủ tục»: look the code up, save the draft, then start the three jobs that read it.
  async function sketchAll() {
    if (!codeNow || busy || running(latest.current.jobs)) return
    if (!latest.current.isNew) {
      // Already saved (a second press): only the jobs not run yet or blocked start; a finished or failed one is never run again.
      for (const id of afterSave) if (startable(latest.current.jobs, id)) runJob(id, latest.current.s)
      return
    }
    resetSketch(false)
    const mine = sketchRun.current
    const alive = () => sketchRun.current === mine
    setHold(true)
    try {
      await sketchNew(alive)
    } finally {
      if (alive()) setHold(false)
    }
  }
  async function sketchNew(alive) {
    setJob('thong-tin', { status: 'busy' })
    let outcome = await lookUp(codeNow)
    if (!alive()) return
    if (outcome.kind === 'asked') {
      setJob('thong-tin', { status: 'wait', text: 'Chờ bạn trả lời câu hỏi về mã thủ tục' })
      outcome = await new Promise((resolve) => { askWait.current = resolve })
      if (!alive()) return
    }
    if (outcome.kind === 'opened') return setJob('thong-tin', { status: 'empty', text: 'Mã đã có, đã mở thủ tục đó thay vì tạo mới' })
    if (outcome.kind === 'kept') return setJob('thong-tin', { status: 'empty', text: 'Mã đã có, nên chưa phác gì: đổi mã hoặc mở thủ tục đó' })
    if (outcome.kind === 'dropped' || outcome.kind === 'stopped') return setJob('thong-tin', { status: 'empty', text: 'Mã hoặc bản nháp đã đổi trong lúc tra, nên chưa điền gì' })
    if (outcome.kind === 'filled') {
      setJob('thong-tin', { status: 'done', text: 'đã điền thông tin chung và giấy tờ phải nộp từ mã' })
    } else if (outcome.kind === 'failed' && outcome.notFound) {
      // A code outside the catalogue: the start screen asks the name and place itself, and the sketch goes on from there.
      if (!autosaveReady(latest.current.s)) {
        setJob('thong-tin', { status: 'empty', text: 'Mã chưa có trong danh mục: nhập tên thủ tục và nơi nộp hồ sơ ở trên' })
        setAskInfo(codeNow)
        setReveal({ step: 'bat-dau', focus: 'd-start-name' })
        return
      }
      setJob('thong-tin', { status: 'empty', text: 'Mã chưa có trong danh mục: giữ tên và nơi nộp bạn đã nhập' })
    } else if (outcome.kind === 'failed') {
      setJob('thong-tin', { status: 'error', text: outcome.message })
    } else {
      setJob('thong-tin', { status: 'empty', text: 'Giữ các ô bạn đã nhập, không điền từ mã' })
    }
    const draft = outcome.draft ?? latest.current.s
    setLeftStart(true)
    if (!autosaveReady(draft)) return blockAfterSave(blockedText)
    await saveAndRun(draft, alive)
  }
  // The board takes the place of the start screen once the sketch saves, so the officer reviews while the jobs run. No step of
  // history: Back from the board does not lead to a start screen whose sketch has begun.
  function leaveStart() {
    if (latest.current.part !== 'bat-dau') return
    setPart(null)
    latest.current.part = null
    history.replaceState(null, '', address(latest.current.isNew ? null : latest.current.s?.identifier, null))
    setFocusNext('h-procedure')
  }
  async function saveAndRun(draft, alive) {
    leaveStart()
    let body = null
    await run('Đang lưu…', async () => {
      body = await save(draft)
      await refreshRows()
    }, 'save')
    if (!alive()) return
    if (!body) return blockAfterSave('Chưa lưu được bản nháp, nên AI chưa phác phần này. Sửa lỗi ở trên rồi bấm «Phác thủ tục» lại')
    for (const id of afterSave) runJob(id, body)
  }
  // «Phác với thông tin này»: the name and place asked on the start screen go into the draft, and the sketch goes on from its save.
  async function sketchInfo({ name, place }) {
    if (busy || running(latest.current.jobs)) return
    const draft = { ...latest.current.s, name, 'x:jurisdiction': place }
    setS(draft)
    setAskInfo(null)
    setJob('thong-tin', { status: 'done', text: 'đã ghi tên và nơi nộp hồ sơ bạn nhập' })
    setLeftStart(true)
    const mine = sketchRun.current
    const alive = () => sketchRun.current === mine
    setHold(true)
    try {
      await saveAndRun(draft, alive)
    } finally {
      if (alive()) setHold(false)
    }
  }
  const retryJob = (id) => {
    if (!canStart(latest.current.jobs, id)) return
    if (id !== 'thong-tin') return runJob(id, latest.current.s)
    // The code was looked up before the draft was saved; once it is saved a lookup no longer fills it.
    if (latest.current.isNew) sketchAll()
    else setJob(id, { status: 'empty', text: 'Thủ tục đã lưu: điền tay ở bước Thông tin' })
  }
  const moreJobs = () => { for (const id of afterSave) if (startable(latest.current.jobs, id)) runJob(id, latest.current.s) }
  // «Mở và phác thêm»: once the opened procedure is drawn (latest holds it), the kept files are read into it.
  useEffect(() => {
    if (!moreAfterOpen || isNew || s?.identifier !== moreAfterOpen) return
    setMoreAfterOpen(null)
    setJob('thong-tin', { status: 'empty', text: 'Mã đã có: đã mở thủ tục đó và phác thêm từ các tệp' })
    moreJobs()
  }, [moreAfterOpen, isNew, s?.identifier])
  useEffect(() => stopLookup, [])
  // A reveal shows a part that holds something the person must see, such as a lookup's error after they moved to another
  // screen. Focus waits for the render that unhides the panel.
  useEffect(() => {
    if (!reveal) return
    show(reveal.step)
    setFocusNext(reveal.focus ?? null)
  }, [reveal])
  useEffect(() => {
    if (!focusNext) return
    document.getElementById(focusNext)?.focus()
    setFocusNext(null)
  }, [focusNext, part, infoOpen])
  // Back and Forward move between the board and the parts of the procedure on screen; the address says which.
  useEffect(() => {
    const moved = () => {
      if (!latest.current.s) return
      const was = latest.current.part
      const url = screenFromUrl(location.search).part
      const at = url === 'bat-dau' && !latest.current.startOpen ? null : url
      setPart(at)
      // Focus follows the screen as a click would: back on the board, it goes to the button of the card just left.
      setFocusNext(at ? `xs-h-${at}` : was && was !== 'bat-dau' ? `xb-open-${was}` : 'h-procedure')
    }
    addEventListener('popstate', moved)
    return () => removeEventListener('popstate', moved)
  }, [])
  // The confirmation takes the place of the buttons and its opener goes with them, so when it closes focus goes back by hand.
  const shown = useRef(null)
  useEffect(() => {
    const was = shown.current
    shown.current = asking
    if (asking || !was) return
    if (was === 'submit' || was === 'discard') document.getElementById(was === 'submit' ? 'd-submit' : 'xs-back')?.focus()
    // A lookup question was opened by «Tra mã». It also closes when the code is changed, and then focus stays where the
    // person is typing: it moves only when it was in the bar or has been dropped.
    else {
      const at = document.activeElement
      if (!at || at === document.body || document.querySelector('.xb-ask')?.contains(at)) document.getElementById('d-lookup')?.focus()
    }
  }, [asking])

  // The notice of a procedure opened by its code is about the opening: it stays until the officer goes to another screen.
  const opened = useRef('')
  const showOpened = (code, r) => {
    opened.current = `Mã ${code} đã có trong danh sách (${STATUS[r.status] ?? r.status}), đã mở thủ tục đó thay vì tạo mới.`
    setNotice(opened.current)
  }

  // Never from the lookup's `service` or `current`: the row is opened as the list holds it, like a click on it.
  async function openRow(code, list, { keepFiles = false } = {}) {
    const r = list.find((x) => x.code === code)
    if (!r) {
      setLookupError({ code, message: `Mã ${code} đã có nhưng chưa thấy trong danh sách; hãy tải lại trang.` })
      if (focusIsFree(document.activeElement)) setReveal({ step: 'bat-dau', focus: 'd-lookup' })
      return
    }
    await edit(r, { keepFiles })
    if (keepFiles) setMoreAfterOpen(code)
    // After the open: its run clears the notice when it starts.
    showOpened(code, r)
  }

  // `day` is the day the lookup was made for: its citation statuses are true for that day only.
  function fill(code, lookup, day) {
    const undo = latest.current.s
    const next = fillFromLookup(undo, lookup)
    setS(next)
    setLooked({ code, lookup, day, undo, filled: JSON.stringify(next) })
    setNotice(`Đã điền thủ tục mới từ mã ${code}${lookupLine(lookup).state === 'done' ? '.' : '; có điều cần xem ở ô Mã thủ tục.'}`)
    return next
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
    let failure = null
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
        failure = { kind: 'failed', notFound: e?.status === 404, message: lookupFailure(e) }
        setLookupError({ code, message: failure.message })
        // The error is an alert, so it is read once wherever focus is. Focus (and the screen) moves to «Tra mã»
        // only when nobody is using it; someone typing elsewhere keeps their place.
        if (focusIsFree(document.activeElement)) setReveal({ step: 'bat-dau', focus: 'd-lookup' })
      } finally {
        if (lookupCall.current === call) lookupCall.current = null
        setLookingUp((l) => (l?.call === call ? null : l))
      }
    })
    // What came of it, for the sketch that asked: filled (with the draft), opened, asked, failed, dropped or stopped.
    if (!answer) return failure ?? { kind: 'stopped' }
    const { lookup, list, day } = answer
    if (list) setRows(list)
    const next = lookupNext(latest.current, code, lookup)
    if (next === 'drop') return { kind: 'dropped' }
    rememberCitations(lookup)
    // The files dropped for this code are not given up without asking: the sketch can go into the procedure that has it.
    if (lookup.existing === true && latest.current.startFiles.length > 0) {
      setAsked({ code, lookup, day })
      setAsking('sketch-existing')
      setReveal({ step: 'bat-dau' })
      return { kind: 'asked' }
    }
    if (next === 'open') {
      await openRow(code, list)
      return { kind: 'opened' }
    }
    if (next === 'fill') return { kind: 'filled', draft: fill(code, lookup, day), lookup }
    setAsked({ code, lookup, day })
    setAsking(next === 'ask-open' ? 'open-existing' : 'fill')
    setReveal({ step: 'bat-dau' })
    return { kind: 'asked' }
  }

  // The lookup question's «Thay» or «Mở thủ tục đó». The draft may have changed while it waited, so it is checked again.
  function lookupGo() {
    const pending = asked
    const was = asking
    setAsking(null)
    setAsked(null)
    if (was === 'sample-reset') return sampleGo(pending)
    if (!pending || !lookupFor(latest.current, pending.code)) {
      setNotice('Chưa điền gì: mã đã đổi hoặc đang đọc tài liệu. Hãy tra mã lại.')
      settleAsk({ kind: 'cancelled' })
      return
    }
    if (pending.lookup.existing === true) {
      settleAsk({ kind: 'opened' })
      return openRow(pending.code, rows, { keepFiles: was === 'sketch-existing' })
    }
    settleAsk({ kind: 'filled', draft: fill(pending.code, pending.lookup, pending.day), lookup: pending.lookup })
  }

  // «Thử với tài liệu mẫu»: a new start screen with the sample code and files, then «Phác thủ tục» by itself. A sample already
  // drafted is not thrown away without asking, and one waiting for approval can only be opened.
  async function startSample() {
    const row = rows.find((r) => r.code === SAMPLE)
    const waiting = row?.state === 'cho-duyet'
    const drafted = Boolean(row) && (waiting || Boolean(row.draft) || ['nhap', 'tra-ve'].includes(row.state))
    await edit(null)
    let files = null
    await run('Đang tải tài liệu mẫu…', async () => { files = await sampleFiles() })
    if (!files) return
    set('identifier', SAMPLE)
    setStartFiles(files)
    if (!drafted) return setAutoSketch(true)
    setAsked({ code: SAMPLE, waiting })
    setAsking('sample-reset')
  }
  const openSample = () => {
    const row = rows.find((r) => r.code === SAMPLE)
    return row ? edit(row) : close()
  }
  // «Làm lại từ đầu» throws the drafts of the sample away and sketches it again; while it waits, the main button opens it.
  async function sampleGo(pending) {
    if (pending?.waiting) return openSample()
    let reset = false
    await run('Đang bỏ bản nháp mẫu…', async () => {
      await api(`/designer/services/${SAMPLE}/reset`, { method: 'POST' })
      reset = true
      await refreshRows()
    })
    if (reset) setAutoSketch(true)
  }
  // The safe button: «Mở bản đang làm», or «Hủy» back to the list while the sample waits.
  const sampleKeep = () => {
    const pending = asked
    setAsking(null)
    setAsked(null)
    return pending?.waiting ? close() : openSample()
  }

  function undoFill() {
    setS(looked.undo)
    setLooked(null)
    setNotice(`Đã bỏ các giá trị vừa điền từ mã ${looked.code}.`)
    setReveal({ step: 'bat-dau', focus: 'd-lookup' })
  }

  const codeNow = s ? lookupCode(s.identifier) : null
  const askCode = () => { if (codeNow && !busy) lookUp(codeNow) }
  // The sample's own press of «Phác thủ tục», from the render that holds its code and files.
  useEffect(() => {
    if (!autoSketch || busy || !isNew || codeNow !== SAMPLE || !startFiles.length) return
    setAutoSketch(false)
    sketchAll()
  }, [autoSketch, busy, isNew, codeNow, startFiles])
  // A lookup still running, and the question about its answer, are about the code as it was.
  const typeCode = (value) => {
    if (lookupCode(value) !== codeNow) {
      resetSketch(false)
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

  // /thiet-ke?ma=<code>, from Kho or a reload: the code's row, on the part `at` the address names, or a new draft with the
  // code looked up once. A second run of the effect opens nothing, since a procedure is open by then.
  async function openLinked(code, list, at) {
    // The person may have opened something while the list loaded.
    if (latest.current.s !== null) return
    const r = list.find((x) => x.code === code)
    // Opened by its address, as a reload does: no notice, since nobody typed a code here.
    if (r) return edit(r, { part: at })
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
    const { part: at } = screenFromUrl(location.search)
    loadList().then((list) => { if (linked && list) openLinked(linked, list, at) })
  }, [])
  // Named, not kept as a function: a retried save or submit must send the draft on screen now, not the one that failed.
  const kidStatus = (name) => (value) => setKids((cur) => ({ ...cur, [name]: value }))
  const retries = {
    list: loadList,
    labels: () => run('Đang tải tên các điều luật…', loadLabels, 'labels'),
    search,
    save: () => saveDraft(),
    submit: submitNow,
  }

  // --- the board and the screens of the parts ---
  const labelOf = (id) => (id === 'bat-dau' ? 'Bắt đầu' : CARDS.find((c) => c.id === id)?.label)
  // Each change of screen is a step of the browser's history: Back returns to the board, and a reload to the same screen.
  // «Thông tin» has no screen of its own; it opens in place on the board.
  function show(id) {
    const at = id === 'thong-tin' ? null : id
    if (id === 'thong-tin') setInfoOpen(true)
    setNotice((n) => (n === opened.current ? '' : n))
    if (at === latest.current.part) return
    setPart(at)
    latest.current.part = at
    history.pushState(null, '', address(latest.current.isNew ? null : latest.current.s?.identifier, at))
  }
  const goTo = (id) => { show(id); setFocusNext(id === 'thong-tin' ? 'xb-h-thong-tin' : `xs-h-${id}`) }
  // Back on the board, focus goes to the button of the card just left.
  const toBoard = () => {
    const left = part
    show(null)
    setFocusNext(left && left !== 'bat-dau' ? `xb-open-${left}` : 'h-procedure')
  }
  const off = busy ? { 'aria-disabled': true } : {}
  const idle = (action) => () => { if (!busy) action() }

  // What the save status says: a failed save first, then what runs now, a notice, why nothing is saved yet, and last the time of the last save.
  const saves = [auto, ...Object.values(kids).filter(Boolean)]
  const failed = saves.find((a) => a.status === 'error')
  const savedAt = saves.map((a) => a.savedAt).filter(Boolean).sort((a, b) => b - a)[0]
  // A newer save outranks an older notice, or «Đã tự lưu» never shows after a procedure is opened. Only a later save clears it:
  // a part remounted after a submit starts with no save time, which must not take the submit notice away.
  const lastSave = useRef(null)
  useEffect(() => {
    if (savedAt && (!lastSave.current || savedAt > lastSave.current)) {
      setNotice('')
      lastSave.current = savedAt
    }
  }, [savedAt])
  let status = { text: '' }
  if (failed) status = { alert: true, text: 'Chưa lưu được bản nháp. Bản đang soạn vẫn còn trên màn hình.', retry: failed.retry }
  else if (busy) status = { text: busy }
  else if (saves.some((a) => a.status === 'saving')) status = { text: 'Đang lưu…' }
  else if (notice) status = { text: notice }
  else if (!readOnly && dirty && reading !== null) status = { text: 'Chưa lưu, đang đọc tài liệu. Áp dụng hoặc đóng khung đọc để tiếp tục tự lưu.' }
  else if (!readOnly && dirty && autosaveReady(s) && part === 'bat-dau' && (!leftStart || holdFill)) status = { text: 'Chưa lưu: bấm «Phác thủ tục» hoặc về Bảng rà để lưu thủ tục.' }
  else if (!readOnly && dirty && !autosaveReady(s)) status = { text: 'Chưa lưu, đang chờ mã thủ tục hợp lệ' }
  else if (kids[part]?.blocked) status = { text: 'Chưa lưu, quy tắc chưa đủ thông tin' }
  else if (savedAt) status = { text: `Đã tự lưu ${hhmm(savedAt)}` }

  // Each question is named: anything that is not the submit question must never show the «Trình duyệt» button.
  const lookupAsk = lookupQuestion(asking, asked)
  const keepEditing = () => {
    const was = asking
    setAsking(null)
    // The code has a procedure already: kept as a new one, it could never be saved under that code.
    settleAsk({ kind: was === 'sketch-existing' || was === 'open-existing' ? 'kept' : 'cancelled' })
  }
  const question = asking === 'discard' ? { id: 'discard', ...discardQuestion({ dirty: dirty || Object.values(kids).some((k) => k?.blocked), reading, running: running(jobs) }), keep: 'Tiếp tục sửa', onKeep: keepEditing,
    action: <button type="button" className="btn btn-danger" {...off} onClick={idle(close)}>Bỏ thay đổi</button> }
    : asking === 'submit' ? { id: 'submit', title: 'Trình gói thủ tục cho Lãnh đạo Sở?', note: submitText(check.parts, effective), keep: 'Hủy', onKeep: keepEditing,
      extra: (
        <div className="field">
          <label htmlFor="d-effective">Ngày hiệu lực của cả gói (để trống là ngày duyệt)</label>
          <input id="d-effective" type="date" value={effective} onChange={(e) => setEffective(e.target.value)} />
        </div>
      ),
      action: <button type="button" className="btn btn-primary" {...off} onClick={idle(submitNow)}>Trình duyệt</button> }
      // A lookup question with no answer behind it is no question: the buttons stay.
      : asking && lookupAsk ? { id: asking, ...lookupAsk, keep: lookupAsk.keep ?? 'Tiếp tục sửa', onKeep: asking === 'sample-reset' ? sampleKeep : keepEditing,
        // Escape never opens or throws away the sample's draft: it leaves the question, back to the list.
        ...(asking === 'sample-reset' ? { onEscape: close } : {}),
        // «Làm lại từ đầu» throws the sample's drafts away, so it looks like the other button that loses work.
        action: <button type="button" className={`btn ${asking === 'sample-reset' && !asked?.waiting ? 'btn-danger' : 'btn-primary'}`} {...off} onClick={idle(lookupGo)}>{lookupAsk.go}</button> }
        : null
  // What the cards read (lib/board.js): the draft, the server's check, the parts' own status and the jobs of the sketch.
  const ctx = { service: s, blockers: check.blockers, reading, rules: kids['quy-tac'], workflow: kids['quy-trinh'], trial: lastTrial,
    busy: jobParts(jobs, 'busy', 'wait'), failed: jobParts(jobs, 'error') }
  const items = s ? [...todoItems(ctx), ...jobTodo(ctx)] : []
  const todo = items.length
  // The blockers, which todoItems lists first, have a list of their own in the head: these lines are the parts left to
  // review or still with the sketch.
  const lines = items.slice(check.blockers.length).map(({ part, text }) => ({ id: part, text }))
  const shownState = isNew ? 'Chưa lưu' : LIST_STATES[listed?.state] ?? LIST_STATES.nhap
  // Why «Trình duyệt» is shut once nothing is left to do on the cards (waiting: whatever is left).
  const cannotSubmit = waiting ? 'Đang chờ Lãnh đạo Sở duyệt.'
    : running(jobs) ? 'Còn việc AI đang phác: chờ xong rồi mới trình duyệt.'
    : isNew ? 'Thủ tục chưa được lưu lần nào.'
      : check.blockers.length > 0 ? `Còn ${check.blockers.length} điều cần sửa trước khi trình.`
        : nothingChanged(check.parts) ? 'Chưa có thay đổi nào để trình.'
          : null
  const boardAsks = question && (question.id === 'submit' || question.id === 'discard')
  // While jobs run the button stays, aria-disabled, so focus is never lost with it; with a job blocked on a saved draft
  // «Phác tiếp phần còn thiếu» is the one that runs them, so this one goes.
  const sketchable = startOpen && (running(jobs) || isNew || (!afterSave.some((id) => jobs[id]?.status === 'blocked') && afterSave.some((id) => startable(jobs, id))))
  const panel = (id, children, props = {}) => (
    <section id={`xs-panel-${id}`} className="xs-panel" aria-labelledby={`xs-h-${id}`} hidden={part !== id} {...props}>
      <PartScreen id={id} label={labelOf(id)} todo={todo} savedLine={part === id ? status : null} onBack={toBoard}>{children}</PartScreen>
    </section>
  )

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
          {/* With a procedure open these lines are in the save status of the board or of the part on screen. */}
          {!s && notice && <p className="status" role="status">{notice}</p>}
          {!s && busy && <p className="status" role="status">{busy}</p>}

          {s ? (
            // Enter in a field must never submit: the form's submit does nothing; submitting is a button plus a confirmation.
            <form className="sheet designer" onSubmit={(e) => e.preventDefault()}>
              {part === null && (
                <div className="xb">
                  <BoardHeader service={{ name: isNew ? '' : s.name }} code={isNew ? '' : s.identifier} state={shownState} savedLine={status} returnReason={check.returnReason}
                    todo={todo} lines={lines} blockers={check.blockers} question={boardAsks ? question : null} busy={busy} readOnly={readOnly}
                    warnings={{ citations: pendingWarnings, untried: isNew ? null : trialWarning(lastTrial), pending: kids['quy-tac']?.pending ?? 0, parts: check.parts }}
                    cannotSubmit={cannotSubmit} waiting={waiting} onSubmit={askSubmit} onGo={goTo} onList={back} />
                  <Board ctx={ctx} jobs={jobs} counts={{ 'quy-tac': kids['quy-tac']?.count, 'quy-trinh': kids['quy-trinh']?.count }} infoOpen={infoOpen} onInfo={() => setInfoOpen((o) => !o)}
                    onOpen={goTo} onRetry={retryJob} onMore={startOpen ? () => goTo('bat-dau') : null} readOnly={readOnly} busy={busy}>
                    <Locked locked={locked}>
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
                      <fieldset>
                        <legend>Nơi nộp hồ sơ</legend>
                        {Object.entries(JURISDICTIONS).map(([id, label]) => (
                          <label key={id} className="radio">
                            <input type="radio" name="jurisdiction" value={id} checked={s['x:jurisdiction'] === id} onChange={() => set('x:jurisdiction', id)} /> {label}
                          </label>
                        ))}
                      </fieldset>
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
                    </Locked>
                  </Board>
                </div>
              )}
              {startOpen && panel('bat-dau', (
                <StartScreen isNew={isNew} reading={reading} busy={busy} question={question && !boardAsks ? question : null}
                  code={{ value: s.identifier, valid: Boolean(codeNow), slot: codeSlot, looking: lookingUp?.code === codeNow, warnings: codeWarnings, onType: typeCode, onLookup: askCode, onUndo: undoFill }}
                  ask={isNew && askInfo === codeNow ? askInfo : null} place={s['x:jurisdiction']}
                  files={startFiles} setFiles={setStartFiles} jobs={jobs} onRetry={retryJob} onGo={goTo} onMore={moreJobs}
                  canMore={!isNew && afterSave.some((id) => jobs[id]?.status === 'blocked')}
                  go={sketchable ? { off: !codeNow || busy || running(jobs), onPress: (info) => {
                    if (info) return sketchInfo(info)
                    if (!isNew) {
                      moreJobs()
                      return leaveStart()
                    }
                    sketchAll()
                    document.getElementById('xs-jobs')?.focus() // the pressed button may go once the jobs are done: focus waits on the list of jobs
                  } } : null} />
              ))}
              {/* The lists stay mounted while a document is read: they are only hidden, so they keep their drag and drop and the reader's opener is there to take focus back. */}
              {panel('giay-to', (
                <>
                  <div className="workshop-col" hidden={reading !== null}>
                    <Locked locked={locked}>
                      <DocumentList s={s} docTypes={docTypes} locked={locked} {...listActions('documentsRequired')} add={() => changeList('documentsRequired', (list) => [...list, newDocument(list)])} />
                      <FieldList s={s} locked={locked} {...listActions('x:fields')} add={() => changeList('x:fields', (list) => [...list, newField()])} />
                    </Locked>
                    {/* Readings belong to each person and the Bộ role cannot read a document, so it has none to show here. */}
                    {!readOnly && (
                      <Slot title="Mẫu tờ khai">
                        <ReadButton kind="form" s={s} open={reading} setOpen={openReader} />
                        {reading === null && openReading(readings.rows) && (
                          <ResumeReading row={openReading(readings.rows)} onResume={(row) => { openReader('form'); setResume(row.id) }}
                            onDismiss={async (row) => { await api(`/designer/services/${encodeURIComponent(s.identifier)}/readings/${row.id}/dismiss`, { method: 'POST' }); loadReadings(s.identifier) }} />
                        )}
                        {applied && <Applied applied={applied} box={appliedBox} />}
                        <Provenance readings={readings} onRetry={() => loadReadings(s.identifier)} />
                      </Slot>
                    )}
                  </div>
                  {reading !== null && <div className="workshop-reader">{readerFor(reading, s, () => openReader(null), applyReading, { start: commands['to-khai'], resume, onJob: formJob })}</div>}
                </>
              ), { className: 'xs-panel workshop', 'data-reading': reading ?? undefined })}
              {panel('quy-tac', isNew ? (
                <p className="rule-note" role="status">Quy tắc mở sau khi thủ tục được tự lưu lần đầu: cần mã thủ tục hợp lệ, tên thủ tục và nơi nộp hồ sơ.</p>
              ) : (
                <RulesTab key={`${s.identifier}-${submits}`} code={s.identifier} service={s} readOnly={readOnly} onStatus={kidStatus('quy-tac')}
                  start={commands['quy-tac']} onJob={reportJob('quy-tac', commands['quy-tac']?.id)} />
              ))}
              {panel('quy-trinh', (
                <>
                  {isNew ? (
                    <p className="rule-note" role="status">Quy trình mở sau khi thủ tục được tự lưu lần đầu: cần mã thủ tục hợp lệ, tên thủ tục và nơi nộp hồ sơ.</p>
                  ) : (
                    <WorkflowTab key={`${s.identifier}-${submits}`} code={s.identifier} name={s.name} readOnly={readOnly} onUseSteps={addWorkflowSteps} onStatus={kidStatus('quy-trinh')}
                      start={commands['quy-trinh']} onJob={reportJob('quy-trinh', commands['quy-trinh']?.id)} />
                  )}
                  <Locked locked={locked}>
                    <StepList s={s} locked={locked} {...listActions('x:steps')} add={() => changeList('x:steps', (list) => [...list, { title: '' }])} />
                  </Locked>
                </>
              ))}
              {panel('chay-thu', isNew ? (
                <p className="rule-note" role="status">Chạy thử mở sau khi thủ tục được tự lưu lần đầu: cần mã thủ tục hợp lệ, tên thủ tục và nơi nộp hồ sơ.</p>
              ) : part === 'chay-thu' && (
                // Mounted only while its screen is on show: leaving it gives up a run still going.
                <TrialStep key={s.identifier} code={s.identifier} readOnly={readOnly} onLatest={loadLatest} onGo={goTo} />
              ))}
            </form>
          ) : (
            <ServiceList rows={rows} readOnly={readOnly} busy={busy} error={error} onOpen={edit} onNew={() => edit(null)} onSample={startSample} />
          )}
        </>
      )}
    </section>
  )
}
