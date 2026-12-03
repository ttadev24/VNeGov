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
import { ChatCircleText, PencilSimpleLine, SealCheck, Sparkle, Tray, User, UsersThree } from '@phosphor-icons/react'
import { rowNote, SOURCE_LABEL, STATUS_FILTER, waitLabel, wroteNote } from '../../lib/queue.js'
import { receivedAt } from '../../lib/queueList.js'
import DueChip from './DueChip.js'

// The words carry the status; the tone and the icon only repeat it (DESIGN.md section 5, Queue table). A question in the
// clarification stage reads where it stands there, and its tone follows those words, not the status.
const STATUS_TONE = { moi: 'info', 'cho-duyet': 'ok' }
const STATUS_ICON = { moi: Tray, 'dang-soan': PencilSimpleLine, 'cho-duyet': SealCheck }
// In the table the source is one word, so it shares a line with the similar-questions chip; the drafting screen names it in full.
const SOURCE_SHORT = { 'tro-ly': 'Trợ lý', 'nguoi-dan': 'Người dân', 'tien-kiem': 'Tiền kiểm' }
const NOTE_TONE = { 'Người dân đã trả lời': 'info', 'Hết hạn chờ': 'warn', 'Chờ người dân trả lời': 'warn' }

function StatusChip({ row }) {
  const note = rowNote(row)
  if (note) return <span className="chip" data-tone={NOTE_TONE[note]}><ChatCircleText aria-hidden="true" />{note}</span>
  const Icon = STATUS_ICON[row.status]
  return <span className="chip" data-tone={STATUS_TONE[row.status]}>{Icon && <Icon aria-hidden="true" />}{STATUS_FILTER[row.status]}</span>
}

/**
 * The queue as one table (DESIGN.md section 5, Queue table): `rows` already sorted, filtered and paged. The title is the row's one
 * button and opens the question as a queue card does; it covers the whole row, so the action pill of the last column (`act`, what
 * opening does, such as "Tiếp nhận") answers a click too without a second stop for the keyboard, and describes the button. `me` marks the officer's own rows,
 * `selectedId` the row whose pane is open. Without `act` the table has no action column.
 */
export default function QueueTable({ rows, now, me, selectedId, onOpen, empty, act }) {
  if (rows.length === 0) return <div className="queue-table-wrap"><p className="queue-table-empty">{empty}</p></div>
  return (
    <div className="queue-table-wrap">
      {/* Explicit roles: below 800px of table the cells are blocks, and Chromium drops the table semantics of a table drawn that way. */}
      <table className="queue-table" role="table" aria-label="Danh sách câu hỏi" data-list="">
        <thead role="rowgroup">
          <tr role="row">
            <th role="columnheader" scope="col">Mã</th>
            <th role="columnheader" scope="col">Câu hỏi</th>
            <th role="columnheader" scope="col">Hạn trả lời</th>
            <th role="columnheader" scope="col">Trạng thái</th>
            <th role="columnheader" scope="col">Tiếp nhận</th>
            {act && <th role="columnheader" scope="col" className="queue-table-act">Thao tác</th>}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map((row) => {
            const mine = Boolean(me && row.draftedBy && row.draftedBy === me)
            const selected = row.id === selectedId
            const drafter = row.draftedBy ? (mine ? 'Bạn soạn' : `Người soạn: ${row.draftedBy}`) : ''
            const waited = waitLabel(row.createdAt, now)
            return (
              <tr key={row.id} role="row" data-mine={mine ? '' : undefined} data-selected={selected ? '' : undefined} data-status={row.status}>
                <td role="cell" data-label="Mã" className="queue-table-code">{row.code}</td>
                <td role="cell" data-label="Câu hỏi">
                  <button type="button" className="queue-table-open" aria-current={selected ? 'true' : undefined} aria-describedby={act ? `act-${row.id}` : undefined} onClick={() => onOpen(row)}>{row.question}</button>
                  <span className="queue-table-line">
                    <span className="queue-card-source" title={SOURCE_LABEL[row.source]}>{row.source === 'tro-ly' ? <Sparkle aria-hidden="true" /> : <User aria-hidden="true" />}{SOURCE_SHORT[row.source] ?? SOURCE_LABEL[row.source]}</span>
                    {drafter && <span className="queue-table-drafter">{drafter}</span>}
                    {row.similarCount > 0 && <span className="chip" data-tone="info"><UsersThree aria-hidden="true" />{row.similarCount} câu giống</span>}
                    {wroteNote(row) && <span className="chip">{wroteNote(row)}</span>}
                  </span>
                </td>
                <td role="cell" data-label="Hạn trả lời">{row.status === 'cho-dan' ? <span className="chip" data-tone="muted">Tạm dừng</span> : <DueChip dueAt={row.dueAt} now={now} />}</td>
                <td role="cell" data-label="Trạng thái"><StatusChip row={row} /></td>
                <td role="cell" data-label="Tiếp nhận" className="queue-table-num">
                  <span className="queue-table-when">
                    {receivedAt(row.createdAt) || <span className="queue-table-none">Không rõ</span>}
                    {waited && <small>{waited}</small>}
                  </span>
                </td>
                {act && <td role="cell" className="queue-table-act"><span id={`act-${row.id}`} className="queue-act" data-act={act(row)} aria-hidden="true">{act(row)}</span></td>}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
