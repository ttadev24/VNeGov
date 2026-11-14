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
import { ArrowUp } from '@phosphor-icons/react'
import { MAX_QUESTION } from '../../../lib/askParam.js'

/**
 * The assistant asking back: the question, one button per answer and, when onType is given, a box to type the answer no button
 * covers (DESIGN.md section 5, Asking back). Only the latest question can be answered, so a past one shows no box.
 * `quiet` leaves the question out when the page already shows it (the large-text screen draws it with the reading controls); that
 * page then names the element holding the question in `describedBy`, so the typed box is still read with it.
 * The group holds the answer buttons only; a question without buttons (the old ward's name) is the box alone.
 */
export default function ChoiceBlock({ text, options, disabled, onChoose, onType, quiet = false, describedBy }) {
  const questionId = useId()
  return (
    <div className="blk-choice">
      {!quiet && <p id={questionId} className="blk-choice-q">{text}</p>}
      {options.length > 0 && (
        <div className="blk-choice-options" role="group" aria-label={text}>
          {options.map((o) => (
            <button key={o.key} type="button" className="btn" disabled={disabled} onClick={() => onChoose(o)}>
              {o.label}{o.isDefault && <span className="chip" data-tone="ok">mặc định</span>}
            </button>
          ))}
        </div>
      )}
      {onType && !disabled && <TypedReply label="Hoặc gõ câu trả lời" describedBy={quiet ? describedBy : questionId} onSend={onType} />}
    </div>
  )
}

function TypedReply({ label, describedBy, onSend }) {
  const id = useId()
  const [text, setText] = useState('')
  const ready = text.trim() !== ''
  return (
    <form className="blk-choice-type" onSubmit={(e) => { e.preventDefault(); if (ready) onSend(text.trim()) }}>
      <label htmlFor={id}>{label}</label>
      <span className="blk-choice-type-row">
        <input id={id} type="text" value={text} maxLength={MAX_QUESTION} autoComplete="off" aria-describedby={describedBy} onChange={(e) => setText(e.target.value)} />
        <button type="submit" className="btn composer-send" disabled={!ready} aria-label="Gửi câu trả lời"><ArrowUp aria-hidden="true" weight="bold" /></button>
      </span>
    </form>
  )
}
