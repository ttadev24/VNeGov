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
import { followRun, isRefusal } from '../../../../lib/agentEvents.js'
import { REREAD_MS, RUN_IDLE, earlierRuns, newsLine, runReducer, watchesWaiting } from '../../../../lib/agentRun.js'
import { api, apiEvents } from '../../../../lib/api.js'
import { docType } from '../../../../lib/reader.js'
import { latestRevision } from '../../../../lib/stepDiff.js'

const enc = encodeURIComponent
const EMPTY = { code: null, runs: [], listed: false, id: null, view: RUN_IDLE, lastType: null, live: false, lost: false, error: null, news: null, retried: null, sent: [], reviewed: [] }
const GOING = ['chay', 'cho']

const listRuns = (code, signal) => api(`/designer/services/${enc(code)}/agent/runs?limit=10`, { signal })

const readEvents = (id, signal) => (after, onFrame) => apiEvents(`/designer/agent/runs/${enc(id)}/events`, { after, signal }, onFrame)

// A dropped connection can be tried again and a refusal has words for the officer; anything else is a fault of the page.
function troubleOf(err) {
  if (isRefusal(err)) return { error: err.message }
  if (err.code === 'lost') return { lost: true }
  throw err
}

const upload = ({ file, name, label }) => api('/designer/agent/files', {
  method: 'POST', body: file, headers: { 'Content-Type': docType({ name, type: file.type }), 'x-file-label': label, 'x-file-name': enc(name) },
})

/**
 * The agent runs of the procedure `code` (null for one without a code yet): lists them, follows the one on show and sends
 * the officer's commands, which reject with the error of api(). onStepDone(stepId, event) hears each step that ends while
 * its run is followed live: after a command of this page, or in a run that was still running when it was opened.
 * `live` says the same to the chat, and `news` ({ seq, text }, newsLine() of the latest such event that has words) to the
 * status region: the view of a run read again passes through states that are not news. `listed` turns true once the runs are known. `lost` is a dropped connection,
 * `error` the sentence of a read the server refused. `retried` ({ step, after }) is the retry this page last sent for the
 * run on show, `after` the seq its events had reached then. `sent` ([{ after, steps }]) holds the workflow draft read
 * right before each message and each retry of a revise this page sent for that run (steps null when there was none).
 * `highlight` is the Set of the steps its latest revise added or changed, less those handed to review(stepId).
 * A run on show that waits for another officer's answer is read again every REREAD_MS, its new events then live.
 * `earlier` are the rows of the other runs listed, the oldest first, each with `mine`; useEarlierRun() reads one of them.
 * start(request) resolves with the id of the new run, or null when the page had moved to another procedure meanwhile; a
 * file that cannot be uploaded rejects it with that File as `upload` on the error.
 * openActive(target) shows the run of the officer that is going for `target` and resolves with its id, or null.
 */
export function useAgentRun(code, { viewer, onStepDone }) {
  const [state, setState] = useState(EMPTY)
  // The events and the commands read what the one before them wrote, sooner than the next render.
  const box = useRef(EMPTY)
  const session = useRef(null) // renewed for each procedure, so a late answer for the one before is dropped
  const reading = useRef(null) // the AbortController of the list or the stream being read
  const picks = useRef(0) // counts the choices of a run to show, so the list read for an older one is dropped
  const stepDone = useRef(onStepDone)
  useLayoutEffect(() => { stepDone.current = onStepDone })

  const put = (patch) => {
    box.current = { ...box.current, ...patch }
    setState(box.current)
  }

  const takeOver = () => {
    reading.current?.abort()
    reading.current = new AbortController()
    return reading.current.signal
  }

  function follow(wake = false) {
    const signal = takeOver()
    const { id, view, lastType } = box.current
    put({ lost: false, error: null })
    followRun({
      open: readEvents(id, signal),
      after: view.lastSeq,
      lastType,
      wake,
      signal,
      onEvent: (event) => {
        // The rest of a chunk already read still arrives after an abort, and belongs to the run left behind.
        if (signal.aborted) return
        // Reduced here and not in a state updater, so that an error of the reducer reaches followRun.
        const next = runReducer(box.current.view, event)
        // An ended run read again passes through «chay», which its row must not take.
        const { live } = box.current
        const runs = live ? box.current.runs.map((row) => (row.id === id ? { ...row, status: next.status } : row)) : box.current.runs
        const done = live && event.type === 'step.done'
        const who = box.current.runs.find((row) => row.id === id)?.created_by
        const text = live ? newsLine(next, event, who === viewer, who) : null
        put({ view: next, lastType: event.type, runs, ...(text && { news: { seq: event.seq, text } }) })
        if (done) stepDone.current(event.data.step, event)
      },
    }).catch((err) => {
      if (!signal.aborted) put(troubleOf(err))
    })
  }

  function show(runs, row) {
    // The stream does not say where the old events end. A running run counts as live from its first event: a step that
    // ended while the page was loading must not be missed, and reading a part once more does no harm.
    put({ runs, listed: true, id: row.id, view: RUN_IDLE, lastType: null, live: row.status === 'chay', news: null, retried: null, sent: [], reviewed: [] })
    follow()
  }

  function load() {
    const signal = takeOver()
    const pick = ++picks.current
    const stale = () => signal.aborted || picks.current !== pick
    put({ lost: false, error: null })
    listRuns(box.current.code, signal).then(
      (runs) => {
        if (stale()) return
        if (runs.length) show(runs, runs[0])
        else put({ runs, listed: true })
      },
      (err) => {
        if (stale()) return
        // Short of a refusal, whatever stopped the list, reading it again is the way on.
        put(isRefusal(err) ? { error: err.message } : { lost: true })
      },
    )
  }

  useEffect(() => {
    // A run started before the procedure had a code is already on show when the page takes that code.
    if (session.current && box.current.code === code) return
    session.current = {}
    takeOver()
    put({ ...EMPTY, code })
    if (code) load()
  }, [code])

  useEffect(() => () => {
    session.current = null
    reading.current?.abort()
  }, [])

  async function start({ code: target, files, body }) {
    const here = session.current
    // Read first, so the earlier runs of a code just typed are listed too, and a failure here leaves nothing started.
    const earlier = await listRuns(target)
    const ids = []
    // One after the other: the server limits how many files it takes in a minute.
    for (const file of files) {
      const { id } = await upload(file).catch((err) => { throw Object.assign(err, { upload: file.file }) })
      ids.push({ id })
    }
    const { runId } = await api(`/designer/services/${enc(target)}/agent/runs`, { method: 'POST', body: { ...body, files: ids } })
    if (session.current !== here) return null
    const row = { id: runId, created_by: viewer, status: 'chay', started_at: new Date().toISOString() }
    picks.current += 1
    put({ code: target })
    show([row, ...earlier], row)
    return runId
  }

  async function command(name, payload, noted, id = box.current.id) {
    const here = session.current
    await api(`/designer/agent/runs/${enc(id)}/${name}`, { method: 'POST', body: payload })
    if (session.current !== here || box.current.id !== id) return
    // What the command writes is new to the page, and a run waiting for an answer has no stream open to bring it.
    put({ live: true, ...noted })
    follow(true)
  }

  // A command that revises the workflow. The draft is read right before it: what the officer changed by hand since the
  // chart was drawn must not show as the assistant's. A command that cannot have it read is not sent.
  async function revise(name, payload, noted) {
    // The command is for the run on show now, whatever the page shows once the draft has been read.
    const { code: target, id, view } = box.current
    const { draft } = await api(`/designer/services/${enc(target)}/workflow`)
    const read = { after: view.lastSeq, steps: draft?.body.steps ?? null }
    await command(name, payload, { ...noted, sent: [...box.current.sent, read] }, id)
  }

  function retry(step) {
    const send = step === 'sua_quy_trinh' ? revise : command
    return send('retry', { step }, { retried: { step, after: box.current.view.lastSeq } })
  }

  // The officer has looked at a step of the chart: its mark goes, until a later revise changes it again.
  function review(stepId) {
    const marked = latestRevision(box.current.view, box.current.sent)
    if (marked?.ids.includes(stepId)) put({ reviewed: [...box.current.reviewed, `${marked.seq}:${stepId}`] })
  }

  // Reads the list again and shows the row `choose` takes from it, unless a newer choice was made meanwhile.
  async function open(target, choose) {
    if (!target) return null
    const here = session.current
    const pick = ++picks.current
    const runs = await listRuns(target)
    const row = runs.find(choose)
    if (session.current !== here || picks.current !== pick || !row) return null
    put({ code: target })
    show(runs, row)
    return row.id
  }

  // Before the page has the code of a run it just started, its own code is null and the run is still the one to show.
  const shown = code === null || state.code === code ? state : EMPTY
  const run = shown.runs.find((r) => r.id === shown.id) ?? null
  const marked = latestRevision(shown.view, shown.sent)
  const mine = run !== null && run.created_by === viewer

  // The stream of a run ends at its question. Only its own officer's answer opens it again, on that officer's page, so the
  // others read it again now and then; whatever it brings then is news to them.
  const watched = watchesWaiting({ status: shown.view.status, mine }) ? shown.id : null
  useEffect(() => {
    if (!watched) return undefined
    const timer = setInterval(() => {
      if (box.current.id !== watched) return
      put({ live: true })
      follow()
    }, REREAD_MS)
    return () => clearInterval(timer)
  }, [watched])

  return {
    run,
    view: shown.view,
    earlier: earlierRuns(shown.runs, shown.id).map((row) => ({ ...row, mine: row.created_by === viewer })),
    listed: shown.listed,
    live: shown.live,
    news: shown.news,
    retried: shown.retried,
    sent: shown.sent,
    highlight: new Set(marked?.ids.filter((stepId) => !shown.reviewed.includes(`${marked.seq}:${stepId}`))),
    review,
    mine,
    lost: shown.lost,
    error: shown.error,
    start,
    answer: (choice) => command('answer', { choice }),
    retry,
    message: (prompt) => revise('messages', { prompt }),
    cancel: () => command('cancel'),
    reconnect: () => {
      if (box.current.id) follow()
      else if (box.current.code) load()
    },
    openRun: (id) => open(box.current.code, (row) => row.id === id),
    openActive: (target) => open(target, (row) => row.created_by === viewer && GOING.includes(row.status)),
  }
}

/**
 * The events of one earlier run, followed on their own from the first. It only reads: no step of it is told to the page,
 * and the run on show stays the current one. Returns { view, trouble, reconnect }, where `trouble` is null or the
 * `lost` or `error` that useAgentRun() tells for the run on show.
 */
export function useEarlierRun(id) {
  const [state, setState] = useState({ view: RUN_IDLE, trouble: null })
  const [attempt, setAttempt] = useState(0)
  // Where the reading stands, so one taken up again after a loss goes on from there.
  const read = useRef({ view: RUN_IDLE, lastType: null })

  useEffect(() => {
    const reading = new AbortController()
    const { signal } = reading
    setState({ view: read.current.view, trouble: null })
    followRun({
      open: readEvents(id, signal),
      after: read.current.view.lastSeq,
      lastType: read.current.lastType,
      signal,
      onEvent: (event) => {
        if (signal.aborted) return
        read.current = { view: runReducer(read.current.view, event), lastType: event.type }
        setState({ view: read.current.view, trouble: null })
      },
    }).catch((err) => {
      if (!signal.aborted) setState({ view: read.current.view, trouble: troubleOf(err) })
    })
    return () => reading.abort()
  }, [id, attempt])

  return { ...state, reconnect: () => setAttempt((n) => n + 1) }
}
