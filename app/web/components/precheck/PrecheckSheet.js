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
import Sheet from '../paper/Sheet.js'

// The marks of the sheet have three degrees; the citizen's own correction is a kept mark with the words "đã sửa".
const MARK = { ai: 'ai', kept: 'kept', edited: 'kept' }
const SAID = { empty: 'đang trống', ai: 'đã điền, chờ bạn xác nhận', kept: 'đã xác nhận', edited: 'đã sửa' }

/**
 * The citizen's copy of the declaration (DESIGN.md section 5, Sheet): the only file that imports Sheet. `rows` come from sheetRows and
 * answerRows ({ id, label, value, state, note, required? }); onPick(id) says which line was chosen. Beside the picture, a list of the
 * lines in words (label, value, state) is what a screen reader walks.
 */
export default function PrecheckSheet({ rows, title, size = 'small', selected = null, onPick }) {
  const cells = rows.map((r) => ({ id: r.id, label: r.label, type: 'text', required: r.required === true, mark: MARK[r.state], edited: r.state === 'edited' }))
  const values = Object.fromEntries(rows.map((r) => [r.id, r.value]))
  return (
    <div className="precheck-sheet" data-size={size}>
      <Sheet mode="citizen" title={title} cells={cells} values={values} sample={false} selected={selected} onSelect={onPick} />
      <ul role="list" className="sr-only">
        {rows.map((r) => <li key={r.id}>{`${r.label}: ${r.value || 'chưa có'}, ${SAID[r.state]}${r.note ? `, ${r.note}` : ''}`}</li>)}
      </ul>
    </div>
  )
}
