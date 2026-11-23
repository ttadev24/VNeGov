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
import { ArrowClockwise, CaretLeft, CaretRight } from '@phosphor-icons/react'

/**
 * The bar's measured height, set on :root as --foot-h: it wraps at phone widths and grows with a confirmation, and the
 * page's scroll padding and the reading panes must clear it (WCAG 2.4.11).
 */
export function useFootHeight(bar) {
  useEffect(() => {
    const root = document.documentElement
    const watch = new ResizeObserver(([entry]) => {
      const height = Math.ceil(entry.borderBoxSize[0].blockSize)
      if (height > 0) root.style.setProperty('--foot-h', `${height}px`)
    })
    watch.observe(bar.current, { box: 'border-box' })
    return () => {
      watch.disconnect()
      root.style.removeProperty('--foot-h')
    }
  }, [])
}

/**
 * The sticky bar at the foot of every step: the step before on the left, the save status in the middle, the step after (or
 * the step's own primary button) on the right. A `question` takes the place of the buttons, so it is answered before
 * anything else is pressed; focus goes to its safe button when it opens. A button is only aria-disabled while an action runs,
 * since a disabled button cannot hold focus.
 * question: { id, title, note, extra, keep, onKeep, action }. status: { text, alert, retry }.
 */
export default function ActionBar({ prev, next, status, question, onPrev, onNext, primary, busy }) {
  const bar = useRef(null)
  const safe = useRef(null)
  useFootHeight(bar)
  useEffect(() => { if (question) safe.current?.focus() }, [question?.id])
  const idle = (action) => () => { if (!busy) action() }
  const off = busy ? { 'aria-disabled': true } : {}
  return (
    <div ref={bar} className="action-bar" data-always="" data-xuong="">
      {question ? (
        <div className="confirm" role="alertdialog" aria-labelledby="h-confirm" aria-describedby={question.note ? 'd-confirm-note' : undefined}
          onKeyDown={(e) => { if (e.key === 'Escape' && !busy) { e.preventDefault(); question.onKeep() } }}>
          <p id="h-confirm">{question.title}</p>
          {question.note && <small id="d-confirm-note">{question.note}</small>}
          {question.extra}
          <div className="choices">
            <button ref={safe} type="button" className="btn" onClick={question.onKeep}>{question.keep}</button>
            {question.action}
          </div>
        </div>
      ) : (
        <>
          {prev && <button type="button" className="btn xs-prev" {...off} onClick={idle(onPrev)}><CaretLeft aria-hidden="true" /> {prev}</button>}
          {status?.alert ? (
            <p className="xs-status" role="alert">{status.text}{status.retry && <> <button type="button" className="btn btn-sm" onClick={status.retry}><ArrowClockwise aria-hidden="true" />Thử lại</button></>}</p>
          ) : (
            <p className="xs-status" role="status">{status?.text}</p>
          )}
          {primary ?? (next && <button type="button" className="btn btn-primary xs-next" {...off} onClick={idle(onNext)}>{next} <CaretRight aria-hidden="true" /></button>)}
        </>
      )}
    </div>
  )
}
