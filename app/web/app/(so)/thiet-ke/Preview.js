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
import { domainOf } from '../../../lib/helpers.js'
import { listCard, zeroFeeWarning } from '../../../lib/workshop.js'

/**
 * What a citizen will see of the draft on the Thủ tục list: its card, in the citizen's words. It is built from the state
 * it is given and calls no API. The card is inert and hidden from screen readers, because the same content is in the
 * Thủ tục column.
 */
export function PreviewColumn({ s }) {
  const warning = zeroFeeWarning(s)
  return (
    <>
      <div className="phone-frame" aria-hidden="true">
        <div inert><ListScreen s={s} /></div>
      </div>
      {warning && <p className="doc-meta" data-tone="warn"><span aria-hidden="true">! </span>{warning}</p>}
      <p className="doc-meta">Bản xem trước tĩnh, đúng chữ người dân sẽ thấy; nhập ở phần Thủ tục.</p>
    </>
  )
}

// Same markup as thu-tuc/page.js service row: change both together.
function ListScreen({ s }) {
  const card = listCard(s)
  return (
    <article className="row" data-domain={domainOf(s.identifier, s.name)}>
      <div>
        <p className="doc-meta">{card.meta}</p>
        <h3 className={card.name ? undefined : 'is-empty'}>{card.name ?? 'Tên thủ tục'}</h3>
        {card.documents && <p className="ai">{card.documents}</p>}
      </div>
    </article>
  )
}
