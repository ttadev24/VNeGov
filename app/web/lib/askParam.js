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
export const MAX_QUESTION = 500

// The shortest question an officer receives: POST /public/questions and the CHECK on api.questions.question (018) refuse
// anything shorter, while the assistant answers even one word.
export const MIN_OFFICER_QUESTION = 5

/** Why `question` cannot be sent to an officer as it is, or '' when it can. */
export function officerAskProblem(question) {
  return String(question ?? '').trim().length < MIN_OFFICER_QUESTION
    ? `Câu hỏi gửi cán bộ cần ít nhất ${MIN_OFFICER_QUESTION} ký tự. Hãy hỏi lại rõ hơn, rồi bấm Hỏi cán bộ.`
    : ''
}

/** Shown wherever a citizen types a question that may reach an officer: the question is stored and read by staff (spec 6.4). */
export const NO_ID_NUMBERS = 'Không ghi số căn cước, số giấy tờ hay số điện thoại vào câu hỏi.'

/** Under every e-mail box of a question sent to the Sở (DESIGN.md section 5); shown only when the server sends e-mail. */
export const MAIL_NOTE = 'Sở chỉ dùng địa chỉ này để báo cho bạn về câu hỏi này và xoá nó khi câu hỏi đóng.'

/** The address of Hỏi đáp that asks `question` once (D37). */
export const askHref = (question) => `/hoi-dap?hoi=${encodeURIComponent(question)}`

/** The question a link brings in ?hoi= (the ask box of the portal): trimmed, cut at MAX_QUESTION, none when empty. */
export function readAskParam(search) {
  const text = (new URLSearchParams(search).get('hoi') ?? '').trim().slice(0, MAX_QUESTION)
  return text || null
}

/** Title and busy line of the dialog that sends a question to the Sở (DESIGN.md section 5). */
export const OFFICER_DIALOG_TITLE = 'Gửi câu hỏi cho cán bộ Sở'
export const OFFICER_SUMMARY_BUSY = 'Đang tóm tắt câu hỏi…'
