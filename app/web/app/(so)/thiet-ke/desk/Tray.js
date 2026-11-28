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
import { FileArrowUp, X } from '@phosphor-icons/react'
import Sheet from '../../../../components/paper/Sheet.js'

/**
 * One tray of the empty desk: a dashed outline that takes the files dropped on it (they get its label), a button to pick
 * files, and the files it holds, each with the first page small, its name, «Bỏ tệp» and «Chuyển sang khay…».
 * `files` are the [{ file, name, label }] of this tray; `trays` are the others as { id, text } for the move.
 */
export default function Tray({ tray, files, trays, disabled, onAdd, onRemove, onMove }) {
  const pick = useRef(null)
  const [over, setOver] = useState(false)
  const id = useId()
  const drop = (e) => {
    e.preventDefault()
    e.stopPropagation()
    setOver(false)
    if (!disabled) onAdd([...e.dataTransfer.files], tray.id)
  }
  return (
    <section
      className="desk-tray"
      data-over={over ? '' : undefined}
      data-filled={files.length ? '' : undefined}
      aria-labelledby={id}
      onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); if (!disabled) setOver(true) }}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
    >
      <h3 id={id}>{tray.text}</h3>
      <p className="desk-tray-note">{tray.note}</p>
      {files.map((f) => (
        <div key={f.name + f.file.size + f.file.lastModified} className="desk-file">
          <div className="desk-thumb" aria-hidden="true">
            <Sheet mode="original" size="thumb" source={{ blob: f.file, name: f.name }} cells={[]} />
          </div>
          <p className="desk-file-name">{f.name}</p>
          {f.error && <p className="error-block" role="alert">{f.error}</p>}
          <div className="desk-file-actions">
            <button type="button" className="btn btn-ghost btn-sm" disabled={disabled} onClick={() => onRemove(f)}>
              <X aria-hidden="true" />Bỏ tệp<span className="sr-only"> {f.name}</span>
            </button>
            <label className="desk-move">
              <span className="sr-only">Chuyển {f.name} sang khay</span>
              <select value="" disabled={disabled} onChange={(e) => e.target.value && onMove(f, e.target.value)}>
                <option value="">Chuyển sang khay…</option>
                {trays.filter((t) => t.id !== tray.id).map((t) => <option key={t.id} value={t.id}>{t.text}</option>)}
              </select>
            </label>
          </div>
        </div>
      ))}
      <input ref={pick} type="file" hidden multiple accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        onChange={(e) => { onAdd([...e.target.files], tray.id); e.target.value = '' }} />
      <button type="button" className="btn btn-sm" disabled={disabled} onClick={() => pick.current.click()}>
        <FileArrowUp aria-hidden="true" />Chọn tệp<span className="sr-only"> cho khay {tray.text}</span>
      </button>
    </section>
  )
}
