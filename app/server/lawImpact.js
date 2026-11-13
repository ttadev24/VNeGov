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
const ARTICLE = /^([a-z0-9-]{1,80})\/dieu-(\d{1,4})$/
const DAY = /^\d{4}-\d{2}-\d{2}$/

const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const list = (name, value) => {
  if (!Array.isArray(value)) throw new TypeError(`lawChangeImpact needs ${name} as a list`)
  return value
}
const dayNumber = (day) => Date.parse(`${day}T00:00:00Z`) / 86_400_000
const addDays = (day, n) => new Date((dayNumber(day) + n) * 86_400_000).toISOString().slice(0, 10)
// A citation is a bare article id or an object carrying one; anything else cites nothing.
const idOf = (entry) => (typeof entry === 'string' ? entry : isRecord(entry) && typeof entry.id === 'string' ? entry.id : null)
const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0)

// The Điều numbers of `law` that these citations name, once each.
function articlesOf(citations, law) {
  const found = new Set()
  if (!Array.isArray(citations)) return found
  for (const entry of citations) {
    const m = ARTICLE.exec(idOf(entry) ?? '')
    if (m && m[1] === law) found.add(Number(m[2]))
  }
  return found
}

// The old law's last day is the day before the new law starts; a crosswalk of exactly this pair also joins them.
function successors(laws, crosswalk, today) {
  const upcoming = laws.filter((l) => isRecord(l) && DAY.test(l.effectiveFrom ?? '') && l.effectiveFrom > today)
  const pairs = []
  for (const from of laws) {
    if (!isRecord(from) || !DAY.test(from.effectiveTo ?? '')) continue
    for (const to of upcoming) {
      if (to === from) continue
      const consecutive = to.effectiveFrom === addDays(from.effectiveTo, 1)
      const crossed = crosswalk?.from === from.slug && crosswalk?.to === to.slug
      if (consecutive || crossed) pairs.push([from, to])
    }
  }
  return pairs
}

/**
 * What a law that is about to replace another touches: for each old law with an end day and a newer law that starts in
 * the future, the procedures, checklist rules and knowledge items that cite an article of the old law.
 * @param {object} input
 * @param {object[]} input.laws law objects as stored in app/data/laws: slug, effectiveFrom, effectiveTo
 * @param {{ from?: string, to?: string, rows?: object[] } | null} [input.crosswalk] article table as readCrosswalk returns; used only for its own pair of laws
 * @param {object[]} input.services procedures (JSON-LD or rows with `jsonld`): identifier or code, legislation
 * @param {object[]} input.rules rule sets: service, rules[] with id and basis.article
 * @param {object[]} input.items knowledge items: id, citations [{ kind, id }]
 * @param {string} input.today day in force, YYYY-MM-DD
 */
export function lawChangeImpact({ laws, crosswalk = null, services, rules, items, today }) {
  list('laws', laws)
  list('services', services)
  list('rules', rules)
  list('items', items)
  if (!DAY.test(today ?? '')) throw new TypeError('lawChangeImpact needs today as YYYY-MM-DD')
  const table = Array.isArray(crosswalk?.rows) ? crosswalk.rows : []

  return successors(laws, crosswalk, today)
    .map(([from, to]) => {
      const crossRows = crosswalk?.from === from.slug && crosswalk?.to === to.slug ? table : []
      const target = (article) => {
        const hit = crossRows.filter((r) => r?.from?.article === article)
        return {
          to: [...new Set(hit.flatMap((r) => (Array.isArray(r.to) ? r.to.map((t) => t?.article) : [])).filter(Number.isInteger))].sort((a, b) => a - b),
          change: [...new Set(hit.map((r) => r.change).filter((c) => typeof c === 'string'))],
        }
      }
      const rows = []
      const push = (kind, key, id, articles) => {
        for (const article of [...articles].sort((a, b) => a - b)) rows.push({ [key]: id, kind, article, ...target(article) })
      }

      for (const s of services) {
        if (!isRecord(s)) continue
        const code = s.identifier ?? s.code
        const cited = articlesOf(s.legislation ?? s.jsonld?.legislation, from.slug)
        if (typeof code === 'string' && code && cited.size) push('service', 'code', code, cited)
      }
      for (const set of rules) {
        if (!isRecord(set) || typeof set.service !== 'string' || !Array.isArray(set.rules)) continue
        for (const rule of set.rules) {
          const cited = articlesOf([rule?.basis?.article], from.slug)
          if (typeof rule?.id === 'string' && cited.size) push('rule', 'code', `${set.service}/${rule.id}`, cited)
        }
      }
      for (const item of items) {
        if (!isRecord(item) || typeof item.id !== 'string' || !Array.isArray(item.citations)) continue
        const cited = articlesOf(item.citations.filter((c) => isRecord(c) && c.kind === 'law'), from.slug)
        if (cited.size) push('item', 'id', item.id, cited)
      }
      rows.sort((a, b) => byText(a.kind, b.kind) || byText(a.code ?? a.id, b.code ?? b.id) || a.article - b.article)
      const codesOf = (kind, key) => [...new Set(rows.filter((r) => r.kind === kind).map((r) => r[key]))]
      return {
        fromLaw: from.slug,
        toLaw: to.slug,
        effectiveFrom: to.effectiveFrom,
        daysLeft: dayNumber(to.effectiveFrom) - dayNumber(today),
        services: codesOf('service', 'code'),
        rules: codesOf('rule', 'code'),
        items: codesOf('item', 'id'),
        rows,
      }
    })
    .sort((a, b) => byText(a.effectiveFrom, b.effectiveFrom) || byText(a.fromLaw, b.fromLaw))
}
