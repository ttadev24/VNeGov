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
import { PaperPlaneTilt } from '@phosphor-icons/react'
import { discardQuestion } from '../../../lib/workshop.js'
import { CitationWarnings } from './FormParts.js'

/**
 * The confirmation takes the place of the buttons, so a question is answered before anything else is pressed. Its
 * opener disappears with it, so focus is moved by hand both ways; and while an action runs the buttons are only
 * aria-disabled, because a disabled button cannot hold focus and «Trình duyệt» keeps it through a submission.
 */
/**
 * The footer's measured height, set on :root as --foot-h: it wraps at phone widths and grows with a confirmation, and the
 * page's scroll padding and the reading panes must clear it (WCAG 2.4.11). A footer in a hidden tab measures 0 and
 * leaves the value to the one on screen.
 */
export function useFootHeight(foot) {
  useEffect(() => {
    const root = document.documentElement
    const watch = new ResizeObserver(([entry]) => {
      const height = Math.ceil(entry.borderBoxSize[0].blockSize)
      if (height > 0) root.style.setProperty('--foot-h', `${height}px`)
    })
    watch.observe(foot.current, { box: 'border-box' })
    return () => {
      watch.disconnect()
      root.style.removeProperty('--foot-h')
    }
  }, [])
}

export function WorkshopFooter({ status, asking, setAsking, busy, submitNow, effective, setEffective, close, back, saveDraft, dirty, reading, lookup, warnings, readOnly }) {
  const foot = useRef(null)
  const safe = useRef(null)
  const submitButton = useRef(null)
  const backButton = useRef(null)
  const shown = useRef(null)
  useEffect(() => {
    const was = shown.current
    shown.current = asking
    if (asking) safe.current?.focus()
    else if (was === 'submit' || was === 'discard') (was === 'submit' ? submitButton : backButton).current?.focus()
    // A lookup question was opened by «Tra mã», in the code slot. It also closes when the code is changed, and then
    // focus stays where the person is typing: it moves only when it was in the footer or has been dropped.
    else if (was) {
      const at = document.activeElement
      if (!at || at === document.body || foot.current?.contains(at)) document.getElementById('d-lookup')?.focus()
    }
  }, [asking])
  const idle = (action) => () => { if (!busy) action() }
  const off = busy ? { 'aria-disabled': true } : {}
  // Each question is named: anything that is not the submit question must never show the «Trình duyệt» button.
  const question = asking === 'discard' ? discardQuestion({ dirty, reading })
    : asking === 'submit' ? { title: 'Trình duyệt thủ tục cho Lãnh đạo Sở?', note: '', keep: 'Hủy' }
      : lookup?.question ?? null
  // A lookup question with no answer behind it is no question: the buttons stay, nothing is dereferenced.
  const open = Boolean(asking && question)
  useFootHeight(foot)
  return (
    <div ref={foot} className="workshop-foot">
      {open ? (
        <div className="confirm" role="alertdialog" aria-labelledby="h-confirm" aria-describedby={question.note ? 'd-confirm-note' : undefined}
          onKeyDown={(e) => { if (e.key === 'Escape' && !busy) { e.preventDefault(); setAsking(null) } }}>
          <p id="h-confirm">{question.title}</p>
          {question.note && <small id="d-confirm-note">{question.note}</small>}
          {asking === 'submit' && (
            <>
              <small>Bản này chỉ thành bản đang dùng sau khi Lãnh đạo Sở duyệt. Cho tới ngày hiệu lực, người dân vẫn hỏi theo bản đang dùng.</small>
              <div className="field">
                <label htmlFor="d-effective">Ngày hiệu lực (để trống là ngày duyệt)</label>
                <input id="d-effective" type="date" value={effective} onChange={(e) => setEffective(e.target.value)} />
              </div>
            </>
          )}
          {/* A warning only: «Trình duyệt» below stays pressable (a law not yet in force is no block, design D17). */}
          {asking === 'submit' && Array.isArray(warnings) && <CitationWarnings lines={warnings} />}
          <div className="choices">
            <button ref={safe} type="button" className="btn" onClick={() => setAsking(null)}>{question.keep ?? 'Tiếp tục sửa'}</button>
            {asking === 'submit' && <button type="button" className="btn btn-primary" {...off} onClick={idle(submitNow)}>Trình duyệt</button>}
            {asking === 'discard' && <button type="button" className="btn btn-danger" {...off} onClick={idle(close)}>Bỏ thay đổi</button>}
            {(asking === 'fill' || asking === 'open-existing') && <button type="button" className="btn btn-primary" {...off} onClick={idle(lookup.go)}>{question.go}</button>}
          </div>
        </div>
      ) : (
        <button ref={backButton} type="button" className="btn btn-ghost" {...off} onClick={idle(back)}>Quay lại danh sách</button>
      )}
      {/* The result of «Lưu nháp» or «Trình duyệt» is said here, next to the button pressed, however long the form. */}
      <p className="foot-status" role="status">{status}</p>
      {!open && (
        <div className="choices">
          {!readOnly && <button type="button" className="btn" {...off} onClick={idle(() => saveDraft())}>Lưu nháp</button>}
          {/* Without it the submit question never opens, so the focus return to submitButton above never runs. */}
          {/* While a document is read, its «Áp dụng» is the screen's one primary button. */}
          {!readOnly && <button id="d-submit" ref={submitButton} type="button" className={reading === null ? 'btn btn-primary' : 'btn'} {...off} onClick={idle(() => setAsking('submit'))}><PaperPlaneTilt aria-hidden="true" /> Trình duyệt</button>}
        </div>
      )}
    </div>
  )
}
