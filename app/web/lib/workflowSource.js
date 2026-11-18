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
import { api } from './api.js'

const norm = (s) => String(s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim()
const cache = new Map()

/** The stored document behind a step ({ sha256, name, lines }), read from the server once per page; a failed read is not kept. */
export function loadSource(sha256) {
  if (!cache.has(sha256)) {
    cache.set(sha256, api(`/designer/workflow/sources/${sha256}`).catch((e) => { cache.delete(sha256); throw e }))
  }
  return cache.get(sha256)
}

/** The text of lines `from` to `to` of a document, rows joined by " | " as the server reads table cells; '' when the span is empty. */
export const spanText = (lines, from, to) => (Array.isArray(lines) && from != null
  ? lines.filter((l) => l.n >= from && l.n <= (to ?? from)).map((l) => l.text).join(' | ')
  : '')

/** True when the quote the draft carries sits in the stored lines it points at: the draft's own text is never taken as proof. */
export function quoteMatches(lines, from, to, quote) {
  const q = norm(quote)
  return q !== '' && norm(spanText(lines, from, to)).includes(q)
}
