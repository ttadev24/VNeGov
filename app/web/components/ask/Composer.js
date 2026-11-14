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
import { useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowUp, Camera, ChatCircleDots, Paperclip } from '@phosphor-icons/react'
import MicButton from '../MicButton.js'
import { OfficerSent } from '../answer/OfficerAsk.js'
import { publicApi } from '../../lib/api.js'
import { MAX_QUESTION } from '../../lib/askParam.js'
import { OFFICER_IDLE, officerRow, officerStep } from '../../lib/officerBox.js'

/**
 * The question box: text, the microphone, and the two doors to a paper (upload and camera both open /doc-giay; nothing is read here).
 * onChange gets the text; onHeard tells the page the text came from the microphone; onMicTap runs on a tap of the microphone
 * (the page stops any reading and unlocks sound inside the tap). inputRef lets the page focus the box. help is a line of guidance
 * under the box, read with it by a screen reader; notice is one more line under it (which model answers).
 * officer adds "Hỏi cán bộ", which sends the text in the box to the Sở as the person typed it; a text too short for an officer,
 * a greeting or a question already sent shows no button. The tracking code stays until the next question is sent, whatever
 * happens to the box (lib/officerBox.js). The ID-number reminder is the help line, so the button does not repeat it.
 */
export default function Composer({ id, label, value, onChange, onSubmit, onHeard, onMicTap, inputRef, busy = false, large = false, placeholder = '', help = '', notice = '', officer = false }) {
  const own = useRef(null)
  const ref = inputRef ?? own
  const [micNote, setMicNote] = useState('')
  const typed = value.trim()
  const ready = typed !== '' && !busy
  const [toOfficer, setToOfficer] = useState(OFFICER_IDLE)
  const row = officerRow(typed, toOfficer)
  async function askOfficer(question) {
    setToOfficer((s) => officerStep(s, { type: 'send', question }))
    try {
      const made = await publicApi('/questions', { method: 'POST', body: { question, context: {} } })
      setToOfficer((s) => officerStep(s, { type: 'sent', question, code: made.code }))
    } catch (e) {
      setToOfficer((s) => officerStep(s, { type: 'failed', message: e.message, status: e.status }))
    }
  }
  // One polite region stays mounted, so a screen reader hears sending, sent (with the code) and the error.
  const announce = row.sending ? 'Đang gửi câu hỏi cho Sở' : row.error ? `Chưa gửi được: ${row.error.message}` : row.sent ? `Đã gửi cho Sở. Mã theo dõi ${row.sent.code}` : ''
  return (
    <form className="composer" data-size={large ? 'lg' : 'md'} onSubmit={(e) => { e.preventDefault(); if (ready) onSubmit(value) }}>
      <label htmlFor={id} className="visually-hidden">{label}</label>
      <textarea
        id={id}
        ref={ref}
        rows={large ? 3 : 2}
        value={value}
        maxLength={MAX_QUESTION}
        placeholder={placeholder}
        aria-describedby={[help && `${id}-help`, notice && `${id}-notice`].filter(Boolean).join(' ') || undefined}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (ready) onSubmit(value) } }}
      />
      <div className="composer-bar">
        <Link className="btn btn-sm" href="/doc-giay"><Paperclip aria-hidden="true" />Tải giấy tờ</Link>
        <Link className="btn btn-sm" href="/doc-giay?chup=1"><Camera aria-hidden="true" />Chụp</Link>
        <span className="composer-end">
          <span className="contents" onClickCapture={onMicTap}>
            <MicButton disabled={busy} onStatus={setMicNote} onText={(text, final) => { onChange(text); if (final) { onHeard?.(); ref.current?.focus() } }} />
          </span>
          <button type="submit" className="btn btn-primary composer-send" disabled={!ready} aria-label="Gửi câu hỏi"><ArrowUp aria-hidden="true" weight="bold" /></button>
        </span>
      </div>
      {officer && <span className="visually-hidden" role="status" aria-live="polite">{announce}</span>}
      {officer && (row.button || row.sending || row.sent || row.error) && (
        <div className="composer-officer">
          {row.sent && <OfficerSent code={row.sent.code} />}
          {(row.button || row.sending) && (
            <button type="button" className="btn btn-ghost" disabled={row.sending} aria-busy={row.sending} onClick={() => askOfficer(typed)}>
              <ChatCircleDots aria-hidden="true" />{row.sending ? 'Đang gửi…' : 'Hỏi cán bộ'}
            </button>
          )}
          {row.error && <p className="error">{row.error.message}{row.error.retry ? ' Câu hỏi của bạn vẫn còn ở đây, bấm Hỏi cán bộ để thử lại.' : ''}</p>}
        </div>
      )}
      {help && <p id={`${id}-help`} className="help-line">{help}</p>}
      {notice && <p id={`${id}-notice`} className="help-line">{notice}</p>}
      {micNote && <p className="mic-note" role="status">{micNote}</p>}
    </form>
  )
}
