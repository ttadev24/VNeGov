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
import { CaretRight } from '@phosphor-icons/react'

/**
 * A row of figure cards that filter the list under them (DESIGN.md section 5, Figure filters), as the lane cards of Hàng việc:
 * each card names what it counts, the count and one line, and pressing it shows those in the list (`shown` is the card pressed,
 * or null). cards: [{ key, label, count, note, noteTone, Icon, tone }] with tone pink, blue, amber or green. Without `onShow`
 * the cards are plain figures.
 */
export default function StatCards({ label, cards, shown = null, onShow }) {
  return (
    <div className="so-kpis so-kpis-fit" role="group" aria-label={label}>
      {cards.map(({ key, label: name, count, note, noteTone, Icon, tone }) => {
        const inner = (
          <>
            <span className="so-kpi-tile" aria-hidden="true"><Icon weight="duotone" /></span>
            <span className="so-kpi-text">
              <span className="so-kpi-label">{name}</span>
              <span className="so-kpi-count">{count.toLocaleString('vi-VN')}</span>
              {note && <span className="so-kpi-note" data-tone={noteTone}>{note}</span>}
            </span>
          </>
        )
        return onShow
          ? (
            <button key={key} type="button" className="so-kpi" data-tone={tone} aria-pressed={shown === key} onClick={() => onShow(key)}>
              {inner}
              <CaretRight className="so-kpi-go" aria-hidden="true" />
            </button>
          )
          : <div key={key} className="so-kpi so-stat" data-tone={tone}>{inner}</div>
      })}
    </div>
  )
}
