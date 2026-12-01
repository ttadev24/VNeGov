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
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from '@phosphor-icons/react'

function Box({ ask, size, onDone }) {
  const ids = useId()
  const box = useRef(null)
  const stay = useRef(null)
  const opener = useRef(null)
  const answer = useRef(false)

  useEffect(() => {
    opener.current ??= document.activeElement
    if (!box.current.open) box.current.showModal()
    // showModal() focuses the first control (✕); the safe choice, "Thôi", holds it instead.
    stay.current?.focus()
  }, [])

  const shut = () => { if (box.current?.open) box.current.close() }

  return (
    <dialog ref={box} className="officer-dialog confirm-dialog" data-size={size} aria-labelledby={`${ids}-h`} aria-describedby={`${ids}-q`}
      onClose={() => {
        // On "Thôi" the focus goes back to the button that asked; after the action the caller moves it where the send leads.
        if (!answer.current && opener.current?.isConnected) opener.current.focus()
        onDone(answer.current)
      }}>
      <div className="officer-dialog-head">
        <h2 id={`${ids}-h`}>{ask.title}</h2>
        <button type="button" className="icon-btn" aria-label="Đóng" onClick={shut}><X aria-hidden="true" weight="bold" /></button>
      </div>
      <div id={`${ids}-q`} className="confirm-body">
        {ask.quote && <p className="confirm-quote">{ask.quote}</p>}
        {ask.note && <p className="confirm-note">{ask.note}</p>}
      </div>
      <div className="officer-dialog-actions">
        <button ref={stay} type="button" className="btn btn-ghost" onClick={shut}>Thôi</button>
        <button type="button" className="btn btn-primary" onClick={() => { answer.current = true; shut() }}>{ask.action}</button>
      </div>
    </dialog>
  )
}

/**
 * Asks before a send (DESIGN.md section 5, Confirm before sending). confirm({ title, quote, note, action }) opens the dialog and
 * resolves to true on the action button, false on "Thôi", "✕" or Esc; render `dialog` once in the page. `size` is the Chữ lớn
 * variant, the `data-size` the ask-officer dialog takes.
 */
export function useConfirm(size) {
  const [ask, setAsk] = useState(null) // { title, quote, note, action, resolve, n }
  const open = useRef(null)
  // Every promise settles: a second question answers the first with "no", and so does leaving the page with the dialog open.
  const confirm = useCallback((question) => new Promise((resolve) => {
    open.current?.resolve(false)
    open.current = { ...question, resolve, n: (open.current?.n ?? 0) + 1 }
    setAsk(open.current)
  }), [])
  useEffect(() => () => open.current?.resolve(false), [])
  const done = (yes) => {
    const asked = open.current
    open.current = null
    setAsk(null)
    asked?.resolve(yes)
  }
  const dialog = ask && createPortal(<Box key={ask.n} ask={ask} size={size} onDone={done} />, document.body)
  return { confirm, dialog }
}
