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
import { useLayoutEffect, useRef } from 'react'
import { ArrowUp, Paperclip } from '@phosphor-icons/react'
import { LABELS } from '../../../../lib/docLabels.js'

/**
 * The message box of the agent chat. `draft` is { text, files: [{ file, name, label, error? }] }; the chat holds it, so an
 * unsent message can be put back. Without `attach` the box takes words only. `busy` holds the send back while the box
 * stays open to type in; `disabled` closes it, and `note` says why.
 */
export default function Composer({ boxRef, draft, attach, busy, disabled, note, placeholder, said, onText, onFiles, onLabel, onRemove, onSend }) {
  const picker = useRef(null)
  const files = attach ? draft.files : []
  const blocked = disabled || busy || (!draft.text.trim() && !files.length)
  const send = () => { if (!blocked) onSend() }

  useLayoutEffect(() => {
    const box = boxRef.current
    box.style.height = 'auto'
    // The border is outside scrollHeight and inside the height, as the box is sized.
    box.style.height = `${box.scrollHeight + box.offsetHeight - box.clientHeight}px`
  }, [boxRef, draft.text])

  return (
    <div className="ag-composer">
      {note && <p className="ag-note">{note}</p>}
      <ul className="ag-said" role="status">{said.map((sentence, i) => <li key={`${i}-${sentence}`}>{sentence}</li>)}</ul>
      {files.length > 0 && (
        <ul className="ag-files" aria-label="Tệp đính kèm">
          {files.map((f, i) => (
            <li key={`${i}-${f.name}`}>
              <Paperclip aria-hidden="true" />
              <span className="ag-file-name">{f.name}</span>
              <select aria-label={`Loại tài liệu, ${f.name}`} value={f.label} disabled={disabled} onChange={(e) => onLabel(i, e.target.value)}>
                {LABELS.map((label) => <option key={label.id} value={label.id}>{label.text}</option>)}
              </select>
              <button type="button" className="btn btn-ghost" aria-label={`Bỏ tệp ${f.name}`} disabled={disabled} onClick={() => onRemove(i)}>Bỏ tệp</button>
              {f.error && <p className="ag-file-error" role="alert">{f.error}</p>}
            </li>
          ))}
        </ul>
      )}
      <div className="ag-box">
        {attach && (
          <>
            <button type="button" className="icon-btn ag-attach" aria-label="Đính kèm tài liệu" disabled={disabled} onClick={() => picker.current.click()}><Paperclip aria-hidden="true" /></button>
            <input ref={picker} type="file" multiple accept=".pdf,.docx" className="sr-only" tabIndex={-1} aria-hidden="true"
              onChange={(e) => { onFiles([...e.target.files]); e.target.value = '' }} />
          </>
        )}
        <textarea
          ref={boxRef} rows={1} aria-label="Nhắn cho trợ lý" placeholder={placeholder} disabled={disabled} value={draft.text}
          onChange={(e) => onText(e.target.value)}
          onKeyDown={(e) => {
            // An Enter that ends a word of a Vietnamese input method is not the officer sending.
            if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing || e.keyCode === 229) return
            e.preventDefault()
            send()
          }}
        />
        <button type="button" className="icon-btn" aria-label="Gửi" aria-disabled={blocked || undefined} onClick={send}><ArrowUp aria-hidden="true" /></button>
      </div>
    </div>
  )
}
