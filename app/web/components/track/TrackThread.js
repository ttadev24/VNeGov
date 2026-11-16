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
import { ArrowUp, PencilSimple } from '@phosphor-icons/react'
import { fmtDateTime } from '../../lib/helpers.js'
import { REPLY_REMINDER } from '../../lib/trackView.js'
import { MAX_REPLY, SendError } from './HolderCard.js'

/**
 * The whole exchange with the Sở (DESIGN.md section 5, Exchange), always in full; the Sở's choices are not repeated here.
 * "Viết thêm cho Sở" opens a box in place while the question takes messages, except while the Sở waits for an answer: the holder
 * card holds the one box then. send(text) resolves to null once sent, or to { message, retry } when it was not.
 */
export default function TrackThread({ view, send, sending }) {
  const [writing, setWriting] = useState(false)
  const [text, setText] = useState('')
  const [error, setError] = useState(null)
  const box = useRef(null)
  const opener = useRef(null)
  const canWrite = view.canWrite && view.holder !== 'cho-ban'
  useEffect(() => { if (writing) box.current?.focus() }, [writing])
  if (!view.messages.length && !canWrite) return null

  async function submit(e) {
    e?.preventDefault()
    const body = text.trim()
    if (!body || sending) return
    const failed = await send(body)
    setError(failed)
    if (failed) return
    setText('')
    setWriting(false)
    // The box is gone: the focus goes back to the button that opened it.
    requestAnimationFrame(() => opener.current?.focus())
  }

  const count = view.messages.length
  return (
    <section className="track-thread" aria-labelledby="h-thread">
      <h2 id="h-thread">{count ? `Trao đổi với Sở (${count})` : 'Trao đổi với Sở'}</h2>
      {count > 0 && (
        <ul aria-labelledby="h-thread">
          {view.messages.map((m, i) => (
            <li key={i}>
              <span className="track-thread__who"><b>{m.from === 'so' ? 'Sở' : 'Bạn'}</b> <time dateTime={m.at}>{fmtDateTime(m.at)}</time></span>
              <p>{m.text}</p>
            </li>
          ))}
        </ul>
      )}
      {canWrite && !writing && <button ref={opener} type="button" className="btn" onClick={() => setWriting(true)}><PencilSimple aria-hidden="true" />Viết thêm cho Sở</button>}
      {canWrite && writing && (
        <form className="track-reply" onSubmit={submit}>
          <label htmlFor="more">Viết thêm cho Sở</label>
          <textarea id="more" ref={box} rows={3} value={text} maxLength={MAX_REPLY} aria-describedby="more-help" onChange={(e) => setText(e.target.value)} />
          <p id="more-help" className="help-line">{REPLY_REMINDER}</p>
          <div className="track-line">
            <button type="submit" className="btn btn-primary" disabled={sending || !text.trim()} aria-busy={sending}><ArrowUp aria-hidden="true" />Gửi</button>
            <button type="button" className="btn btn-ghost" onClick={() => { setWriting(false); setError(null) }}>Thôi</button>
          </div>
          <SendError error={error} kept="Điều bạn viết vẫn còn trong ô." onRetry={submit} />
        </form>
      )}
    </section>
  )
}
