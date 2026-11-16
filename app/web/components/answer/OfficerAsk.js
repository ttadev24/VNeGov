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
import { useId, useState } from 'react'
import Link from 'next/link'
import { ChatCircleDots, Check } from '@phosphor-icons/react'
import { publicApi } from '../../lib/api.js'
import { MAIL_NOTE, NO_ID_NUMBERS, officerAskProblem } from '../../lib/askParam.js'
import { rememberCode } from '../../lib/recentCodes.js'
import { useMailOn } from '../../lib/useMailOn.js'

const MAX_EMAIL = 254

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

/** The line after a question reached the Sở: its tracking code and where to follow it. children go first (a live region). */
export function OfficerSent({ code, children }) {
  return (
    <p className="officer-sent">
      {children}
      <span className="chip" data-tone="ok"><Check aria-hidden="true" weight="bold" />Đã gửi cho Sở</span>
      Mã theo dõi <code>{code}</code>
      <Link href={`/theo-doi?ma=${encodeURIComponent(code)}`}>Theo dõi câu hỏi</Link>
    </p>
  )
}

/**
 * "Hỏi cán bộ": one tap sends the question to the department (no account, no phone number) and shows the tracking code.
 * serviceCode, wardCode and facts are left out of the context when empty; the context is what /public/questions accepts.
 * reminder false leaves out the line about ID numbers, for a screen that already shows it at its input.
 * When the server sends e-mail, an optional address box comes before the button; the code sent is remembered on this device.
 */
export default function OfficerAsk({ question, serviceCode, wardCode, facts, reason, primary = false, reminder = true }) {
  const helpId = useId()
  const mailId = useId()
  const mailOn = useMailOn()
  const [email, setEmail] = useState('')
  const context = { ...(serviceCode && { serviceCode }), ...(wardCode && { wardCode }), ...(facts && { facts }), reason }
  const [state, setState] = useState({ phase: 'idle' }) // idle | sending | sent { code } | failed { message }
  async function send() {
    setState({ phase: 'sending' })
    try {
      const made = await publicApi('/questions', { method: 'POST', body: questionBody(question, context, email) })
      rememberCode(made.code, new Date().toISOString())
      setState({ phase: 'sent', code: made.code })
    } catch (e) {
      // A refusal of the question itself (400) does not pass on a retry; a busy or unreachable server may.
      setState({ phase: 'failed', message: e.message, retry: e.status !== 400 })
    }
  }
  // One polite region stays mounted through every phase, so a screen reader hears sending, sent (with the code) and the error.
  const announce = state.phase === 'sending' ? 'Đang gửi câu hỏi cho Sở'
    : state.phase === 'sent' ? `Đã gửi cho Sở. Mã theo dõi ${state.code}`
    : state.phase === 'failed' ? `Chưa gửi được: ${state.message}` : ''
  const live = <span className="visually-hidden" role="status" aria-live="polite">{announce}</span>
  // A question the server would refuse is explained here: pressing the button again could never send it.
  const problem = officerAskProblem(question)
  if (problem) return <p className="help-line">{problem}</p>
  if (state.phase === 'sent') return <OfficerSent code={state.code}>{live}</OfficerSent>
  return (
    <>
      {live}
      {mailOn && <OfficerEmail id={mailId} value={email} onChange={setEmail} disabled={state.phase === 'sending'} />}
      <button type="button" className={primary ? 'btn btn-primary' : 'btn btn-ghost'} disabled={state.phase === 'sending'} aria-busy={state.phase === 'sending'} aria-describedby={reminder ? helpId : undefined} onClick={send}>
        <ChatCircleDots aria-hidden="true" />{state.phase === 'sending' ? 'Đang gửi…' : 'Hỏi cán bộ'}
      </button>
      {reminder && <p id={helpId} className="help-line">{NO_ID_NUMBERS}</p>}
      {state.phase === 'failed' && <p className="error">{state.message}{state.retry ? ' Câu hỏi của bạn vẫn còn ở đây, bấm Hỏi cán bộ để thử lại.' : ''}</p>}
    </>
  )
}
