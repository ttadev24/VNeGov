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
import { useEffect, useId, useRef, useState } from 'react'
import { ShareNetwork, X } from '@phosphor-icons/react'
import { rowNote, STATUS_FILTER } from '../../../../lib/queue.js'
import Compose from './Compose.js'

/**
 * The right pane of the desk (DESIGN.md section 5, Deadline desk): the citizens' questions of one cluster as bubbles, with no
 * address, then the answer slip of the selected one, which is the drafting screen embedded, so every save, submit and return
 * keeps its one flow and its role guards. `rows` are the cluster's open questions in its order; onDone runs after the selected
 * question moved on, onClose when the officer closes the pane. "Phân phát" is drawn only when onAttach is given.
 */
export default function ClusterPane({ card, rows, me, onClose, onDone, onAttach }) {
  const titleId = useId()
  const heading = useRef(null)
  const [picked, setPicked] = useState(card.representative.id)
  // Each move of the question reads the slip afresh, so it shows where the question stands now.
  const [version, setVersion] = useState(0)
  // A question that left the queue leaves the pane with it; the first one still in the cluster is shown.
  const selected = rows.find((r) => r.id === picked) ?? rows[0] ?? null

  useEffect(() => { heading.current?.focus({ preventScroll: true }) }, [])

  const moved = () => {
    setVersion((v) => v + 1)
    onDone?.()
  }

  return (
    <section className="card cluster-pane" aria-labelledby={titleId}>
      <div className="cluster-pane-head">
        <div>
          <h2 id={titleId} ref={heading} tabIndex={-1}>Cụm câu hỏi</h2>
          <p className="so-note">{card.people} người hỏi</p>
        </div>
        <button type="button" className="btn btn-ghost" aria-label="Đóng cụm" onClick={onClose}><X aria-hidden="true" />Đóng</button>
      </div>
      {onAttach && me.isCv && card.knowledge && (
        <p><button type="button" className="btn" onClick={() => onAttach(card)}><ShareNetwork aria-hidden="true" />Phân phát {card.knowledge.id}</button></p>
      )}
      <ul className="cluster-bubbles" aria-label="Câu hỏi của người dân">
        {rows.map((row) => {
          const current = row.id === selected?.id
          return (
            <li key={row.id}>
              <button type="button" className="cluster-bubble" aria-pressed={current} onClick={() => setPicked(row.id)}>
                <span className="cluster-bubble-text">{row.question}</span>
                <span className="cluster-bubble-line">
                  <span className="queue-card-code">{row.code}</span>
                  <span>{rowNote(row) || STATUS_FILTER[row.status]}</span>
                  {current && <b>Đang xem</b>}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      {selected
        ? <div className="answer-slip"><Compose key={`${selected.id}:${version}`} id={selected.id} embedded onDone={moved} /></div>
        : <p className="so-empty">Các câu của cụm này đã rời hàng việc.</p>}
    </section>
  )
}
