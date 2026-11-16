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
import Link from 'next/link'
import { ArrowUp, ChatCircleDots } from '@phosphor-icons/react'
import MicButton from '../MicButton.js'
import ErrorBlock from '../ui/ErrorBlock.js'
import { holderText, holderTone, REPLY_REMINDER } from '../../lib/trackView.js'

export const MAX_REPLY = 1000

/** A send that failed: with "Thử lại" when trying again may pass, as one line when the server refused it (or the question moved on). */
export function SendError({ error, kept, onRetry }) {
  if (!error) return null
  return error.retry ? <ErrorBlock message={error.message} kept={kept} onRetry={onRetry} /> : <p className="error" role="alert">{error.message}</p>
}

/**
 * "Who holds my question?" (DESIGN.md section 5, Holder card): one sentence, the first block of the page. While the Sở waits for
 * the citizen, the card also holds its question, one button per choice (sent as a choice, the only answer that becomes a fact)
 * and the typed box, whose "Gửi" is the page's one primary button. A closed question gives the reason and "Gửi câu hỏi mới".
 * reply is { text, setText, sendText(), choose(value), sending, error, retry(), note, setNote, headingRef, boxRef }, kept by the
 * page: headingRef lets it move the focus to the sentence after an answer, boxRef to the box.
 */
export default function HolderCard({ view, reply }) {
  // The box is there whenever the Sở waits, even if its message was purged; the question and choices come with the message.
  const asking = view.holder === 'cho-ban'
  const options = view.ask?.options ?? []
  return (
    <section className="card track-holder" data-tone={holderTone(view)} aria-labelledby="h-holder">
      <h2 id="h-holder" ref={reply.headingRef} tabIndex={-1} className="track-holder__title">{holderText(view)}</h2>
      {view.holder === 'da-dong' && (
        <>
          {view.closedReason && <p>Lý do: {view.closedReason}</p>}
          <Link className="btn btn-primary" href="/hoi-dap"><ChatCircleDots aria-hidden="true" />Gửi câu hỏi mới</Link>
        </>
      )}
      {asking && (
        <>
          {view.ask && <p className="track-holder__ask">{view.ask.text}</p>}
          {options.length > 0 && (
            <ul className="track-choices" aria-label="Các lựa chọn">
              {options.map((o) => (
                <li key={o.value}><button type="button" className="btn" disabled={reply.sending} onClick={() => reply.choose(o.value)}>{o.label}</button></li>
              ))}
            </ul>
          )}
          <form className="track-reply" onSubmit={(e) => { e.preventDefault(); reply.sendText() }}>
            <label htmlFor="reply">{options.length > 0 ? 'Hoặc gõ câu trả lời' : 'Câu trả lời của bạn'}</label>
            <div className="track-line">
              <input id="reply" ref={reply.boxRef} value={reply.text} maxLength={MAX_REPLY} autoComplete="off" aria-describedby="reply-help" onChange={(e) => reply.setText(e.target.value)} />
              <MicButton disabled={reply.sending} onStatus={reply.setNote} onText={(heard) => reply.setText(heard.slice(0, MAX_REPLY))} />
              <button type="submit" className="btn btn-primary" disabled={reply.sending || !reply.text.trim()} aria-busy={reply.sending}><ArrowUp aria-hidden="true" />Gửi</button>
            </div>
            <p id="reply-help" className="help-line">{REPLY_REMINDER}</p>
            {reply.note && <p className="mic-note" role="status">{reply.note}</p>}
          </form>
        </>
      )}
      {/* Outside the box: a reply refused because the question moved on is still said once the box is gone. */}
      <SendError error={reply.error} kept={asking ? 'Câu trả lời của bạn vẫn còn trong ô.' : ''} onRetry={reply.retry} />
    </section>
  )
}
