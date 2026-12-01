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

/**
 * One screen of a large-text flow: a large title, the task, and one row of buttons (DESIGN.md section 7, "Chữ lớn").
 * The title takes focus whenever it changes, so a screen reader starts at the new task. Without onNext the screen draws its own
 * forward button, so a screen never has two red buttons; a screen whose own task holds the primary button passes nextPrimary={false}.
 * `before` goes between the position line and the title (the role strip of the tracking holder screen).
 * `after` goes below the buttons: the other ways out of a screen, which must not push its primary button below a phone's first screen.
 */
export default function Step({ title, position, total, onBack, backLabel = 'Quay lại', onNext, nextLabel = 'Tiếp', nextDisabled = false, nextPrimary = true, notice, before, after, children }) {
  const heading = useRef(null)
  useEffect(() => { heading.current?.focus() }, [title])
  return (
    <section className="step" aria-labelledby="step-title">
      {total > 0 && <p className="step-position">Bước {position} trên {total}</p>}
      {before && <div className="step-before">{before}</div>}
      <h1 id="step-title" ref={heading} tabIndex={-1}>{title}</h1>
      {notice && <p className="status" role="status" aria-live="polite">{notice}</p>}
      <div className="step-body">{children}</div>
      {(onBack || onNext) && (
        <div className="step-actions">
          {onBack ? <button type="button" className="btn" onClick={onBack}>{backLabel}</button> : <span />}
          {onNext && <button type="button" className={nextPrimary ? 'btn btn-primary' : 'btn'} disabled={nextDisabled} onClick={onNext}>{nextLabel}</button>}
        </div>
      )}
      {after}
    </section>
  )
}
