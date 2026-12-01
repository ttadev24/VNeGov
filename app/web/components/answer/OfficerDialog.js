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
import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from '@phosphor-icons/react'
import Disclosure from './Disclosure.js'
import { useOfficerScope } from './officerScope.js'
import { publicApi } from '../../lib/api.js'
import { MAIL_NOTE, MIN_OFFICER_QUESTION, NO_ID_NUMBERS, OFFICER_DIALOG_TITLE, OFFICER_SUMMARY_BUSY, officerAskProblem } from '../../lib/askParam.js'
import { DRAFT_WAIT_MS, draftNote, historyOf, officerWindow, papersLine } from '../../lib/officerDraft.js'
import { rememberCode } from '../../lib/recentCodes.js'
import { useMailOn } from '../../lib/useMailOn.js'
import { useLargeText } from '../LargeTextContext.js'

const MAX_EMAIL = 254
const MAX_SENT = 1000 // the CHECK on api.questions.question (018)
const COUNT_FROM = 900

/**
 * "Email (không bắt buộc)" under a question about to go to the Sở. The caller draws it only when the server sends e-mail, and
 * sends the address only when the box is not blank.
 */
export function OfficerEmail({ id, value, onChange, disabled }) {
  return (
    <div className="officer-mail">
      <label htmlFor={id}>Email (không bắt buộc)</label>
      <input id={id} type="text" inputMode="email" autoComplete="email" spellCheck={false} maxLength={MAX_EMAIL} value={value} disabled={disabled} aria-describedby={`${id}-note`}
        onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault() }} />
      <p id={`${id}-note`} className="help-line">{MAIL_NOTE}</p>
    </div>
  )
}

/** The body of POST /public/questions: the e-mail goes along only when one was typed. */
export const questionBody = (question, context, email) => ({ question, context, ...(email.trim() && { email: email.trim() }) })

function DialogBox({ lastQuestion, context, at, onClose, onSent }) {
  const ids = useId()
  const box = useRef(null)
  const field = useRef(null)
  const cancel = useRef(null)
  const turnsBox = useRef(null)
  const opener = useRef(null)
  const sent = useRef(false)
  const scope = useOfficerScope()
  const mailOn = useMailOn()
  // The dialog is drawn in the page body, outside the `.large-text` wrapper, so its CSS cannot follow that class; the context can.
  const large = useLargeText()
  // The words on the page when the dialog opened: an answer or a paper arriving meanwhile must not redraft over the citizen's edits.
  const [picked] = useState(() => officerWindow(scope.messages, { at, question: lastQuestion, marks: scope.marks }))
  // One question and no paper has nothing to summarise: the box holds it at once, with no request.
  const drafting = picked.turns.length > 0 || picked.papers.length > 0
  const [draft, setDraft] = useState(() => (drafting ? { phase: 'loading', summarized: false, names: null } : { phase: 'ready', summarized: false, names: [] }))
  const [text, setText] = useState(drafting ? '' : lastQuestion)
  const [removed, setRemoved] = useState([]) // indexes of picked.turns the citizen dropped from what is sent
  const [email, setEmail] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState(null)
  const loading = draft.phase === 'loading'
  const sendingNow = useRef(false)
  sendingNow.current = sending

  // The page's Back button (Chữ lớn) closes this dialog through the page: it learns how for as long as the dialog is open.
  const setCloseFn = scope.dialog?.setCloseFn
  useEffect(() => {
    if (!setCloseFn) return undefined
    // Returns whether the dialog closed: while a send is under way it stays, so its result is still shown.
    setCloseFn(() => {
      if (sendingNow.current || !box.current?.open) return false
      box.current.close()
      return true
    })
    return () => setCloseFn(null)
  }, [setCloseFn])

  useEffect(() => {
    opener.current ??= document.activeElement
    if (!box.current.open) box.current.showModal()
    // showModal() focuses the first control (✕); the locked box cannot take it, so "Huỷ" holds it until the box opens.
    ;(drafting ? cancel : field).current?.focus()
    if (!drafting) return undefined
    let live = true
    const stop = new AbortController()
    const timer = setTimeout(() => stop.abort(), DRAFT_WAIT_MS)
    publicApi('/questions/draft', { method: 'POST', body: { question: lastQuestion, turns: picked.turns, papers: picked.papers }, signal: stop.signal })
      .then((made) => {
        if (!live) return
        const names = Array.isArray(made?.paperNames) ? made.paperNames : null
        if (made?.summarized === true && typeof made.question === 'string') {
          setText(made.question.slice(0, MAX_SENT))
          setDraft({ phase: 'ready', summarized: true, names })
        } else {
          // The server could not summarise (the model is off, busy or too slow): the last question, and the names it still knows.
          setText(lastQuestion)
          setDraft({ phase: 'fallback', summarized: false, names })
        }
      }, (err) => {
        if (!live) return // closed: nobody waits for this answer
        console.warn('The question for the Sở could not be summarised; the dialog keeps the last question', err)
        setText(lastQuestion)
        setDraft({ phase: 'fallback', summarized: false, names: null })
      })
      .finally(() => clearTimeout(timer))
    return () => {
      live = false
      clearTimeout(timer)
      stop.abort()
    }
    // Runs once per opening: the dialog is mounted only while open, so opening again summarises again from the start.
  }, [])

  // The box unlocks with the summary: the focus moves there, unless the citizen already moved it elsewhere.
  useEffect(() => {
    if (!loading && document.activeElement === cancel.current) field.current?.focus()
  }, [loading])

  const kept = picked.turns.filter((_, i) => !removed.includes(i))
  const note = draftNote({ summarized: draft.summarized, failed: draft.phase === 'fallback', count: picked.turns.length + 1 })
  const problem = officerAskProblem(text)
  const tooShort = Boolean(problem) && text.trim() !== ''
  const shut = () => { if (!sending) box.current.close() }
  function drop(index) {
    setRemoved((list) => [...list, index])
    // The pressed "Bỏ" goes away with its line: the focus stays in the group, or goes to the box once the group is gone.
    if (kept.length > 1) turnsBox.current?.querySelector('summary')?.focus()
    else field.current?.focus()
  }
  async function send() {
    if (sending) return
    setSending(true)
    setError(null)
    const history = historyOf({ turns: kept, papers: picked.papers, summarized: draft.summarized })
    try {
      const made = await publicApi('/questions', { method: 'POST', body: questionBody(text.trim(), { ...context, ...(history && { history }) }, email) })
      rememberCode(made.code, new Date().toISOString())
      scope.markSent(at ?? scope.messages.at(-1)?.id)
      sent.current = true
      if (box.current?.open) box.current.close()
      onSent(made.code)
    } catch (e) {
      setSending(false)
      // A refusal (400) is not offered again until the text or the address changes (any edit clears the error); a busy or
      // unreachable server may pass on a retry.
      setError({ message: e.message, retry: e.status !== 400 })
    }
  }

  return (
    <dialog ref={box} className="officer-dialog" data-size={large ? 'lg' : undefined} aria-labelledby={`${ids}-h`}
      onCancel={(e) => { if (sending) e.preventDefault() }}
      onClose={() => {
        // Some closes cannot be refused (a phone's back gesture fires no cancelable cancel): while a send is under way the dialog
        // opens again, so its result, and a failure above all, is still shown.
        if (sending && !sent.current && box.current?.isConnected) {
          box.current.showModal()
          return
        }
        // After a send the opener is gone and the sent line takes the focus (OfficerSent).
        if (!sent.current && opener.current?.isConnected) opener.current.focus()
        onClose()
      }}>
      <div className="officer-dialog-head">
        <h2 id={`${ids}-h`}>{OFFICER_DIALOG_TITLE}</h2>
        <button type="button" className="icon-btn" aria-label="Đóng" disabled={sending} onClick={shut}><X aria-hidden="true" weight="bold" /></button>
      </div>
      <div className="officer-dialog-field">
        <label htmlFor={`${ids}-q`}>Câu hỏi gửi Sở</label>
        <textarea id={`${ids}-q`} ref={field} rows={5} value={text} maxLength={MAX_SENT} disabled={loading} readOnly={sending} aria-busy={loading}
          aria-describedby={`${ids}-note${tooShort ? ` ${ids}-short` : ''}${text.length >= COUNT_FROM ? ` ${ids}-count` : ''} ${ids}-help`} onChange={(e) => { setText(e.target.value); setError(null) }} />
        {/* One polite region: it says the summary is on its way, then what came of it. */}
        <p id={`${ids}-note`} className="help-line" role="status">{loading ? OFFICER_SUMMARY_BUSY : note}</p>
        {tooShort && <p id={`${ids}-short`} className="help-line">Câu hỏi gửi cán bộ cần ít nhất {MIN_OFFICER_QUESTION} ký tự.</p>}
        {text.length >= COUNT_FROM && <p id={`${ids}-count`} className="help-line">{text.length}/{MAX_SENT} ký tự</p>}
        <p id={`${ids}-help`} className="help-line">{NO_ID_NUMBERS}</p>
      </div>
      {kept.length > 0 && (
        <div ref={turnsBox} className="officer-turns">
          <Disclosure title={`Gửi kèm nguyên văn ${kept.length} câu bạn đã hỏi`}>
            <ul>
              {picked.turns.map((turn, i) => (removed.includes(i) ? null : (
                <li key={i}>
                  <span id={`${ids}-t${i}`}>{turn}</span>
                  <button type="button" className="btn btn-ghost btn-sm" aria-describedby={`${ids}-t${i}`} disabled={sending} onClick={() => drop(i)}>Bỏ</button>
                </li>
              )))}
            </ul>
          </Disclosure>
        </div>
      )}
      {picked.papers.length > 0 && <p className="help-line">{papersLine(draft.names)}</p>}
      {mailOn && <OfficerEmail id={`${ids}-mail`} value={email} onChange={(value) => { setEmail(value); setError(null) }} disabled={sending} />}
      {error && <p className="error" role="alert">{error.message}{error.retry ? ' Câu hỏi của bạn vẫn còn ở đây, bấm Gửi cho Sở để thử lại.' : ''}</p>}
      <div className="officer-dialog-actions">
        <button ref={cancel} type="button" className="btn" disabled={sending} onClick={shut}>Huỷ</button>
        {/* Not disabled while sending: the focus stays on it, and a failure is read out where the citizen is. */}
        <button type="button" className="btn btn-primary" disabled={loading || Boolean(problem) || (error && !error.retry)} aria-disabled={sending || undefined} aria-busy={sending}
          aria-describedby={tooShort ? `${ids}-short` : undefined}
          onClick={send}>{sending ? 'Đang gửi…' : 'Gửi cho Sở'}</button>
      </div>
    </dialog>
  )
}

/**
 * "Gửi câu hỏi cho cán bộ Sở" (DESIGN.md section 5, Ask-officer dialog): one modal dialog behind every "Hỏi cán bộ". It drafts one
 * question from the citizen's recent words (POST /public/questions/draft, given up after DRAFT_WAIT_MS), lets them edit it, drop
 * earlier words and add an e-mail, then sends it with those words in context.history. onSent(code) runs after a send, onClose
 * after every close. It is drawn in the page body, so no form or text style of the place that opened it reaches it.
 */
export default function OfficerDialog({ open, lastQuestion, context, at, onClose, onSent }) {
  return open ? createPortal(<DialogBox lastQuestion={lastQuestion} context={context} at={at} onClose={onClose} onSent={onSent} />, document.body) : null
}
