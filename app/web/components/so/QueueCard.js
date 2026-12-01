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
import { ChatCircleText, Check, ClockCountdown, Sparkle, User, UsersThree } from '@phosphor-icons/react'
import { rowNote, SOURCE_LABEL, waitLabel, wroteNote } from '../../lib/queue.js'
import DueChip from './DueChip.js'

// The chip that says where the question stands, beyond the lane it sits in.
function StateChip({ row }) {
  const note = rowNote(row)
  if (note === 'Người dân đã trả lời') return <span className="chip" data-tone="info"><ChatCircleText aria-hidden="true" />{note}</span>
  if (note === 'Hết hạn chờ') return <span className="chip" data-tone="warn"><ClockCountdown aria-hidden="true" />{note}</span>
  if (note) return <span className="chip" data-tone="warn"><ChatCircleText aria-hidden="true" />{note}</span>
  if (wroteNote(row)) return <span className="chip"><ChatCircleText aria-hidden="true" />{wroteNote(row)}</span>
  if (row.status === 'cho-duyet') return <span className="chip" data-tone="ok"><Check weight="bold" aria-hidden="true" />Đã trình</span>
  return null
}

/**
 * One item of the queue (DESIGN.md section 5, Queue card): the title, who drafts it and how long it has waited, then its chips on
 * one row. `mine` (the signed-in officer drafts it) draws the 3px bar; `selected` marks the card whose pane is open.
 */
export default function QueueCard({ row, now, me, selected, onOpen }) {
  const mine = Boolean(me && row.draftedBy && row.draftedBy === me)
  const drafter = row.draftedBy ? (mine ? 'Bạn soạn' : `Người soạn: ${row.draftedBy}`) : 'Chưa có người soạn'
  return (
    <button type="button" className="queue-card" data-mine={mine ? '' : undefined} aria-current={selected ? 'true' : undefined} onClick={() => onOpen(row)}>
      <span className="queue-card-title">{row.question}</span>
      <span className="queue-card-line">
        <span className="queue-card-code">{row.code}</span>
        <span>{drafter}</span>
        {waitLabel(row.createdAt, now) && <span>{waitLabel(row.createdAt, now)}</span>}
        <span className="queue-card-source">{row.source === 'tro-ly' ? <Sparkle aria-hidden="true" /> : <User aria-hidden="true" />}{SOURCE_LABEL[row.source]}</span>
      </span>
      <span className="queue-card-meta">
        {row.status !== 'cho-dan' && <DueChip dueAt={row.dueAt} now={now} />}
        <StateChip row={row} />
        {row.similarCount > 0 && <span className="chip" data-tone="info"><UsersThree aria-hidden="true" />{row.similarCount} câu giống</span>}
      </span>
    </button>
  )
}
