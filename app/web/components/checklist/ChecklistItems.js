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
import Link from 'next/link'
import { CheckCircle, DownloadSimple, Question, Circle, FileText, Files, IdentificationCard } from '@phosphor-icons/react'
import { formButtonText, itemDetail } from '../../lib/checklistView.js'
import { useLawLabels } from '../../lib/useLawLabels.js'
import CiteLink from '../ui/CiteLink.js'
import Disclosure from '../answer/Disclosure.js'

export const STATUS = {
  have: { label: 'Đã có', tone: 'ok', Icon: CheckCircle },
  missing: { label: 'Chưa có', tone: 'bad', Icon: Circle },
  maybe: { label: 'Có thể cần', tone: 'warn', Icon: Question },
}

/**
 * One row for each paper the procedure asks for (DESIGN.md section 5, Paper row): the short title first, the state as a word and a
 * symbol, and the verbatim rule with its basis folded under "Xem quy định". A row has at most two buttons: photograph or download
 * the form, and tick it by hand (or take the tick back). prefilled says whether confirmed values will fill the declaration form,
 * so its row never promises a prefilled form that comes out blank; busy shuts the buttons while the sheet is being changed.
 */
export default function ChecklistItems({ items, serviceCode, onPrefill, onTick, onUntick, onLeave, prefilling = false, prefilled = false, busy = false }) {
  const labels = useLawLabels()
  return (
    <ul className="check-items">
      {items.map((item) => {
        const { label, tone, Icon } = STATUS[item.status] ?? STATUS.missing
        const detail = itemDetail(item, { prefilled })
        const have = item.status === 'have'
        const isForm = item.docType === 'to-khai'
        const PaperIcon = isForm ? FileText : item.docType === 'can-cuoc' ? IdentificationCard : Files
        return (
          <li key={item.key} className="check-item" data-status={item.status}>
            <PaperIcon className="check-paper" aria-hidden="true" />
            <span className="chip check-state" data-tone={tone}><Icon aria-hidden="true" />{label}</span>
            <div className="check-text">
              <b>{item.title ?? item.name}</b>
              {detail && <span className="check-detail">{detail}</span>}
              <Disclosure title="Xem quy định">
                <p className="check-rule">{item.name}</p>
                {item.basis?.article && <CiteLink slug={item.basis.article} labels={labels} />}
              </Disclosure>
            </div>
            <div className="check-row-actions">
              {isForm && (
                <button type="button" className="btn" disabled={prefilling || busy} onClick={onPrefill}>
                  <DownloadSimple aria-hidden="true" />{formButtonText({ prefilled, prefilling })}
                </button>
              )}
              {!have && item.canPhoto && (
                <Link className="btn" href={`/hoi-dap?dinh-kem=1&thu-tuc=${encodeURIComponent(serviceCode)}`} onClick={onLeave}>Chụp<span className="sr-only"> {item.title ?? item.name}</span></Link>
              )}
              {!have && <button type="button" className="btn" disabled={busy} onClick={() => onTick(item.key)}>Tôi có sẵn<span className="sr-only"> {item.title ?? item.name}</span></button>}
              {item.source === 'tu-danh-dau' && <button type="button" className="btn" disabled={busy} onClick={() => onUntick(item.key)}>Bỏ đánh dấu<span className="sr-only"> {item.title ?? item.name}</span></button>}
            </div>
          </li>
        )
      })}
    </ul>
  )
}
