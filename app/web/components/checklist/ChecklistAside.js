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
import { fee } from '../../lib/serviceRow.js'
import { deadlineText } from '../../lib/checklistView.js'
import { useLawLabels } from '../../lib/useLawLabels.js'
import CiteLink from '../ui/CiteLink.js'
import Disclosure from '../answer/Disclosure.js'

/**
 * Fee, deadline and place of the sheet, and the code and QR that reopen it. The legal notes of the fee and the deadline and the
 * articles they rest on are long, so they wait in one folded group under the figures.
 */
export default function ChecklistAside({ checklist, code }) {
  const { fee: cost, time, place, validity, citations = [] } = checklist
  const deadline = deadlineText(time)
  const labels = useLawLabels()
  const notes = [['Lệ phí', cost?.exemptNote], ['Thời hạn', deadline.note]].filter(([, text]) => text)
  return (
    <aside className="check-aside" aria-label="Lệ phí, thời hạn và mã phiếu">
      <dl className="check-facts">
        <div><dt>Lệ phí</dt><dd className="check-big">{fee({ price: cost?.amount ?? null })}</dd></div>
        <div><dt>Thời hạn</dt>{deadline.figure ? <dd className="check-big">{deadline.figure}</dd> : <dd>{deadline.note ? 'Xem ghi chú bên dưới' : 'Chưa rõ'}</dd>}</div>
        <div><dt>Nơi nộp</dt><dd>{place || 'Chưa rõ'}</dd></div>
        {validity && <div><dt>Giá trị sử dụng</dt><dd>{validity}</dd></div>}
      </dl>
      {notes.length + citations.length > 0 && (
        <Disclosure title="Ghi chú và căn cứ" count={notes.length + citations.length}>
          {notes.length > 0 && <dl className="check-legal">{notes.map(([term, text]) => <div key={term}><dt>{term}</dt><dd className="check-sub">{text}</dd></div>)}</dl>}
          {citations.length > 0 && <ul className="check-cites">{citations.map((slug) => <li key={slug}><CiteLink slug={slug} labels={labels} /></li>)}</ul>}
        </Disclosure>
      )}
      <div className="check-code">
        <img src={`/public/checklists/${encodeURIComponent(code)}/qr.svg`} alt={`Mã QR mở lại phiếu ${code}`} width="96" height="96" />
        <div>
          <span className="check-sub">Mã phiếu</span>
          <b className="mono check-code-text">{code}</b>
        </div>
      </div>
    </aside>
  )
}
