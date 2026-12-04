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
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowClockwise, Check, Pause, Play, Warning, X } from '@phosphor-icons/react'
import { api, kc } from '../../../lib/api.js'
import { readerHttpMessage } from '../../../lib/reader.js'
import { startPolling } from '../../../lib/polling.js'
import { replay, resultRows, scrollToBox, uploadIds } from '../../../lib/trialView.js'
import { viNum } from '../../../lib/luongView.js'
import Skeleton from '../../../components/ui/Skeleton.js'
import WorkflowChart from './WorkflowChart.js'
import { layoutRect } from '../../../lib/zoom.js'

const enc = encodeURIComponent
const POLL_MS = 1000
const MAX_FILES = 5
const MAX_BYTES = 10 * 1024 * 1024
const FILE_TYPES = new Set(['application/pdf', 'image/png', 'image/jpeg', 'image/webp'])
const PRIVACY = 'Tệp bạn thả vào chỉ được đọc trên máy chủ của đơn vị, không gửi ra ngoài.'
const BUSY = 'Lượt chạy đang bận'
// The two refusals that are about the workflow, not the request: the way out is step 5, not «Thử lại».
const CANNOT_RUN = /^(Chưa có quy trình để chạy thử|Quy trình chưa chạy được: )/
// A line of an AI result that tells what is missing or failed gets the Warning icon; any other line the Check icon.
const MISSING = /không nhận ra|không thấy|thiếu|không chạy được|chưa khớp|không có/
const noop = () => {}

function AiResult({ entry }) {
  const lines = String(entry.text ?? '').split('\n').filter(Boolean)
  return (
    <div className="trial-ai">
      <ul>
        {lines.map((line, i) => {
          const ok = entry.ok && !MISSING.test(line)
          return (
            <li key={i} data-ok={ok || undefined}>
              {ok ? <Check aria-hidden="true" weight="bold" /> : <Warning aria-hidden="true" weight="bold" />}
              {i === 0 ? <b>{line}</b> : <span>{line}</span>}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function Drop({ files, setFiles, disabled }) {
  const picker = useRef(null)
  const [over, setOver] = useState(false)
  const [problem, setProblem] = useState('')
  const now = useRef(files)
  now.current = files
  const full = files.length >= MAX_FILES
  const take = (list) => {
    let problemNow = ''
    let next = now.current
    for (const file of list) {
      if (!FILE_TYPES.has(file.type)) { problemNow = 'Chỉ nhận tệp PDF hoặc ảnh (PNG, JPEG, WebP).'; continue }
      if (file.size > MAX_BYTES) { problemNow = readerHttpMessage({ status: 413 }); continue }
      if (next.length >= MAX_FILES) { problemNow = `Tối đa ${MAX_FILES} tệp.`; break }
      next = [...next, file]
    }
    setProblem(problemNow)
    now.current = next
    setFiles(next)
  }
  const open = () => { if (!disabled) picker.current.click() }
  return (
    <div className="trial-setup">
      <div
        className="reader-drop" data-over={over || undefined} role="group" tabIndex={0} aria-labelledby="trial-drop-say" aria-describedby="trial-drop-limit trial-privacy"
        onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open() } }}
        onDragOver={(e) => { e.preventDefault(); setOver(true) }}
        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(false) }}
        onDrop={(e) => { e.preventDefault(); setOver(false); if (!disabled) take([...e.dataTransfer.files]) }}
      >
        <p id="trial-drop-say" className="reader-say">{over ? 'Thả tệp để thêm' : 'Hoặc kéo giấy tờ của bạn vào đây để chạy thử'}</p>
        <button type="button" className="btn" disabled={full || disabled} onClick={open}>Chọn tệp</button>
        <p id="trial-drop-limit" className="reader-limit">PDF hoặc ảnh PNG, JPEG, WebP, tối đa {MAX_FILES} tệp, mỗi tệp 10 MB</p>
        <input ref={picker} type="file" multiple accept=".pdf,.png,.jpg,.jpeg,.webp" className="sr-only" tabIndex={-1} aria-hidden="true"
          onChange={(e) => { take([...e.target.files]); e.target.value = '' }} />
      </div>
      <p className="reader-error" role="alert">{problem && <><X aria-hidden="true" /> {problem}</>}</p>
      {files.length > 0 && (
        <ul className="xs-files" aria-label="Tệp thả vào">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`}>
              <span className="xs-file-name">{f.name}</span>
              <button type="button" className="btn btn-ghost" disabled={disabled} aria-label={`Bỏ tệp ${f.name}`}
                onClick={() => { setProblem(''); now.current = now.current.filter((_, j) => j !== i); setFiles(now.current) }}>Bỏ tệp</button>
            </li>
          ))}
        </ul>
      )}
      <p id="trial-privacy" className="help-line">{PRIVACY}</p>
    </div>
  )
}

/**
 * Step 6: one test file played through the workflow being drafted. The server walks the run on Flowable and stops at each
 * gate; this screen polls it every second while it runs and replays its log on a work-hour clock (1 work hour = 1 second
 * at ×1). Pause and speed change only the replay. Leaving the step (unmounting) while the run goes on gives it up.
 * `onLatest()` is called when a run finishes, so the page asks again for the newest run; `onGo(step)` opens another step.
 */
export default function TrialStep({ code, onLatest, onGo }) {
  const [load, setLoad] = useState({ status: 'loading' })
  const [again, setAgain] = useState(0)
  const [sample, setSample] = useState('')
  const [answers, setAnswers] = useState({})
  const [files, setFiles] = useState([])
  const [run, setRun] = useState(null) // { id, data }: data is the last answer of GET …/trials/:id, null until the first
  const [paused, setPaused] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [clock, setClock] = useState(0) // the work hours on the replay clock
  const [starting, setStarting] = useState(false)
  const [choosing, setChoosing] = useState(false)
  const [fail, setFail] = useState(null) // { message, retry, poll }: a failed request, in a role="alert" line
  const [cant, setCant] = useState('') // why the workflow cannot run
  const [pickAlert, setPickAlert] = useState('')
  const [pollAgain, setPollAgain] = useState(0)
  const clockRef = useRef(0)
  const runRef = useRef(null)
  const logRef = useRef([])
  // Bumped by a start, a choice or a cancel: a poll that left before it answers with an older state and is dropped.
  const epoch = useRef(0)
  // Set by a press of «Chạy» or a branch: the panel that opens next takes focus, never one that opens on a poll by itself.
  const wantFocus = useRef(false)
  const panelHead = useRef(null)
  const logLine = useRef(null)
  const chartView = useRef(null)
  // False once the step is left: a run that starts after that is given up at once.
  const alive = useRef(true)
  const startRef = useRef(null)
  // The ids of files already uploaded for the next start: a failed upload keeps them, any start attempt spends them.
  const uploaded = useRef(new Map())

  const data = run?.data ?? null
  const status = data?.status
  const log = data?.state?.log ?? []
  const waiting = data?.state?.waiting ?? null
  useLayoutEffect(() => { runRef.current = run; logRef.current = log })

  useEffect(() => {
    let live = true
    setLoad({ status: 'loading' })
    // The server's own choice of workflow and rule set, so the chart is the one the run plays (a 204, no workflow, is an empty body).
    Promise.all([api(`/designer/services/${enc(code)}/trials/source`), api('/designer/trial-samples')]).then(([source, samples]) => {
      if (!live) return
      const luong = source?.luong
      setLoad({ status: 'ready', luong: luong?.steps?.length ? luong : null, facts: source?.facts ?? [], samples })
      setSample((cur) => cur || samples[0]?.id || '')
    }, (e) => { if (live) setLoad({ status: 'error', message: readerHttpMessage(e) }) })
    return () => { live = false }
  }, [code, again])

  // The facts of a sample set are the case it stands for: they preset the questions this rule set asks, and only those.
  // The officer may change them before pressing «Chạy».
  const samples = load.samples ?? []
  useEffect(() => {
    const preset = samples.find((x) => x.id === sample)?.facts ?? {}
    const asked = Object.entries(preset).filter(([id]) => (load.facts ?? []).some((f) => f.id === id))
    setAnswers((cur) => ({ ...cur, ...Object.fromEntries(asked) }))
  }, [sample, load.status])

  const going = Boolean(run) && (!data || status === 'dang-chay')
  useEffect(() => {
    if (!going) return
    const id = run.id
    let live = true
    const poll = async () => {
      const at = epoch.current
      try {
        const answer = await api(`/designer/trials/${id}`)
        if (!live || at !== epoch.current) return
        setRun((cur) => (cur?.id === id ? { id, data: answer } : cur))
        setFail((cur) => (cur?.poll ? null : cur))
      } catch (e) {
        if (!live) return
        // A run the server no longer has cannot be asked again: «Thử lại» then starts a new one.
        if (e.status === 404) setRun(null)
        setFail({ poll: true, message: readerHttpMessage(e), retry: e.status === 404 ? () => startRef.current() : () => setPollAgain((n) => n + 1) })
        throw e
      }
    }
    const stop = startPolling(poll, POLL_MS)
    return () => { live = false; stop() }
  }, [run?.id, going, pollAgain])

  // The clock runs only while the replay is not paused and has entries left to reach; it stops at the newest entry.
  const lastHours = log.at(-1)?.hours ?? 0
  useEffect(() => {
    if (!run || paused || clockRef.current >= lastHours) return
    let frame = 0
    let before = performance.now()
    const shownAt = (h) => replay(logRef.current, { elapsedMs: h * 1000, speed: 1 }).shown
    const tick = (t) => {
      const next = Math.min(lastHours, clockRef.current + ((t - before) / 1000) * speed)
      before = t
      // The page draws again only when the whole hour or an entry changes, not on every frame.
      const moved = Math.floor(next) !== Math.floor(clockRef.current) || shownAt(next) !== shownAt(clockRef.current) || next >= lastHours
      clockRef.current = next
      if (moved) setClock(next)
      if (next < lastHours) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [run?.id, paused, speed, lastHours])

  // A run given up shows its whole log at once: nothing is left to replay.
  useEffect(() => {
    if (status !== 'bo') return
    clockRef.current = lastHours
    setClock(lastHours)
  }, [status, run?.id])
  useEffect(() => { if (status === 'xong') onLatest?.() }, [status, run?.id])

  // Leaving the step while the run goes on gives it up; nothing is on screen any more to tell a failure, and the server's
  // sweep ends a run left behind.
  useEffect(() => {
    // Set again on every mount: StrictMode mounts, cleans up and mounts once more in development.
    alive.current = true
    return () => {
      alive.current = false
      const cur = runRef.current
      if (cur && (!cur.data || cur.data.status === 'dang-chay')) {
        api(`/designer/trials/${cur.id}`, { method: 'DELETE' }).catch(noop)
      }
    }
  }, [])

  const luong = load.luong
  const steps = luong?.steps ?? []
  const numberOf = new Map(steps.map((s, i) => [s.id, i + 1]))
  const stepOf = new Map(steps.map((s) => [s.id, s]))
  const titleOf = (id) => stepOf.get(id)?.title ?? id
  const full = replay(log, { elapsedMs: clock * 1000, speed: 1, waiting })
  // A stop entry ends the log but marks no step.
  const { runState } = replay(log.filter((e) => e.kind !== 'stop'), { elapsedMs: clock * 1000, speed: 1, waiting })
  const shown = log.slice(0, full.shown)
  const caughtUp = full.shown === log.length
  const last = shown.at(-1)
  const atGate = Boolean(waiting) && caughtUp && status === 'dang-chay'
  const atAi = !atGate && last?.kind === 'ai'
  const playing = going || (Boolean(data) && !caughtUp)
  const finished = Boolean(data) && status !== 'dang-chay' && caughtUp
  const me = kc.tokenParsed?.preferred_username
  const own = !data || data.runBy === me
  const taken = useMemo(() => new Set(shown.filter((e) => e.to).map((e) => `${e.stepId}>${e.to}`)), [shown.length, run?.id])
  const hours = Math.max(full.hours, Math.floor(clock))
  const panelKey = atGate ? `g${log.length}` : atAi ? `a${full.shown}` : null
  // The box the file stops at is scrolled into the chart's own viewport, once each time it changes; the page and focus stay put.
  const stopAt = atGate ? waiting.stepId : atAi ? last.stepId : null
  useEffect(() => {
    const view = chartView.current
    const node = stopAt && view?.querySelector(`g.wf-node[data-id="${CSS.escape(stopAt)}"]`)
    if (!node) return
    // The box is measured on screen and the scroll is counted before the page zoom (DESIGN.md section 4, Scale).
    const v = layoutRect(view.getBoundingClientRect())
    const n = layoutRect(node.getBoundingClientRect())
    const to = scrollToBox(
      { left: n.left - v.left + view.scrollLeft, top: n.top - v.top + view.scrollTop, width: n.width, height: n.height },
      { left: view.scrollLeft, top: view.scrollTop, width: view.clientWidth, height: view.clientHeight },
    )
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (to) view.scrollTo({ ...to, behavior: reduce ? 'instant' : 'smooth' })
  }, [stopAt])
  useEffect(() => {
    if (!panelKey || !wantFocus.current) return
    wantFocus.current = false
    // Only while focus is still where the press left it: never pulled away from somewhere the officer has gone since.
    const at = document.activeElement
    if (at === document.body || at?.closest('.trial-bar, .trial-panel, .trial-log')) panelHead.current?.focus()
  }, [panelKey])

  async function start() {
    if (starting) return
    wantFocus.current = true
    setStarting(true)
    setFail(null)
    setCant('')
    setPickAlert('')
    try {
      // Each dropped file goes up on its own first; the run then names them by the ids the server gave.
      const fileIds = await uploadIds(files, uploaded.current, async (file) => (await api('/designer/trial-files', { method: 'POST', body: file, headers: { 'Content-Type': file.type, 'X-File-Name': encodeURI(file.name) } })).id)
      if (!alive.current) return // the files left waiting expire on the server
      const facts = Object.fromEntries(Object.entries(answers).filter(([id, v]) => v && load.facts.some((f) => f.id === id)))
      let id
      try {
        ({ id } = await api(`/designer/services/${enc(code)}/trials`, { method: 'POST', body: fileIds.length ? { fileIds, facts } : { sample, facts } }))
      } finally {
        // The server takes the files on every start, refused or not, so the ids are spent and the next start uploads again.
        uploaded.current.clear()
      }
      // The step was left while the run was asked for: nobody watches it, so it is given up like a run left mid-way.
      if (!alive.current) {
        api(`/designer/trials/${id}`, { method: 'DELETE' }).catch(noop)
        return
      }
      epoch.current++
      clockRef.current = 0
      setClock(0)
      setPaused(false)
      setRun({ id, data: null })
    } catch (e) {
      wantFocus.current = false
      if (e.status === 409 && CANNOT_RUN.test(e.message)) setCant(e.message)
      else setFail({ message: readerHttpMessage(e), retry: start })
    } finally {
      setStarting(false)
    }
  }

  startRef.current = start

  async function pick(to) {
    if (choosing) return
    const id = run.id
    wantFocus.current = true
    setChoosing(true)
    setPickAlert('')
    epoch.current++
    try {
      const state = await api(`/designer/trials/${id}/choose`, { method: 'POST', body: { branch: to } })
      // A poll that left while the choice was on its way may still hold the gate: it must not bring the buttons back.
      epoch.current++
      setRun((cur) => (cur?.id === id ? { id, data: { ...cur.data, state } } : cur))
      // The pressed button goes with the gate; focus waits on the log's newest line until the next panel opens.
      logLine.current?.focus()
    } catch (e) {
      wantFocus.current = false
      setPickAlert(e.status === 409 && e.message === BUSY ? BUSY : readerHttpMessage(e))
    } finally {
      setChoosing(false)
    }
  }

  async function giveUp() {
    const id = run.id
    epoch.current++
    try {
      await api(`/designer/trials/${id}`, { method: 'DELETE' })
      const answer = await api(`/designer/trials/${id}`)
      setRun((cur) => (cur?.id === id ? { id, data: answer } : cur))
      setFail(null)
    } catch (e) {
      setFail({ message: readerHttpMessage(e), retry: giveUp })
    }
  }

  const failLine = fail && (
    <div className="error-block" role="alert">
      <p>{fail.message}</p>
      <button type="button" className="btn btn-sm" onClick={fail.retry}><ArrowClockwise aria-hidden="true" />Thử lại</button>
    </div>
  )
  if (load.status === 'loading') return <div aria-busy="true"><Skeleton lines={3} height={88} /></div>
  if (load.status === 'error') {
    return (
      <div className="error-block" role="alert">
        <p>{load.message}</p>
        <button type="button" className="btn btn-sm" onClick={() => setAgain((n) => n + 1)}><ArrowClockwise aria-hidden="true" />Thử lại</button>
      </div>
    )
  }
  const cannot = (why, alert) => (
    <div className="error-block trial-cant" role={alert ? 'alert' : undefined}>
      <p>{why}</p>
      <button type="button" className="btn btn-sm" onClick={() => onGo('quy-trinh')}>Sang bước Quy trình</button>
    </div>
  )
  if (!luong) return cannot('Chưa có quy trình để chạy thử')

  const rows = shown.map((e, i) => ({ key: i, at: `${viNum(e.hours)} giờ`, text: e.kind === 'ai' ? String(e.text ?? '').split('\n')[0] : e.text }))
  if (atGate) {
    const n = numberOf.get(waiting.stepId)
    const where = waiting.kind === 'gate' ? (n ? `Cổng ${n}, người chốt` : 'Cổng người chốt') : (n ? `Bước ${n}, chọn nhánh` : 'Chọn nhánh')
    rows.push({ key: 'wait', at: 'đang chờ', text: where })
  }
  const newest = rows.at(-1)
  const row = (r) => <><b>{r.at}</b><span>{r.text}</span></>

  const panelStep = atGate ? stepOf.get(waiting.stepId) : atAi ? stepOf.get(last.stepId) : null
  const panel = panelStep && (
    <section key={panelKey} className="trial-panel" aria-labelledby="trial-panel-h">
      <div>
        <span className="trial-kind">Bước {numberOf.get(panelStep.id)}, {atAi ? 'Bước AI' : waiting.kind === 'gate' ? 'Cổng người chốt' : 'Chọn nhánh'}</span>
        <h4 id="trial-panel-h" ref={panelHead} tabIndex={-1}>{panelStep.title}</h4>
      </div>
      {atAi && <AiResult entry={last} />}
      {atGate && last?.kind === 'ai' && <AiResult entry={last} />}
      {atGate && (
        <>
          <p>Bạn đóng vai {waiting.role ?? 'người chốt'}. Chọn nhánh để hồ sơ đi tiếp.</p>
          {own && (
            <div className="trial-branches">
              {waiting.branches.map((b, i) => (
                <button key={b.to} type="button" className={i === 0 ? 'btn btn-primary' : 'btn'} disabled={choosing} onClick={() => pick(b.to)}>{b.label}</button>
              ))}
            </div>
          )}
          <p className="trial-alert" role="alert">{pickAlert}</p>
        </>
      )}
    </section>
  )

  const result = finished && status === 'xong' && data.result && (
    <section className="trial-result" aria-labelledby="trial-result-h">
      <h4 id="trial-result-h">Kết quả chạy thử</h4>
      <dl>
        {resultRows(data.result, { titleOf }).map((r) => (
          <Fragment key={r.key}>
            <dt>{r.label}</dt>
            {r.danger ? <dd data-danger=""><Warning aria-hidden="true" weight="bold" />{r.value}</dd> : <dd>{r.value}</dd>}
          </Fragment>
        ))}
      </dl>
      {own && <p><button type="button" className="btn" aria-disabled={starting || undefined} onClick={start}>Chạy lại</button></p>}
    </section>
  )

  return (
    // Any other press in the step drops a pending focus move; «Chạy» and the branch buttons set it again in their click.
    <div className="trial" onPointerDownCapture={() => { wantFocus.current = false }} onKeyDownCapture={() => { wantFocus.current = false }}>
      <div className="trial-bar">
        <div className="trial-pick">
          <label htmlFor="trial-sample">Bộ hồ sơ mẫu</label>
          <select id="trial-sample" value={sample} disabled={playing || files.length > 0} onChange={(e) => setSample(e.target.value)}>
            {samples.map((x) => <option key={x.id} value={x.id}>Bộ mẫu: {x.name}</option>)}
          </select>
        </div>
        {playing ? (
          // At a gate the first branch is the primary button; the clock has nothing left to play there.
          <button type="button" className={atGate ? 'btn' : 'btn btn-primary'} onClick={() => setPaused((p) => !p)}>
            {paused ? <><Play aria-hidden="true" weight="fill" />Chạy tiếp</> : <><Pause aria-hidden="true" weight="fill" />Tạm dừng</>}
          </button>
        ) : !run && own && (
          <button type="button" className="btn btn-primary" aria-disabled={starting || undefined} onClick={start}><Play aria-hidden="true" weight="fill" />Chạy</button>
        )}
        {own && status === 'dang-chay' && <button type="button" className="btn" onClick={giveUp}>Bỏ lượt</button>}
        {own && finished && status === 'bo' && <button type="button" className="btn" aria-disabled={starting || undefined} onClick={start}>Chạy lại</button>}
        <div className="trial-speed" role="group" aria-label="Tốc độ phát lại">
          {[1, 5].map((n) => <button key={n} type="button" className="btn" aria-pressed={speed === n} onClick={() => setSpeed(n)}>×{n}</button>)}
        </div>
        <p className="trial-clock" aria-live="off"><b>{viNum(hours)} giờ làm việc</b><small>1 giờ làm việc = 1 giây</small></p>
      </div>
      {failLine}
      {cant && cannot(cant, true)}
      <div className="trial-body">
        {/* The side column comes right after the chart: on a narrow screen it is the sheet under it, and the keyboard order
            follows what is seen at every width. From 1024px the grid puts it beside the chart. */}
        <div ref={chartView} className="wf-chart">
          <WorkflowChart luong={luong} selected={null} onSelect={noop} readOnly runState={runState} taken={taken} />
        </div>
        <div className="trial-side">
          {!run && <p className="trial-line">Chọn bộ hồ sơ mẫu rồi bấm Chạy.</p>}
          {run && !data && <div aria-busy="true"><Skeleton lines={1} height={160} /></div>}
          {panel}
          {result}
          {run && (
            <div className="trial-log" aria-label="Nhật ký lượt chạy">
              <ol>{rows.slice(0, -1).map((r) => <li key={r.key} className="trial-row">{row(r)}</li>)}</ol>
              <p ref={logLine} className="trial-row" role="status" tabIndex={-1}>{newest && row(newest)}</p>
            </div>
          )}
        </div>
        {load.facts.length > 0 && (
          <fieldset className="trial-facts" disabled={playing}>
            <legend>Hoàn cảnh của hồ sơ thử</legend>
            {load.facts.map((f) => (
              <div key={f.id}>
                <label htmlFor={`trial-f-${f.id}`}>{f.question}</label>
                <select id={`trial-f-${f.id}`} value={answers[f.id] ?? ''} onChange={(e) => setAnswers((cur) => ({ ...cur, [f.id]: e.target.value }))}>
                  <option value="">Chưa chọn</option>
                  {(f.options ?? []).map((o) => <option key={o.value} value={o.value}>{o.label ?? o.value}</option>)}
                </select>
              </div>
            ))}
          </fieldset>
        )}
        <Drop files={files} setFiles={setFiles} disabled={playing} />
      </div>
    </div>
  )
}
