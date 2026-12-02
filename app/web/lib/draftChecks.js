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
// The three checks the server runs on a drafted answer (app/server/questions.js checkDraft), in the order the chips show them.
const CHECKS = [
  ['citations', 'Trích dẫn hợp lệ', 'Căn cứ chưa đủ hoặc không có trong kho'],
  ['numbers', 'Con số khớp nguồn', 'Có con số không nằm trong nguồn đã trích'],
  ['inForce', 'Căn cứ còn hiệu lực', 'Có căn cứ trích luật đã hết hiệu lực'],
]

/** The chips for a draft's checks: [{ key, ok, text }]; empty while the draft has not been through the checker. */
export function checkItems(checks) {
  if (!checks || typeof checks !== 'object') return []
  return CHECKS.map(([key, good, bad]) => ({ key, ok: checks[key] === true, text: checks[key] === true ? good : bad }))
}

/** True only when all three checks passed; the server refuses to submit anything else. */
export const checksPassed = (checks) => checkItems(checks).length > 0 && checkItems(checks).every((c) => c.ok)

/**
 * True when "Trình Lãnh đạo Sở" may send: the text on screen is the saved one and passed the checks. The server submits the
 * saved draft, so the button and its "Thử lại" both go through this.
 */
export const readyToSubmit = ({ editable, saved, dirty, checks }) => editable && saved && !dirty && checksPassed(checks)
