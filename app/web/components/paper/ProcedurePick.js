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
import { useState } from 'react'
import { ArrowClockwise } from '@phosphor-icons/react'
import { proceduresFor, searchProcedures } from '../../lib/paperProcedures.js'

/**
 * Asked only when the paper came before the procedure: which procedure the paper is for. services is the /public/services list,
 * null while it loads, or { error } when it could not be read; the reading itself is kept either way.
 */
export default function ProcedurePick({ services, docType, value, onChange, onRetry }) {
  const [query, setQuery] = useState('')
  if (services === null) return <div className="proc-pick" aria-busy="true"><div className="skeleton paper-skeleton" /></div>
  if (services.error) {
    return (
      <div className="paper-error" role="alert">
        <p>Chưa tải được danh sách thủ tục. Giấy bạn vừa đọc vẫn còn trên trang này.</p>
        <div className="paper-error-actions"><button type="button" className="btn" onClick={onRetry}><ArrowClockwise aria-hidden="true" />Thử lại</button></div>
      </div>
    )
  }
  const { matched, list } = proceduresFor(services, docType)
  const shown = matched ? list : searchProcedures(list, query)
  // A choice the search hides is dropped, so the confirm button never sends the paper to a procedure the citizen cannot see.
  const find = (text) => {
    setQuery(text)
    if (value && !searchProcedures(list, text).some((s) => s.code === value)) onChange('')
  }
  return (
    <fieldset className="proc-pick">
      <legend className="paper-h2">Giấy này dùng cho thủ tục nào?</legend>
      {!matched && (
        <>
          <p id="proc-pick-help" className="help-line">Chưa có thủ tục nào ghi loại giấy này trong hồ sơ. Chọn thủ tục bạn đang chuẩn bị; giấy vẫn hiện trên phiếu, kể cả khi thủ tục chưa cần nó.</p>
          <label htmlFor="proc-pick-find" className="proc-pick-label">Tìm thủ tục</label>
          <input id="proc-pick-find" type="search" value={query} autoComplete="off" aria-describedby="proc-pick-help" onChange={(e) => find(e.target.value)} />
        </>
      )}
      {shown.length === 0
        ? <p className="paper-none" role="status">Không có thủ tục nào khớp. Thử gõ từ khác.</p>
        : (
          <ul className="proc-pick-list">
            {shown.map((s) => (
              <li key={s.code}>
                <label className="proc-pick-option">
                  <input type="radio" name="proc-pick" value={s.code} checked={value === s.code} onChange={() => onChange(s.code)} />
                  <span>{s.name} <span className="mono proc-pick-code">{s.code}</span></span>
                </label>
              </li>
            ))}
          </ul>
        )}
    </fieldset>
  )
}
