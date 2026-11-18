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
import { FileText, SidebarSimple } from '@phosphor-icons/react'

/**
 * The left column of Hỏi đáp (wide screens only): the papers read, the questions asked (each a link to its turn, the one being read
 * marked) and the codes of this session. `current` is the id of that turn, or null; a sheet's `name` is its procedure's. `onShow(id)`
 * brings a turn up in the conversation, which a plain `#m-` jump would put flush against the top edge. `folded` leaves only the
 * button that `onFold` toggles.
 */
export default function SessionPanel({ turns, papers, sheets, sent, current, onShow, folded, onFold }) {
  const hasCodes = sheets.length + sent.length > 0
  return (
    <aside className="ask-side-left" aria-label="Trong phiên này">
      <div className="ask-side-head">
        <button type="button" className="ask-fold" aria-expanded={!folded} aria-label={folded ? 'Mở cột phiên' : 'Thu gọn cột phiên'} onClick={onFold}>
          <SidebarSimple aria-hidden="true" />
        </button>
      </div>
      {!folded && (<>
      {(papers.length > 0 || turns.length > 0) && (
        <section className="ask-side-block" aria-labelledby="side-session">
          <h2 id="side-session">Trong phiên này</h2>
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
          {turns.length > 0 && (
            <div className="ask-side-group">
              <h3>Đã hỏi</h3>
              <ul className="ask-side-list">
                {turns.map((t) => (
                  <li key={t.id}>
                    <a className="ask-side-turn" href={`#m-${t.id}`} aria-current={t.id === current ? 'true' : undefined}
                      onClick={onShow && ((e) => {
                        // A new tab, a new window or a download of the link is the browser's own, so the click is left alone.
                        if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
                        e.preventDefault()
                        onShow(t.id)
                      })}>
                      <span className="ask-side-n">{t.n}</span>
                      <span className="ask-side-q">{t.label}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
      <section className="ask-side-block" aria-labelledby="side-codes">
        <h2 id="side-codes">Mã của bạn</h2>
        {hasCodes ? (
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
        ) : (
          <p className="ask-side-empty">Khi bạn lập phiếu chuẩn bị hoặc gửi câu hỏi cho Sở, mã sẽ hiện ở đây.</p>
        )}
      </section>
      </>)}
    </aside>
  )
}
