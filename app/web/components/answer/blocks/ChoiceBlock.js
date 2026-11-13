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
/**
 * The assistant asking back: the question and one button per answer. Only the latest question can be answered.
 * `quiet` leaves the question out when the page already shows it (the large-text screen draws it with the reading controls).
 */
export default function ChoiceBlock({ text, options, disabled, onChoose, quiet = false }) {
  return (
    <div className="blk-choice" role="group" aria-label={text}>
      {!quiet && <p className="blk-choice-q">{text}</p>}
      <div className="blk-choice-options">
        {options.map((o) => (
          <button key={o.key} type="button" className="btn" disabled={disabled} onClick={() => onChoose(o)}>
            {o.label}{o.isDefault && <span className="chip" data-tone="ok">mặc định</span>}
          </button>
        ))}
      </div>
    </div>
  )
}
