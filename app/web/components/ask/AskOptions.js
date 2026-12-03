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
import { useEffect, useId, useRef, useState } from 'react'
import { CaretDown, SlidersHorizontal } from '@phosphor-icons/react'
import AsOfControl from '../AsOfControl.js'

const READ_MODES = [['voice', 'Khi hỏi bằng giọng'], ['always', 'Luôn luôn'], ['off', 'Không']]

/**
 * The "Tuỳ chọn" button and its popover: how answers are read aloud (only when the server can, `speak`) and "Xem như ngày".
 * Esc or a click outside closes it and puts the focus back on the button.
 */
export default function AskOptions({ speak, readMode, onReadMode }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const wrap = useRef(null)
  const toggle = useRef(null)

  const close = () => {
    setOpen(false)
    toggle.current?.focus()
  }

  useEffect(() => {
    if (!open) return undefined
    const onPointer = (e) => {
      if (wrap.current?.contains(e.target)) return
      setOpen(false)
      toggle.current?.focus()
    }
    document.addEventListener('pointerdown', onPointer)
    return () => document.removeEventListener('pointerdown', onPointer)
  }, [open])

  // The day panel of "Xem như ngày" closes itself on Esc: that Esc is its own, and the popover stays for the next one.
  const onKeyDown = (e) => {
    if (e.key === 'Escape' && open && !e.target.closest?.('.asof-panel')) close()
  }

  return (
    <div className="ask-options-wrap" ref={wrap} onKeyDown={onKeyDown}>
      <button ref={toggle} type="button" className="btn btn-ghost" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}>
        <SlidersHorizontal aria-hidden="true" />Tuỳ chọn<CaretDown aria-hidden="true" />
      </button>
      {open && (
        <div id={id} className="ask-options" role="dialog" aria-label="Tuỳ chọn">
          {speak && (
            <div role="group" aria-labelledby={`${id}-read`} className="ask-options-group">
              <p id={`${id}-read`} className="ask-options-label">Tự đọc câu trả lời</p>
              <div className="ask-options-modes">
                {READ_MODES.map(([value, label]) => (
                  <button key={value} type="button" className="btn btn-sm" aria-pressed={readMode === value} onClick={() => onReadMode(value)}>{label}</button>
                ))}
              </div>
            </div>
          )}
          <AsOfControl />
        </div>
      )}
    </div>
  )
}
