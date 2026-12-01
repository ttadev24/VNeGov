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
import { useEffect, useRef } from 'react'
import Link from 'next/link'
import { DownloadSimple, Plus } from '@phosphor-icons/react'
import { clearedLines } from './EndSessionDialog.js'
import { receiptText, receiptWhen } from '../../lib/askSession.js'

/** Gives the receipt file to the browser: a temporary link to a text blob, freed right after the click. */
function download(text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'bien-nhan-phien.txt'
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 0) // the browser starts the download after the click returns
}

/**
 * What replaces the chat after "Kết thúc và xoá": what was cleared (the counts) and the codes that still work. It holds only the
 * time and the codes: no question and no value read from a paper. `className` and `data-size` let Chữ lớn restyle it; there the
 * screen's own title ("Đã kết thúc phiên hỏi") is the page's h1 and takes the focus, so with size="lg" the receipt draws no heading
 * of its own (it keeps the name as aria-label).
 */
export default function SessionReceipt({ at, questions, papers, sheets, sent, onNew, className, size }) {
  const title = useRef(null)
  const lines = clearedLines(questions, papers)
  const large = size === 'lg'
  useEffect(() => { if (!large) title.current?.focus() }, [large])

  return (
    <section className={`session-receipt${className ? ` ${className}` : ''}`} data-size={size} aria-labelledby={large ? undefined : 'h-receipt'} aria-label={large ? 'Đã kết thúc phiên hỏi' : undefined}>
      <p className="session-receipt-time">{receiptWhen(at)}</p>
      {!large && <h2 id="h-receipt" ref={title} tabIndex={-1}>Đã kết thúc phiên hỏi</h2>}
      {lines.length > 0 && (
        <div className="session-receipt-block">
          <h3>Đã xoá khỏi máy này</h3>
          <ul>{lines.map((l) => <li key={l}>{l}</li>)}</ul>
        </div>
      )}
      {(sheets.length > 0 || sent.length > 0) && (
        <div className="session-receipt-block">
          <h3>Vẫn dùng được</h3>
          <ul className="session-receipt-codes">
            {sheets.map(({ code }) => (
              <li key={`s-${code}`}>
                <span className="session-receipt-code">{code}</span><span className="session-receipt-label">Phiếu chuẩn bị</span>
                <Link className="btn" href={`/phieu?ma=${encodeURIComponent(code)}`}>Mở</Link>
              </li>
            ))}
            {sent.map(({ code }) => (
              <li key={`q-${code}`}>
                <span className="session-receipt-code">{code}</span><span className="session-receipt-label">Câu hỏi gửi Sở</span>
                <Link className="btn" href={`/theo-doi?ma=${encodeURIComponent(code)}`}>Theo dõi</Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="session-receipt-actions">
        <button type="button" className="btn" onClick={() => download(receiptText({ at, sheets, sent }))}><DownloadSimple aria-hidden="true" />Lưu biên nhận</button>
        <button type="button" className="btn btn-primary" onClick={onNew}><Plus aria-hidden="true" />Cuộc hỏi mới</button>
      </div>
      <p className="session-receipt-note">Biên nhận chỉ có mã, không có ảnh hay số giấy tờ.</p>
    </section>
  )
}
