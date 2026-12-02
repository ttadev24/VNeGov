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
import { useEffect, useId, useRef, useState } from 'react'
import { ShareNetwork, Warning, X } from '@phosphor-icons/react'
import { mayTakeFocus } from '../../../../lib/deskPane.js'
import { rowNote, STATUS_FILTER } from '../../../../lib/queue.js'
import UnsavedConfirm from '../../../../components/so/UnsavedConfirm.js'
import Compose from './Compose.js'

/**
 * The right pane of the desk (DESIGN.md section 5, Deadline desk): the citizens' questions of one cluster as bubbles, with no
 * address, then the answer slip of the picked one, which is the drafting screen embedded, so every save, submit and return keeps
 * its one flow and its role guards. `rows` are the cluster's open questions in its order; `picked` is the question of the slip,
 * kept by the desk (`left` when it has left the queue while its text is unsaved). onPick asks to show another question; `asking`
 * draws the question "the text will be lost" and onAnswer(discard) answers it; onDirty reports unsaved text in the slip; `opened`
 * changes each time a card opens the pane. onDone runs after a question moved on, onClose when the officer closes the pane.
 * "Phân phát" is drawn only when onAttach is given.
 */
export default function ClusterPane({ card, rows, me, picked, left, opened, asking, onAnswer, onPick, onDirty, onClose, onDone, onAttach }) {
  const titleId = useId()
  const heading = useRef(null)
  const slip = useRef(null)
  // Each question that moved on is read afresh in the slip; the count is kept for each question, so a late answer for one never
  // reloads another.
  const [versions, setVersions] = useState({})
  const current = useRef(picked)
  current.current = picked

  useEffect(() => { heading.current?.focus({ preventScroll: true }) }, [opened])

  // A question moved on. The slip that was in the officer's hands has gone or changed under the focus, so the title takes it;
  // a focus elsewhere (the search, a field the officer is typing in) is left where it is.
  const moved = (id, { inPlace = false } = {}) => {
    if (!inPlace) setVersions((v) => ({ ...v, [id]: (v[id] ?? 0) + 1 }))
    if (id === current.current && mayTakeFocus(document.activeElement, document.body, slip.current)) heading.current?.focus()
    onDone?.()
  }

  return (
    <section className="cluster-pane" aria-labelledby={titleId}>
      <div className="cluster-pane-head">
        <div>
          <h2 id={titleId} ref={heading} tabIndex={-1}>Cụm câu hỏi</h2>
          <p className="so-note">{card.people} người hỏi</p>
        </div>
        <button type="button" className="btn btn-ghost" aria-label="Đóng cụm" onClick={onClose}><X aria-hidden="true" />Đóng</button>
      </div>
      {asking && <UnsavedConfirm onDiscard={() => onAnswer(true)} onKeep={() => onAnswer(false)} />}
      {onAttach && me.isCv && card.knowledge && (
        <p><button type="button" className="btn" onClick={() => onAttach(card)}><ShareNetwork aria-hidden="true" />Phân phát {card.knowledge.id}</button></p>
      )}
      {rows.length > 0 && (
        <ul className="cluster-bubbles" aria-label="Câu hỏi của người dân">
          {rows.map((row) => {
            const here = row.id === picked
            return (
              <li key={row.id}>
                <button type="button" className="cluster-bubble" aria-pressed={here} onClick={() => onPick(row.id)}>
                  <span className="cluster-bubble-text">{row.question}</span>
                  <span className="cluster-bubble-line">
                    <span className="queue-card-code">{row.code}</span>
                    <span>{rowNote(row) || STATUS_FILTER[row.status]}</span>
                    {here && <b>Đang xem</b>}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {left && (
        <p className="so-banner" role="status"><Warning aria-hidden="true" />Câu hỏi này đã rời hàng việc, đã được xử lý ở nơi khác. Phần bạn đang gõ vẫn ở dưới đây; hãy chép lại nếu cần trước khi chuyển sang việc khác.</p>
      )}
      <div className="answer-slip" ref={slip}>
        <Compose key={`${picked}:${versions[picked] ?? 0}`} id={picked} embedded onDirty={onDirty} onDone={(how) => moved(picked, how)} />
      </div>
    </section>
  )
}
