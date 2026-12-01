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
import { progressText } from '../../lib/checklistView.js'

const RADIUS = 22
const LENGTH = 2 * Math.PI * RADIUS

/** The ring of DESIGN.md section 5: done over total of the required papers, with a sentence for a screen reader. */
export default function ProgressRing({ done, total, label }) {
  const share = total ? Math.min(1, done / total) : 0
  return (
    <span className="ring" role="img" aria-label={label ?? progressText({ requiredDone: done, requiredTotal: total })}>
      <svg viewBox="0 0 56 56" aria-hidden="true" focusable="false">
        <circle className="ring-track" cx="28" cy="28" r={RADIUS} />
        <circle className="ring-bar" cx="28" cy="28" r={RADIUS} strokeDasharray={`${LENGTH * share} ${LENGTH}`} />
      </svg>
      <b aria-hidden="true">{done}/{total}</b>
    </span>
  )
}
