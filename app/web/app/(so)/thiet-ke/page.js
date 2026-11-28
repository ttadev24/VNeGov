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
import { HELD_LINE, autosaveReady, effectiveText, nothingChanged, saveStatus, submitText, unsavedStep } from '../../../lib/wizard.js'
import { BOARD_SCREEN, CARDS, LIST_STATES, PART_SCREENS, emptyProcedure, failedNext, screenFromUrl, todoItems, urlFor } from '../../../lib/board.js'
import { coalesce } from '../../../lib/coalesce.js'
import { busyParts, draftHeld, failedParts, reloadsFor, runHolds, submitShut } from '../../../lib/agentRun.js'
import { trialWarning } from '../../../lib/trialView.js'
import { adoptCreated, adoptStored, blank, citationWarnings, discardQuestion, linkedCode, lookupCode, lookupQuestion, pendingCitations, withOptional, withServerParts } from '../../../lib/workshop.js'
import { CitationWarnings, JURISDICTIONS, DocumentList, DurationField, FieldList, Req, StepList, edited, newDocument, newField, numberOf } from './FormParts.js'
import { Applied, FIELDS_CHANGED, Provenance, ResumeReading, Slot, UNIT, appliedElsewhere, readerFor } from './Reading.js'
import ServiceList, { sampleFiles } from './ServiceList.js'
import Board from './Board.js'
import BoardHeader from './BoardHeader.js'
import PartScreen from './PartScreen.js'
import RulesTab from './RulesTab.js'
import WorkflowTab from './WorkflowTab.js'
import TrialStep from './TrialStep.js'
import AgentScreen from './agent/AgentScreen.js'
import AgentChat from './agent/AgentChat.js'
import EmptyDesk from './desk/EmptyDesk.js'
import RunDesk from './desk/RunDesk.js'
import { deskMode } from '../../../lib/desk.js'
import TraceTab from './agent/TraceTab.js'
import { useAgentRun } from './agent/useAgentRun.js'
import { FAULT_LINE } from '../../../lib/agentEvents.js'
import { workshopAccess } from '../../../lib/roles.js'
import { citeLabel } from '../../../lib/checklistView.js'
import { useLawLabels } from '../../../lib/useLawLabels.js'

const SAMPLE = '2.000635' // the code «Thử với tài liệu mẫu» opens, with the two sample files of ServiceList
const SAMPLE_ASK = 'Dựng thủ tục từ hai tệp mẫu này'
const NO_CHECK = { parts: [], blockers: [], returnReason: null }
const NO_AFTER = { check: false, citations: false }
// Said while the page keeps its writes back because the assistant may be writing the same draft.
const HELD_APPLY = 'Trợ lý đang ghi thủ tục này; bạn áp dụng được khi việc đó xong.'
const BUSY_PART = 'Trợ lý đang làm phần này; bạn sửa được khi việc xong.'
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
  const [asking, setAsking] = useState(null) // 'submit' | 'discard' | 'sample-reset': the confirmation shown in place of the button that asked it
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
  const [sample, setSample] = useState(null) // { code, waiting }: the sample already drafted that «Thử với tài liệu mẫu» asks about
  const [deskFiles, setDeskFiles] = useState({ code: null, files: [] }) // the files dropped on the empty desk, [{ file, name, label }], and the code they started, kept for the stage
  const [prefill, setPrefill] = useState(null) // what fills the chat's box once: the sample's sentence and files, or a linked code
  const [reveal, setReveal] = useState(null) // { step, focus }: a part to show (step is its id), and what to focus there
  const [focusNext, setFocusNext] = useState(null) // the id to focus once the screen holding it is shown
  const [kids, setKids] = useState({}) // the autosave status each of the rules and workflow steps reports
  const [effective, setEffective] = useState('') // the effective day asked in the submit question
  const [docTypes, setDocTypes] = useState([])
  const [openings, setOpenings] = useState(0) // counts procedures opened, so each opening moves focus to its heading
  const appliedBox = useRef(null)
  const errorBox = useRef(null)
  const [failures, setFailures] = useState(0)
  const [again, setAgain] = useState(null) // the action «Thử lại» runs again, by name, so it runs on the draft as it is then
  const readingsAsk = useRef(0)
  // The reads the steps of the assistant ask (lib/coalesce.js): the draft for the parts they wrote, the check of the procedure
  // and the status of its citations. A burst of steps costs one read of each in flight and one after it.
  const reads = useRef(null)
  const readers = useRef(null)
  const after = useRef(NO_AFTER) // the reads steps asked while the draft was being read, made once its last read lands
  const foundStored = useRef(false) // the assistant's lookup found the procedure of this code already stored
  const unread = useRef(new Set()) // the parts of the draft whose read-back failed, read with the next one that lands
  const [stale, setStale] = useState(false) // the assistant wrote the draft and the page has not read it back yet
  const [reloadError, setReloadError] = useState('') // why reading back what the assistant wrote failed
  const [citations, setCitations] = useState([]) // the status of each article the procedure cites, on the day viewed
  const citeAsk = useRef(0)
  const holdRef = useRef(false) // the page must not write the draft now (draftHeld), readable from save()
  const [part, setPart] = useState(null) // the screen on show: null is the board, else a part or the board alone (?phan= in the address)
  const [infoOpen, setInfoOpen] = useState(false) // the card «Thông tin» is open on the board
  const [tab, setTab] = useState('thu-tuc') // the tab of the right column of the assistant screen
  const [loads, setLoads] = useState({ 'quy-tac': 0, 'quy-trinh': 0 }) // counts the steps of the assistant that wrote each of these parts
  const two = useRef(false) // the chat and the cards stand side by side
  const latest = useRef({ s, isNew, reading, part })
  useLayoutEffect(() => { latest.current = { s, isNew, reading, part } })
  const role = workshopAccess(kc.tokenParsed?.realm_access?.roles)
  // The Bộ role only reads; the server refuses its writes, so the buttons that write are not drawn.
  const readOnly = role === 'ld'
  const { busy, error, run: track } = useBusy((e) => {
    setErrors(e.errors ?? [])
    setFailures((n) => n + 1)
  })
  // The code the assistant works on: the procedure's own, or the one the chat was given for a new procedure.
  const chatCode = s ? lookupCode(s.identifier) : null
  const agent = useAgentRun(chatCode, { viewer: kc.tokenParsed?.preferred_username, onStepDone: stepDone })
  const agentBusy = busyParts(agent.view)
  const agentFailed = failedParts(agent.view)
  const runOnShow = { status: agent.view.status, mine: agent.mine, by: agent.run?.created_by }
  // Another officer's run that waits for their answer writes nothing: it holds neither the saves nor «Trình duyệt».
  const runGoing = runHolds(runOnShow)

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

  const rememberCitations = (lookup) => setArticleLabels((labels) => new Map([
    ...labels, ...(Array.isArray(lookup.citations) ? lookup.citations : []).filter((c) => typeof c?.label === 'string').map((c) => [c.id, c.label]),
  ]))
  const rememberArticles = (list) => setArticleLabels((labels) => new Map([...labels, ...list.map((a) => [a.id, `${a.law}, ${a.article}. ${a.title}`])]))

  // The address of a screen: the code once the procedure has one, and the part on show.
  const address = (code, at) => `${location.pathname}${code || at ? urlFor({ code, part: at }) : ''}`
  // `at` is the screen a reload comes back to. A new procedure may come with the code the chat is to work on (`code`) and
  // what its box is filled with (`fill`).
  const edit = (row, { part: at = null, code = null, fill = null } = {}) => run('Đang mở…', async () => {
    setOpenings((n) => n + 1)
    reads.current.draft.drop()
    unread.current.clear()
    after.current = NO_AFTER
    foundStored.current = false
    setStale(false)
    setEffective('')
    // A reveal left over would pick its step and focus.
    setReveal(null)
    setFocusNext(null)
    setKids({})
    setPrefill(fill)
    setReloadError('')
    setCitations([])
    const service = row ? JSON.parse(JSON.stringify(row.draft ?? row.jsonld)) : { ...blank(), identifier: code ?? '' } // a deep copy: the list rows stay as loaded
    setS(service)
    setIsNew(!row)
    const first = row ? at : null
    setPart(first)
    setInfoOpen(false)
    setTab('thu-tuc')
    history.replaceState(null, '', address(row?.code ?? code, first))
    markSaved(JSON.stringify(service))
    setAsking(null)
    setSample(null)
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
    // Every write of the draft passes here: none may land over what the assistant is writing.
    if (holdRef.current) throw new Error(HELD_LINE)
    const body = { ...service, identifier: service.identifier.trim() }
    if (body.identifier !== service.identifier) setS(body)
    // Read when sent, not from the render that made this function: a save started earlier may have created the service.
    const first = latest.current.isNew
    await api(`/designer/services/${encodeURIComponent(body.identifier)}${first ? '?new=1' : ''}`, { method: 'PUT', body })
    latest.current.isNew = false // a save that follows at once must not ask for a new service again
    setIsNew(false)
    setErrors([])
    markSaved(JSON.stringify(body))
    // The list is refreshed after a save and may fail: reopening a row must not start from the older draft.
    setRows((rs) => rs.map((r) => (r.code === body.identifier ? { ...r, draft: body } : r)))
    return body
  }

  const saveDraft = (service = s) => run('Đang lưu…', async () => {
    await save(service)
    setNotice('Đã lưu bản nháp. Bản đang dùng (nếu có) vẫn không đổi.')
    await refreshRows()
  }, 'save')

  async function refreshRows() {
    const list = await api('/designer/services')
    setRows(list)
    return list
  }

  // A bundle waiting for the Lãnh đạo Sở is read only, like the Bộ role: nothing saves or edits into it.
  const listed = rows.find((r) => r.code === s?.identifier)
  const waiting = !isNew && listed?.state === 'cho-duyet'
  const locked = readOnly || waiting
  // Saves the draft by itself a moment after the last edit; never while a reader is open, a role only reads, the code is not
  // valid yet, or the assistant is writing a part of the draft: a save then would put the draft on screen over what it wrote.
  // It waits too until the page has read back what a step wrote: a step leaves the busy parts before that answer is here.
  const holdWrites = draftHeld({ busy: agentBusy, stale, fresh: isNew, going: runGoing })
  holdRef.current = holdWrites
  const auto = useAutosave({ value: s, ready: !locked && reading === null && autosaveReady(s) && !holdWrites, dirty, save: (v) => save(v) })

  // The articles offered were those in force on the day then viewed; after a change of day they are no longer an offer.
  const viewing = useViewDay()
  const shownDay = useRef(viewing)
  useEffect(() => {
    if (shownDay.current === viewing) return
    shownDay.current = viewing
    setFound(null)
  }, [viewing])
  useEffect(() => { loadCitations() }, [s?.identifier, viewing])
  const pendingWarnings = s ? citationWarnings(pendingCitations(citations, s.legislation), articleLabels) : []
  // Every autosave settles before the bundle is checked or sent: what the officer sees is what goes.
  const flushAll = () => Promise.all([auto.flush(), ...Object.values(kids).map((k) => k?.flush())])
  // The check of the whole procedure (what changed, what blocks, why a part came back), asked again on coming back to the
  // board, after each autosave and after each step of the assistant.
  const [check, setCheck] = useState(NO_CHECK)
  const checkNo = useRef(0)
  const checkNow = async () => {
    // Read when asked: a step of the assistant may have saved the procedure since this render.
    const code = latest.current.isNew ? null : latest.current.s?.identifier
    if (!code) return
    const no = ++checkNo.current
    try {
      const result = await api(`/designer/services/${code}/check`)
      // Another procedure may be on screen now: its own check is the read after this one.
      if (no === checkNo.current && latest.current.s?.identifier === code) setCheck(result)
    } catch {} // the last check stays on screen; submitting asks the server again
  }
  readers.current = { draft: readDraft, check: checkNow, citations: citationsNow }
  reads.current ??= Object.fromEntries(['draft', 'check', 'citations'].map((name) => [name, coalesce((parts) => readers.current[name](parts))]))
  const loadCheck = () => reads.current.check()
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

  /**
   * A step of the assistant ended: the parts it wrote read themselves again, and only those, then the check. It may come
   * before the procedure is drawn and in bursts, so each reload works from the page as it is when its answer lands.
   */
  function stepDone(step, event) {
    if (step === 'tra_ma_thu_tuc' && event.data.data?.source === 'row') foundStored.current = true
    const { draft, tabs, citations: cited, check } = reloadsFor(step, event.data.data)
    if (tabs.length) setLoads((cur) => ({ ...cur, ...Object.fromEntries(tabs.map((id) => [id, cur[id] + 1])) }))
    if (draft.length) reloadDraft(draft)
    // While the draft is being read, the check and the citations wait for its last read: a burst of steps asks each once.
    if (reads.current.draft.busy()) {
      after.current = { check: after.current.check || check, citations: after.current.citations || cited }
      return
    }
    if (check) loadCheck()
    if (cited) loadCitations()
  }
  // The draft as the server holds it now, for the parts the assistant wrote; what the officer typed elsewhere stays.
  function reloadDraft(parts) {
    if (!lookupCode(latest.current.s?.identifier)) return Promise.resolve()
    // Until the reloads land the page writes nothing into the draft; a failed one keeps it so, and «Thử lại» in the save
    // status reads again. It runs beside the officer's own actions, so it never clears their errors or notices.
    setStale(true)
    setReloadError('')
    return reads.current.draft(parts)
  }
  // One read of the draft, for `written`: the parts the steps before it was sent wrote. The last read of a burst, whatever
  // its outcome, then makes the reads the steps asked meanwhile.
  async function readDraft(written) {
    try {
      await mergeDraft(written)
    } finally {
      if (!reads.current.draft.queued()) {
        const { check, citations } = after.current
        after.current = NO_AFTER
        if (check) loadCheck()
        if (citations) loadCitations()
      }
    }
  }
  async function mergeDraft(written) {
    const code = lookupCode(latest.current.s?.identifier)
    if (!code) return
    let list
    try {
      list = await api('/designer/services')
    } catch (e) {
      if (latest.current.s?.identifier === code) {
        setReloadError(e.message)
        for (const part of written) unread.current.add(part)
      }
      return
    }
    setReloadError('')
    // The writes stay held while another read waits: it is for parts written after this one was sent.
    if (!reads.current.draft.queued()) setStale(false)
    // Another procedure is on screen now, opened with nothing pending.
    if (latest.current.s?.identifier !== code) return
    // What a failed read was for is merged here too: markSaved() below would otherwise pass the page's old values as saved.
    const parts = [...new Set([...written, ...unread.current])]
    setRows(list)
    const row = list.find((r) => r.code === code)
    // No draft on the server yet: nothing was written there for a save to overwrite.
    if (!row) return
    const server = row.draft ?? row.jsonld
    const base = savedNow.current ? JSON.parse(savedNow.current) : null
    // A procedure never saved here may be one the system had before this run: the list of the page holds it, or the lookup
    // found it (stored since the list was read). One the assistant has just created is merged, and what it replaced named.
    if (latest.current.isNew && (foundStored.current || rows.some((r) => r.code === code))) {
      const stored = adoptStored(latest.current.s, server, base)
      setS(stored.draft)
      if (stored.notice) setNotice(stored.notice)
    } else if (latest.current.isNew) {
      // The run has just created it: what the officer typed before in the parts it wrote gives way, and is named.
      const created = adoptCreated(latest.current.s, server, parts, base)
      setS(created.draft)
      if (created.notice) setNotice(created.notice)
    } else setS(withServerParts(latest.current.s, server, parts, base))
    unread.current.clear()
    markSaved(JSON.stringify(server))
    // The assistant saved a new procedure: from here it is saved like any other.
    latest.current.isNew = false
    setIsNew(false)
    // A form the assistant read waits under «Rà tiếp».
    if (parts.includes('to-khai')) loadReadings(code)
  }
  // The status of the articles the draft cites, read again on opening, on a change of the day viewed and after the steps
  // that write the legislation: a step copies the articles without their status, and the officer is warned before submitting.
  function loadCitations() {
    return reads.current.citations()
  }
  async function citationsNow() {
    const code = lookupCode(latest.current.s?.identifier)
    const ask = ++citeAsk.current
    if (!code) return setCitations([])
    try {
      const lookup = await api(`/designer/lookup/${encodeURIComponent(code)}`)
      // Another procedure may be on screen now: its own status is the read after this one.
      if (ask !== citeAsk.current || lookupCode(latest.current.s?.identifier) !== code) return
      setCitations(Array.isArray(lookup.citations) ? lookup.citations : [])
      rememberCitations(lookup)
    } catch (e) {
      // A code with neither a row nor a snapshot cites nothing to warn about. On any other failure the last warning stays:
      // it is a hint, and the next opening or step asks again.
      if (ask === citeAsk.current && e?.status === 404 && lookupCode(latest.current.s?.identifier) === code) setCitations([])
    }
  }
  // The chat started a run for the code of a new procedure: the page takes it, and its address already says it.
  const takeCode = (code) => {
    const cur = latest.current.s
    const next = { ...cur, identifier: code }
    // A new procedure nobody typed into is still not an edit: leaving it asks nothing.
    if (JSON.stringify(cur) === savedNow.current) markSaved(JSON.stringify(next))
    setS(next)
  }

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
  // Runs after the reader has closed, so the result of the apply is what gets focus.
  useEffect(() => { if (applied) appliedBox.current?.focus() }, [applied])
  // The error box sits above the parts, but the person may be on another screen or far down the page: focus takes it to them.
  // Counted, not keyed on the message, so the same error twice in a row still moves focus. Declared after the effect
  // above, so when an apply is followed by a failed save in the same commit, the error is what gets focus.
  useEffect(() => { if (failures) errorBox.current?.focus() }, [failures])
  // The reader opens only on a reading kept for «Rà tiếp»; reading a new form is the assistant's work.
  const openReader = (kind) => {
    setApplied(null)
    setResume(null)
    setReading(kind)
    if (kind) return
    // The reading just left may now be applied or dropped, so the reminder is asked again.
    loadReadings(latest.current.s?.identifier ?? null)
    // The «Đóng» pressed went with the reader, and the button that opened it may have gone with its reading.
    setFocusNext('xs-h-giay-to')
  }
  // Leaving unmounts the whole workshop, the pressed button with it: focus goes to the row just left, or the heading.
  const heading = useRef(null)
  const listFocus = useRef(null)
  function close() {
    reads.current.draft.drop()
    unread.current.clear()
    after.current = NO_AFTER
    foundStored.current = false
    setStale(false)
    setReveal(null)
    listFocus.current = s?.identifier ?? ''
    setS(null)
    setKids({})
    setCheck(NO_CHECK)
    setFocusNext(null)
    setErrors([])
    setAsking(null)
    setSample(null)
    setPrefill(null)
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
  // A run of the assistant goes on on the server, so it is no reason to stay.
  const back = async () => {
    const waitingKids = Object.values(kids).some((k) => k?.blocked)
    try {
      await flushAll()
    } catch {
      return setAsking('discard')
    }
    const unsaved = JSON.stringify(latest.current.s) !== savedNow.current
    if (unsaved || waitingKids || latest.current.reading !== null) return setAsking('discard')
    close()
  }
  const headingOf = (at) => (PART_SCREENS.includes(at) ? `xs-h-${at}` : 'h-procedure')
  // The button that opened the procedure is gone with the list: focus goes to the procedure's heading instead of the page.
  useEffect(() => { if (openings) document.getElementById(headingOf(latest.current.part))?.focus() }, [openings])
  useEffect(() => {
    if (s !== null || listFocus.current === null) return
    const left = document.getElementById(`d-row-${listFocus.current}`)
    listFocus.current = null
    ;(left && !left.disabled ? left : heading.current).focus()
  }, [s])
  // So-content is the shell's: the screen of one procedure widens it while it is open.
  const open = Boolean(s)
  useEffect(() => {
    const main = document.getElementById('so-main')
    main?.classList.toggle('so-content-wide', open)
    return () => main?.classList.remove('so-content-wide')
  }, [open])

  // A reveal shows a part that holds something the person must see. Focus waits for the render that unhides the panel.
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
      const at = screenFromUrl(location.search).part
      setPart(at)
      setTab('thu-tuc')
      // Focus follows the screen as a click would: back on the board, it goes to the button of the card just left.
      setFocusNext(PART_SCREENS.includes(at) ? `xs-h-${at}` : PART_SCREENS.includes(was) ? `xb-open-${was}` : 'h-procedure')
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
    else if (!latest.current.s) document.getElementById('xw-sample')?.focus()
  }, [asking])

  // «Thử với tài liệu mẫu»: the sample procedure with the chat's box filled (its sentence and the two files labelled); the officer
  // sends it. A sample already drafted is not thrown away without asking, and one waiting for approval can only be opened.
  function startSample() {
    const row = rows.find((r) => r.code === SAMPLE)
    const waitingSample = row?.state === 'cho-duyet'
    const drafted = Boolean(row) && (waitingSample || Boolean(row.draft) || ['nhap', 'tra-ve'].includes(row.state))
    if (!drafted) return sampleFresh(rows)
    setSample({ code: SAMPLE, waiting: waitingSample })
    setAsking('sample-reset')
  }
  async function sampleFresh(list) {
    let files = null
    await run('Đang tải tài liệu mẫu…', async () => { files = await sampleFiles() })
    if (!files) return
    await edit(list.find((r) => r.code === SAMPLE) ?? null, { code: SAMPLE, fill: { text: SAMPLE_ASK, files } })
  }
  const openSample = () => {
    const row = rows.find((r) => r.code === SAMPLE)
    if (row) edit(row)
  }
  const dropSample = () => {
    setAsking(null)
    setSample(null)
  }
  // «Làm lại từ đầu» throws the drafts of the sample away and fills the box again; while it waits, the main button opens it.
  async function sampleGo() {
    const pending = sample
    dropSample()
    if (pending?.waiting) return openSample()
    let list = null
    await run('Đang bỏ bản nháp mẫu…', async () => {
      await api(`/designer/services/${SAMPLE}/reset`, { method: 'POST' })
      list = await refreshRows()
    })
    if (list) await sampleFresh(list)
  }
  // The safe button: «Mở bản đang làm» only opens it, or «Hủy» while the sample waits.
  const sampleKeep = () => {
    const pending = sample
    dropSample()
    if (!pending?.waiting) openSample()
  }

  // /thiet-ke?ma=<code>, from Kho or a reload: the code's row, on the screen `at` the address names, or a new procedure whose
  // chat has the code in its box, to look it up and ask what it lacks. A second run opens nothing, since a procedure is open.
  function openLinked(code, list, at) {
    // The person may have opened something while the list loaded.
    if (latest.current.s !== null) return
    const r = list.find((x) => x.code === code)
    if (r) return edit(r, { part: at })
    return edit(null, { fill: { text: code, files: [] } })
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
  const labelOf = (id) => CARDS.find((c) => c.id === id)?.label
  // On one column the cards are a screen of their own; side by side with the chat they are the board itself.
  const boardScreen = () => (two.current ? null : BOARD_SCREEN)
  // Each change of screen is a step of the browser's history: Back returns to the board, and a reload to the same screen.
  // «Thông tin» has no screen of its own; it opens in place on the board.
  function show(id) {
    const at = id === 'thong-tin' ? boardScreen() : id
    if (id === 'thong-tin') setInfoOpen(true)
    // The officer is being sent to a card or a part: focus cannot reach a card behind the trace.
    setTab('thu-tuc')
    if (at === latest.current.part) return
    setPart(at)
    latest.current.part = at
    history.pushState(null, '', address(lookupCode(latest.current.s?.identifier), at))
  }
  const goTo = (id) => { show(id); setFocusNext(id === 'thong-tin' ? 'xb-h-thong-tin' : `xs-h-${id === 'to-khai' ? 'giay-to' : id}`) }
  // A line of the chat or of the head may name no part (a reason of the whole procedure): it leads to the board.
  const openPart = (id) => {
    if (id) return goTo(id)
    show(boardScreen())
    setFocusNext('h-procedure')
  }
  // Back on the board, focus goes to the button of the card just left.
  const toBoard = () => {
    const left = part
    show(boardScreen())
    setFocusNext(`xb-open-${left}`)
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
  const status = saveStatus({
    reloadError, onReload: () => reloadDraft([]),
    // A retry of the page's own save would only be refused while it holds its writes; the autosave tries again once it may.
    // A part reports no retry while it holds its own saves.
    failed: failed && { retry: failed === auto && holdWrites ? null : failed.retry },
    busy, saving: saves.some((a) => a.status === 'saving'), notice, readOnly, dirty, reading: reading !== null,
    behind: kids[part]?.behind, held: (dirty && holdWrites) || kids[part]?.held, waits: runGoing && agent.view.status === 'cho', ready: autosaveReady(s), blocked: kids[part]?.blocked,
    saved: savedAt ? hhmm(savedAt) : null,
  })

  const keepEditing = () => setAsking(null)
  const question = asking === 'discard' ? { id: 'discard', ...discardQuestion({ dirty: dirty || Object.values(kids).some((k) => k?.blocked), reading }), keep: 'Tiếp tục sửa', onKeep: keepEditing,
    action: <button type="button" className="btn btn-danger" {...off} onClick={idle(close)}>Bỏ thay đổi</button> }
    : asking === 'submit' ? { id: 'submit', title: 'Trình gói thủ tục cho Lãnh đạo Sở?', note: submitText(check.parts, effective), keep: 'Hủy', onKeep: keepEditing,
      extra: (
        <div className="field">
          <label htmlFor="d-effective">Ngày hiệu lực của cả gói (để trống là ngày duyệt)</label>
          <input id="d-effective" type="date" value={effective} onChange={(e) => setEffective(e.target.value)} />
        </div>
      ),
      action: <button type="button" className="btn btn-primary" {...off} onClick={idle(submitNow)}>Trình duyệt</button> }
      : null
  // The question about a sample already drafted, asked on the list before anything opens. Escape neither opens nor throws it away.
  const sampleAsked = asking === 'sample-reset' ? lookupQuestion(asking, sample) : null
  const sampleAsk = sampleAsked && { id: 'sample-reset', ...sampleAsked, onKeep: sampleKeep, onEscape: dropSample,
    // «Làm lại từ đầu» throws the sample's drafts away, so it looks like the other button that loses work.
    action: <button type="button" className={`btn ${sample?.waiting ? 'btn-primary' : 'btn-danger'}`} {...off} onClick={idle(sampleGo)}>{sampleAsked.go}</button> }
  // What the cards read (lib/board.js): the draft, the server's check, the parts' own status and the steps of the assistant.
  const ctx = { service: s, blockers: check.blockers, reading, rules: kids['quy-tac'], workflow: kids['quy-trinh'], trial: lastTrial, busy: agentBusy, failed: agentFailed,
    failedNext: failedNext({ officer: role === 'cv', mine: agent.mine, status: agent.view.status }) }
  const items = s ? todoItems(ctx) : []
  const todo = items.length
  const empty = Boolean(s) && emptyProcedure(ctx)
  // The blockers have a list of their own in the head: these lines are the parts left to review.
  const lines = items.filter((item) => item.review).map(({ part: id, text }) => ({ id, text }))
  const shownState = isNew ? 'Chưa lưu' : LIST_STATES[listed?.state] ?? LIST_STATES.nhap
  // Why «Trình duyệt» is shut once nothing is left to do on the cards (waiting: whatever is left).
  const cannotSubmit = waiting ? 'Đang chờ Lãnh đạo Sở duyệt.'
    : runGoing ? submitShut(runOnShow)
    : isNew ? 'Thủ tục chưa được lưu lần nào.'
      : check.blockers.length > 0 ? `Còn ${check.blockers.length} điều cần sửa trước khi trình.`
        : nothingChanged(check.parts) ? 'Chưa có thay đổi nào để trình.'
          : null
  // What the trace says while it has no row; the chat beside it has the button that tries again.
  const traceOf = {
    code: chatCode, listed: agent.listed, run: agent.run, items: agent.view.items.length,
    trouble: agent.lost ? 'Mất kết nối với trợ lý.' : agent.error || (agent.fault ? FAULT_LINE : null),
  }
  // Until the screens of the form and of the papers part, `to-khai` opens the screen of `giay-to`, which hosts both.
  const partOn = (id) => part === id || (id === 'giay-to' && part === 'to-khai')
  const busyIn = (id) => agentBusy.has(id) || (id === 'giay-to' && agentBusy.has('to-khai'))
  const panel = (id, children, props = {}) => (
    <section id={`xs-panel-${id}`} className="xs-panel sheet" aria-labelledby={`xs-h-${id}`} hidden={!partOn(id)} {...props}>
      <PartScreen id={id} label={id === 'giay-to' ? 'Giấy tờ và tờ khai' : labelOf(id)} todo={todo} empty={empty} savedLine={partOn(id) ? status : null} onBack={toBoard}>
        {busyIn(id) && <p className="rule-note" role="status">{BUSY_PART}</p>}
        {children}
      </PartScreen>
    </section>
  )
  // A part the assistant is writing is shut until its step ends.
  const shut = (id) => locked || busyIn(id)
  const notSaved = (what) => <p className="rule-note" role="status">{what} mở sau khi thủ tục được tự lưu lần đầu: cần mã thủ tục hợp lệ, tên thủ tục và nơi nộp hồ sơ.</p>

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

          {s && deskMode({ isNew, hasRun: Boolean(agent.run), status: agent.view.status }) === 'empty' ? (
            <div className="desk">
              <button type="button" className="btn btn-ghost btn-sm" disabled={!!busy} onClick={back}>← Danh sách thủ tục</button>
              <EmptyDesk key={openings} code={s.identifier} start={agent.start} prefill={prefill} readOnly={readOnly} busy={busy}
                sampleAsk={sampleAsk} onSample={startSample}
                onStarted={(code, files) => {
                  setDeskFiles({ code, files })
                  history.replaceState(null, '', urlFor({ code }))
                  takeCode(code)
                }} />
            </div>
          ) : s && deskMode({ isNew, hasRun: Boolean(agent.run), status: agent.view.status }) === 'stage' ? (
            <div className="desk">
              <button type="button" className="btn btn-ghost btn-sm" disabled={!!busy} onClick={back}>← Danh sách thủ tục</button>
              <RunDesk agent={agent} files={deskFiles.code === chatCode ? deskFiles.files : []} code={chatCode} role={role}
                chat={{ code: chatCode, name: isNew ? null : s.name, locked: waiting, onOpenPart: openPart, onCode: takeCode }} />
            </div>
          ) : s ? (
            // Enter in a field must never submit: the form's submit does nothing; submitting is a button plus a confirmation.
            <form className="designer" onSubmit={(e) => e.preventDefault()}>
              {(part === null || part === BOARD_SCREEN) && (
                <BoardHeader service={{ name: isNew ? '' : s.name }} code={isNew ? '' : s.identifier} state={shownState} savedLine={status} returnReason={check.returnReason}
                  todo={todo} empty={empty} lines={lines} blockers={check.blockers} question={question} busy={busy} readOnly={readOnly}
                  warnings={{ citations: pendingWarnings, untried: isNew ? null : trialWarning(lastTrial), pending: kids['quy-tac']?.pending ?? 0, parts: check.parts }}
                  cannotSubmit={cannotSubmit} waiting={waiting} onSubmit={askSubmit} onGo={openPart} onList={back} />
              )}
              <AgentScreen part={part} tab={tab} onTab={setTab} runId={agent.run?.id ?? null} running={agent.view.status === 'chay'} waiting={agent.view.status === 'cho'} mine={agent.mine} news={agent.news} onLayout={(on) => { two.current = on }}
                onBoard={(on) => { show(on ? BOARD_SCREEN : null); setFocusNext('h-procedure') }}
                chat={<AgentChat code={chatCode} name={isNew ? null : s.name} agent={agent} role={role} locked={waiting} onOpenPart={openPart} prefill={prefill} onCode={takeCode} />}
                right={{ dauVet: <TraceTab view={agent.view} live={agent.live} retried={agent.retried} wait={traceOf} />, thuTuc: (
                  <div className="xb">
                    <Board ctx={ctx} counts={{ 'quy-tac': kids['quy-tac']?.count, 'quy-trinh': kids['quy-trinh']?.count }} returned={Boolean(check.returnReason)}
                      infoOpen={infoOpen} onInfo={() => setInfoOpen((o) => !o)} onOpen={goTo}>
                      {agentBusy.has('thong-tin') && <p className="rule-note" role="status">{BUSY_PART}</p>}
                      <Locked locked={shut('thong-tin')}>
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
                ) }}>
                {/* The lists stay mounted while a document is read: they are only hidden, so they keep their drag and drop and the reader's opener is there to take focus back. */}
                {panel('giay-to', (
                  <>
                    <div className="workshop-col" hidden={reading !== null}>
                      <Locked locked={shut('giay-to')}>
                        <DocumentList s={s} docTypes={docTypes} locked={shut('giay-to')} {...listActions('documentsRequired')} add={() => changeList('documentsRequired', (list) => [...list, newDocument(list)])} />
                        <FieldList s={s} locked={shut('giay-to')} {...listActions('x:fields')} add={() => changeList('x:fields', (list) => [...list, newField()])} />
                      </Locked>
                      {/* Readings belong to each person and the Bộ role cannot read a document, so it has none to show here. */}
                      {!readOnly && (
                        <Locked locked={shut('giay-to')}>
                          <Slot title="Mẫu tờ khai">
                            {reading === null && openReading(readings.rows) && (
                              <ResumeReading row={openReading(readings.rows)} onResume={(row) => { openReader('form'); setResume(row.id) }}
                                onDismiss={async (row) => { await api(`/designer/services/${encodeURIComponent(s.identifier)}/readings/${row.id}/dismiss`, { method: 'POST' }); loadReadings(s.identifier) }} />
                            )}
                            {applied && <Applied applied={applied} box={appliedBox} />}
                            <Provenance readings={readings} onRetry={() => loadReadings(s.identifier)} />
                          </Slot>
                        </Locked>
                      )}
                    </div>
                    {reading !== null && <div className="workshop-reader">{readerFor(reading, s, () => openReader(null), applyReading, resume, holdWrites ? HELD_APPLY : null)}</div>}
                  </>
                ), { className: 'xs-panel sheet workshop', 'data-reading': reading ?? undefined })}
                {panel('quy-tac', isNew ? notSaved('Quy tắc') : (
                  <RulesTab key={`${s.identifier}-${submits}`} code={s.identifier} service={s} readOnly={readOnly || agentBusy.has('quy-tac')} suggestions={loads['quy-tac']} onStatus={kidStatus('quy-tac')} />
                ))}
                {panel('quy-trinh', (
                  <>
                    {isNew ? notSaved('Quy trình') : (
                      <WorkflowTab key={`${s.identifier}-${submits}`} code={s.identifier} name={s.name} readOnly={readOnly || agentBusy.has('quy-trinh')} reload={loads['quy-trinh']} hold={runGoing} highlight={agent.highlight} onReview={agent.review} onUseSteps={addWorkflowSteps} onStatus={kidStatus('quy-trinh')} />
                    )}
                    <Locked locked={shut('quy-trinh')}>
                      <StepList s={s} locked={shut('quy-trinh')} {...listActions('x:steps')} add={() => changeList('x:steps', (list) => [...list, { title: '' }])} />
                    </Locked>
                  </>
                ))}
                {panel('chay-thu', isNew ? notSaved('Chạy thử') : part === 'chay-thu' && (
                  // Mounted only while its screen is on show: leaving it gives up a run still going.
                  <TrialStep key={s.identifier} code={s.identifier} readOnly={readOnly} onLatest={loadLatest} onGo={goTo} />
                ))}
              </AgentScreen>
            </form>
          ) : (
            <ServiceList rows={rows} readOnly={readOnly} busy={busy} error={error} onOpen={edit} onNew={() => edit(null)} onSample={startSample} sampleAsk={sampleAsk} />
          )}
        </>
      )}
    </section>
  )
}
