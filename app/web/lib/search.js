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
const LIMIT = 8

export const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase()

// Filters procedures and pages in the browser for the top bar search (design D20): every word must appear, accents ignored.
export function searchItems(query, { services, pages }) {
  const words = fold(query).split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const q = words.join(' ')
  const hit = (text) => { const t = fold(text); return words.every((w) => t.includes(w)) }
  const found = services.filter((s) => hit(`${s.code} ${s.name}`))
  const byCode = found.filter((s) => s.code.startsWith(q))
  const rest = found.filter((s) => !s.code.startsWith(q))
  const asService = (s) => ({ label: s.name, href: `/id/service/${s.code}`, kind: 'service', code: s.code })
  const asPage = (p) => ({ label: p.label, href: p.path, kind: 'page' })
  return [...byCode.map(asService), ...rest.map(asService), ...pages.filter((p) => hit(p.label)).map(asPage)].slice(0, LIMIT)
}
