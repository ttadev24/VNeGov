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
import { ArrowClockwise } from '@phosphor-icons/react'
import { api } from '../../../lib/api.js'
import { fmtDateTime } from '../../../lib/helpers.js'
import { provenanceOf, readerHttpMessage } from '../../../lib/reader.js'
import { lookupCode } from '../../../lib/workshop.js'
import DocReader from './DocReader.js'

// The reading is filed under the procedure code, so it waits until the code is valid.
export function ReadButton({ kind, s, open, setOpen }) {
  const opener = useRef(null)
  const wasOpen = useRef(false)
  // The reader hides the column this button sits in, and closing it removes the focused "Đóng", so focus goes back to
  // the button, or to the code field when the code was made invalid meanwhile and the button comes back disabled.
  // The column is only hidden, never unmounted, so the ref still points at the button when the reader closes.
  useEffect(() => {
    if (wasOpen.current && open !== kind) (opener.current?.disabled ? document.getElementById('d-code') : opener.current)?.focus()
    wasOpen.current = open === kind
  }, [open, kind])
  // The same cleaning as «Tra mã»: opening the reader then writes the cleaned code into the draft (withCleanCode).
  const ready = lookupCode(s.identifier) !== null
  return (
    <p className="read-from">
      <button ref={opener} type="button" className="btn" disabled={!ready || open !== null} aria-describedby={ready ? undefined : `read-from-${kind}`}
        onClick={() => setOpen(kind)}>Đọc từ tài liệu</button>
      {!ready && <small id={`read-from-${kind}`} className="comment">Nhập mã thủ tục trước khi đọc tài liệu</small>}
    </p>
  )
}

export function readerFor(kind, s, onClose, onApply, { start, resume, onJob } = {}) {
  return <DocReader key={kind} code={s.identifier} context={{ fields: s['x:fields'] }} onClose={onClose} onApply={onApply} start={start} resume={resume} onJob={onJob} />
}

const READ_KINDS = { flow: 'Quy trình', form: 'Tờ khai' }
export const UNIT = 'trường'
export const appliedElsewhere = () => 'Màn hình đọc đã đóng trước khi áp dụng xong, nên danh sách trường của bản nháp đang mở không đổi (lần đọc vẫn được ghi là đã áp dụng). Hãy đọc và áp dụng lại nếu cần.'
export const FIELDS_CHANGED = 'Danh sách trường của bản nháp đã đổi trong lúc áp dụng, nên kết quả không được gộp để khỏi ghi đè thay đổi đó (lần đọc vẫn được ghi là đã áp dụng). Bấm Áp dụng lại để gộp vào danh sách mới.'

// What the last apply did, focused once the reader closes so the result is heard once and nothing is lost from view.
export function Applied({ applied, box }) {
  return (
    <div ref={box} className="reader-applied" tabIndex={-1} role="group" aria-labelledby="form-applied-said">
      <p id="form-applied-said">{applied.said}</p>
    </div>
  )
}

// A form reading nobody applied or dropped: it survives a reload, so the officer is offered it again.
export function ResumeReading({ row, onResume, onDismiss }) {
  const [state, setState] = useState({ busy: false, error: '' })
  async function drop() {
    setState({ busy: true, error: '' })
    try {
      await onDismiss(row)
    } catch (e) {
      setState({ busy: false, error: readerHttpMessage(e) })
    }
  }
  return (
    <div className="reader-resume">
      <p>Còn kết quả AI đọc từ «{row.file_name}» chưa rà.</p>
      <p className="choices">
        <button type="button" className="btn btn-sm" disabled={state.busy} onClick={() => onResume(row)}>Rà tiếp</button>
        <button type="button" className="btn btn-sm" disabled={state.busy} onClick={drop}>Bỏ lần đọc này</button>
      </p>
      {state.error && <p className="comment" role="alert">{state.error}</p>}
    </div>
  )
}

// The file the reading was made from, kept under its hash, handed back as it was uploaded.
function SourceFile({ row }) {
  const [state, setState] = useState({ busy: false, error: '' })
  async function download() {
    setState({ busy: true, error: '' })
    try {
      const url = URL.createObjectURL(await api(`/readings/${row.id}/source`))
      const link = Object.assign(document.createElement('a'), { href: url, download: row.file_name })
      link.click()
      URL.revokeObjectURL(url)
      setState({ busy: false, error: '' })
    } catch (e) {
      setState({ busy: false, error: readerHttpMessage(e) })
    }
  }
  return (
    <>
      {' '}<button type="button" className="btn btn-ghost" disabled={state.busy} onClick={download}>Tệp gốc</button>
      {state.error && <span className="comment" role="alert"> {state.error}</span>}
    </>
  )
}

const appliedBy = (row) => `${row.applied_by ?? 'không rõ'} lúc ${fmtDateTime(row.applied_at)}`

export function MadeFrom({ rows }) {
  const last = provenanceOf(rows)
  return last && <p className="comment">Tờ khai do AI đọc từ «{last.file_name}», đã xác nhận bởi {appliedBy(last)}</p>
}

// The audit trail of this designer's readings; it speaks of the reading, not of whether the draft has been saved since.
export function Provenance({ readings, onRetry }) {
  if (readings.error) {
    return (
      <div className="rule-error" role="alert">
        <p>Chưa đọc được lịch sử đọc tài liệu. {readings.error} Bản nháp không đổi.</p>
        <button type="button" className="btn btn-sm" onClick={onRetry}><ArrowClockwise aria-hidden="true" />Thử lại</button>
      </div>
    )
  }
  if (!readings.rows.length) return null
  return (
    <div className="reader-provenance">
      <MadeFrom rows={readings.rows} />
      <details>
        <summary>Lịch sử đọc tài liệu</summary>
        <ul>
          {readings.rows.map((row) => (
            <li key={row.id}>
              {fmtDateTime(row.created_at)}: {READ_KINDS[row.kind] ?? row.kind} «{row.file_name}», {row.pages} trang, {row.applied_at ? `áp dụng bởi ${appliedBy(row)}` : row.dismissed_at ? 'đã bỏ' : 'chưa áp dụng'}
              <SourceFile row={row} />
            </li>
          ))}
        </ul>
      </details>
    </div>
  )
}
