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
import { CaretLeft, CaretRight } from '@phosphor-icons/react'
import { PAGE_SIZES, pageList } from '../../lib/queueList.js'

/**
 * The foot of the list: which rows it shows, and the page buttons when there is more than one page (`at` is from pageOf). "Trang
 * trước" and "Trang sau" stay focusable at the ends (aria-disabled), so the keyboard never loses its place.
 */
export default function Pager({ at, noun, per, onPage, onPer }) {
  if (at.total === 0) return null
  return (
    <div className="so-pager">
      <div className="so-pager-info">
        <p className="so-pager-count" role="status">Hiển thị {at.from}–{at.to} trên {at.total} {noun}</p>
        {onPer && (
          <label className="so-select so-per">
            <span>Số dòng</span>
            <select value={per} onChange={(e) => onPer(Number(e.target.value))}>
              {PAGE_SIZES.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
        )}
      </div>
      {at.pages > 1 && (
        <nav className="so-pages" aria-label="Phân trang">
          <button type="button" className="so-pg" aria-label="Trang trước" aria-disabled={at.page === 1} onClick={() => at.page > 1 && onPage(at.page - 1)}><CaretLeft aria-hidden="true" /></button>
          {pageList(at.page, at.pages).map((p, i) => (p === '…'
            ? <span key={`gap-${i}`} className="so-pg-gap" aria-hidden="true">…</span>
            : <button key={p} type="button" className="so-pg" aria-label={`Trang ${p}`} aria-current={p === at.page ? 'page' : undefined} onClick={() => onPage(p)}>{p}</button>))}
          <button type="button" className="so-pg" aria-label="Trang sau" aria-disabled={at.page === at.pages} onClick={() => at.page < at.pages && onPage(at.page + 1)}><CaretRight aria-hidden="true" /></button>
        </nav>
      )}
    </div>
  )
}
