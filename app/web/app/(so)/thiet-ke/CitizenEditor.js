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
import { ArrowDown, ArrowUp, Plus } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import Sheet from '../../../components/paper/Sheet.js'
import { SheetFlip } from '../../../components/paper/SheetFlip.js'
import { FIELD_TYPES } from '../../../lib/helpers.js'
import { afterRemove } from '../../../lib/formBook.js'
import { fieldProblem, toSave } from '../../../lib/reader.js'
import { keyOf, ownId, relabeled, retyped } from './FormParts.js'

const optionsOf = (text) => text.split('\n').map((o) => o.trim()).filter(Boolean)
export const cellsOf = (fields) => fields.map((f, i) => ({ id: `c${i}`, label: f.label || 'Ô chưa đặt nhãn', type: f.type, required: f.required, options: f.options, mark: null }))

// The bar of the chosen cell: what the officer may change, written to the draft at once (the page saves it by itself).
function Bar({ fields, i, move, remove, patch, onRemoved, label }) {
  const f = fields[i]
  const [asking, setAsking] = useState(false)
  const problem = fieldProblem(toSave(f))
  const on = (where) => (problem?.on === where ? `${keyOf(f)}-${where}-error` : undefined)
  return (
    <div className="cell-bar" role="group" aria-label={`Ô đang chọn: ${f.label || 'chưa đặt nhãn'}`}>
      <div className="cell-edit">
        <div className="field">
          <label htmlFor={`fl-${keyOf(f)}`}>Nhãn trường {i + 1}</label>
          <input ref={label} id={`fl-${keyOf(f)}`} value={f.label} maxLength={200} aria-invalid={Boolean(on('label')) || undefined} aria-describedby={on('label')}
            onChange={(e) => patch(i, relabeled(fields, i, e.target.value))} />
          {on('label') && <p id={on('label')} className="reader-field-error">{problem.message}</p>}
        </div>
        <div className="field">
          <label htmlFor={`ft-${keyOf(f)}`}>Kiểu</label>
          <select id={`ft-${keyOf(f)}`} value={f.type} onChange={(e) => patch(i, (x) => retyped(x, e.target.value))}>
            {Object.entries(FIELD_TYPES).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </div>
        <label className="check"><input type="checkbox" checked={f.required} onChange={(e) => patch(i, { required: e.target.checked })} /> Bắt buộc</label>
        {f.type === 'choice' && (
          <div className="field wide">
            <label htmlFor={`fo-${keyOf(f)}`}>Các lựa chọn (mỗi dòng một lựa chọn, 2 đến 20)</label>
            <textarea id={`fo-${keyOf(f)}`} defaultValue={(f.options ?? []).join('\n')} rows={3} aria-invalid={Boolean(on('options')) || undefined} aria-describedby={on('options')}
              onBlur={(e) => {
                const options = optionsOf(e.target.value)
                e.target.value = options.join('\n')
                patch(i, { options })
              }} />
            {on('options') && <p id={on('options')} className="reader-field-error">{problem.message}</p>}
          </div>
        )}
        {/* Made from the label; a data file or a reading may bring its own, which stays until changed here. */}
        <details className="field-more wide">
          <summary>Nâng cao</summary>
          <div className="field">
            <label htmlFor={`fi-${keyOf(f)}`}>Mã trường</label>
            <input id={`fi-${keyOf(f)}`} value={f.id} maxLength={31} autoCapitalize="off" spellCheck={false} aria-describedby={`fih-${keyOf(f)}`}
              onChange={(e) => { ownId(f); patch(i, { id: e.target.value }) }} />
            <p id={`fih-${keyOf(f)}`} className="help-line">Tự đặt theo nhãn. Chữ cái đầu, rồi chữ, số hoặc dấu gạch dưới, tối đa 31 ký tự.</p>
          </div>
        </details>
      </div>
      <p className="cell-actions">
        <button type="button" className="btn btn-sm" disabled={i === 0} aria-label={`Đưa trường ${i + 1} lên`} onClick={() => move(i, i - 1)}><ArrowUp aria-hidden="true" />Lên</button>
        <button type="button" className="btn btn-sm" disabled={i === fields.length - 1} aria-label={`Đưa trường ${i + 1} xuống`} onClick={() => move(i, i + 1)}><ArrowDown aria-hidden="true" />Xuống</button>
        {asking ? (
          <>
            <span role="alert">Bỏ ô «{f.label || 'chưa đặt nhãn'}»?</span>
            <button type="button" className="btn btn-sm btn-danger" onClick={() => { remove(i); onRemoved() }}>Bỏ ô</button>
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setAsking(false)}>Giữ lại</button>
          </>
        ) : <button type="button" className="btn btn-sm btn-danger" onClick={() => setAsking(true)}>Bỏ ô</button>}
      </p>
    </div>
  )
}

/**
 * The citizen's copy of the form over both pages: pick a cell to rename it, change its kind, order it or drop it, and add one
 * at the end. Every change goes to the draft through `patch`, `move`, `remove` and `add`, so the page's own autosave keeps it.
 */
export function CitizenEditor({ fields, title, readOnly, patch, move, remove, add }) {
  const [at, setAt] = useState(null)
  const label = useRef(null)
  const added = useRef(false)
  const i = at !== null && at < fields.length ? at : null
  // A cell just added is the chosen one and its label box has the focus, so the officer can type its name.
  useEffect(() => {
    if (!added.current) return
    added.current = false
    label.current?.focus()
  }, [fields.length])
  const shift = (from, to) => {
    move(from, to)
    setAt(to)
  }
  return (
    <div className="citizen-editor">
      <Sheet mode="citizen" title={title} cells={cellsOf(fields)} selected={i === null ? null : `c${i}`} onSelect={readOnly ? undefined : (id) => setAt(Number(id.slice(1)))} />
      {!readOnly && i !== null && <Bar key={keyOf(fields[i])} fields={fields} i={i} move={shift} remove={remove} patch={patch} label={label} onRemoved={() => setAt(afterRemove(fields.length, i))} />}
      {!readOnly && (
        <p className="cell-actions">
          <button type="button" className="btn" onClick={() => { added.current = true; add(); setAt(fields.length) }}><Plus aria-hidden="true" />Thêm ô</button>
        </p>
      )}
    </div>
  )
}

/**
 * The to-khai panel: one sheet that turns. The reading's book is the front while a reading is open; the citizen's copy is the
 * back and stays once the reading is applied. «Xem bản gốc» turns it again to the file the form was read from, view only.
 * `parked` is a stored reading that was closed without being finished: «Rà tiếp» (`onResume`) opens it again.
 */
export default function FormTab({ book, original, editor, parked = false, onResume }) {
  const [showOriginal, setShowOriginal] = useState(false)
  const kept = useRef(null)
  const originalSheet = original && <Sheet mode="original" source={{ readingId: original.id, name: original.file_name }} cells={[]} />
  const live = book ?? (showOriginal ? originalSheet : null)
  if (live) kept.current = live
  const turned = !live
  // The front stays mounted until the turn is over (600ms, instant for reduced motion), then it is dropped and the back lies flat.
  const [rest, setRest] = useState(turned)
  useEffect(() => {
    if (!turned) return setRest(false)
    const timer = setTimeout(() => {
      kept.current = null
      setRest(true)
    }, 650)
    return () => clearTimeout(timer)
  }, [turned])
  const open = book !== null
  useEffect(() => { if (open) setShowOriginal(false) }, [open])
  // When the book closes, focus goes to the citizen's copy instead of staying on a control that is gone.
  const root = useRef(null)
  const was = useRef(open)
  useEffect(() => {
    if (was.current && !open) {
      const at = document.activeElement
      if (!at || at === document.body || at.closest('.book')) {
        const title = root.current?.querySelector('.sheet-face-back .sheet-title')
        if (title) {
          title.tabIndex = -1
          title.focus({ preventScroll: true })
        }
      }
    }
    was.current = open
  }, [open])
  return (
    <div ref={root} className="form-tab" data-rest={rest ? '' : undefined}>
      {parked && !open && (
        <p className="cell-actions">
          <span role="status">Còn một lần đọc tài liệu chưa rà xong.</span>
          <button type="button" className="btn btn-sm" onClick={onResume}>Rà tiếp</button>
        </p>
      )}
      {original && !open && (
        <p className="cell-actions">
          <button type="button" className="btn btn-sm" aria-pressed={showOriginal} onClick={() => setShowOriginal((v) => !v)}>{showOriginal ? 'Bản người dân' : 'Xem bản gốc'}</button>
        </p>
      )}
      <SheetFlip flipped={turned} front={live ?? (rest ? null : kept.current)} back={editor} />
    </div>
  )
}
