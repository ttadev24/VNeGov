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
import { ArrowClockwise } from '@phosphor-icons/react'

/** The save status: a failed save is an alert with «Thử lại», anything else one polite line. status: { text, alert, retry }. */
export function SaveLine({ status }) {
  if (status?.alert) {
    return (
      <p className="xb-save" role="alert">{status.text}{status.retry && <> <button type="button" className="btn btn-sm" onClick={status.retry}><ArrowClockwise aria-hidden="true" />Thử lại</button></>}</p>
    )
  }
  // It takes the focus after a submit, to say where the bundle went.
  return <p id="xs-notice" className="xb-save" role="status" tabIndex={-1}>{status?.text}</p>
}

/**
 * A confirmation shown in place of the button that asked it, so it is answered before anything else is pressed; focus goes
 * to its safe button when it opens, and Escape keeps editing (or does `onEscape` when the safe button would act).
 * question: { id, title, note, extra, keep, onKeep, onEscape, action }.
 */
export function Question({ question, busy }) {
  const safe = useRef(null)
  useEffect(() => { safe.current?.focus() }, [question.id])
  return (
    <div className="confirm xb-ask" role="alertdialog" aria-labelledby="h-confirm" aria-describedby={question.note ? 'd-confirm-note' : undefined}
      onKeyDown={(e) => { if (e.key === 'Escape' && !busy) { e.preventDefault(); (question.onEscape ?? question.onKeep)() } }}>
      <p id="h-confirm">{question.title}</p>
      {question.note && <small id="d-confirm-note">{question.note}</small>}
      {question.extra}
      <div className="choices">
        <button ref={safe} type="button" className="btn" onClick={question.onKeep}>{question.keep}</button>
        {question.action}
      </div>
    </div>
  )
}
