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
import { compareVersions, formatRef, parseRef } from './package.js'

const DAY = /^\d{4}-\d{2}-\d{2}$/
const byDay = (a, b) => (a.effectiveFrom === b.effectiveFrom ? 0 : a.effectiveFrom < b.effectiveFrom ? 1 : -1)

// Only a package that ran here, runs or is scheduled can answer for a day: a province package is the running one, the
// scheduled one or one that started no later than the running one (history; a newer one left by a rollback, or another
// publisher's, never ran). With an installation, a national package at or below the national layer it runs on is
// covered by the province package stacked on it, so only a newer one stays; with none, every national package stays.
function canAnswer(row, ref, { running, scheduled, nationalRef, runningFrom }) {
  if (row.layer === 'tinh') return ref === running || ref === scheduled || (runningFrom !== null && row.effective_from <= runningFrom)
  if (running === null || nationalRef === null) return true
  return compareVersions(row.version, parseRef(nationalRef).version) > 0
}

// rows are api.packages rows of the instance; the running row's start day is read from them, as install always keeps it.
// A row kept before the service column existed has none and cannot say what it ran, so it is skipped (its start day
// still bounds the history). On one start day the running package wins, then a province package over a national one
// (it is what a province runs); the higher version only settles two packages that tie on everything else, so the order
// of rows never decides.
export function versionAt(rows, code, asOf, { running = null, scheduled = null, nationalRef = null } = {}) {
  // A day that does not compare as YYYY-MM-DD would quietly match no row and pass for "no version".
  if (typeof asOf !== 'string' || !DAY.test(asOf)) throw new TypeError(`versionAt needs a YYYY-MM-DD day, got ${asOf}`)
  const own = rows.filter((r) => r.code === code)
  const runningFrom = own.find((r) => formatRef(r.code, r.publisher_id, r.version) === running)?.effective_from ?? null
  const scope = { running, scheduled, nationalRef, runningFrom }
  const candidates = own
    .map((r) => ({ row: r, ref: formatRef(r.code, r.publisher_id, r.version) }))
    .filter(({ row: r, ref }) => r.service != null && typeof r.effective_from === 'string' && r.effective_from <= asOf && canAnswer(r, ref, scope))
    .map(({ row: r, ref }) => ({ ref, layer: r.layer, effectiveFrom: r.effective_from, service: r.service, version: r.version }))
  const [best] = candidates.toSorted((a, b) => byDay(a, b)
    || Number(b.ref === running) - Number(a.ref === running)
    || Number(b.layer === 'tinh') - Number(a.layer === 'tinh')
    || compareVersions(b.version, a.version))
  if (!best) return null
  const { version: _, ...found } = best
  return found
}

// A Map that forgets its oldest entry past `limit`, for results named by refs (a ref names one signed content).
export function boundedMap(limit) {
  const map = new Map()
  return {
    get: (key) => map.get(key),
    set(key, value) {
      map.delete(key)
      map.set(key, value)
      if (map.size > limit) map.delete(map.keys().next().value)
    },
    get size() { return map.size },
  }
}
