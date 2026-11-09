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
import { useState } from 'react'
import { uploadFile } from '../../lib/api.js'
import { typed } from '../Fields.js'

/** The input of one field, large: a choice of buttons, a date, a number, text, or a photo of a document. */
export default function FieldStep({ field, value, onChange, isFile, drafted }) {
  const [problem, setProblem] = useState('')

  async function upload(event) {
    const file = event.target.files[0]
    if (!file) return
    setProblem('')
    try {
      onChange(await uploadFile(file))
    } catch (e) {
      setProblem(e.message)
    }
  }

  return (
    <div className="field-step">
      {drafted && value !== '' && value !== undefined && <p className="note">Trợ lý điền sẵn, bạn xem đúng chưa?</p>}
      {field.type === 'enum' ? (
        <div className="step-choices" role="group" aria-label={field.name}>
          {(field.enumValues ?? []).map((o) => (
            <button key={o.id} type="button" className={value === o.id ? 'primary' : 'secondary'} aria-pressed={value === o.id} onClick={() => onChange(o.id)}>{o.name}</button>
          ))}
        </div>
      ) : isFile ? (
        <>
          <label className="primary file-pick">
            Chụp hoặc chọn ảnh giấy tờ
            <input type="file" accept=".pdf,.png,.jpg,.jpeg,.txt" capture="environment" className="visually-hidden" onChange={upload} />
          </label>
          {value && <p className="hint">Đã tải lên: {String(value).split('/').pop()}</p>}
          {problem && <p className="error" role="alert">{problem}</p>}
        </>
      ) : (
        <input
          className="step-input"
          aria-label={field.name}
          value={value ?? ''}
          type={field.type === 'long' ? 'number' : field.type === 'date' ? 'date' : 'text'}
          inputMode={field.type === 'long' ? 'numeric' : undefined}
          onChange={(e) => onChange(typed(field, e.target.value))}
        />
      )}
    </div>
  )
}
