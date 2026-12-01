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
import { useId } from 'react'
import { SENDER } from '../../lib/clarifyView.js'
import { fmtDateTime } from '../../lib/helpers.js'

// "Hoàn cảnh" of a question sent from a pre-check file: the answered questions, then each other case and each unknown paper.
function Situation({ precheck, facts }) {
  const id = useId()
  return (
    <section className="so-situation" aria-labelledby={id}>
      <h3 id={id}>Hoàn cảnh</h3>
      <dl className="so-dl">
        {facts.map((f) => <div key={`f:${f.id}`}><dt>{f.question}</dt><dd>{f.label}</dd></div>)}
        {precheck.others.map((o) => <div key={`o:${o.id}`} className="so-other"><dt>{o.question}</dt><dd>Trường hợp khác: {o.text}</dd></div>)}
      </dl>
      {precheck.papers.map((name, i) => <p key={i}>Giấy máy chưa biết loại: {name}</p>)}
    </section>
  )
}

/**
 * The exchange with the citizen, read-only: one row per message with its sender, its time and the choices the department offered,
 * then the facts the citizen's choices recorded. `title` heads it in the Clarify pane and on the drafting screen; inside a folded
 * group the group carries the title instead. A question from a pre-check file (`precheck`) shows "Hoàn cảnh" first, which then
 * holds the facts; `messages` null draws no exchange under it.
 */
export default function Exchange({ messages = [], facts = [], title, precheck }) {
  const thread = messages && (
    <div className="clarify-exchange">
      {title && <h3>{title}</h3>}
      {messages.length === 0
        ? <p className="so-empty">Chưa có tin nào giữa Sở và người dân.</p>
        : (
          <ol className="so-thread" aria-label="Trao đổi với người dân">
            {messages.map((m, i) => (
              <li key={i} className="so-msg" data-from={m.from}>
                <small>{SENDER[m.from]} · <time dateTime={m.at}>{fmtDateTime(m.at)}</time></small>
                {m.text}
                {m.options?.length > 0 && (
                  <ul className="clarify-options" aria-label="Các lựa chọn Sở đưa ra">
                    {m.options.map((o) => <li key={o.value} className="chip">{o.label}</li>)}
                  </ul>
                )}
              </li>
            ))}
          </ol>
        )}
      {!precheck && facts.length > 0 && (
        <>
          <p className="so-label">Dữ kiện đã ghi từ lựa chọn của người dân</p>
          <dl className="so-dl">
            {facts.map((f) => <div key={f.id}><dt>{f.question}</dt><dd>{f.label}</dd></div>)}
          </dl>
        </>
      )}
    </div>
  )
  if (!precheck) return thread
  return (
    <>
      <Situation precheck={precheck} facts={facts} />
      {thread}
    </>
  )
}
