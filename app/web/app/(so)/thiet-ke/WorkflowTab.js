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
import { ArrowClockwise, DownloadSimple, PaperPlaneTilt, PencilSimple, Sparkle } from '@phosphor-icons/react'
import { api, apiStream, publicApi } from '../../../lib/api.js'
import { fmtDate } from '../../../lib/helpers.js'
import { LUONG_IDLE, canSubmit, citizenSteps, luongKey, luongReducer } from '../../../lib/luongView.js'
import { docType, fileLooksLike, readerHttpMessage } from '../../../lib/reader.js'
import WorkflowChart, { downloadPng, downloadSvg } from './WorkflowChart.js'
import WorkflowPanel from './WorkflowPanel.js'
import WorkflowStrip, { MAX_FILES } from './WorkflowStrip.js'

const MAX_BYTES = 10 * 1024 * 1024
const CUT = 'Kết nối bị ngắt trước khi phác xong. Hãy thử lại.'
const NOT_REAL = 'Nội dung tệp không phải PDF hoặc Word thật (có thể đã đổi đuôi). Hãy chọn đúng tệp PDF hoặc Word (.docx).'
const STEPS_MAX = 10
const enc = encodeURIComponent
const kept = (s) => s.status === 'kept' || s.status === 'edited'
// What a draft stores: no coordinates, no screen state.
const bodyOf = (s, prompt) => ({ prompt: s.prompt ?? prompt, sources: s.sources ?? [], lanes: s.lanes, steps: s.steps })

function CitizenSteps({ luong, onUse }) {
  const list = citizenSteps(luong)
  const [used, setUsed] = useState(false)
  if (!list.length) return null
  return (
    <section className="wf-citizen" aria-labelledby="wf-citizen-h">
      <h3 id="wf-citizen-h">Các bước người dân gặp</h3>
      <ol>{list.map((s, i) => <li key={i}>{s.title}{s.note ? <small> ({s.note})</small> : null}</li>)}</ol>
      <button type="button" className="btn btn-sm" disabled={used} onClick={() => { onUse(list); setUsed(true) }}>{used ? 'Đã đưa vào tab Thông tin thủ tục' : 'Đưa vào các bước của thủ tục'}</button>
    </section>
  )
}

/**
 * The tab "Quy trình": documents and one sentence in, a swimlane chart streamed out, the officer keeps, edits or drops each
 * step, saves a draft of kind quy-trinh and sends it to the Department leader. `onUseSteps` fills x:steps of the Thông tin tab.
 */
export default function WorkflowTab({ code, name, readOnly, onUseSteps }) {
  const [load, setLoad] = useState({ status: 'loading' }) // loading | ready | error { message }
  const [state, dispatch] = useReducer(luongReducer, LUONG_IDLE)
  const [draft, setDraft] = useState(null)
  const [approved, setApproved] = useState(null) // { body, at }: the workflow citizens see
  const [saved, setSaved] = useState('')
  const [prompt, setPrompt] = useState('')
  const [extra, setExtra] = useState([]) // files uploaded and not part of the workflow yet: { sha256, name }
  const [provider, setProvider] = useState(null)
  const [busy, setBusy] = useState('')
  const [problem, setProblem] = useState('')
  const [fail, setFail] = useState('')
  const [notice, setNotice] = useState('')
  const [editing, setEditing] = useState(false)
  const [again, setAgain] = useState(0)
  const [conflict, setConflict] = useState(false) // another draft of this procedure is open: the chart on screen is kept until the officer asks for it
  const box = useRef(null)
  const stop = useRef(null)

  const viewing = !draft && approved
  const locked = readOnly || draft?.status === 'cho-duyet' || Boolean(viewing)
  const body = JSON.stringify(bodyOf(state, prompt))
  const dirty = state.steps.length > 0 && !viewing && body !== saved
  const luong = useMemo(() => ({ lanes: state.lanes, steps: state.steps, sources: state.sources }), [state.lanes, state.steps, state.sources])
  const step = state.steps.find((s) => s.id === state.selected) ?? null
  const open = state.steps.filter((s) => !kept(s)).length
  const files = [...(state.sources ?? []).map((s) => ({ sha256: s.sha256, name: s.name, locked: true })), ...extra.filter((f) => !state.sources?.some((s) => s.sha256 === f.sha256))]
  const streaming = state.status === 'streaming'
  // Not while a stream or a save is about to replace the steps: an action then would be overwritten without a word.
  const frozen = locked || streaming || Boolean(busy)

  useEffect(() => {
    let live = true
    setLoad({ status: 'loading' })
    setConflict(false)
    api(`/designer/services/${enc(code)}/workflow`).then((answer) => {
      if (!live) return
      const from = answer.draft?.body ?? answer.approved
      setDraft(answer.draft)
      setApproved(answer.approved ? { body: answer.approved, at: answer.approvedAt } : null)
      if (from) {
        dispatch({ t: 'done', luong: from, errors: [], provider: null })
        setSaved(JSON.stringify(bodyOf(from, from.prompt ?? '')))
        setPrompt('')
      }
      setLoad({ status: 'ready' })
    }, (e) => { if (live) setLoad({ status: 'error', message: readerHttpMessage(e) }) })
    publicApi('/assistant').then((a) => { if (live) setProvider(a.provider) }, () => {})
    return () => { live = false; stop.current?.abort() }
  }, [code, again])

  async function run(label, job) {
    setBusy(label)
    setFail('')
    setNotice('')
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

  async function upload(list) {
    setProblem('')
    const take = list.slice(0, MAX_FILES - files.length)
    if (take.length < list.length) setProblem(`Mỗi quy trình dùng tối đa ${MAX_FILES} tệp.`)
    for (const file of take) {
      const type = docType(file)
      if (!type) { setProblem('Chỉ nhận tệp PDF hoặc Word (.docx).'); continue }
      if (file.size > MAX_BYTES) { setProblem(readerHttpMessage({ status: 413 })); continue }
      if (!fileLooksLike(new Uint8Array(await file.slice(0, 5).arrayBuffer()), type)) { setProblem(NOT_REAL); continue }
      setBusy(`Đang đọc chữ trong ${file.name}…`)
      try {
        const got = await api(`/designer/services/${enc(code)}/workflow/sources`, { method: 'POST', body: file, headers: { 'Content-Type': type, 'X-File-Name': encodeURI(file.name) } })
        setExtra((cur) => (cur.some((f) => f.sha256 === got.sha256) ? cur : [...cur, { sha256: got.sha256, name: got.name }]))
      } catch (e) {
        setProblem(`${file.name}: ${readerHttpMessage(e)}`)
      }
    }
    setBusy('')
  }

  // One NDJSON stream for a sketch (a fresh chart) or a revise (the chart as it is, plus the new prompt).
  async function stream(path, payload, fresh) {
    const ctl = new AbortController()
    stop.current = ctl
    setBusy('Đang gửi tài liệu cho mô hình…')
    setFail('')
    setNotice('')
    let ended = false
    try {
      await apiStream(path, { body: payload, signal: ctl.signal }, (line) => {
        ended ||= line.t === 'done' || line.t === 'error'
        dispatch(line.t === 'start' ? { ...line, fresh } : line)
        if (line.t === 'step') setBusy(`Đang phác… ${line.step.title}`)
      })
      if (!ended) dispatch({ t: 'error', code: 'cut', message: CUT })
    } catch (e) {
      if (e.name !== 'AbortError') dispatch({ t: 'error', code: 'http', message: readerHttpMessage(e) })
    } finally {
      setBusy('')
    }
  }
  const sketch = () => stream(`/designer/services/${enc(code)}/workflow/sketch`, { prompt: prompt.trim(), sources: files.map((f) => f.sha256) }, true)
  const revise = () => stream(`/designer/services/${enc(code)}/workflow/revise`, { luong: bodyOf(state, prompt), prompt: prompt.trim(), sources: files.filter((f) => !f.locked).map((f) => f.sha256) }, false)
    .then(() => setPrompt(''))

  // Creates the draft or updates it; the server reads the numbers of an edited time again, so its copy replaces ours.
  async function persist() {
    const sent = bodyOf(state, prompt)
    const row = draft ? await api(`/drafts/${draft.id}`, { method: 'PUT', body: { body: sent } }) : await api('/drafts', { method: 'POST', body: { kind: 'quy-trinh', ref: code, body: sent } })
    setDraft(row)
    dispatch({ t: 'done', luong: row.body, errors: state.errors, provider: state.provider })
    setSaved(JSON.stringify(bodyOf(row.body, prompt)))
    return row
  }
  const save = () => run('Đang lưu…', async () => { await persist(); setNotice('Đã lưu bản nháp quy trình. Người dân vẫn thấy quy trình đã duyệt.') })
  const submit = () => run('Đang gửi duyệt…', async () => {
    const row = dirty || !draft ? await persist() : draft
    try {
      await api(`/drafts/${row.id}/submit`, { method: 'POST' })
    } catch (e) {
      if (e.status !== 422) throw e
      dispatch({ t: 'saved', errors: e.errors ?? [] })
      setFail('Chưa gửi duyệt được. Hãy xử lý các điểm dưới đây rồi gửi lại.')
      return
    }
    dispatch({ t: 'saved', errors: [] })
    setDraft({ ...row, status: 'cho-duyet' })
    setNotice('Đã gửi Lãnh đạo Sở duyệt.')
  })
  const newVersion = () => run('Đang tạo bản mới…', async () => {
    const row = await api('/drafts', { method: 'POST', body: { kind: 'quy-trinh', ref: code, body: approved.body } })
    setDraft(row)
    setSaved(JSON.stringify(bodyOf(row.body, '')))
  })

  const key = (event, _id, e) => {
    if (frozen) return
    const act = luongKey({ ...event, editing }, state)
    if (!act) return
    e.preventDefault()
    if (act.t === 'edit') setEditing(true)
    else dispatch(act)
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
  const nothingKept = !state.steps.some(kept)
  const ready = prompt.trim() !== '' && !busy && !streaming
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
      {conflict && (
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
      {state.refused.length > 0 && <div className="rule-note" role="status"><p>Mô hình đề xuất vài thay đổi bị bỏ vì chạm bước đã giữ hoặc sai cấu trúc:</p><ul>{state.refused.map((r, i) => <li key={i}>{r}</li>)}</ul></div>}

      <WorkflowStrip files={files} locked={locked} prompt={prompt} setPrompt={setPrompt} onFiles={upload} busy={busy}
        onRemove={(sha) => setExtra((cur) => cur.filter((f) => f.sha256 !== sha))} problem={problem} provider={state.provider ?? provider} empty={!hasSteps && !files.length}>
        {hasSteps ? (
          <>
            <button type="button" className="btn" disabled={!ready} onClick={revise}><Sparkle aria-hidden="true" />Gửi yêu cầu thêm</button>
            {nothingKept && <button type="button" className="btn btn-ghost" disabled={!ready || !files.length} onClick={sketch}>Phác lại từ đầu</button>}
          </>
        ) : (
          <button type="button" className="btn" disabled={!ready || !files.length} onClick={sketch}><Sparkle aria-hidden="true" />Phác quy trình</button>
        )}
      </WorkflowStrip>

      {viewing && (
        <p className="wf-status">
          Đã duyệt ngày {fmtDate(approved.at)}.
          <button type="button" className="btn btn-sm" onClick={download(downloadSvg)}><DownloadSimple aria-hidden="true" />Tải SVG</button>
          <button type="button" className="btn btn-sm" onClick={() => download(downloadPng)().catch((e) => setFail(e.message))}><DownloadSimple aria-hidden="true" />Tải PNG</button>
          {!readOnly && <button type="button" className="btn btn-sm" disabled={Boolean(busy)} onClick={newVersion}><PencilSimple aria-hidden="true" />Sửa thành bản mới</button>}
        </p>
      )}

      {hasSteps ? (
        <div className="wf-layout">
          <div>
            <div ref={box} className="wf-chart" role="region" aria-label="Biểu đồ quy trình" tabIndex={0}>
              <WorkflowChart luong={luong} selected={state.selected} readOnly={frozen} caption={caption}
                onSelect={(id) => { setEditing(false); dispatch({ t: 'select', id }) }} onKey={key} />
            </div>
            <ul className="wf-legend" aria-label="Ý nghĩa các dấu">
              <li><span className="wf-mark" data-kind="ok">✓</span> cán bộ đã giữ</li>
              <li><span className="wf-mark" data-kind="ai">AI</span> AI đề xuất, chưa xem</li>
              <li><span className="wf-mark" data-kind="warn">?</span> không có câu gốc, cần xem</li>
              <li><span className="wf-dash" aria-hidden="true" /> bước lâu nhất</li>
            </ul>
            {viewing && !readOnly && <CitizenSteps luong={luong} onUse={(list) => onUseSteps(list)} />}
          </div>
          <WorkflowPanel luong={luong} step={step} readOnly={frozen} editing={editing} setEditing={setEditing} canUndo={Boolean(state.prev)} act={dispatch}>
            {!locked && (
              <div className="wf-submit">
                <div className="wf-actions">
                  <button type="button" className="btn" disabled={!dirty || Boolean(busy)} onClick={save}>Lưu nháp</button>
                  <button type="button" className="btn btn-primary" disabled={!canSubmit(state) || Boolean(busy)} onClick={submit}><PaperPlaneTilt aria-hidden="true" />Gửi Lãnh đạo duyệt</button>
                </div>
                <p className="help-line" role="status">
                  {canSubmit(state) ? 'Mọi bước đã được giữ. Có thể gửi duyệt.' : open ? `Mở khi mọi bước đã được giữ (còn ${open}).` : 'Mở khi hết lỗi ở trên.'}
                </p>
                {notice && <p className="help-line" role="status">{notice}</p>}
              </div>
            )}
          </WorkflowPanel>
        </div>
      ) : (
        <p className="rule-note">{streaming ? 'Đang phác quy trình…' : 'Tải tài liệu quy trình lên, viết một câu mô tả, rồi bấm «Phác quy trình». Mô hình chỉ dùng điều có trong tài liệu.'}</p>
      )}
    </div>
  )
}
