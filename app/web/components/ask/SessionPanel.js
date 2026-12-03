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
import { CaretRight, ChatCircleText, ChatsCircle, ClockCounterClockwise, FileText, MapPin, Plus, Power, SidebarSimple, Sparkle, Stamp, UsersThree } from '@phosphor-icons/react'

// The icon of each example question, in the order of the page's examples: a ward, a birth, a certified copy, marital status.
const EXAMPLE_ICONS = [MapPin, FileText, Stamp, UsersThree]

/**
 * The left column of Hỏi đáp (wide screens only), after the design team's mockup: the red bar "Phiên hỏi đáp" with the plus button
 * "Cuộc hỏi mới", then under "Lịch sử hỏi đáp" the papers
 * read and the questions asked (each a link to its turn, the one being read marked), the example questions, the codes of this
 * session, and "Kết thúc phiên" at the foot. `current` is the id of the turn being read, or null; a sheet's `name` is its
 * procedure's. `onShow(id)` brings a turn up in the conversation, which a plain `#m-` jump would put flush against the top edge.
 * `folded` leaves only the button that `onFold` toggles; the chat's own bar then shows "Cuộc hỏi mới" and "Kết thúc phiên".
 */
export default function SessionPanel({ turns, papers, sheets, sent, current, onShow, folded, onFold, examples, onAsk, canNew, canEnd, onNew, onEnd }) {
  const hasCodes = sheets.length + sent.length > 0
  return (
    <aside className="ask-side-left" aria-label="Trong phiên này">
      <div className="ask-side-head">
        {!folded && <p className="ask-side-title"><ChatsCircle aria-hidden="true" />Phiên hỏi đáp</p>}
        {!folded && <button type="button" className="ask-side-new" aria-label="Cuộc hỏi mới" title="Cuộc hỏi mới" disabled={!canNew} onClick={onNew}><Plus aria-hidden="true" weight="bold" /></button>}
        <button type="button" className="ask-fold" aria-expanded={!folded} aria-label={folded ? 'Mở cột phiên' : 'Thu gọn cột phiên'} onClick={onFold}>
          <SidebarSimple aria-hidden="true" />
        </button>
      </div>
      {!folded && (<>
      <section className="ask-side-block" aria-labelledby="side-session">
        <h2 id="side-session"><ClockCounterClockwise aria-hidden="true" />Lịch sử hỏi đáp{turns.length > 0 && <span className="ask-side-count" aria-label={`${turns.length} câu đã hỏi`}>{turns.length}</span>}</h2>
        {papers.length > 0 && (
          <div className="ask-side-group">
            <h3>Giấy tờ đã đọc</h3>
            <ul className="ask-side-list">
              {papers.map((p) => (
                <li key={p.source} className="ask-side-paper">
                  <FileText aria-hidden="true" />
                  <span className="ask-side-name">{p.name}</span>
                  <span className="chip" data-tone="ok">Đã xác nhận</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {turns.length > 0 ? (
          <ul className="ask-side-list ask-side-turns" aria-label="Đã hỏi">
            {turns.map((t) => (
              <li key={t.id}>
                <a className="ask-side-turn" href={`#m-${t.id}`} aria-current={t.id === current ? 'true' : undefined}
                  onClick={onShow && ((e) => {
                    // A new tab, a new window or a download of the link is the browser's own, so the click is left alone.
                    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
                    e.preventDefault()
                    onShow(t.id)
                  })}>
                  <ChatCircleText aria-hidden="true" />
                  <span className="ask-side-q">{t.label}</span>
                </a>
              </li>
            ))}
          </ul>
        ) : (
          papers.length === 0 && <p className="ask-side-empty">Câu bạn hỏi trong phiên sẽ hiện ở đây.</p>
        )}
      </section>
      <section className="ask-side-block" aria-labelledby="side-examples">
        <h2 id="side-examples"><Sparkle aria-hidden="true" />Câu hỏi gợi ý</h2>
        <ul className="ask-side-list ask-side-examples">
          {examples.map((e, i) => {
            const Icon = EXAMPLE_ICONS[i] ?? ChatCircleText
            return (
              <li key={e}>
                <button type="button" className="ask-side-example" onClick={() => onAsk(e)}>
                  <Icon aria-hidden="true" /><span>{e}</span><CaretRight aria-hidden="true" />
                </button>
              </li>
            )
          })}
        </ul>
      </section>
      {hasCodes && (
        <section className="ask-side-block" aria-labelledby="side-codes">
          <h2 id="side-codes">Mã của bạn</h2>
          <ul className="ask-side-list">
            {sheets.map((s) => (
              <li key={s.code}>
                <Link className="ask-side-code" href={`/phieu?ma=${encodeURIComponent(s.code)}`}>
                  <span className="ask-side-mono">{s.code}</span>
                  {s.name && <span className="ask-side-note">{s.name}</span>}
                </Link>
              </li>
            ))}
            {sent.map((s) => (
              <li key={s.code}>
                <Link className="ask-side-code" href={`/theo-doi?ma=${encodeURIComponent(s.code)}`}>
                  <span className="ask-side-mono">{s.code}</span>
                  <span className="ask-side-note">Câu hỏi gửi Sở</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <button type="button" className="btn btn-danger ask-side-end" disabled={!canEnd} onClick={onEnd}><Power aria-hidden="true" />Kết thúc phiên</button>
      </>)}
    </aside>
  )
}
