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
import { CaretRight, ChatCircleText, PencilSimpleLine, SealCheck, Tray } from '@phosphor-icons/react'
import { laneNote } from '../../lib/queueList.js'

// One tile per lane, in the order of the work: the lane's icon on its tinted tile (DESIGN.md section 1, the Department look).
// The card reads the lane's own title, so a lane has one name on the cards, the tabs and the chips.
const LOOK = {
  moi: { Icon: Tray, tone: 'pink' },
  'lam-ro': { Icon: ChatCircleText, tone: 'blue' },
  soan: { Icon: PencilSimpleLine, tone: 'amber' },
  duyet: { Icon: SealCheck, tone: 'green' },
}

/**
 * The four lanes of Hàng việc as cards (DESIGN.md section 5, Queue figures): the lane's count, then how many of it are late or how
 * near its next deadline is. Pressing a card shows that lane in the list; `shown` is the lane the list shows, or null.
 */
export default function QueueKpis({ lanes, now, shown, onShow }) {
  return (
    <div className="so-kpis" role="group" aria-label="Số câu theo trạng thái">
      {lanes.map((lane) => {
        const { Icon, tone } = LOOK[lane.key]
        const note = laneNote(lane.rows, now)
        return (
          <button key={lane.key} type="button" className="so-kpi" data-tone={tone} aria-pressed={shown === lane.key} onClick={() => onShow(lane.key)}>
            <span className="so-kpi-tile" aria-hidden="true"><Icon weight="duotone" /></span>
            <span className="so-kpi-text">
              <span className="so-kpi-label">{lane.title}</span>
              <span className="so-kpi-count">{lane.rows.length}</span>
              <span className="so-kpi-note" data-tone={note.tone}>{note.text}</span>
            </span>
            <CaretRight className="so-kpi-go" aria-hidden="true" />
          </button>
        )
      })}
    </div>
  )
}
