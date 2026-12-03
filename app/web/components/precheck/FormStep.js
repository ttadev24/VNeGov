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
import { Check } from '@phosphor-icons/react'
import { cellProblem } from '../../lib/precheckForm.js'
import { MarkAi } from '../paper/Marks.js'

const MAX_TEXT = 200
const STATE_WORDS = { empty: 'Trống', ai: 'Chờ bạn xác nhận', kept: 'Đã xác nhận', edited: 'Đã sửa' }
const STATE_TONE = { empty: 'muted', ai: 'warn', kept: 'ok', edited: 'info' }

/** The editor of one cell: what is typed is kept as it is right, and a value the server would refuse is never sent. */
function CellEditor({ field, row, dispatch, focus, onConfirm }) {
  const id = useId()
  const [draft, setDraft] = useState(row.value)
  const [problem, setProblem] = useState('')
  const box = useRef(null)
  useEffect(() => { if (focus) box.current?.focus() }, [focus])
  // A value that arrives from outside (a paper confirmed, the AI) shows at once while the citizen is not typing.
  useEffect(() => { if (document.activeElement !== box.current) { setDraft(row.value); setProblem('') } }, [row.value])

  function change(value) {
    setDraft(value)
    const wrong = cellProblem(field, value)
    setProblem(wrong)
    if (!wrong) dispatch({ type: 'editField', field: field.id, value })
  }

  const described = [problem && `${id}-problem`, `${id}-help`].filter(Boolean).join(' ')
  return (
    <div className="precheck-editor">
      <label htmlFor={id}>{field.label}</label>
      {field.type === 'choice' ? (
        <select id={id} ref={box} value={draft} aria-describedby={described} onChange={(e) => change(e.target.value)}>
          <option value="">Chọn một mục</option>
          {field.options.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      ) : (
        <input id={id} ref={box} value={draft} maxLength={MAX_TEXT} autoComplete="off" inputMode={field.type === 'date' ? 'numeric' : undefined} placeholder={field.type === 'date' ? '12/03/1990' : undefined} aria-invalid={problem ? true : undefined} aria-describedby={described} onChange={(e) => change(e.target.value)} />
      )}
      {problem && <p className="precheck-problem" id={`${id}-problem`} role="alert">{problem}</p>}
      <p className="help-line" id={`${id}-help`}>{field.required ? 'Ô bắt buộc.' : 'Ô này không bắt buộc.'}</p>
      {row.state === 'ai' && <button type="button" className="btn" onClick={() => { dispatch({ type: 'confirmField', field: field.id }); onConfirm() }}><Check aria-hidden="true" />Đúng<span className="sr-only">, giữ giá trị {field.label}</span></button>}
    </div>
  )
}

/**
 * The list of the cells of the declaration with "Còn N ô" (DESIGN.md section 5, Form step). A cell opens in place: "Đúng" for a value
 * proposed by a paper or the AI, or the box to type in. The source of a value stands under the cell.
 */
export default function FormStep({ fields, rows, left, selected, onSelect, dispatch, focusSelected }) {
  const waiting = rows.filter((r) => r.state === 'ai').length
  // "Đúng" removes its own button: the focus goes on to the next cell still open, or to the heading when none is.
  const confirmed = (i) => {
    const following = rows.findIndex((r, j) => j > i && (r.state === 'empty' || r.state === 'ai'))
    if (following < 0) document.getElementById('precheck-left')?.focus()
    onSelect(following < 0 ? null : fields[following].id)
  }
  return (
    <div className="precheck-form">
      <h3 className="precheck-left" id="precheck-left" tabIndex={-1}>{left === 0 ? 'Đã đủ các ô bắt buộc' : `Còn ${left} ô`}</h3>
      {waiting > 1 && (
        <button type="button" className="btn" onClick={() => { dispatch({ type: 'confirmAll' }); onSelect(null) }}>
          <Check aria-hidden="true" />Giữ tất cả ô đã điền<span className="sr-only">{`, ${waiting} ô đang chờ bạn xác nhận`}</span>
        </button>
      )}
      <ul className="precheck-cells" aria-label="Các ô của tờ khai">
        {fields.map((field, i) => {
          const row = rows[i]
          const open = selected === field.id
          return (
            <li key={field.id} data-state={row.state} data-open={open ? '' : undefined}>
              <button type="button" className="precheck-cell" aria-expanded={open} onClick={() => onSelect(open ? null : field.id)}>
                <span className="precheck-cell-label">{field.label}{field.required ? ' *' : ''}</span>
                <span className="precheck-cell-value">{row.state === 'ai' ? <MarkAi>{row.value}</MarkAi> : row.value || 'Chưa có'}</span>
                <span className="chip" data-tone={STATE_TONE[row.state]}>{STATE_WORDS[row.state]}</span>
              </button>
              {row.note && <p className="precheck-note">{row.note}</p>}
              {open && <CellEditor field={field} row={row} dispatch={dispatch} focus={focusSelected} onConfirm={() => confirmed(i)} />}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
