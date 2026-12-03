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
import { useRef, useState } from 'react'
import Link from 'next/link'
import { Camera, ChatCircleDots, FilePdf, Lock, PaperPlaneRight, Paperclip, Stop, X } from '@phosphor-icons/react'
import MicButton from '../MicButton.js'
import { OfficerSent } from '../answer/OfficerAsk.js'
import OfficerDialog from '../answer/OfficerDialog.js'
import { useOfficerScope } from '../answer/officerScope.js'
import { MAX_QUESTION } from '../../lib/askParam.js'
import { OFFICER_IDLE, officerRow, officerStep } from '../../lib/officerBox.js'
import { useMailOn } from '../../lib/useMailOn.js'

/**
 * The question box: text, the microphone, and the two doors to a paper (DESIGN.md section 5, Papers in the chat).
 * attach is { files: [{ key, name, url }], refused: [{ name, reason }], onOpen('files' | 'camera'), onRemove(key), note }: the page
 * owns the file inputs and what is attached; here the buttons open them, the thumbnails show what goes with the next question,
 * and "Gửi câu hỏi" can send files with no text. note is the privacy line, shown while a file is attached. Without attach (the home page)
 * "Tải giấy tờ" and "Chụp ảnh" are links that open the chat with attaching on.
 * onChange gets the text; onHeard tells the page the text came from the microphone; onMicTap runs on a tap of the microphone
 * (the page stops any reading and unlocks sound inside the tap). inputRef lets the page focus the box. help is a line of guidance
 * under the box, read with it by a screen reader.
 * officer adds "Hỏi cán bộ", which opens the ask-officer dialog with the text in the box as the last question; a text too short
 * for an officer, a greeting or a question already sent shows no button. The tracking code stays until the next question is sent,
 * whatever happens to the box (lib/officerBox.js). The ID-number reminder is the help line, so the button does not repeat it.
 * onStop, while busy, turns "Gửi câu hỏi" into "Dừng", which calls it: the page gives it only while a question is being answered.
 * primary makes "Gửi câu hỏi" the screen's primary button, where no answer can hold one (the home page).
 */
export default function Composer({ id, label, value, onChange, onSubmit, onHeard, onMicTap, inputRef, busy = false, onStop, large = false, placeholder = '', help = '', officer = false, primary = false, attach }) {
  const own = useRef(null)
  const ref = inputRef ?? own
  const [micNote, setMicNote] = useState('')
  const typed = value.trim()
  const files = attach?.files ?? []
  const ready = (typed !== '' || files.length > 0) && !busy
  const [toOfficer, setToOfficer] = useState(OFFICER_IDLE)
  const row = officerRow(typed, toOfficer)
  const [asking, setAsking] = useState(null) // the text the dialog was opened with, while it is open
  const { messages } = useOfficerScope()
  useMailOn(officer) // asked now, so the dialog's e-mail block is known before it opens (one shared request)
  return (
    <form className="composer" data-size={large ? 'lg' : 'md'} onSubmit={(e) => { e.preventDefault(); if (ready) onSubmit(value); else if (!busy) ref.current?.focus() }}>
      {files.length > 0 && (
        <ul className="composer-files" aria-label="Tệp gửi kèm">
          {files.map((f) => (
            <li key={f.key} className="composer-file">
              {f.url ? <img src={f.url} alt={f.name} /> : <span className="composer-file-pdf"><FilePdf aria-hidden="true" /><span>{f.name}</span></span>}
              <button type="button" className="composer-file-remove" aria-label={`Bỏ ${f.name}`} onClick={() => attach.onRemove(f.key)}><X aria-hidden="true" weight="bold" /></button>
            </li>
          ))}
        </ul>
      )}
      {attach?.refused.length > 0 && (
        <ul className="composer-refused" role="alert">
          {attach.refused.map((r, n) => <li key={n}>{r.name}: {r.reason}</li>)}
        </ul>
      )}
      <div className="composer-input">
      <ChatCircleDots aria-hidden="true" className="composer-input-icon" />
      <label htmlFor={id} className="visually-hidden">{label}</label>
      <textarea
        id={id}
        ref={ref}
        rows={large ? 3 : 2}
        value={value}
        maxLength={MAX_QUESTION}
        placeholder={placeholder}
        aria-describedby={help ? `${id}-help` : undefined}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (ready) onSubmit(value) } }}
      />
      </div>
      <div className="composer-bar">
        {attach ? (
          <>
            <button type="button" id={`${id}-files`} className="btn btn-sm" disabled={busy} onClick={() => attach.onOpen('files')}><Paperclip aria-hidden="true" />Tải giấy tờ</button>
            <button type="button" id={`${id}-camera`} className="btn btn-sm" disabled={busy} onClick={() => attach.onOpen('camera')}><Camera aria-hidden="true" />Chụp ảnh</button>
          </>
        ) : (
          <>
            <Link className="btn btn-sm" href="/hoi-dap?dinh-kem=1"><Paperclip aria-hidden="true" />Tải giấy tờ</Link>
            <Link className="btn btn-sm" href="/hoi-dap?dinh-kem=1&chup=1"><Camera aria-hidden="true" />Chụp ảnh</Link>
          </>
        )}
        <span className="composer-end">
          <span className="contents" onClickCapture={onMicTap}>
            <MicButton disabled={busy} onStatus={setMicNote} onText={(text, final) => { onChange(text); if (final) { onHeard?.(); ref.current?.focus() } }} />
          </span>
          {busy && onStop
            ? <button type="button" className="btn btn-danger composer-send" onClick={onStop}><Stop aria-hidden="true" weight="bold" />Dừng</button>
            : <button type="submit" className={primary ? 'btn btn-primary composer-send' : 'btn composer-send'} disabled={busy}><PaperPlaneRight aria-hidden="true" />Gửi câu hỏi</button>}
        </span>
      </div>
      {officer && (row.button || row.sent) && (
        <div className="composer-officer">
          {row.sent && <OfficerSent code={row.sent.code} />}
          {row.button && (
            <button type="button" className="btn btn-ghost" aria-haspopup="dialog" onClick={() => setAsking(typed)}>
              <ChatCircleDots aria-hidden="true" />Hỏi cán bộ
            </button>
          )}
        </div>
      )}
      {/* The question in the box is the newest thing on the page: its stretch of talk ends at the last message. */}
      {officer && <OfficerDialog open={asking !== null} lastQuestion={asking ?? ''} context={{}} at={messages.at(-1)?.id} onClose={() => setAsking(null)}
        onSent={(code) => setToOfficer((s) => officerStep(s, { type: 'sent', question: asking, code }))} />}
      {help && <p id={`${id}-help`} className="help-line">{help}</p>}
      {files.length > 0 && attach.note && <p className="paper-note"><Lock aria-hidden="true" />{attach.note}</p>}
      {micNote && <p className="mic-note" role="status">{micNote}</p>}
    </form>
  )
}
