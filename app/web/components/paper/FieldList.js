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
import { useRef, useState } from 'react'
import { Check, PencilSimple } from '@phosphor-icons/react'

const MAX_VALUE = 200

/** One row for each field read from the photo: its number, label, a value that can be corrected in place, and whether it was changed. */
export default function FieldList({ fields, values, original, onChange }) {
  const [editing, setEditing] = useState(null)
  const inputs = useRef({})

  const edit = (id) => {
    setEditing(id)
    // The input only exists after this render.
    setTimeout(() => inputs.current[id]?.focus(), 0)
  }

  if (!fields.length) return <p className="paper-none" role="status">Chưa đọc được trường nào trên ảnh này. Bạn vẫn có thể xác nhận loại giấy tờ để thêm vào phiếu.</p>

  return (
    <ol className="field-list" aria-label="Thông tin đọc được">
      {fields.map((f, i) => {
        const changed = values[f.id] !== original[f.id]
        return (
          <li key={f.id} className="field-confirm">
            <span className="field-num" aria-hidden="true">{i + 1}</span>
            <div className="field-body">
              <span className="field-label">{f.label}</span>
              {editing === f.id ? (
                <input
                  aria-label={f.label}
                  ref={(el) => { inputs.current[f.id] = el }}
                  value={values[f.id]}
                  maxLength={MAX_VALUE}
                  onChange={(e) => onChange(f.id, e.target.value)}
                  onBlur={() => setEditing(null)}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') setEditing(null) }}
                />
              ) : (
                <span className="field-value">{values[f.id] || 'Để trống'}</span>
              )}
            </div>
            <div className="field-tools">
              <span className="chip field-state" data-tone={changed ? 'info' : 'ok'}>
                {changed ? <PencilSimple aria-hidden="true" /> : <Check aria-hidden="true" />}{changed ? 'Đã sửa' : 'Đã đọc'}
              </span>
              {/* onMouseDown keeps the click from being eaten by the input's blur */}
              <button type="button" className="btn btn-ghost field-edit" aria-label={`${editing === f.id ? 'Xong' : 'Sửa'} ${f.label}`} onMouseDown={(e) => e.preventDefault()} onClick={() => (editing === f.id ? setEditing(null) : edit(f.id))}>
                {editing === f.id ? 'Xong' : 'Sửa'}
              </button>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
