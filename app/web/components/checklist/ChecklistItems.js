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
import { CheckCircle, DownloadSimple, Question, Circle } from '@phosphor-icons/react'
import { formButtonText, itemDetail } from '../../lib/checklistView.js'
import { useLawLabels } from '../../lib/useLawLabels.js'
import CiteLink from '../ui/CiteLink.js'

export const STATUS = {
  have: { label: 'Đã có', tone: 'ok', Icon: CheckCircle },
  missing: { label: 'Còn thiếu', tone: 'warn', Icon: Circle },
  maybe: { label: 'Có thể cần', tone: 'info', Icon: Question },
}

/**
 * One row for each paper the procedure asks for; the state is a word and a symbol, the colour only repeats it. prefilled says
 * whether confirmed values will fill the declaration form, so its row never promises a prefilled form that comes out blank.
 */
export default function ChecklistItems({ items, onPrefill, prefilling, prefilled = false }) {
  const labels = useLawLabels()
  return (
    <ul className="check-items">
      {items.map((item) => {
        const { label, tone, Icon } = STATUS[item.status] ?? STATUS.missing
        const detail = itemDetail(item, { prefilled })
        return (
          <li key={item.key} className="check-item" data-status={item.status}>
            <span className="chip check-state" data-tone={tone}><Icon aria-hidden="true" />{label}</span>
            <div className="check-text">
              <b>{item.name}</b>
              {detail && <span className="check-detail">{detail}</span>}
              {item.basis?.article && <CiteLink slug={item.basis.article} labels={labels} />}
            </div>
            {item.docType === 'to-khai' && (
              <button type="button" className="btn" disabled={prefilling} onClick={onPrefill}>
                <DownloadSimple aria-hidden="true" />{formButtonText({ prefilled, prefilling })}
              </button>
            )}
          </li>
        )
      })}
    </ul>
  )
}
