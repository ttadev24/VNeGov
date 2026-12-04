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
import Link from 'next/link'
import { ArrowClockwise, ArrowUp, ChatCircleDots, Headset, PencilSimpleLine, SealCheck, Tray, User, UsersThree, XCircle } from '@phosphor-icons/react'
import MicButton from '../MicButton.js'
import ErrorBlock from '../ui/ErrorBlock.js'
import { fmtDateTime } from '../../lib/helpers.js'
import { exchangeOf, holderRole, holderSub, holderText, isEnded, reasonLine, REPLY_REMINDER, ROLE_LABEL } from '../../lib/trackView.js'

export const MAX_REPLY = 1000

const ROLES = ['ban', 'chuyen-vien', 'lanh-dao']

/** The strip of the three roles, the one that holds the question marked (words and a dark pill, never a colour of the state); not drawn once the question is over. `large` calls the citizen "Bác". */
export function RoleStrip({ view, large }) {
  if (isEnded(view)) return null
  const holder = holderRole(view)
  return (
    <ol className="track-roles" aria-label="Ai đang giữ câu hỏi">
      {ROLES.map((role) => (
        <li key={role} aria-current={role === holder ? 'true' : undefined}><span>{large && role === 'ban' ? 'Bác' : ROLE_LABEL[role]}</span></li>
      ))}
    </ol>
  )
}

// The three roles as the cards of "Ai đang giữ câu hỏi" (the design team's Theo dõi mockup), the holder's card marked.
const ROLE_LOOK = {
  ban: { Icon: User, text: 'Gửi câu hỏi, trả lời khi Sở hỏi lại' },
  'chuyen-vien': { Icon: Headset, text: 'Soạn câu trả lời' },
  'lanh-dao': { Icon: UsersThree, text: 'Duyệt câu trả lời' },
}

export function RoleCards({ view }) {
  if (isEnded(view)) return null
  const holder = holderRole(view)
  return (
    <section className="track-roles-sec" aria-labelledby="h-roles">
      <h2 id="h-roles" className="sec-title">Ai đang giữ câu hỏi</h2>
      <ol className="track-role-cards" aria-labelledby="h-roles">
        {ROLES.map((role) => {
          const { Icon, text } = ROLE_LOOK[role]
          return (
            <li key={role} aria-current={role === holder ? 'true' : undefined}>
              <Icon aria-hidden="true" />
              <span><b>{ROLE_LABEL[role]}</b><small>{role === holder ? 'Đang giữ câu hỏi' : text}</small></span>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

// The icon and tone of the holder card, by who holds the question.
const HOLDER_LOOK = {
  'cho-ban': { Icon: ChatCircleDots, tone: 'amber' },
  'da-tra-loi': { Icon: SealCheck, tone: 'green' },
  'da-dong': { Icon: XCircle, tone: 'pink' },
  'so-nhan': { Icon: Tray, tone: 'blue' },
}

/** A send that failed: with "Thử lại" when trying again may pass, as one line when the server refused it (or the question moved on). */
export function SendError({ error, kept, onRetry }) {
  if (!error) return null
  return error.retry ? <ErrorBlock message={error.message} kept={kept} onRetry={onRetry} /> : <p className="error" role="alert">{error.message}</p>
}

/**
 * "Who holds my question?" (DESIGN.md section 5, Holder card): the strip of roles and one sentence, the first block of the page.
 * While the Sở waits for the citizen, the card also holds the round and the time of its question, the question, one button per choice (sent as a choice, the only answer that becomes a fact)
 * and the typed box, whose "Gửi" is the page's one primary button. A closed question gives the reason and "Gửi câu hỏi mới".
 * reply is { text, setText, sendText(), choose(value), sending, error, retry(), note, setNote, headingRef, boxRef }, kept by the
 * page: headingRef lets it move the focus to the sentence after an answer, boxRef to the box.
 */
export default function HolderCard({ view, reply, large = false, strip = true }) {
  // The box is there whenever the Sở waits, even if its message was purged; the question and choices come with the message.
  const asking = view.holder === 'cho-ban'
  const options = view.ask?.options ?? []
  // While the Sở waits the "Bước k/n" line gives way to the round, above the question.
  const sub = asking ? '' : holderSub(view)
  const { rounds } = exchangeOf(view)
  const askedAt = fmtDateTime(view.messages?.findLast((m) => m.from === 'so')?.at)
  return (
    <section className="card track-holder" aria-labelledby="h-holder">
      {strip && <RoleStrip view={view} large={large} />}
      {strip ? (
        <>
          <h2 id="h-holder" ref={reply.headingRef} tabIndex={-1} className="track-holder__title">{holderText(view, large ? 'bác' : 'bạn')}</h2>
          {sub && <p className="track-holder__sub">{sub}</p>}
        </>
      ) : (
        <div className="track-holder__top">
          <span className="tile" data-tone={(HOLDER_LOOK[view.holder] ?? { tone: 'amber' }).tone} aria-hidden="true">{(() => { const { Icon } = HOLDER_LOOK[view.holder] ?? { Icon: PencilSimpleLine }; return <Icon /> })()}</span>
          <div>
            <h2 id="h-holder" ref={reply.headingRef} tabIndex={-1} className="track-holder__title">{holderText(view, 'bạn')}</h2>
            {sub && <p className="track-holder__sub">{sub}</p>}
          </div>
          {!isEnded(view) && <span className="chip track-live"><ArrowClockwise aria-hidden="true" />Tự động cập nhật</span>}
        </div>
      )}
      {view.holder === 'da-dong' && (
        <>
          {reasonLine(view) && <p>{reasonLine(view)}</p>}
          <Link className="btn btn-primary" href="/hoi-dap"><ChatCircleDots aria-hidden="true" />Gửi câu hỏi mới</Link>
        </>
      )}
      {asking && (
        <>
          {rounds > 0 && <p className="track-holder__round">{`Lượt hỏi thứ ${rounds}.${askedAt ? ` Sở hỏi lúc ${askedAt}.` : ''}`}</p>}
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
