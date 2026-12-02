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
const MAX_DOTS = 24

/**
 * The due strip of the desk (DESIGN.md section 5, Deadline desk): the five groups of dueGroups as buttons that filter the cards.
 * Each reads its label and its number; the dots only repeat the number and are hidden from screen readers. `active` is the key
 * of the picked group or null; onPick gets the key pressed, or null when the picked group is pressed again.
 */
export default function DeadlineStrip({ groups, active, onPick }) {
  return (
    <div className="due-strip" role="group" aria-label="Lọc theo hạn trả lời">
      {groups.map((group) => {
        const count = group.rows.length
        return (
          <button key={group.key} type="button" className="due-group" data-group={group.key} aria-pressed={active === group.key}
            onClick={() => onPick(active === group.key ? null : group.key)}>
            <span className="due-group-head">
              <span>{group.label}</span>{' '}
              <span className="due-group-count">{count}</span>
            </span>
            {count > 0 && (
              <span className="due-dots" aria-hidden="true">
                {Array.from({ length: Math.min(count, MAX_DOTS) }, (_, i) => <span key={i} className="due-dot" />)}
                {count > MAX_DOTS && <span className="due-more">+{count - MAX_DOTS}</span>}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
