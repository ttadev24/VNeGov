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
import { ArrowUp, Camera, Paperclip } from '@phosphor-icons/react'
import MicButton from '../MicButton.js'
import OfficerAsk from '../answer/OfficerAsk.js'
import { MAX_QUESTION, MIN_OFFICER_QUESTION } from '../../lib/askParam.js'

/**
 * The question box: text, the microphone, and the two doors to a paper (upload and camera both open /doc-giay; nothing is read here).
 * onChange gets the text; onHeard tells the page the text came from the microphone; onMicTap runs on a tap of the microphone
 * (the page stops any reading and unlocks sound inside the tap). inputRef lets the page focus the box. help is a line of guidance
 * under the box, read with it by a screen reader; notice is one more line under it (which model answers).
 * officer adds "Hỏi cán bộ", which sends the text in the box to the Sở as the person typed it; a text too short for an officer
 * shows no button. The ID-number reminder is the help line, so the button does not repeat it.
 */
export default function Composer({ id, label, value, onChange, onSubmit, onHeard, onMicTap, inputRef, busy = false, large = false, placeholder = '', help = '', notice = '', officer = false }) {
  const own = useRef(null)
  const ref = inputRef ?? own
  const [micNote, setMicNote] = useState('')
  const typed = value.trim()
  const ready = typed !== '' && !busy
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
      {/* Keyed by the text: a new text gets a new button, not the "Đã gửi" of the text before it. */}
      {officer && typed.length >= MIN_OFFICER_QUESTION && <div className="composer-officer"><OfficerAsk key={typed} question={typed} reminder={false} /></div>}
      {help && <p id={`${id}-help`} className="help-line">{help}</p>}
      {notice && <p id={`${id}-notice`} className="help-line">{notice}</p>}
      {micNote && <p className="mic-note" role="status">{micNote}</p>}
    </form>
  )
}
