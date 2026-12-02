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

/**
 * The question of the assistant (an `ask` item of a run) and, when `onAnswer` is given, one button for each choice. Drawn in
 * the chat and as the floating card of the stage. `onAnswer(choiceId)` is called by the button; `busy` shuts the buttons.
 */
export default function AskCard({ item, busy, onAnswer }) {
  return (
    <div className="ag-ask">
      <p>{item.question}</p>
      {onAnswer && (
        <div className="ag-choices">
          {(item.choices ?? []).map((choice) => (
            <button key={choice.id} type="button" className="btn" aria-disabled={busy || undefined} onClick={() => onAnswer(choice.id)}>{choice.label}</button>
          ))}
        </div>
      )}
    </div>
  )
}
