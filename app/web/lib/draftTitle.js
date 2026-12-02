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
const MAX_TITLE = 200

/**
 * The title a new draft starts with. The question of a pre-check is "<procedure>: <the citizen's own lines>" and the title
 * of an approved entry is shown to others, so only the procedure is taken; without one the officer writes the title.
 */
export function draftTitle({ question, context }) {
  const end = context?.precheck ? Math.max(question.indexOf(': '), 0) : question.length
  return question.slice(0, Math.min(end, MAX_TITLE))
}
