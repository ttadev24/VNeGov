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
import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { ArrowClockwise, DownloadSimple, PencilSimple } from '@phosphor-icons/react'
import { api } from '../../../lib/api.js'
import { fmtDate } from '../../../lib/helpers.js'
import { useAutosave } from '../../../lib/useAutosave.js'
import { LUONG_IDLE, citizenSteps, luongKey, luongReducer } from '../../../lib/luongView.js'
import { readerHttpMessage } from '../../../lib/reader.js'
import WorkflowChart, { downloadPng, downloadSvg } from './WorkflowChart.js'
import WorkflowPanel from './WorkflowPanel.js'

const enc = encodeURIComponent
const kept = (s) => s.status === 'kept' || s.status === 'edited'
// What a draft stores: no coordinates, no screen state.
const bodyOf = (s) => ({ prompt: s.prompt ?? '', sources: s.sources ?? [], lanes: s.lanes, steps: s.steps })
// What the officer does to a step they have looked at; opening its editor sends no patch yet.
const reviews = (a) => ['keep', 'drop', 'toAi'].includes(a.t) || (a.t === 'edit' && Boolean(a.patch))

function CitizenSteps({ luong, onUse }) {
  const list = citizenSteps(luong)
  const [used, setUsed] = useState(false)
  if (!list.length) return null
  return (
    <section className="wf-citizen" aria-labelledby="wf-citizen-h">
      <h3 id="wf-citizen-h">Các bước người dân gặp</h3>
      <ol>{list.map((s, i) => <li key={i}>{s.title}{s.note ? <small> ({s.note})</small> : null}</li>)}</ol>
      <button type="button" className="btn btn-sm" disabled={used} onClick={() => { onUse(list); setUsed(true) }}>{used ? 'Đã đưa vào các bước người dân thấy bên dưới' : 'Đưa vào các bước của thủ tục'}</button>
    </section>
  )
}

/**
 * The step "Quy trình": the swimlane chart the assistant sketched, where the officer keeps, edits or drops each step. It saves
 * itself into a draft of kind quy-trinh; the submit is «Trình duyệt» on the board. `onUseSteps` fills x:steps of the procedure.
 * `onStatus` tells the page's board how the autosave stands and how many steps wait for review (null when this unmounts).
 * The assistant is the one way to sketch or revise the chart, so this part has no box of its own to ask the model. While its
 * run goes (`hold`) nothing is saved, so no save lands over a step that writes the chart; each change of `reload` (a step
 * of the assistant ended) reads the chart again, unless the officer has an edit not saved, which then stays on screen.
 * The steps of `highlight` are marked on the chart; onReview(stepId) hears each one the officer keeps, edits or drops.
 */
export default function WorkflowTab({ code, name, readOnly, onUseSteps, onStatus, reload = 0, hold = false, highlight, onReview }) {
  const [load, setLoad] = useState({ status: 'loading' }) // loading | ready | error { message }
  const [state, dispatch] = useReducer(luongReducer, LUONG_IDLE)
  const [draft, setDraft] = useState(null)
  const [approved, setApproved] = useState(null) // { body, at }: the workflow citizens see
  const [saved, setSaved] = useState('')
  const [busy, setBusy] = useState('')
  const [fail, setFail] = useState('')
  const [editing, setEditing] = useState(false)
  const [edgesFirst, setEdgesFirst] = useState(false) // the editor opened from the badge of a fork: focus goes to «Bước kế tiếp»
  const [again, setAgain] = useState(0)
  const [conflict, setConflict] = useState(false) // another draft of this procedure is open: the chart on screen is kept until the officer asks for it
  const [behind, setBehind] = useState(false) // the assistant wrote a newer chart while the officer had an edit not saved
  const box = useRef(null)
  const draftRef = useRef(null) // the draft as the last save left it: a save that follows another must not create a second one

  const viewing = !draft && approved
  const locked = readOnly || draft?.status === 'cho-duyet' || Boolean(viewing)
  const body = JSON.stringify(bodyOf(state))
  const dirty = state.steps.length > 0 && !viewing && body !== saved
  const luong = useMemo(() => ({ lanes: state.lanes, steps: state.steps, sources: state.sources }), [state.lanes, state.steps, state.sources])
  const step = state.steps.find((s) => s.id === state.selected) ?? null
  const finished = state.steps.length > 0 && state.steps.every(kept)
  const review = state.steps.filter((s) => s.status === 'ai' || s.status === 'unsourced').length
  // Not while a save is about to replace the steps: an action then would be overwritten without a word.
  const frozen = locked || Boolean(busy)

  const auto = useAutosave({ value: body, ready: load.status === 'ready' && !locked && state.steps.length > 0 && !busy && !hold && !behind, dirty, save: persist })
  // An edit kept back: while the run goes it saves later (`held`); behind a newer chart it never saves by itself (`late`).
  const held = dirty && !locked && hold && !behind
  const late = dirty && !locked && behind
  // A retry saves without asking if it may, so none is offered while the saves are kept back.
  const retry = hold || behind ? null : auto.retry
  useEffect(() => {
    onStatus?.({ status: auto.status, savedAt: auto.savedAt, retry, flush: auto.flush, blocked: dirty && !locked && (Boolean(busy) || held || late), held, behind: late, has: finished, count: state.steps.length, review })
  }, [auto.status, auto.savedAt, finished, state.steps.length, review, dirty, locked, busy, held, late, retry])
  useEffect(() => () => onStatus?.(null), [])

  useEffect(() => {
    let live = true
    setLoad({ status: 'loading' })
    setConflict(false)
    setBehind(false)
    api(`/designer/services/${enc(code)}/workflow`).then((answer) => {
      if (!live) return
      const from = answer.draft?.body ?? answer.approved
      draftRef.current = answer.draft
      setDraft(answer.draft)
      setApproved(answer.approved ? { body: answer.approved, at: answer.approvedAt } : null)
      if (from) {
        dispatch({ t: 'done', luong: from, errors: [], provider: null })
        setSaved(JSON.stringify(bodyOf(from)))
      }
      setLoad({ status: 'ready' })
    }, (e) => { if (live) setLoad({ status: 'error', message: readerHttpMessage(e) }) })
    return () => { live = false }
  }, [code, again])
  const shownReload = useRef(reload)
  useEffect(() => {
    if (shownReload.current === reload) return
    shownReload.current = reload
    if (dirty) setBehind(true)
    else setAgain((n) => n + 1)
  }, [reload])

  async function run(label, job) {
    setBusy(label)
    setFail('')
    setConflict(false)
    try {
      await job()
    } catch (e) {
      if (e.status === 409) setConflict(true)
      else setFail(readerHttpMessage(e))
    } finally {
      setBusy('')
    }
  }

  // Creates the draft or updates it. The chart on screen is kept as it is, so a save never takes a selection or an undo away
  // from the officer; the server's copy of an edited time comes with the next load.
  async function persist() {
    const sent = bodyOf(state)
    try {
      const cur = draftRef.current
      const row = cur ? await api(`/drafts/${cur.id}`, { method: 'PUT', body: { body: sent } }) : await api('/drafts', { method: 'POST', body: { kind: 'quy-trinh', ref: code, body: sent } })
      draftRef.current = row
      setDraft(row)
      setSaved(JSON.stringify(sent))
      setFail('')
      setConflict(false)
    } catch (e) {
      if (e.status === 409) setConflict(true)
      else setFail(readerHttpMessage(e))
      throw e
    }
  }
  const newVersion = () => run('Đang tạo bản mới…', async () => {
    const row = await api('/drafts', { method: 'POST', body: { kind: 'quy-trinh', ref: code, body: approved.body } })
    draftRef.current = row
    setDraft(row)
    setSaved(JSON.stringify(bodyOf(row.body)))
  })

  const apply = (action) => {
    if (reviews(action)) onReview?.(action.id)
    dispatch(action)
  }
  const key = (event, _id, e) => {
    if (frozen) return
    const act = luongKey({ ...event, editing }, state)
    if (!act) return
    e.preventDefault()
    if (act.t === 'edit') setEditing(true)
    else apply(act)
  }
  // The badge of a fork with no label: select the step and open its next steps, where the labels are written.
  const fork = (id) => {
    dispatch({ t: 'select', id })
    if (frozen) return
    setEdgesFirst(true)
    setEditing(true)
  }
  const download = (how) => () => how(box.current.querySelector('svg'), `quy-trinh-${code}`)
  const caption = viewing ? `${name ?? code} · Nguồn: ${(state.sources ?? []).map((s) => s.name).join(', ')} · Duyệt ngày ${fmtDate(approved.at)}` : ''
  const problems = state.errors

  if (load.status === 'loading') return <div className="skeleton" style={{ '--sk-h': '320px' }} aria-busy="true" aria-label="Đang tải quy trình" />
  if (load.status === 'error') {
    return (
      <div className="error" role="alert">
        <p>Chưa đọc được quy trình của thủ tục này. {load.message} Thông tin thủ tục vẫn còn nguyên.</p>
        <button type="button" className="btn btn-sm" onClick={() => setAgain((n) => n + 1)}><ArrowClockwise aria-hidden="true" />Thử lại</button>
      </div>
    )
  }

  const hasSteps = state.steps.length > 0
  return (
    <div className="wf-tab">
      <p className="wf-status">
        <span className="chip" data-tone={draft?.status === 'tra-ve' ? 'warn' : draft || viewing ? 'info' : undefined}>
          {viewing ? 'Đang dùng' : draft ? { nhap: 'Nháp', 'cho-duyet': 'Chờ duyệt', 'tra-ve': 'Trả về' }[draft.status] : 'Chưa có quy trình'}
        </span>
        {dirty && <span className="chip" data-tone="warn">Có thay đổi chưa lưu</span>}
      </p>
      {draft?.status === 'tra-ve' && draft.returnReason && <p className="rule-error" role="status">Lãnh đạo Sở trả về: {draft.returnReason}</p>}
      {draft?.status === 'cho-duyet' && <p className="rule-note" role="status">Quy trình đang chờ Lãnh đạo Sở duyệt, nên chưa sửa được.</p>}
      {(conflict || behind) && (
        <div className="error" role="alert">
          <p>Thủ tục đã có một bản phác đang mở. Bản đang soạn trên màn hình chưa bị thay.</p>
          <button type="button" className="btn btn-sm" onClick={() => setAgain((n) => n + 1)}>Mở bản đang mở</button>
        </div>
      )}
      {(fail || state.error || problems.length > 0) && (
        <div className="error" role="alert">
          <p>{fail || state.error?.message}</p>
          {problems.length > 0 && <ul>{problems.map((p, i) => <li key={i}>{p}</li>)}</ul>}
          {hasSteps && !locked && <p>Bản đang soạn vẫn còn trên màn hình.</p>}
        </div>
      )}
      {!locked && <p className="rule-note">Nhờ trợ lý phác hay sửa quy trình ở khung trợ lý.</p>}

      {viewing && (
        <p className="wf-status">
          Đã duyệt ngày {fmtDate(approved.at)}.
          <button type="button" className="btn btn-sm" onClick={download(downloadSvg)}><DownloadSimple aria-hidden="true" />Tải SVG</button>
          <button type="button" className="btn btn-sm" onClick={() => download(downloadPng)().catch((e) => setFail(e.message))}><DownloadSimple aria-hidden="true" />Tải PNG</button>
          {!readOnly && <button type="button" className="btn btn-sm" disabled={Boolean(busy)} onClick={newVersion}><PencilSimple aria-hidden="true" />Sửa thành bản mới</button>}
        </p>
      )}

      {hasSteps && (
        <div className="wf-layout">
          <div>
            <div ref={box} className="wf-chart" role="region" aria-label="Biểu đồ quy trình" tabIndex={0}>
              {/* A chart older than the one the assistant wrote does not show what the marks are about. */}
              <WorkflowChart luong={luong} selected={state.selected} readOnly={frozen} caption={caption} highlight={behind ? undefined : highlight}
                onSelect={(id) => { setEditing(false); setEdgesFirst(false); dispatch({ t: 'select', id }) }} onKey={key} onFork={fork} />
            </div>
            <ul className="wf-legend" aria-label="Ý nghĩa các dấu">
              <li><span className="wf-mark" data-kind="ok">✓</span> cán bộ đã giữ</li>
              <li><span className="wf-mark" data-kind="ai">AI</span> AI đề xuất, chưa xem</li>
              <li><span className="wf-mark" data-kind="warn">?</span> không có câu gốc, cần xem</li>
              <li><span className="wf-dash" aria-hidden="true" /> bước lâu nhất</li>
              <li><span className="wf-dash" data-fork aria-hidden="true" /> nhánh chưa có nhãn</li>
            </ul>
            {viewing && !readOnly && <CitizenSteps luong={luong} onUse={(list) => onUseSteps(list)} />}
          </div>
          <WorkflowPanel luong={luong} step={step} readOnly={frozen} editing={editing} edgesFirst={edgesFirst} setEditing={(on) => { setEditing(on); if (!on) setEdgesFirst(false) }} canUndo={Boolean(state.prev)} act={apply} />
        </div>
      )}
    </div>
  )
}
