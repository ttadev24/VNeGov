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
import { useState } from 'react'
import { MAIL_NOTE } from '../../lib/askParam.js'
import { isEnded } from '../../lib/trackView.js'

const MAX_EMAIL = 254

/**
 * "Nhận email khi Sở trả lời" at the foot of the page (DESIGN.md section 5, Notify by e-mail): drawn only while the question is
 * open and the server sends e-mail. The page never prints the address, only whether there is one. mail.ask(method, email)
 * opens the confirm dialog and resolves to true or false; mail.send('PUT', email) and mail.send('DELETE') resolve to null once done,
 * or to { message } when not.
 */
export default function TrackMail({ view, mail }) {
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (!view.canEmail || isEnded(view)) return null

  async function run(method, address) {
    // Not confirmed: nothing is sent and the address stays in the box.
    if (!(await mail.ask(method, address))) return
    setBusy(true)
    const failed = await mail.send(method, address)
    setBusy(false)
    setError(failed?.message ?? '')
    if (!failed) setEmail('')
  }

  return (
    <section className="track-mail" aria-labelledby="h-mail">
      <h2 id="h-mail">Nhận email khi Sở trả lời</h2>
      {view.hasEmail ? (
        <div className="track-line">
          <p>Bạn đang nhận email về câu hỏi này.</p>
          <button type="button" className="btn" disabled={busy} aria-busy={busy} onClick={() => run('DELETE')}>Ngừng nhận email</button>
        </div>
      ) : (
        <form className="track-reply" onSubmit={(e) => { e.preventDefault(); if (email.trim() && !busy) run('PUT', email.trim()) }}>
          <label htmlFor="track-email">Email (không bắt buộc)</label>
          <div className="track-line">
            <input id="track-email" type="email" inputMode="email" autoComplete="email" spellCheck={false} maxLength={MAX_EMAIL} value={email} aria-describedby="track-email-note" onChange={(e) => setEmail(e.target.value)} />
            <button type="submit" className="btn" disabled={busy || !email.trim()} aria-busy={busy}>Lưu</button>
          </div>
          <p id="track-email-note" className="help-line">{MAIL_NOTE}</p>
        </form>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  )
}
