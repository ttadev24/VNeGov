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
import { useEffect, useRef } from 'react'
import { fmtDateTime } from '../../../lib/helpers.js'
import { provenanceOf } from '../../../lib/reader.js'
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
      <button ref={opener} type="button" className="secondary" disabled={!ready || open !== null} aria-describedby={ready ? undefined : `read-from-${kind}`}
        onClick={() => setOpen(kind)}>Đọc từ tài liệu</button>
      {!ready && <small id={`read-from-${kind}`} className="comment">Nhập mã thủ tục trước khi đọc tài liệu</small>}
    </p>
  )
}

// Keyed by kind: the flow and the form reader share one place on the page, so neither may inherit the other's state.
export function readerFor(kind, s, onClose, onApply) {
  const flow = s['x:flow'] ?? []
  const context = {
    processingTime: s.processingTime, verificationTime: s['x:verificationTime'], xacMinh: s['x:xacMinh'] ?? null, fields: s['x:fields'],
    issuesCertificate: s['x:issuesCertificate'] === true, stepCodes: flow.map((step) => step.ma), steps: flow,
  }
  return <DocReader key={kind} kind={kind} code={s.identifier} context={context} onClose={onClose} onApply={onApply} />
}

const READ_KINDS = { flow: 'Quy trình', form: 'Tờ khai' }
const PART = { flow: 'luồng', form: 'danh sách trường' }
export const UNIT = { flow: 'bước', form: 'trường' }
export const appliedElsewhere = (kind) => `Màn hình đọc đã đóng trước khi áp dụng xong, nên ${PART[kind]} của bản nháp đang mở không đổi (lần đọc vẫn được ghi là đã áp dụng). Hãy đọc và áp dụng lại nếu cần.`
export const FIELDS_CHANGED = 'Danh sách trường của bản nháp đã đổi trong lúc áp dụng, nên kết quả không được gộp để khỏi ghi đè thay đổi đó (lần đọc vẫn được ghi là đã áp dụng). Bấm Áp dụng lại để gộp vào danh sách mới.'
const MADE_FROM = { flow: 'Luồng', form: 'Tờ khai' }

// What the last apply did, focused once the reader closes so the result is heard once and nothing is lost from view.
export function Applied({ applied, box }) {
  if (!applied) return null
  const id = `${applied.kind}-applied`
  return (
    <div ref={box} className="reader-applied" tabIndex={-1} role="group" aria-labelledby={`${id}-said`} aria-describedby={applied.notes.length ? `${id}-notes` : undefined}>
      <p id={`${id}-said`}>{applied.said}</p>
      {applied.notes.length > 0 && <ul id={`${id}-notes`}>{applied.notes.map((note, i) => <li key={i}>{note}</li>)}</ul>}
    </div>
  )
}

const appliedBy = (row) => `${row.applied_by ?? 'không rõ'} lúc ${fmtDateTime(row.applied_at)}`

export function MadeFrom({ rows, kind }) {
  const last = provenanceOf(rows, kind)
  return last && <p className="comment">{MADE_FROM[kind]} do AI đọc từ «{last.file_name}», đã xác nhận bởi {appliedBy(last)}</p>
}

// The audit trail of this designer's readings; it speaks of the reading, not of whether the draft has been saved since.
export function Provenance({ readings }) {
  if (readings.error) return <p className="comment">Chưa đọc được lịch sử đọc tài liệu: {readings.error}</p>
  if (!readings.rows.length) return null
  return (
    <div className="reader-provenance">
      <MadeFrom rows={readings.rows} kind="flow" />
      <details>
        <summary>Lịch sử đọc tài liệu</summary>
        <ul>
          {readings.rows.map((row) => (
            <li key={row.id}>
              {fmtDateTime(row.created_at)}: {READ_KINDS[row.kind] ?? row.kind} «{row.file_name}», {row.pages} trang, {row.applied_at ? `áp dụng bởi ${appliedBy(row)}` : 'chưa áp dụng'}
            </li>
          ))}
        </ul>
      </details>
    </div>
  )
}
