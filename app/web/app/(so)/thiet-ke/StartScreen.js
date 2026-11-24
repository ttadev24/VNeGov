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
import { useEffect, useState } from 'react'
import { Check, Warning, X } from '@phosphor-icons/react'
import { CitationWarnings, JURISDICTIONS, Req } from './FormParts.js'
import { Question } from './BoardHeader.js'
import StartStep from './StartStep.js'

export function Slot({ title, state, children }) {
  return (
    <div className="workshop-slot" data-state={state}>
      <h4>{title}</h4>
      {children}
    </div>
  )
}

/**
 * The start screen of a procedure: the code (locked once the procedure is saved), the question about it in place, the name
 * and place a code outside the catalogue needs, the files and job lines (StartStep), then the one primary button. `code` is
 * { value, valid, slot, looking, warnings, onType, onLookup, onUndo }; `ask` is true while the name and place are asked;
 * `go` is null when there is nothing to start, else { off, onPress } (onPress gets { name, place } when they were asked).
 */
export default function StartScreen({ isNew, reading, code, question, ask, place, busy, files, setFiles, jobs, onRetry, onGo, onMore, canMore, go }) {
  const [name, setName] = useState('')
  const [where, setWhere] = useState(place)
  const [missing, setMissing] = useState(false)
  // A new question about the name starts empty: what was typed for another code does not belong to this one.
  useEffect(() => {
    setName('')
    setWhere(place)
    setMissing(false)
  }, [ask])
  const { slot } = code
  const press = () => {
    if (!go || go.off) return
    if (!ask) return go.onPress()
    if (!name.trim()) {
      setMissing(true)
      document.getElementById('d-start-name')?.focus()
      return
    }
    go.onPress({ name: name.trim(), place: where })
  }
  return (
    <>
      <Slot title={<label htmlFor="d-code">Mã thủ tục<Req /></label>} state={slot.state}>
        <div className="ask-line">
          {/* The open reader filed its reading under this code, so the code waits until the reader is closed. */}
          <input id="d-code" value={code.value} readOnly={!isNew || reading !== null} required maxLength={40} pattern="[a-z0-9.\-]{3,40}" placeholder="ví dụ 2.000635"
            aria-describedby={isNew && !code.valid ? 'd-code-hint' : undefined} onChange={(e) => code.onType(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && isNew) { e.preventDefault(); code.onLookup() } }} />
          {isNew && (
            <button id="d-lookup" type="button" className="btn" disabled={!code.valid} aria-disabled={busy ? true : undefined}
              aria-describedby={code.valid ? undefined : 'd-code-hint'} onClick={code.onLookup}>Tra mã</button>
          )}
        </div>
        {isNew && !code.valid && <small id="d-code-hint" className="comment">Nhập mã dạng 1.000894</small>}
        {code.looking && <p className="slot-line" data-tone="info">Đang tra mã…</p>}
        {slot.error && (
          <p id="d-lookup-error" className="slot-line" data-tone="error" role="alert"><X aria-hidden="true" /> {slot.error}</p>
        )}
        {slot.line && (
          <>
            <p className="slot-line" data-tone={slot.line.state}>{slot.line.state === 'done' ? <Check aria-hidden="true" /> : <Warning aria-hidden="true" />} {slot.line.text}</p>
            <CitationWarnings lines={code.warnings} />
            {slot.line.missing.length > 0 && <p className="comment">Trình duyệt sẽ bị từ chối cho tới khi các Điều này được nạp vào kho điều luật.</p>}
            {slot.undo && <p className="slot-undo"><button type="button" className="btn" onClick={code.onUndo}>Hoàn tác</button></p>}
          </>
        )}
      </Slot>
      {question && <Question question={question} busy={busy} />}
      {ask && (
        <div className="xs-start-ask">
          <div className="field">
            <label htmlFor="d-start-name">Tên thủ tục<Req /></label>
            <input id="d-start-name" value={name} required maxLength={200} aria-describedby={missing ? 'd-start-name-error' : 'd-start-name-say'}
              aria-invalid={missing || undefined} onChange={(e) => { setName(e.target.value); setMissing(false) }}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); press() } }} />
            {missing ? <p id="d-start-name-error" className="slot-line" data-tone="error" role="alert"><X aria-hidden="true" /> Nhập tên thủ tục để AI phác.</p>
              : <small id="d-start-name-say" className="comment">Mã này chưa có trong danh mục, nên AI cần tên thủ tục và nơi nộp hồ sơ.</small>}
          </div>
          <fieldset>
            <legend>Nơi nộp hồ sơ</legend>
            {Object.entries(JURISDICTIONS).map(([id, label]) => (
              <label key={id} className="radio">
                <input type="radio" name="start-jurisdiction" value={id} checked={where === id} onChange={() => setWhere(id)} /> {label}
              </label>
            ))}
          </fieldset>
        </div>
      )}
      <StartStep files={files} setFiles={setFiles} jobs={jobs} onRetry={onRetry} onGo={onGo} onMore={onMore} canMore={canMore} disabled={!!busy} />
      {go && (
        <p className="xb-start-go">
          <button id="d-sketch" type="button" className="btn btn-primary" {...(go.off ? { 'aria-disabled': true } : {})} onClick={press}>
            {ask ? 'Phác với thông tin này' : isNew ? 'Phác thủ tục' : 'Phác tiếp'}
          </button>
        </p>
      )}
    </>
  )
}
