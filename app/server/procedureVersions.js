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
import { compareVersions, formatRef } from './package.js'

const DAY = /^\d{4}-\d{2}-\d{2}$/
const byDay = (a, b) => (a.effectiveFrom === b.effectiveFrom ? 0 : a.effectiveFrom < b.effectiveFrom ? 1 : -1)

// rows are api.packages rows. A row kept before the service column existed has none and cannot say what it ran, so it
// is skipped. On one start day the running package wins, then a province package over a national one (it is what a
// province runs); the higher version only settles two packages that tie on everything else, so the order of rows never decides.
export function versionAt(rows, code, asOf, { running = null } = {}) {
  // A day that does not compare as YYYY-MM-DD would quietly match no row and pass for "no version".
  if (typeof asOf !== 'string' || !DAY.test(asOf)) throw new TypeError(`versionAt needs a YYYY-MM-DD day, got ${asOf}`)
  const candidates = rows
    .filter((r) => r.code === code && r.service != null && typeof r.effective_from === 'string' && r.effective_from <= asOf)
    .map((r) => ({ ref: formatRef(r.code, r.publisher_id, r.version), layer: r.layer, effectiveFrom: r.effective_from, service: r.service, version: r.version }))
  const [best] = candidates.toSorted((a, b) => byDay(a, b)
    || Number(b.ref === running) - Number(a.ref === running)
    || Number(b.layer === 'tinh') - Number(a.layer === 'tinh')
    || compareVersions(b.version, a.version))
  if (!best) return null
  const { version: _, ...found } = best
  return found
}
