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
import { useEffect, useRef, useState } from 'react'
import { ArrowClockwise, Copy, ThumbsDown, ThumbsUp } from '@phosphor-icons/react'

const COPY_LABEL = { idle: 'Sao chép', done: 'Đã chép', failed: 'Chưa chép được' }
const RESET_MS = 2000

/**
 * The row under the newest answer: copy it, ask again, and say whether it helped. "Hữu ích" and "Chưa đúng" are a pair of
 * toggles that change the state of this device only and send nothing: `onFeedback` gets 'good', 'bad' or undefined (cleared).
 * `officer` is the "Hỏi cán bộ" button shown under "Chưa đúng" when the turn has none of its own.
 */
export default function AnswerTools({ copy, onRetry, feedback, onFeedback, officer }) {
  const [copied, setCopied] = useState('idle')
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])

  async function copyAnswer() {
    let state = 'done'
    try {
      // On an insecure origin the clipboard is missing or refuses: say so instead of claiming it worked.
      if (!navigator.clipboard?.writeText) throw new Error('no clipboard')
      await navigator.clipboard.writeText(copy)
    } catch {
      state = 'failed'
    }
    setCopied(state)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopied('idle'), RESET_MS)
  }

  const pick = (value) => onFeedback(feedback === value ? undefined : value)

  return (
    <>
      <div className="answer-tools">
        <button type="button" className="btn btn-ghost act" onClick={copyAnswer}>
          <Copy aria-hidden="true" />{COPY_LABEL[copied]}
        </button>
        {/* Outside the button: a status inside it leaves the button with no name. */}
        <span className="sr-only" role="status">{copied === 'idle' ? '' : COPY_LABEL[copied]}</span>
        {onRetry && <button type="button" className="btn btn-ghost act" onClick={onRetry}><ArrowClockwise aria-hidden="true" />Hỏi lại</button>}
        <span className="answer-tools-sep" aria-hidden="true" />
        <button type="button" className="btn btn-ghost act" aria-pressed={feedback === 'good'} onClick={() => pick('good')}>
          <ThumbsUp aria-hidden="true" weight={feedback === 'good' ? 'fill' : 'regular'} />Hữu ích
        </button>
        <button type="button" className="btn btn-ghost act" aria-pressed={feedback === 'bad'} onClick={() => pick('bad')}>
          <ThumbsDown aria-hidden="true" weight={feedback === 'bad' ? 'fill' : 'regular'} />Chưa đúng
        </button>
      </div>
      {feedback === 'bad' && (
        <>
          <p className="answer-tools-note">Nếu câu trả lời chưa đúng, hãy hỏi cán bộ để được trả lời chắc chắn.</p>
          {officer && <div className="blk-actions">{officer}</div>}
        </>
      )}
    </>
  )
}
