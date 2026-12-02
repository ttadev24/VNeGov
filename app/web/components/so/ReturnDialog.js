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
import { useEffect, useState } from 'react'
import { Dialog } from 'radix-ui'
import { ArrowUUpLeft } from '@phosphor-icons/react'
import { REASON_MAX, reasonProblem } from '../../lib/approvals.js'
import ErrorBlock from '../ui/ErrorBlock.js'

/**
 * Trả về kèm lý do: the reason is required (5 to 500 characters) before the button works. `onSubmit(reason, part)` returns a promise; the
 * dialog stays open and shows the error when it rejects. With `parts` ({ id, label }, the first is the whole) it asks which
 * part needs the change, `onClosed()` runs once the dialog has closed and returns true when it has put the focus elsewhere (otherwise it goes back to the button), «Cả gói» by default, and `onSubmit(reason, part)` gets its id. `subject` names what is sent back.
 */
export default function ReturnDialog({ open, onOpenChange, subject, onSubmit, parts, onClosed }) {
  const [reason, setReason] = useState('')
  const [part, setPart] = useState(null)
  useEffect(() => { if (!open) setPart(null) }, [open])
  const [state, setState] = useState({ busy: false, error: '' })
  const problem = reasonProblem(reason)

  async function send() {
    if (problem) return
    setState({ busy: true, error: '' })
    try {
      await onSubmit(reason.trim(), part)
      setReason('')
      setPart(null)
      setState({ busy: false, error: '' })
      onOpenChange(false)
    } catch (e) {
      setState({ busy: false, error: e.message })
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={(next) => !state.busy && onOpenChange(next)}>
      <Dialog.Portal>
        <Dialog.Overlay className="so-dialog-overlay" />
        <Dialog.Content className="so-dialog" onCloseAutoFocus={(e) => { if (onClosed?.()) e.preventDefault() }}>
          <Dialog.Title>Trả về kèm lý do</Dialog.Title>
          <Dialog.Description>Chuyên viên sẽ thấy lý do này khi mở lại: {subject}.</Dialog.Description>
          <form onSubmit={(event) => { event.preventDefault(); send() }} className="so-dialog-form">
            {parts && (
              <fieldset className="so-field so-parts">
                <legend>Phần cần sửa</legend>
                {parts.map((p) => (
                  <label key={String(p.id)} className="check">
                    <input type="radio" name="return-part" checked={part === p.id} onChange={() => setPart(p.id)} /> {p.label}
                  </label>
                ))}
              </fieldset>
            )}
            <div className="so-field">
              <label htmlFor="return-reason">Lý do trả về</label>
              <textarea id="return-reason" rows={4} value={reason} maxLength={REASON_MAX} onChange={(e) => setReason(e.target.value)} aria-describedby="return-hint" required />
              <small id="return-hint">{reason.trim().length}/{REASON_MAX} ký tự. {problem}</small>
            </div>
            {state.error && <ErrorBlock message={`Chưa trả về được: ${state.error}`} kept="Lý do vẫn còn trong ô." onRetry={send} />}
            <div className="so-actions-row so-actions-end">
              <Dialog.Close asChild><button type="button" className="btn" disabled={state.busy}>Hủy</button></Dialog.Close>
              <button type="submit" className="btn btn-primary" disabled={Boolean(problem) || state.busy}><ArrowUUpLeft aria-hidden="true" />{state.busy ? 'Đang trả về…' : 'Trả về'}</button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
