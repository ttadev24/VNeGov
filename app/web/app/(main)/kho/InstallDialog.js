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
import { apiStream } from '../../../lib/api.js'

// The ids are the server's STEPS (packageStore.js); the labels are what the designer reads.
const STEPS = [
  ['fetch', 'Tải gói'],
  ['verify', 'Kiểm chuỗi chứng thư và chữ ký'],
  ['schema', 'Kiểm cấu trúc gói'],
  ['compose', 'Ghép lớp quốc gia và lớp tỉnh'],
  ['guards', 'Chạy rào chắn'],
  ['deploy', 'Triển khai lên Flowable'],
  ['ledger', 'Ghi sổ'],
]
// Status is a symbol and a word, never colour alone.
const MARK = { wait: ['○', 'Chờ'], running: ['●', 'Đang chạy'], done: ['✓', 'Xong'], failed: ['✕', 'Lỗi'] }
const UNREADABLE = 'Máy chủ trả về dữ liệu không đọc được. Việc cài có thể vẫn đang chạy trên máy chủ.'
const DROPPED = 'Kết nối bị ngắt trước khi có kết quả. Việc cài có thể vẫn đang chạy trên máy chủ.'

// The verdict carries the simulated-root label, and says so when the CRL cache could not vouch for the signer.
const verified = (line) => `Chữ ký hợp lệ · Gốc tin cậy mô phỏng${line.revocation === 'chua-kiem' ? ' · Chưa kiểm được thu hồi' : ''}`

const seconds = (ms) => `${(ms / 1000).toFixed(1).replace('.', ',')} giây`

const sizeOf = (bytes) => (bytes < 1048576 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1048576).toFixed(1).replace('.', ',')} MB`)

// A catalogue install names a package by its ref; a file install carries the bytes the designer picked.
export default function InstallDialog({ pkg, file, onClose }) {
  const [steps, setSteps] = useState({})
  const [result, setResult] = useState(null)
  const [running, setRunning] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const began = useRef(0)
  const asked = useRef(false)
  const box = useRef(null)

  async function start(overwrite) {
    // The button that started this run (Cài đè) is about to unmount; without this, focus would fall out of the dialog.
    box.current.focus()
    setSteps({})
    setResult(null)
    setElapsed(0)
    began.current = performance.now()
    setRunning(true)
    let last = null
    try {
      const onLine = (line) => {
        if (line.step) setSteps((cur) => ({ ...cur, [line.step]: line }))
        else last = line
      }
      if (file) await apiStream(`/packages/upload${overwrite ? '?overwrite=true' : ''}`, { body: file, headers: { 'Content-Type': 'application/gzip' } }, onLine)
      else await apiStream('/packages/install', { body: { ref: pkg.ref, overwrite } }, onLine)
      setResult(last ?? { done: false, message: DROPPED })
    } catch (e) {
      // A malformed stream line is a SyntaxError and a connection lost mid-stream a TypeError; neither text is for the designer.
      const message = e instanceof SyntaxError ? UNREADABLE : e instanceof TypeError ? DROPPED : e.message
      setResult({ done: false, message, errors: e.errors })
    } finally {
      setElapsed(performance.now() - began.current)
      setRunning(false)
    }
  }

  // Declared before the effect that starts the install, which moves focus into the dialog: the opener is read first.
  useEffect(() => {
    const opener = document.activeElement
    box.current.focus()
    return () => opener?.focus?.()
  }, [])

  // The guard keeps development's double-invoked effect from installing twice.
  useEffect(() => {
    if (asked.current) return
    asked.current = true
    start(false)
  }, [])

  useEffect(() => {
    if (!running) return
    const id = setInterval(() => setElapsed(performance.now() - began.current), 100)
    return () => clearInterval(id)
  }, [running])

  function onKeyDown(e) {
    if (e.key === 'Escape' && !running) return onClose()
    if (e.key !== 'Tab') return
    const items = [...box.current.querySelectorAll('button:not(:disabled)')]
    if (!items.length) return e.preventDefault()
    const first = items[0]
    const last = items[items.length - 1]
    if (e.shiftKey && (document.activeElement === first || document.activeElement === box.current)) { e.preventDefault(); last.focus() }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
  }

  const failedAt = STEPS.find(([id]) => steps[id]?.status === 'failed')?.[0]
  const state = (id) => steps[id]?.status ?? 'wait'
  const doneMs = result?.done ? result.ms : null
  const announce = result ? (result.done ? 'Đã cài xong' : 'Cài không thành công') : running ? 'Đang cài' : ''

  // In the body, not in the page: the page's entrance animation makes any fixed child position against the page, not the window.
  return createPortal(
    <div className="kho-overlay">
      <div ref={box} className="kho-dialog" role="dialog" aria-modal="true" aria-labelledby="h-install" tabIndex={-1} onKeyDown={onKeyDown}>
        <h3 id="h-install">{file ? `Cài từ tệp ${file.name}` : `Cài gói ${pkg.name}`}</h3>
        <p className="doc-meta">{file ? `Tệp từ máy của bạn · ${sizeOf(file.size)}` : pkg.ref}</p>
        <p className="kho-clock" aria-hidden="true">{seconds(doneMs ?? elapsed)}</p>
        <p className="sr-only" role="status">{announce}</p>

        <ol className="kho-steps">
          {STEPS.map(([id, label]) => {
            const s = state(id)
            const [mark, word] = MARK[s]
            return (
              <li key={id} data-state={s}>
                <span className="kho-mark" aria-hidden="true">{mark}</span>
                <span>{label}</span>
                <span className="kho-word">
                  {id === 'verify' && s === 'done' ? verified(steps.verify) : word}
                </span>
                {s === 'failed' && steps[id].message && <small className="kho-why">{steps[id].message}</small>}
              </li>
            )
          })}
        </ol>

        {result && !result.done && (!failedAt || result.errors?.length > 0) && (
          <div className="error" role="alert">
            {/* The failed step row already shows the server's reason; this block carries it when no step did. */}
            {!failedAt && <p>{result.message}</p>}
            {result.errors?.length > 0 && <ul>{result.errors.map((e, i) => <li key={i}>{e}</li>)}</ul>}
          </div>
        )}
        {result?.overwrite && !failedAt && <p className="status">{result.message}</p>}

        <div className="actions">
          <button type="button" className="secondary" disabled={running} onClick={() => onClose()}>Đóng</button>
          {result?.overwrite && <button type="button" className="primary" onClick={() => start(true)}>Cài đè</button>}
        </div>
      </div>
    </div>,
    document.body,
  )
}
