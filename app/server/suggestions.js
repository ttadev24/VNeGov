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

// Each sample asks something every published procedure states (documents, time, place, fee), so the answer has a basis.
const TEMPLATES = [(name) => `${name} cần giấy tờ gì?`, (name) => `${name} mất bao lâu?`, (name) => `${name} nộp ở đâu?`,
  (name) => `${name} tốn bao nhiêu tiền?`]

/** catalog: published procedures {code, name}[] -> up to four questions about the shortest-named ones, each with its procedure. */
export function sampleQuestions(catalog) {
  return catalog.filter((s) => typeof s?.code === 'string' && typeof s.name === 'string' && s.name.trim())
    .sort((a, b) => a.name.length - b.name.length || a.code.localeCompare(b.code))
    .slice(0, TEMPLATES.length)
    .map((s, i) => ({ question: TEMPLATES[i](s.name.trim()), source: `service:${s.code}` }))
}
