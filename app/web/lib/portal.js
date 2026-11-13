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
// What the portal at / shows, derived only from public answers (D14, D38). Every function is pure: the page fetches,
// these decide. A value the page could not read arrives as null and leaves its line or figure out, never a 0.

const isText = (v) => typeof v === 'string' && v !== ''

/** The wards of /public/areas, or none when the answer is not a list. */
export const listOf = (areas) => (Array.isArray(areas) ? areas.filter((a) => a !== null && typeof a === 'object') : [])

/** The middle line of the hero title: the wards /public/areas lists, or every ward when it could not be read (S5). */
export function heroWardLine(areas) {
  const n = listOf(areas).length
  return n ? `${n} xã, phường` : 'Mọi xã, phường'
}

/** The names of the first procedures of /public/services for the hero, each with the question it asks; null when unread. */
export function heroProcedures(services, n = 5) {
  if (!Array.isArray(services)) return null
  const named = services.filter((s) => isText(s?.name))
  return { rows: named.slice(0, n).map((s) => ({ code: s.code, name: s.name, question: `${s.name} cần những giấy tờ gì?` })), total: named.length }
}

/** The figures of the app tiles: a key is present only when its source was read (D39). */
export function appFigures({ services, evidence }) {
  const out = {}
  if (Array.isArray(services)) out.procedures = services.length
  if (Array.isArray(evidence?.evidence?.documents)) out.sources = evidence.evidence.documents.length
  return out
}

/** /public/status for the portal: null when unreadable. */
export function statusView(status) {
  if (!Array.isArray(status?.services)) return null
  return { services: status.services }
}
