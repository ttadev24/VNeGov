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
import { useId } from 'react'
import { Eye, Pause, ShareNetwork, UsersThree } from '@phosphor-icons/react'
import { MarkAi } from '../paper/Marks.js'
import DueChip from './DueChip.js'

/**
 * One card of the desk (DESIGN.md section 5, Deadline desk): the representative question cut to two lines, how many people ask,
 * the nearest deadline ("Tạm dừng" when every question waits for the citizen) and the approved entry that may answer it.
 * `card` is one of deskCards, plus `fresh` (draw the Reveal motion) and `selected` (its pane is open). "Phân phát" is drawn only
 * for a specialist (`canAttach`) when an entry is near and onAttach is given.
 */
export default function ClusterCard({ card, now, canAttach, onOpen, onAttach }) {
  const titleId = useId()
  const { knowledge } = card
  return (
    <li className="cluster-card" data-cluster={card.id} data-wide={card.wide ? '' : undefined} data-reveal={card.fresh ? '' : undefined}
      aria-current={card.selected ? 'true' : undefined}>
      <h3 id={titleId} className="cluster-card-title">{card.representative.question}</h3>
      <p className="cluster-card-meta">
        <span className="cluster-card-people"><UsersThree aria-hidden="true" />{card.people} người hỏi</span>
        {card.dueAt ? <DueChip dueAt={card.dueAt} now={now} /> : <span className="chip"><Pause aria-hidden="true" />Tạm dừng</span>}
      </p>
      {knowledge && <p className="cluster-card-hint"><MarkAi>{knowledge.id} có thể trả lời cụm này</MarkAi></p>}
      <div className="cluster-card-actions">
        <button type="button" className="btn cluster-open" aria-describedby={titleId} onClick={() => onOpen(card)}><Eye aria-hidden="true" />Xem cụm</button>
        {canAttach && knowledge && onAttach && (
          <button type="button" className="btn" aria-describedby={titleId} onClick={() => onAttach(card)}><ShareNetwork aria-hidden="true" />Phân phát {knowledge.id}</button>
        )}
      </div>
    </li>
  )
}
