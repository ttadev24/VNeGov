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
export const MAX_QUESTION = 500

/** Shown wherever a citizen types a question that may reach an officer: the question is stored and read by staff (spec 6.4). */
export const NO_ID_NUMBERS = 'Không ghi số căn cước, số giấy tờ hay số điện thoại vào câu hỏi.'

/** The address of Hỏi đáp that asks `question` once (D37). */
export const askHref = (question) => `/hoi-dap?hoi=${encodeURIComponent(question)}`

/** The question a link brings in ?hoi= (the ask box of the portal): trimmed, cut at MAX_QUESTION, none when empty. */
export function readAskParam(search) {
  const text = (new URLSearchParams(search).get('hoi') ?? '').trim().slice(0, MAX_QUESTION)
  return text || null
}

