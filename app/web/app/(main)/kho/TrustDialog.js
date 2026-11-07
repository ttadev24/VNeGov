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
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { api } from '../../../lib/api.js'

// The fingerprint a designer must compare with one the publisher gave them through another channel.
// Used inline when adding a source, and inside TrustDialog.
export function FingerprintCheck({ id, title, rows, fingerprint, children }) {
  return (
    <div className="confirm" role="group" aria-labelledby={id}>
      <p id={id}>{title}</p>
      <dl className="details">
        {rows.map(([k, v]) => <div key={k} className="kho-pair"><dt>{k}</dt><dd>{v}</dd></div>)}
        <div className="kho-pair"><dt>Dấu vân tay</dt><dd className="kho-fp">{fingerprint}</dd></div>
      </dl>
      <small>Chỉ tin cậy khi dấu vân tay trùng với dấu vân tay nhà phát hành đã báo cho bạn qua một kênh khác. Khoá của nhà phát hành sẽ được ghim từ lúc này.</small>
      {children}
    </div>
  )
}

// Same focus pattern as ConfirmDialog: focus in, Tab kept inside, Escape closes unless a request is running, focus back to the opener.
export function TrustDialog({ p, onClose }) {
  const { publisherName, publicKey, fingerprint } = p.signature
  const [typed, setTyped] = useState('')
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')
  const box = useRef(null)

  useEffect(() => {
    const opener = document.activeElement
    box.current.focus()
    return () => opener?.focus?.()
  }, [])

  async function submit(e) {
    e.preventDefault()
    setError('')
    setRunning(true)
    try {
      await api('/publishers/trust', { method: 'POST', body: { id: p.publisher, name: publisherName, publicKey, fingerprint: typed.trim() } })
      onClose(`Đã tin cậy nhà phát hành ${publisherName}.`)
    } catch (err) {
      setError(err.message)
      setRunning(false)
    }
  }

  function onKeyDown(e) {
    if (e.key === 'Escape' && !running) return onClose()
    if (e.key !== 'Tab') return
    const items = [...box.current.querySelectorAll('button:not(:disabled), input:not(:disabled)')]
    if (!items.length) return e.preventDefault()
    const first = items[0]
    const last = items[items.length - 1]
    if (e.shiftKey && (document.activeElement === first || document.activeElement === box.current)) { e.preventDefault(); last.focus() }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
  }

  return createPortal(
    <div className="kho-overlay">
      <div ref={box} className="kho-dialog" role="dialog" aria-modal="true" aria-labelledby="h-trust" tabIndex={-1} onKeyDown={onKeyDown}>
        <h3 id="h-trust">Tin cậy nhà phát hành {publisherName}</h3>
        <form onSubmit={submit}>
          <FingerprintCheck id="h-trust-fp" title="Đối chiếu dấu vân tay trước khi tin cậy" fingerprint={fingerprint}
            rows={[['Nhà phát hành', publisherName], ['Mã nhà phát hành', p.publisher]]}>
            <label htmlFor="trust-fp">Nhập dấu vân tay đã nhận qua kênh khác</label>
            <input id="trust-fp" value={typed} maxLength={200} autoComplete="off" spellCheck={false} aria-invalid={error ? 'true' : undefined} onChange={(e) => setTyped(e.target.value)} />
            <p className="sr-only" role="status">{running ? 'Đang thực hiện' : ''}</p>
            {error && <div className="error" role="alert"><p>{error}</p></div>}
            <div className="choices">
              <button type="button" className="secondary" disabled={running} onClick={() => onClose()}>Hủy</button>
              <button type="submit" className="primary" disabled={running || !typed.trim()}>{running ? 'Đang thực hiện…' : 'Tin cậy nhà phát hành'}</button>
            </div>
          </FingerprintCheck>
        </form>
      </div>
    </div>,
    document.body,
  )
}
