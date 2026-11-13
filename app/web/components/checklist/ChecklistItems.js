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
import Link from 'next/link'
import { CheckCircle, DownloadSimple, Question, Circle } from '@phosphor-icons/react'
import { citeHref, citeLabel, sourceText } from '../../lib/checklistView.js'

export const STATUS = {
  have: { label: 'Đã có', tone: 'ok', Icon: CheckCircle },
  missing: { label: 'Còn thiếu', tone: 'warn', Icon: Circle },
  maybe: { label: 'Có thể cần', tone: 'info', Icon: Question },
}

export const itemDetail = (item) => {
  if (item.status === 'have') return sourceText(item.source)
  if (item.status === 'maybe') return item.condition ?? ''
  return item.docType === 'to-khai' ? 'Điền sẵn từ thông tin bạn đã xác nhận' : 'Chưa có trong phiếu'
}

/** One row for each paper the procedure asks for; the state is a word and a symbol, the colour only repeats it. */
export default function ChecklistItems({ items, onPrefill, prefilling }) {
  return (
    <ul className="check-items">
      {items.map((item) => {
        const { label, tone, Icon } = STATUS[item.status] ?? STATUS.missing
        return (
          <li key={item.key} className="check-item" data-status={item.status}>
            <span className="chip check-state" data-tone={tone}><Icon aria-hidden="true" />{label}</span>
            <div className="check-text">
              <b>{item.name}</b>
              {itemDetail(item) && <span className="check-detail">{itemDetail(item)}</span>}
              {item.basis?.article && <Link className="cite" href={citeHref(item.basis.article)}>{citeLabel(item.basis.article)}</Link>}
            </div>
            {item.docType === 'to-khai' && (
              <button type="button" className="btn" disabled={prefilling} onClick={onPrefill}>
                <DownloadSimple aria-hidden="true" />{prefilling ? 'Đang tạo…' : 'Tải tờ khai điền sẵn'}
              </button>
            )}
          </li>
        )
      })}
    </ul>
  )
}
