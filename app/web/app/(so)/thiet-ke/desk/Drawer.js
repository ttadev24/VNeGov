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
import { useEffect, useId, useRef } from 'react'
import { X } from '@phosphor-icons/react'

/**
 * A panel at the side of the screen that does not take the page from the reader: it is a dialog without `aria-modal`, the rest
 * of the page stays reachable. Esc or the close button shuts it and focus goes back to the button that opened it. The children
 * stay mounted while it is shut, so what an officer typed in them is kept.
 */
export default function Drawer({ side = 'right', title, open, onClose, children }) {
  const id = useId()
  const closer = useRef(null)
  const opener = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    opener.current = document.activeElement
    closer.current?.focus()
    const onKey = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      e.preventDefault()
      onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      const back = opener.current
      if (back instanceof HTMLElement && back.isConnected) back.focus()
    }
  }, [open])

  return (
    <aside className="drawer" data-side={side} data-open={open ? '' : undefined} role="dialog" aria-labelledby={id} hidden={!open}>
      <header className="drawer-head">
        <h2 id={id}>{title}</h2>
        <button ref={closer} type="button" className="icon-btn" aria-label={`Đóng ${title}`} onClick={onClose}><X aria-hidden="true" /></button>
      </header>
      <div className="drawer-body">{children}</div>
    </aside>
  )
}
