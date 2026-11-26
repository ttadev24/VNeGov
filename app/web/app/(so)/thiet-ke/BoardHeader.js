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
import { useEffect, useRef } from 'react'
import { ArrowClockwise, ArrowUUpLeft, PaperPlaneTilt, Warning } from '@phosphor-icons/react'
import { CitationWarnings } from './FormParts.js'
import { nothingChanged } from '../../../lib/wizard.js'

/** The save status: a failed save is an alert with «Thử lại», anything else one polite line. status: { text, alert, retry }. */
export function SaveLine({ status }) {
  if (status?.alert) {
    return (
      <p className="xb-save" role="alert">{status.text}{status.retry && <> <button type="button" className="btn btn-sm" onClick={status.retry}><ArrowClockwise aria-hidden="true" />Thử lại</button></>}</p>
    )
  }
  return <p className="xb-save" role="status">{status?.text}</p>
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

/**
 * The head of the board, the one place a procedure is submitted from: its name, code and state, the save status, the reason
 * of a return, «Trình duyệt» with the line that says what is left, then those things (each a link to its part) and the
 * warnings that do not block. A question (the submit, or leaving with unsaved work) opens in place of the button.
 * `cannotSubmit` is the sentence that says why the button is shut when nothing is left to do, or null; while the bundle is
 * `waiting` for approval it is said whatever is left. A procedure that is still `empty` is never said to have nothing left.
 * `lines` are [{ id, text }];
 * `warnings` are { citations, untried, pending, parts }.
 */
export default function BoardHeader({ service, code, state, savedLine, returnReason, todo, empty, lines, blockers, warnings, question, onSubmit, cannotSubmit, waiting, readOnly, busy, onGo, onList }) {
  const off = busy ? { 'aria-disabled': true } : {}
  const idle = (action) => () => { if (!busy) action() }
  const shut = Boolean(busy || cannotSubmit || todo > 0)
  const why = todo > 0 && !waiting ? `Còn ${todo} việc trước khi trình` : cannotSubmit ?? (empty ? '' : 'Không còn việc nào trước khi trình')
  const quiet = !(warnings.citations.length > 0 || nothingChanged(warnings.parts) || warnings.pending > 0 || warnings.untried)
  return (
    <div className="xb-head">
      <div className="xb-bar">
        <button id="xs-back" type="button" className="btn btn-ghost" {...off} onClick={idle(onList)}>Quay lại danh sách</button>
        <SaveLine status={savedLine} />
      </div>
      <h2 id="h-procedure" tabIndex={-1}>{service.name || 'Thủ tục mới'}</h2>
      <p className="xb-meta">{code ? `${code} · ${state}` : state}</p>
      {returnReason && <p className="xb-return" role="status"><ArrowUUpLeft aria-hidden="true" />Lãnh đạo Sở trả về: {returnReason}</p>}
      <div className="xb-go">
        <p id="xb-todo" className="xb-todo">{why}</p>
        {!readOnly && !question && (
          <button id="d-submit" type="button" className="btn btn-primary" aria-describedby="xb-todo" {...(shut ? { 'aria-disabled': true } : {})}
            onClick={() => { if (!shut) onSubmit() }}><PaperPlaneTilt aria-hidden="true" /> Trình duyệt</button>
        )}
      </div>
      {!readOnly && question && <Question question={question} busy={busy} />}
      {lines.length > 0 && (
        <ul className="xb-lines" aria-labelledby="xb-todo">
          {lines.map((l) => <li key={l.id}><button type="button" className="btn btn-ghost" onClick={() => onGo(l.id)}>{l.text}</button></li>)}
        </ul>
      )}
      {blockers.length > 0 && (
        <div className="error" role="group" aria-labelledby="xb-blockers">
          <p id="xb-blockers"><strong>Cần sửa trước khi trình</strong></p>
          <ul>
            {blockers.map((b, i) => (
              <li key={i}><button type="button" className="btn btn-ghost" onClick={() => onGo(b.part)}>{b.message}</button></li>
            ))}
          </ul>
        </div>
      )}
      {!quiet && (
        <div className="xb-warn">
          <CitationWarnings lines={warnings.citations} />
          {warnings.untried && <p className="citation-warning"><Warning aria-hidden="true" /> {warnings.untried}</p>}
          {warnings.pending > 0 && <p className="citation-warning"><Warning aria-hidden="true" /> Còn đề xuất AI chưa xử lý ở phần Quy tắc</p>}
          {nothingChanged(warnings.parts) && <p className="citation-warning"><Warning aria-hidden="true" /> Chưa có thay đổi nào để trình.</p>}
        </div>
      )}
    </div>
  )
}
