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
import { Sparkle, User, UsersThree } from '@phosphor-icons/react'
import { rowNote, SOURCE_LABEL, STATUS_FILTER, waitLabel, wroteNote } from '../../lib/queue.js'
import DueChip from './DueChip.js'

// The words carry the status; the tone only repeats it (DESIGN.md section 5, Queue table). A question in the clarification stage
// reads where it stands there, and its tone follows those words, not the status.
const STATUS_TONE = { moi: 'info', 'cho-duyet': 'ok' }
const NOTE_TONE = { 'Người dân đã trả lời': 'info', 'Hết hạn chờ': 'warn', 'Chờ người dân trả lời': 'warn' }

/**
 * The queue as one table (DESIGN.md section 5, Queue table): `rows` already sorted and filtered. The title is the row's one button
 * and opens the question as a queue card does; `me` marks the officer's own rows, `selectedId` the row whose pane is open.
 */
export default function QueueTable({ rows, now, me, selectedId, onOpen, empty }) {
  if (rows.length === 0) return <div className="queue-table-wrap"><p className="queue-table-empty">{empty}</p></div>
  return (
    <div className="queue-table-wrap">
      {/* Explicit roles: below 640px the cells are blocks, and Chromium drops the table semantics of a table drawn that way. */}
      <table className="queue-table" role="table" aria-label="Danh sách câu hỏi">
        <thead role="rowgroup">
          <tr role="row">
            <th role="columnheader" scope="col">Câu hỏi</th>
            <th role="columnheader" scope="col">Trạng thái</th>
            <th role="columnheader" scope="col">Hạn trả lời</th>
            <th role="columnheader" scope="col">Người soạn</th>
            <th role="columnheader" scope="col">Đã chờ</th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map((row) => {
            const mine = Boolean(me && row.draftedBy && row.draftedBy === me)
            const selected = row.id === selectedId
            return (
              <tr key={row.id} role="row" data-mine={mine ? '' : undefined} data-selected={selected ? '' : undefined}>
                <td role="cell" data-label="Câu hỏi">
                  <button type="button" className="queue-table-open" aria-current={selected ? 'true' : undefined} onClick={() => onOpen(row)}>{row.question}</button>
                  <span className="queue-table-line">
                    <span className="queue-card-code">{row.code}</span>
                    <span className="queue-card-source">{row.source === 'tro-ly' ? <Sparkle aria-hidden="true" /> : <User aria-hidden="true" />}{SOURCE_LABEL[row.source]}</span>
                  </span>
                  {row.similarCount > 0 && <span className="chip" data-tone="info"><UsersThree aria-hidden="true" />{row.similarCount} câu giống</span>}
                </td>
                <td role="cell" data-label="Trạng thái">
                  <span className="queue-table-chips">
                    {rowNote(row)
                      ? <span className="chip" data-tone={NOTE_TONE[rowNote(row)]}>{rowNote(row)}</span>
                      : <span className="chip" data-tone={STATUS_TONE[row.status]}>{STATUS_FILTER[row.status]}</span>}
                    {wroteNote(row) && <span className="chip">{wroteNote(row)}</span>}
                  </span>
                </td>
                <td role="cell" data-label="Hạn trả lời">{row.status === 'cho-dan' ? <span className="queue-table-none">Tạm dừng</span> : <DueChip dueAt={row.dueAt} now={now} />}</td>
                <td role="cell" data-label="Người soạn">{row.draftedBy ? (mine ? 'Bạn' : row.draftedBy) : <span className="queue-table-none">Chưa có</span>}</td>
                <td role="cell" data-label="Đã chờ" className="queue-table-num">{waitLabel(row.createdAt, now).replace(/^Chờ /, '') || <span className="queue-table-none">Không rõ</span>}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
