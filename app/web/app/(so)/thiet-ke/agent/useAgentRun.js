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
import { followRun } from '../../../../lib/agentEvents.js'
import { RUN_IDLE, runReducer } from '../../../../lib/agentRun.js'
import { api, apiEvents } from '../../../../lib/api.js'
import { docType } from '../../../../lib/reader.js'

const enc = encodeURIComponent
const EMPTY = { code: null, runs: [], id: null, view: RUN_IDLE, lastType: null, live: false, lost: false }

const listRuns = (code, signal) => api(`/designer/services/${enc(code)}/agent/runs?limit=10`, { signal })

const upload = ({ file, name, label }) => api('/designer/agent/files', {
  method: 'POST', body: file, headers: { 'Content-Type': docType({ name, type: file.type }), 'x-file-label': label, 'x-file-name': enc(name) },
})

/**
 * The agent runs of the procedure `code` (null for one without a code yet): lists them, follows the one on show and sends
 * the officer's commands, which reject with the error of api(). onStepDone(stepId, event) hears each step that ends while
 * its run is followed live: after a command of this page, or in a run that was still running when it was opened.
 * start(request) resolves with the id of the new run, or null when the page had moved to another procedure meanwhile.
 */
export function useAgentRun(code, { viewer, onStepDone }) {
  const [state, setState] = useState(EMPTY)
  // The events and the commands read what the one before them wrote, sooner than the next render.
  const box = useRef(EMPTY)
  const session = useRef(null) // renewed for each procedure, so a late answer for the one before is dropped
  const reading = useRef(null) // the AbortController of the list or the stream being read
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
    put({ lost: false })
    followRun({
      open: (after, onFrame) => apiEvents(`/designer/agent/runs/${enc(id)}/events`, { after, signal }, onFrame),
      after: view.lastSeq,
      lastType,
      wake,
      signal,
      onEvent: (event) => {
        // The rest of a chunk already read still arrives after an abort, and belongs to the run left behind.
        if (signal.aborted) return
        // Reduced here and not in a state updater, so that an error of the reducer reaches followRun.
        const next = runReducer(box.current.view, event)
        const runs = box.current.runs.map((row) => (row.id === id ? { ...row, status: next.status } : row))
        put({ view: next, lastType: event.type, runs })
        if (box.current.live && event.type === 'step.done') stepDone.current(event.data.step, event)
      },
    }).catch((err) => {
      if (signal.aborted) return
      // Anything but a dropped connection is a refusal or a fault of the page, which a retry would hide.
      if (err.code !== 'lost') throw err
      put({ lost: true })
    })
  }

  function show(runs, row) {
    // The stream does not say where the old events end. A running run counts as live from its first event: a step that
    // ended while the page was loading must not be missed, and reading a part once more does no harm.
    put({ runs, id: row.id, view: RUN_IDLE, lastType: null, live: row.status === 'chay' })
    follow()
  }

  function load() {
    const signal = takeOver()
    put({ lost: false })
    listRuns(box.current.code, signal).then(
      (runs) => {
        if (signal.aborted) return
        if (runs.length) show(runs, runs[0])
        else put({ runs })
      },
      () => { if (!signal.aborted) put({ lost: true }) },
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
    for (const file of files) ids.push({ id: (await upload(file)).id })
    const { runId } = await api(`/designer/services/${enc(target)}/agent/runs`, { method: 'POST', body: { ...body, files: ids } })
    if (session.current !== here) return null
    const row = { id: runId, created_by: viewer, status: 'chay', started_at: new Date().toISOString() }
    put({ code: target })
    show([row, ...earlier], row)
    return runId
  }

  async function command(name, payload) {
    const here = session.current
    const { id } = box.current
    await api(`/designer/agent/runs/${enc(id)}/${name}`, { method: 'POST', body: payload })
    if (session.current !== here || box.current.id !== id) return
    // What the command writes is new to the page, and a run waiting for an answer has no stream open to bring it.
    put({ live: true })
    follow(true)
  }

  async function openRun(id) {
    const here = session.current
    const runs = await listRuns(box.current.code)
    const row = runs.find((r) => r.id === id)
    if (session.current === here && row) show(runs, row)
  }

  // Before the page has the code of a run it just started, its own code is null and the run is still the one to show.
  const shown = code === null || state.code === code ? state : EMPTY
  const run = shown.runs.find((r) => r.id === shown.id) ?? null

  return {
    run,
    view: shown.view,
    runs: shown.runs,
    mine: run !== null && run.created_by === viewer,
    lost: shown.lost,
    start,
    answer: (choice) => command('answer', { choice }),
    retry: (step) => command('retry', { step }),
    message: (prompt) => command('messages', { prompt }),
    cancel: () => command('cancel'),
    reconnect: () => (box.current.id ? follow() : load()),
    openRun,
  }
}
