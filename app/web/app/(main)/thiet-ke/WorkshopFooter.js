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
import { useEffect, useRef, useState } from 'react'
import { fmtDate } from '../../../lib/helpers.js'
import { discardQuestion, wardsText } from '../../../lib/workshop.js'
import { heldGate, spokenGate } from '../../../lib/workshopFlow.js'
import { CHECK_MS } from '../../../lib/useFlowCheck.js'
import { CitationWarnings } from './Workshop.js'

const GLYPH = { ok: '✓', bad: '✕', info: '!' }
// DESIGN: «Đang kiểm luồng…» is spoken only for a check still out 500ms after it was sent, which is CHECK_MS after the last key.
const SPEAK_CHECKING_MS = CHECK_MS + 500

/**
 * The barrier line, the one polite live region of the workshop. It stays mounted while the confirmation is open, so the
 * state is in view when deciding to publish, and it speaks only when its words change: a red verdict is held while
 * the next check is out instead of turning into «Đang kiểm» on every key (heldGate).
 */
function Barrier({ gate, checking, checkKey }) {
  const [shown, setShown] = useState(gate)
  const line = heldGate({ shown, gate, pending: checking })
  // Set during render, not in an effect, so a green line never stays on screen for a frame after the draft changed.
  if (line.tone !== shown.tone || line.text !== shown.text) setShown(line)
  const [waited, setWaited] = useState(false)
  // Started again on every edit (a new checkKey): the check goes out only CHECK_MS after the last key, so a wait counted
  // from the first key would speak «Đang kiểm» while the person is still typing.
  useEffect(() => {
    setWaited(false)
    if (!checking) return undefined
    const timer = setTimeout(() => setWaited(true), SPEAK_CHECKING_MS)
    return () => clearTimeout(timer)
  }, [checking, checkKey])
  const [spoken, setSpoken] = useState(() => (checking ? '' : line.text))
  const say = spokenGate({ spoken, line: line.text, pending: checking, waited })
  if (say !== spoken) setSpoken(say)
  return (
    <>
      <p className="barrier" data-tone={line.tone} aria-hidden="true">
        <span>{GLYPH[line.tone]} </span>{line.text}
      </p>
      <p className="sr-only" role="status">{spoken}</p>
    </>
  )
}

/**
 * The confirmation takes the place of the buttons, so a question is answered before anything else is pressed. Its
 * opener disappears with it, so focus is moved by hand both ways; and while an action runs the buttons are only
 * aria-disabled, because a disabled button cannot hold focus and «Xuất bản» keeps it through a publish.
 */
export function WorkshopFooter({ asking, setAsking, busy, row, signer, publishNow, close, back, saveDraft, dirty, reading, gate, checking, checkKey, lookup, areas, warnings, trying, openTry, mapOpen, setMapOpen, readOnly }) {
  const foot = useRef(null)
  const safe = useRef(null)
  const publishButton = useRef(null)
  const backButton = useRef(null)
  const shown = useRef(null)
  useEffect(() => {
    const was = shown.current
    shown.current = asking
    if (asking) safe.current?.focus()
    else if (was === 'publish' || was === 'discard') (was === 'publish' ? publishButton : backButton).current?.focus()
    // A lookup question was opened by «Tra mã», in the code slot. It also closes when the code is changed, and then
    // focus stays where the person is typing: it moves only when it was in the footer or has been dropped.
    else if (was) {
      const at = document.activeElement
      if (!at || at === document.body || foot.current?.contains(at)) document.getElementById('d-lookup')?.focus()
    }
  }, [asking])
  const idle = (action) => () => { if (!busy) action() }
  const off = busy ? { 'aria-disabled': true } : {}
  // Each question is named: anything that is not the publish question must never show the «Xuất bản» button.
  const question = asking === 'discard' ? discardQuestion({ dirty, reading })
    : asking === 'publish' ? { title: 'Xuất bản thủ tục cho người dân?', note: '', keep: 'Hủy' }
      : lookup?.question ?? null
  // A lookup question with no answer behind it is no question: the buttons stay, nothing is dereferenced.
  const open = Boolean(asking && question)
  // The height wraps at phone widths and grows with the confirmation, and the page's scroll padding and the reading
  // panes must clear it (WCAG 2.4.11), so it is measured rather than guessed.
  useEffect(() => {
    const root = document.documentElement
    const watch = new ResizeObserver(([entry]) => root.style.setProperty('--foot-h', `${Math.ceil(entry.borderBoxSize[0].blockSize)}px`))
    watch.observe(foot.current, { box: 'border-box' })
    return () => {
      watch.disconnect()
      root.style.removeProperty('--foot-h')
    }
  }, [])
  return (
    <div ref={foot} className="workshop-foot">
      {open ? (
        <div className="confirm" role="alertdialog" aria-labelledby="h-confirm" aria-describedby={question.note ? 'd-confirm-note' : undefined}
          onKeyDown={(e) => { if (e.key === 'Escape' && !busy) { e.preventDefault(); setAsking(null) } }}>
          <p id="h-confirm">{question.title}</p>
          {question.note && <small id="d-confirm-note">{question.note}</small>}
          {asking === 'publish' && (
            <small>
              {row?.package?.foreign
                ? `Thủ tục đang chạy gói ${row.package.ref} của nhà phát hành khác. Xuất bản sẽ thay gói đó bằng gói của chính đơn vị bạn; `
                : 'Bản này thay bản đang dùng; '}
              người dân hỏi và nộp hồ sơ theo bản mới ngay.
            </small>
          )}
          {asking === 'publish' && signer !== null && (
            <small role="status">
              {signer && !signer.reason
                ? `Sẽ ký bằng: ${signer.cn}, chứng thư đến ${fmtDate(signer.notAfter)}`
                : `Chưa đọc được chứng thư ký${signer?.reason ? `: ${signer.reason}` : ''}`}
            </small>
          )}
          {/* A warning only: «Xuất bản» below stays pressable (a law not yet in force is no block, design D17). */}
          {asking === 'publish' && Array.isArray(warnings) && <CitationWarnings lines={warnings} />}
          {/* Opens the static map above the tab area, never in the footer: it would cover a phone screen. Focus stays here. */}
          {asking === 'publish' && Array.isArray(areas) && areas.length > 0 && (
            <button type="button" className="secondary" aria-expanded={mapOpen} aria-controls={mapOpen ? 'ws-ward-map' : undefined}
              onClick={() => setMapOpen((o) => !o)}>{mapOpen ? 'Ẩn bản đồ phường' : 'Xem bản đồ phường'}</button>
          )}
          <div className="choices">
            <button ref={safe} type="button" className="secondary" onClick={() => setAsking(null)}>{question.keep ?? 'Tiếp tục sửa'}</button>
            {asking === 'publish' && <button type="button" className="primary" {...off} onClick={idle(publishNow)}>Xuất bản</button>}
            {asking === 'discard' && <button type="button" className="primary" {...off} onClick={idle(close)}>Bỏ thay đổi</button>}
            {(asking === 'fill' || asking === 'open-existing') && <button type="button" className="primary" {...off} onClick={idle(lookup.go)}>{question.go}</button>}
          </div>
        </div>
      ) : (
        <button ref={backButton} type="button" className="link" {...off} onClick={idle(back)}>Quay lại danh sách</button>
      )}
      {/* The same child slot whether or not the confirmation is open, so React keeps the live region's node. */}
      <Barrier gate={gate} checking={checking} checkKey={checkKey} />
      {!open && (
        <div className="choices">
          {!readOnly && <button type="button" className="secondary" {...off} onClick={idle(() => saveDraft())}>Lưu nháp</button>}
          {/* The reading frame and the trial run never open together: the run's button waits for the frame to close. */}
          {reading === null && (
            <button id="d-try" type="button" className="secondary" aria-expanded={Boolean(trying)} aria-controls={trying ? 'ws-panel-chay-thu' : undefined} {...off} onClick={idle(openTry)}>Chạy thử</button>
          )}
          {/* Without it the publish question never opens, so the focus return to publishButton above never runs. */}
          {!readOnly && <button id="d-publish" ref={publishButton} type="button" className="primary" {...off} onClick={idle(() => setAsking('publish'))}>{wardsText(areas)}</button>}
        </div>
      )}
    </div>
  )
}
