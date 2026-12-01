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
import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { PaperPlaneTilt, Warning, X } from '@phosphor-icons/react'
import { publicApi } from '../../lib/api.js'
import { maskedParts, officeLines, officeProblem } from '../../lib/precheck.js'
import { useLargeText } from '../LargeTextContext.js'
import Skeleton from '../ui/Skeleton.js'

/** The line of the result that takes the focus once the dialog closed after a send. */
export const ASKED_ID = 'precheck-asked'

/**
 * A text box that marks every hidden segment of its line: the same words lie under it, with the segments on a mark. The words of
 * that layer are drawn from an attribute, so the page holds them once, and the layer also gives the box its height.
 */
function MaskedBox({ value, onChange, ...rest }) {
  return (
    <div className="mask-field">
      <div className="mask-back" aria-hidden="true">
        {maskedParts(value).map((part, i) => (part.hidden ? <mark key={i} data-t={part.text} /> : <span key={i} data-t={part.text} />))}
      </div>
      <textarea rows={1} value={value} onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault() }} onChange={(e) => onChange(e.target.value.replace(/[\r\n]+/g, ' '))} {...rest} />
    </div>
  )
}

function DialogBox({ serviceCode, name, situation, onSend, onClose, fallback }) {
  const ids = useId()
  const box = useRef(null)
  const cancel = useRef(null)
  const first = useRef(null)
  const done = useRef(null)
  const opener = useRef(null)
  // Set before the first await, so the second click of a double click sends nothing.
  const sendingNow = useRef(false)
  const large = useLargeText()
  // The situation as it was when the dialog opened: the page behind it cannot change while it is open.
  const [asked] = useState(situation)
  const [preview, setPreview] = useState({ phase: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [lines, setLines] = useState([])
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  // The server refused for what the file holds, which no second send changes.
  const [refused, setRefused] = useState('')
  const [edited, setEdited] = useState(false)
  const [sent, setSent] = useState(null) // { file, question, before }
  const loading = preview.phase === 'loading'
  const ready = preview.phase === 'ready'

  useEffect(() => {
    opener.current ??= document.activeElement
    if (!box.current.open) box.current.showModal()
    // showModal() focuses the first control (✕); "Huỷ" holds the focus until there is a box to read.
    cancel.current?.focus()
  }, [])

  useEffect(() => {
    const stop = new AbortController()
    setPreview({ phase: 'loading' })
    publicApi(`/precheck/${encodeURIComponent(serviceCode)}/preview`, { method: 'POST', body: asked, signal: stop.signal }).then(
      (res) => {
        if (stop.signal.aborted) return
        setLines(res.lines)
        setPreview({ phase: 'ready', named: res.named })
      },
      (e) => { if (!stop.signal.aborted) setPreview({ phase: 'error', message: e.message }) },
    )
    return () => stop.abort()
  }, [attempt])

  useEffect(() => {
    if (ready && document.activeElement === cancel.current) first.current?.focus()
  }, [ready])
  useEffect(() => { if (sent) done.current?.focus() }, [sent])
  // "Gửi Sở" is disabled after a refusal, so the focus it held moves to "Huỷ".
  useEffect(() => { if (refused) cancel.current?.focus() }, [refused])

  const answers = lines.filter((l) => l.kind === 'fact')
  const typed = lines.filter((l) => l.kind !== 'fact')
  const problem = ready ? officeProblem(lines) : ''
  const shut = () => { if (!sendingNow.current) box.current.close() }
  const edit = (line, text) => {
    setError('')
    setEdited(true)
    setLines((all) => all.map((l) => (l === line ? { ...l, text } : l)))
  }
  async function send() {
    if (sendingNow.current || !ready || problem || refused) return
    sendingNow.current = true
    setSending(true)
    setError('')
    try {
      setSent(await onSend(officeLines(lines)))
    } catch (e) {
      if (e.status === 409) setRefused(e.message)
      else setError(e.message)
    } finally {
      sendingNow.current = false
      setSending(false)
    }
  }

  return (
    <dialog ref={box} className="officer-dialog ask-office" data-size={large ? 'lg' : undefined} aria-labelledby={`${ids}-h`}
      onCancel={(e) => { if (sendingNow.current) e.preventDefault() }}
      onClose={() => {
        // Some closes cannot be refused (a phone's back gesture): while a send is under way the dialog opens again.
        if (sendingNow.current && box.current?.isConnected) {
          box.current.showModal()
          return
        }
        // After a send the button that opened the dialog is gone: the sent line of the result takes the focus. After a refusal
        // it may be gone too, and the heading of the step does.
        const back = sent ? document.getElementById(ASKED_ID) : opener.current
        const to = back?.isConnected ? back : fallback.current
        to?.focus()
        onClose()
      }}>
      <div className="officer-dialog-head">
        <h2 id={`${ids}-h`}>Cán bộ Sở sẽ thấy</h2>
        <button type="button" className="icon-btn" aria-label="Đóng" disabled={sending} onClick={shut}><X aria-hidden="true" weight="bold" /></button>
      </div>
      {sent ? (
        <>
          <div className="ask-office-done" ref={done} tabIndex={-1}>
            <p><b>Đã gửi Sở</b></p>
            <p>Mã câu hỏi: <code>{sent.question}</code></p>
            {sent.before && <p>Hồ sơ này đã gửi Sở từ trước nên lần này không gửi thêm.</p>}
          </div>
          <p><Link href={`/theo-doi?ma=${encodeURIComponent(sent.file)}`} prefetch={false}>Theo dõi hồ sơ</Link></p>
          <div className="officer-dialog-actions">
            <button type="button" className="btn" onClick={shut}>Đóng</button>
          </div>
        </>
      ) : (
        <>
          <p className="ask-office-service">Thủ tục: <b>{name}</b></p>
          {loading && <div aria-busy="true"><p role="status">Đang chuẩn bị bản gửi Sở…</p><Skeleton lines={2} height={64} /></div>}
          {preview.phase === 'error' && (
            <div className="ask-office-failed">
              <p className="error" role="alert">Chưa xem trước được: {preview.message}</p>
              <button type="button" className="btn" onClick={() => { cancel.current?.focus(); setAttempt((n) => n + 1) }}>Thử lại</button>
            </div>
          )}
          {ready && answers.length > 0 && (
            <dl className="ask-office-answers">
              {answers.map((l) => <div key={l.id}><dt>{l.label}</dt><dd>{l.text}</dd></div>)}
            </dl>
          )}
          {ready && typed.map((line, i) => (
            <div key={`${line.kind}:${line.id}`} className="officer-dialog-field">
              <label htmlFor={`${ids}-${i}`}>{line.label}{line.kind === 'other' && <span className="ask-office-kind"> Trường hợp khác</span>}</label>
              <MaskedBox id={`${ids}-${i}`} ref={i === 0 ? first : undefined} value={line.text} maxLength={200} readOnly={sending} onChange={(text) => edit(line, text)} />
            </div>
          ))}
          {ready && (!preview.named || edited) && <p className="precheck-issue" role="status"><Warning aria-hidden="true" />Hãy tự xoá tên người trong câu trước khi gửi</p>}
          <p className="help-line">Họ tên, số giấy tờ và tờ khai của bạn không được gửi.</p>
          <p className="help-line">Hồ sơ sẽ được lưu để máy kiểm lại khi Sở trả lời.</p>
          {problem && <p id={`${ids}-problem`} className="help-line" role="status">{problem}</p>}
          {error && <p className="error" role="alert">Chưa gửi được: {error}<br />Chữ của bạn vẫn còn ở đây, bấm Gửi Sở để thử lại.</p>}
          {refused && <p className="error" role="alert">Chưa gửi được: {refused}</p>}
          <div className="officer-dialog-actions">
            <button ref={cancel} type="button" className="btn" disabled={sending} onClick={shut}>Huỷ</button>
            {/* Not disabled while sending: the focus stays on it, and a failure is read out where the citizen is. */}
            <button type="button" className="btn btn-primary" disabled={!ready || Boolean(problem) || Boolean(refused)} aria-disabled={sending || undefined} aria-busy={sending}
              aria-describedby={problem ? `${ids}-problem` : undefined} onClick={send}>
              <PaperPlaneTilt aria-hidden="true" />{sending ? 'Đang gửi…' : 'Gửi Sở'}
            </button>
          </div>
        </>
      )}
    </dialog>
  )
}

/**
 * "Cán bộ Sở sẽ thấy" (DESIGN.md section 5, Pre-check): what the department would see of a file without grounds, as the server
 * hides names and numbers in it, with the citizen's own lines editable. onSend(lines) saves the file and sends the question and
 * resolves to { file, question, before }; onClose runs after every close, and `fallback` is the ref that takes the focus when
 * the button that opened it is gone. It is drawn in the page body, as the ask-officer dialog is.
 */
export default function AskOffice({ open, ...props }) {
  return open ? createPortal(<DialogBox {...props} />, document.body) : null
}
