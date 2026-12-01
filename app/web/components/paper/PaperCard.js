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
import { Camera, CheckCircle, FileArrowUp, ArrowClockwise, PencilSimpleLine, Warning } from '@phosphor-icons/react'
import Skeleton from '../ui/Skeleton.js'
import PaperViewer from './PaperViewer.js'
import FieldList from './FieldList.js'

// "anh-2" is shown as "Ảnh 2"; a file turned away before reading has no source.
const sourceName = (source) => (/^anh-(\d+)$/.test(source ?? '') ? `Ảnh ${source.slice('anh-'.length)}` : null)

/**
 * One file of a turn of photos in the chat (DESIGN.md section 5, Papers in the chat). `item` is the page's record of the file:
 * { source, name, url, state: 'reading' | 'paper' | 'none' | 'error', reading?, values?, error?, down?, confirmed? }; `url` is the
 * photo's object URL, null for a PDF, whose pages come back from the reader as small pictures.
 * A paper shows its frames and fields and can be confirmed for the checklist; a photo that is no paper, or cannot be read, only
 * says so and offers a retake; a file that failed says why and offers another file (and "Thử lại" when trying again can help).
 * When the reader is off, the card points to the way that still works: asking in words (onType focuses the question box).
 * busy shuts "Thử lại" while a turn runs; pickLocked also shuts the pickers (Chữ lớn sends a photo as soon as it is taken).
 */
export default function PaperCard({ item, busy = false, pickLocked = false, onChange, onConfirm, onRetake, onOther, onRetry, onType }) {
  const label = sourceName(item.source)
  const head = <p className="paper-card-source">{label ?? item.name}</p>

  if (item.state === 'reading') {
    return (
      <article className="paper-card" aria-busy="true">
        {head}
        <p className="paper-status" role="status">Đang đọc ảnh…</p>
        <Skeleton lines={1} height={120} />
      </article>
    )
  }

  if (item.state === 'error') {
    return (
      <article className="paper-card">
        {head}
        <div className="paper-error" role="alert">
          <p><Warning aria-hidden="true" />{item.error} Tệp của bạn vẫn còn trên máy, chưa lưu ở đâu.</p>
          {item.down && <span className="chip" data-tone="warn">Dịch vụ đọc ảnh đang tắt</span>}
          {item.down && <p>Bạn vẫn hỏi được bằng chữ: gõ tên giấy và điều cần biết vào ô hỏi, không ghi số giấy tờ.</p>}
          <div className="paper-error-actions">
            {onRetry && <button type="button" className="btn" disabled={busy} onClick={onRetry}><ArrowClockwise aria-hidden="true" />Thử lại</button>}
            {item.down && onType && <button type="button" className="btn" onClick={onType}><PencilSimpleLine aria-hidden="true" />Gõ câu hỏi</button>}
            <button type="button" className="btn btn-ghost" disabled={pickLocked} onClick={onOther}><FileArrowUp aria-hidden="true" />Chọn tệp khác</button>
          </div>
        </div>
      </article>
    )
  }

  if (item.state === 'none') {
    return (
      <article className="paper-card">
        {head}
        <p className="paper-card-message">{item.reading.message}</p>
        <div className="paper-card-actions">
          <button type="button" className="btn" disabled={pickLocked} onClick={onRetake}><Camera aria-hidden="true" />Chụp lại</button>
        </div>
      </article>
    )
  }

  const { reading, values } = item
  // A photo is drawn from its own object URL; each page of a PDF from the small picture the reader sent back.
  const sheets = item.url
    ? [{ src: item.url, page: reading.pages?.[0] ?? null }]
    : (reading.pages ?? []).filter((p) => p.preview).map((p) => ({ src: p.preview, page: p }))
  const original = Object.fromEntries(reading.fields.map((f) => [f.id, f.value]))
  return (
    <article className="paper-card">
      <header className="paper-card-head">
        <h2 className="paper-card-name">{reading.name}</h2>
        {label && <p className="paper-card-source">{label}</p>}
      </header>
      <div className="paper-card-grid">
        {sheets.length > 0 && <PaperViewer sheets={sheets} fields={reading.fields} />}
        <div className="paper-card-side">
          <FieldList fields={reading.fields} values={values} original={original} onChange={onChange} />
          <div className="paper-card-actions">
            {item.confirmed
              ? <span className="chip" data-tone="ok" role="status"><CheckCircle aria-hidden="true" />Đã thêm vào phiếu</span>
              : <button type="button" className="btn" onClick={onConfirm}><CheckCircle aria-hidden="true" />Xác nhận, thêm vào phiếu</button>}
          </div>
        </div>
      </div>
    </article>
  )
}
