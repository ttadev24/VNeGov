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
import { createPortal } from 'react-dom'
import { Trash, X } from '@phosphor-icons/react'
import { useOfficerScope } from '../answer/officerScope.js'

/** What a session clears, as the lines of the end-session dialog and of the receipt; a count of 0 gives no line. */
export function clearedLines(questions, papers) {
  return [questions ? `${questions} câu hỏi và câu trả lời` : '', papers ? `Ảnh và thông tin đọc từ ${papers} giấy tờ` : ''].filter(Boolean)
}

function Box({ questions, papers, hasCodes, onCancel, onConfirm, size }) {
  const ids = useId()
  const box = useRef(null)
  const stay = useRef(null)
  const opener = useRef(null)
  const confirmed = useRef(false)
  const lines = clearedLines(questions, papers)

  // The page's Back button (Chữ lớn) closes this dialog through the page, the way it closes "Hỏi cán bộ": it learns how while the
  // dialog is open. Where the page gives no scope (the normal mode) there is nothing to register.
  const setCloseFn = useOfficerScope().dialog?.setCloseFn
  useEffect(() => {
    if (!setCloseFn) return undefined
    setCloseFn(() => {
      if (!box.current?.open) return false
      box.current.close()
      return true
    })
    return () => setCloseFn(null)
  }, [setCloseFn])

  useEffect(() => {
    opener.current ??= document.activeElement
    if (!box.current.open) box.current.showModal()
    // showModal() focuses the first control (✕); the safe choice, "Thôi", holds it instead.
    stay.current?.focus()
  }, [])

  const shut = () => { if (box.current?.open) box.current.close() }
  const confirm = () => {
    confirmed.current = true
    onConfirm()
    shut()
  }

  return (
    <dialog ref={box} className="officer-dialog end-session-dialog" data-size={size} aria-labelledby={`${ids}-h`}
      onClose={() => {
        // After "Kết thúc và xoá" the receipt takes the focus; the opener is disabled by then.
        if (!confirmed.current && opener.current?.isConnected) opener.current.focus()
        onCancel()
      }}>
      <div className="officer-dialog-head">
        <h2 id={`${ids}-h`}>Kết thúc phiên hỏi?</h2>
        <button type="button" className="icon-btn" aria-label="Đóng" onClick={shut}><X aria-hidden="true" weight="bold" /></button>
      </div>
      {lines.length > 0 && (
        <div className="end-session-body">
          <p>Trang sẽ xoá khỏi máy này:</p>
          <ul>{lines.map((l) => <li key={l}>{l}</li>)}</ul>
        </div>
      )}
      {hasCodes && <p className="end-session-keep">Mã phiếu chuẩn bị và mã câu hỏi đã gửi Sở vẫn dùng được. Trang sẽ hiện lại các mã này sau khi xoá.</p>}
      <div className="officer-dialog-actions">
        <button ref={stay} type="button" className="btn btn-ghost" onClick={shut}>Thôi</button>
        <button type="button" className="btn btn-danger" onClick={confirm}><Trash aria-hidden="true" />Kết thúc và xoá</button>
      </div>
    </dialog>
  )
}

/**
 * "Kết thúc phiên hỏi?": a modal that lists what the page will clear and asks once. It is mounted only while `open`, so each
 * opening starts fresh; onCancel runs after every close (and returns focus to the button that opened it), onConfirm only on
 * "Kết thúc và xoá". `size` is for the Chữ lớn variant (the same `data-size` the ask-officer dialog takes).
 */
export default function EndSessionDialog({ open, questions, papers, hasCodes, onCancel, onConfirm, size }) {
  return open ? createPortal(<Box questions={questions} papers={papers} hasCodes={hasCodes} onCancel={onCancel} onConfirm={onConfirm} size={size} />, document.body) : null
}
