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
import { Warning, X } from '@phosphor-icons/react'
import { useEffect, useId, useRef, useState } from 'react'
import { FIELD_TYPES } from '../../../lib/helpers.js'
import { QUOTE, confirmBlock, fieldProblem, flagBlocks, toSave } from '../../../lib/reader.js'

const optionsOf = (text) => text.split('\n').map((o) => o.trim()).filter(Boolean)

function EditForm({ value, onSave, onCancel }) {
  const id = useId()
  const first = useRef(null)
  const [draft, setDraft] = useState(() => toSave(value))
  useEffect(() => { first.current?.focus() }, [])
  const problem = fieldProblem(toSave(draft))
  const set = (key, v) => setDraft((d) => ({ ...d, [key]: v }))
  const setType = (type) => setDraft((d) => ({ ...d, type, ...(type === 'choice' ? { options: d.options ?? [] } : {}) }))
  const on = (where) => (problem?.on === where ? `${id}-${where}-error` : undefined)
  const save = () => { if (!problem) onSave(toSave(draft)) }
  return (
    <div className="cell-edit" onKeyDown={(e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        onCancel()
      }
    }}>
      <div className="field">
        <label htmlFor={`${id}-label`}>Nhãn</label>
        <input ref={first} id={`${id}-label`} type="text" maxLength={200} value={draft.label} aria-invalid={Boolean(on('label')) || undefined}
          aria-describedby={on('label')} onChange={(e) => set('label', e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.keyCode !== 229) {
              e.preventDefault()
              save()
            }
          }} />
        {on('label') && <p id={on('label')} className="reader-field-error">{problem.message}</p>}
      </div>
      <div className="field">
        <label htmlFor={`${id}-type`}>Kiểu</label>
        <select id={`${id}-type`} value={draft.type} onChange={(e) => setType(e.target.value)}>
          {Object.entries(FIELD_TYPES).map(([k, name]) => <option key={k} value={k}>{name}</option>)}
        </select>
      </div>
      <label className="check">
        <input type="checkbox" checked={draft.required === true} onChange={(e) => set('required', e.target.checked)} /> Bắt buộc
      </label>
      {(draft.type === 'choice' || problem?.on === 'options') && (
        <div className="field wide">
          <label htmlFor={`${id}-options`}>Các lựa chọn (mỗi dòng một lựa chọn, 2 đến 20)</label>
          <textarea id={`${id}-options`} rows={3} defaultValue={(draft.options ?? []).join('\n')} aria-invalid={Boolean(on('options')) || undefined}
            aria-describedby={on('options')} onChange={(e) => set('options', optionsOf(e.target.value))}
            onBlur={(e) => { e.target.value = optionsOf(e.target.value).join('\n') }} />
          {on('options') && <p id={on('options')} className="reader-field-error">{problem.message}</p>}
        </div>
      )}
      <p className="cell-actions">
        <button type="button" className="btn btn-primary" aria-disabled={problem ? 'true' : undefined} aria-describedby={problem ? `${id}-why` : undefined} onClick={save}>Lưu</button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>Hủy</button>
        {problem && <span id={`${id}-why`} className="reader-why">{problem.message}</span>}
      </p>
    </div>
  )
}

const STATE = { accept: 'Đã giữ', edit: 'Đã sửa và giữ', reject: 'Đã bỏ' }

export default function CellBar({ item, value, decision, flags, unseen, editing, onEditing, onKeep, onEdit, onDrop, onUndo, progress, readOnly }) {
  const id = useId()
  if (readOnly || !item) return null
  const blocked = confirmBlock(item, value)
  const level = QUOTE[item.quoteStatus]
  const dropped = decision?.action === 'reject'
  return (
    <div className="cell-bar" role="group" aria-label={`Ô đang chọn: ${value.label}`}>
      <p className="cell-count">{progress.text}</p>
      {editing ? <EditForm value={value} onSave={onEdit} onCancel={() => onEditing(false)} /> : (
        <>
          <p className="cell-name">
            <strong>{value.label}</strong>
            <span className="cell-meta"> {FIELD_TYPES[value.type] ?? value.type}{value.required ? ', Bắt buộc' : ''}</span>
          </p>
          <ul className="cell-chips">
            <li className="chip" data-tone={decision ? (dropped ? 'muted' : 'ok') : 'warn'}>{decision ? STATE[decision.action] : 'Do AI đọc'}</li>
            {unseen
              ? <li className="chip" data-tone="bad"><span aria-hidden="true">✕</span> Không thấy trong bản gốc</li>
              : level && <li className="chip" data-tone={level.tone}><span aria-hidden="true">{level.icon}</span> {level.label}</li>}
            {flags.map((flag, i) => {
              const block = flagBlocks(flag, item, value)
              return (
                <li key={`${flag.code}-${i}`} className="chip" data-tone={block ? 'bad' : 'warn'}>
                  {block ? <X aria-hidden="true" /> : <Warning aria-hidden="true" />} {flag.message}
                </li>
              )
            })}
          </ul>
          <p className="cell-actions">
            {!decision && (
              <button type="button" className="btn btn-primary" aria-disabled={blocked ? 'true' : undefined} aria-describedby={blocked ? `${id}-why` : undefined}
                onClick={onKeep}>Giữ ⏎</button>
            )}
            {!dropped && <button type="button" className="btn" onClick={() => onEditing(true)}>Sửa E</button>}
            {!decision && <button type="button" className="btn btn-ghost" onClick={onDrop}>Bỏ ⌫</button>}
            {decision && <button type="button" className="btn btn-ghost" onClick={onUndo}>Hoàn tác</button>}
          </p>
          {blocked && !decision && <p id={`${id}-why`} className="reader-why">{blocked}</p>}
        </>
      )}
    </div>
  )
}
