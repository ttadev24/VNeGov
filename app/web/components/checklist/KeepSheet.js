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
import { EnvelopeSimple, Printer } from '@phosphor-icons/react'
import { expiryText } from '../../lib/checklistView.js'

/**
 * The last block of the sheet (DESIGN.md section 5, Keep the sheet): the QR and the code that reopen it, how long it is kept,
 * print, and, when the server can send mail, an address box in place. onSend resolves when the mail left and rejects with a
 * sentence for the citizen; the address lives only in this form and in the sentence that says where the mail went.
 */
export default function KeepSheet({ code, expiresAt, canEmail = false, onSend, busy = false }) {
  const [open, setOpen] = useState(false)
  const [email, setEmail] = useState('')
  const [sending, setSending] = useState(false)
  const [sentTo, setSentTo] = useState('')
  const [failure, setFailure] = useState('')
  const input = useRef(null)
  const expiry = expiryText(expiresAt)

  useEffect(() => { if (open) input.current?.focus() }, [open])

  async function send(event) {
    event.preventDefault()
    const address = email.trim()
    setSending(true)
    setSentTo('')
    setFailure('')
    try {
      await onSend(address)
      setSentTo(address)
      setEmail('')
      setOpen(false)
    } catch (e) {
      setFailure(e.message)
    } finally {
      setSending(false)
    }
  }

  return (
    <section className="check-keep" aria-labelledby="check-keep-title">
      <h2 id="check-keep-title">Giữ phiếu</h2>
      <div className="check-code">
        <img src={`/public/checklists/${encodeURIComponent(code)}/qr.svg`} alt={`Mã QR mở lại phiếu ${code}`} width="96" height="96" />
        <div>
          <span className="check-sub">Mã phiếu</span>
          <p className="check-code-line"><b className="mono check-code-text">{code}</b>{expiry && <span className="check-sub"> · {expiry}</span>}</p>
        </div>
      </div>
      <p className="check-keep-help">Quét mã hoặc nhập mã ở trang Phiếu để mở lại trên máy khác.</p>
      <div className="check-keep-actions">
        {canEmail && (
          <button type="button" className="btn" aria-expanded={open} aria-controls="check-mail" disabled={busy || sending} onClick={() => setOpen(!open)}>
            <EnvelopeSimple aria-hidden="true" />Gửi vào email
          </button>
        )}
        <button type="button" className="btn btn-ghost" onClick={() => window.print()}><Printer aria-hidden="true" />In phiếu</button>
      </div>
      {canEmail && open && (
        <form className="check-mail" id="check-mail" onSubmit={send}>
          <label htmlFor="check-mail-address">Địa chỉ email</label>
          <div className="check-mail-row">
            <input id="check-mail-address" ref={input} type="email" autoComplete="email" required maxLength={254} value={email} aria-describedby="check-mail-help" onChange={(e) => setEmail(e.target.value)} />
            <button type="submit" className="btn" disabled={busy || sending}>{sending ? 'Đang gửi…' : 'Gửi'}</button>
          </div>
          <p className="help-line" id="check-mail-help">Địa chỉ chỉ dùng để gửi thư này, VNeGov không lưu lại.</p>
        </form>
      )}
      {canEmail && <div role="status">{sentTo && <p className="check-mail-result">{`Đã gửi tới ${sentTo}. Chưa thấy thư thì xem hộp thư rác.`}</p>}</div>}
      {canEmail && failure && <p className="check-mail-result check-mail-error" role="alert">{failure} Bạn có thể thử lại hoặc bấm In phiếu.</p>}
    </section>
  )
}
