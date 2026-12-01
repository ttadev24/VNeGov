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
import { Check } from '@phosphor-icons/react'
import { useEffect, useId, useRef, useState } from 'react'
import { editedValue } from '../../../lib/suggestionList.js'

const FIELDS = [{ key: 'docType' }]

/** The text of a suggested paper's card: its name, whether it is needed, the kind of paper, the sentence it came from and the machine's flags. */
export function PaperText({ item, value, docTypes }) {
  const kind = docTypes.find((t) => t.code === value.docType)?.name
  return (
    <>
      <span className="pile-name">{value.name}</span>
      <span className="chip pile-need" data-required={value.required ? 'yes' : 'no'}>{value.required ? <><Check aria-hidden="true" />Bắt buộc</> : 'Tuỳ trường hợp'}</span>
      {kind && <span className="chip">{kind}</span>}
      {item.quote && <small className="sg-note pile-quote">“{item.quote}”</small>}
      {(item.flags ?? []).map((f) => <small key={f.code} className="sg-note pile-flag">{f.message}</small>)}
    </>
  )
}

/** The editor of a suggested paper: name, need and kind of paper. A cleared kind is sent as '' so the server drops it. */
export function PaperEditor({ value, docTypes, onSave, onCancel }) {
  const id = useId()
  const first = useRef(null)
  const [name, setName] = useState(value.name ?? '')
  const [required, setRequired] = useState(Boolean(value.required))
  const [docType, setDocType] = useState(value.docType ?? '')
  useEffect(() => { first.current?.focus() }, [])
  const bad = !name.trim()
  const save = () => {
    if (bad) return
    onSave({ ...editedValue(value, [{ key: 'name' }, ...FIELDS], { name, docType }), required })
  }
  return (
    <div className="cell-edit" onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onCancel() } }}>
      <div className="field">
        <label htmlFor={`${id}-name`}>Tên giấy tờ</label>
        <input ref={first} id={`${id}-name`} type="text" maxLength={1000} value={name} onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.keyCode !== 229) { e.preventDefault(); save() } }} />
      </div>
      <div className="field">
        <label htmlFor={`${id}-type`}>Loại giấy để nhận ảnh</label>
        <select id={`${id}-type`} value={docType} onChange={(e) => setDocType(e.target.value)}>
          <option value="">Không gắn loại giấy</option>
          {docTypes.map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}
        </select>
      </div>
      <label className="check"><input type="checkbox" checked={required} onChange={(e) => setRequired(e.target.checked)} /> Bắt buộc</label>
      <p className="cell-actions">
        <button type="button" className="btn btn-primary" aria-disabled={bad ? 'true' : undefined} onClick={save}>Lưu</button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>Hủy</button>
        {bad && <span className="reader-why">Cần nhập tên giấy tờ</span>}
      </p>
    </div>
  )
}
