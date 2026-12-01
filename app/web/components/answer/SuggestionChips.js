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
/**
 * Questions the assistant has a published basis for, as chips (DESIGN.md section 5, Suggestion chips): a tap asks that question
 * at once, as a new question. disabled while a question is on its way.
 */
export default function SuggestionChips({ questions, onAsk, disabled = false }) {
  if (!questions.length) return null
  return (
    <ul className="suggest-chips" aria-label="Câu hỏi gợi ý">
      {questions.map((q) => <li key={q}><button type="button" className="chip suggest-chip" disabled={disabled} onClick={() => onAsk(q)}>{q}</button></li>)}
    </ul>
  )
}
