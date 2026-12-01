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
import { useEffect, useRef } from 'react'
import { ReadBar } from '../ReadAloud.js'
import { MarkAi } from '../paper/Marks.js'

const OTHER = 'khac'
const MAX_TEXT = 200

/**
 * One situation question on its own screen (DESIGN.md section 5, Fact step): its options and "Trường hợp khác", which opens one box
 * for one sentence. `voice` is { speak, reading, handlers } of useSpeech and `speech` the signed sentences of this very question
 * (only the first one not yet answered has them).
 */
export default function FactStep({ question, index, total, mark, dispatch, voice, speech }) {
  const legend = useRef(null)
  const moved = useRef(false)
  // Going on to the next question is a new screen: the focus goes to its question, as it goes to the heading of a step.
  useEffect(() => {
    if (!moved.current) { moved.current = true; return }
    legend.current?.focus()
  }, [question.id])

  const other = mark?.value === OTHER
  const guessed = mark?.state === 'ai'
  const choice = question.options.find((o) => o.value === mark?.value)?.label ?? 'Trường hợp khác'
  const decide = (type) => {
    dispatch({ type, fact: question.id })
    legend.current?.focus()
  }
  const said = voice?.speak && speech?.length > 0
  return (
    <div className="precheck-fact">
      <p className="precheck-count">{`Câu ${index + 1} trên ${total}`}</p>
      <fieldset className="precheck-choices">
        <legend ref={legend} tabIndex={-1}>{question.question}</legend>
        {question.options.map((o) => (
          <label key={String(o.value)} className="precheck-choice">
            <input type="radio" name={question.id} checked={mark?.value === o.value} onChange={() => dispatch({ type: 'answer', fact: question.id, value: o.value })} onClick={() => guessed && mark.value === o.value && decide('confirmGuess')} />
            {guessed && mark.value === o.value ? <MarkAi>{o.label}</MarkAi> : <span>{o.label}</span>}
          </label>
        ))}
        <label className="precheck-choice">
          <input type="radio" name={question.id} checked={other} onChange={() => dispatch({ type: 'other', fact: question.id, text: mark?.other ?? '' })} />
          {guessed && other ? <MarkAi>Trường hợp khác</MarkAi> : <span>Trường hợp khác</span>}
        </label>
      </fieldset>
      {guessed && (
        <div className="precheck-guess" role="group" aria-label="Máy đoán câu trả lời">
          <p>{mark.quote ? `${choice}, từ câu "${mark.quote}"` : choice}</p>
          <div className="precheck-guess-actions">
            <button type="button" className="btn" onClick={() => decide('confirmGuess')}>Đúng vậy</button>
            <button type="button" className="btn" onClick={() => decide('rejectGuess')}>Chọn lại</button>
          </div>
        </div>
      )}
      {other && (
        <div className="precheck-other">
          <label htmlFor={`other-${question.id}`}>Mô tả trường hợp của bạn trong một câu</label>
          <input id={`other-${question.id}`} maxLength={MAX_TEXT} autoComplete="off" value={mark.other ?? ''} aria-describedby={`other-help-${question.id}`} onChange={(e) => dispatch({ type: 'other', fact: question.id, text: e.target.value })} />
          <p className="help-line" id={`other-help-${question.id}`}>Một câu thôi. Không ghi số giấy tờ; cán bộ Sở sẽ đọc câu này nếu bạn hỏi Sở.</p>
        </div>
      )}
      {said && <ReadBar total={speech.length} reading={voice.reading} {...voice.handlers(speech)} />}
    </div>
  )
}
