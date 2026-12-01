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
import { lawLabel } from './assistant.js'

const HORIZON = 120
// Worst first: an entry takes the first of these that one of its articles is in.
const WORST = ['het-hieu-luc', 'chua-hieu-luc', 'sap-het', 'dang-dung']
const CONFIDENCE = ['can-xac-minh', 'trung-binh', 'cao']

const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
const byCode = (a, b) => a.localeCompare(b, 'en', { numeric: true })
const unique = (values) => [...new Set(values)]

/** The state on `day` of what is in force from `from` to `to`, its last day included; either end may be missing. */
export function stateOn({ from, to }, day, horizon = HORIZON) {
  if (to && to < day) return 'het-hieu-luc'
  if (from && from > day) return 'chua-hieu-luc'
  if (to && to <= addDays(day, horizon)) return 'sap-het'
  return 'dang-dung'
}

// The articles a knowledge item rests on ('<slug>/dieu-<n>' or an annex), once each, by code.
const articlesOf = (item) =>
  unique((item.citations ?? []).filter((c) => c?.kind === 'law' && typeof c.id === 'string' && c.id.includes('/')).map((c) => c.id)).sort(byCode)

// An article of a law that is not loaded keeps its place: it has no days, so it reads as in force, as flagItems reads it.
function articleOf(id, laws, day) {
  const [slug, part] = id.split('/')
  const law = laws.get(slug)
  const from = law?.effective_from ?? null
  const until = law?.effective_to ?? null
  const number = /^dieu-(\d+)$/.exec(part)?.[1]
  const where = number ? `Điều ${number}` : part.startsWith('phu-luc') ? 'Phụ lục' : part
  return { id, label: `${lawLabel(law, slug)}, ${where}`, law: slug, status: stateOn({ from, to: until }, day), until, from, uses: 0 }
}

// What the hand-made table says each ended article became: one line for each old article, every one of its rows joined.
function linesOf(table, articles) {
  if (!table) return []
  const rowsOf = new Map()
  for (const row of table.rows) {
    const id = `${table.from}/dieu-${row.from.article}`
    rowsOf.set(id, [...(rowsOf.get(id) ?? []), row])
  }
  return articles
    .filter((a) => a.status === 'het-hieu-luc' && rowsOf.has(a.id))
    .map(({ id }) => {
      const rows = rowsOf.get(id)
      return {
        from: id,
        to: unique(rows.flatMap((r) => r.to.map((t) => `${table.to}/dieu-${t.article}`))).sort(byCode),
        changes: unique(rows.map((r) => r.change)),
        confidence: CONFIDENCE.find((level) => rows.some((r) => r.confidence === level)),
      }
    })
}

/**
 * The basis map of one day: the knowledge items, the procedures they belong to, the articles they cite, and what the table
 * of a replaced law says the ended articles became. items, laws and services are platform rows; crosswalk is the table as
 * readCrosswalk returns it, or null when it cannot be read. asOf is the day on view; today is passed through for the layout.
 */
export function basisGraph({ items, laws, services, crosswalk, asOf, today }) {
  const lawBySlug = new Map(laws.map((law) => [law.slug, law]))
  const articles = new Map()
  const links = []
  const listed = [...items].sort((a, b) => byCode(a.id, b.id)).map((item) => {
    const cited = articlesOf(item).map((id) => {
      const article = articles.get(id) ?? articleOf(id, lawBySlug, asOf)
      // A replaced entry keeps its line to the article and no longer rests on it.
      articles.set(id, { ...article, uses: article.uses + (item.replaced_by ? 0 : 1) })
      links.push([item.id, id])
      return article
    })
    return {
      id: item.id,
      title: item.title,
      serviceCode: item.service_code ?? null,
      status: item.replaced_by ? 'da-thay' : (WORST.find((state) => cited.some((a) => a.status === state)) ?? 'dang-dung'),
      until: cited.map((a) => a.until).filter(Boolean).sort()[0] ?? null,
      replacedBy: item.replaced_by ?? null,
    }
  })
  const lines = linesOf(crosswalk, [...articles.values()].sort((a, b) => byCode(a.id, b.id)))
  for (const id of lines.flatMap((line) => line.to)) if (!articles.has(id)) articles.set(id, articleOf(id, lawBySlug, asOf))
  const names = new Map(services.map((s) => [s.code, s.name]))
  const count = (status) => listed.filter((i) => i.status === status).length
  return {
    asOf,
    today,
    services: unique(listed.map((i) => i.serviceCode).filter(Boolean)).sort(byCode).map((code) => ({ code, name: names.get(code) ?? code })),
    items: listed,
    articles: [...articles.values()].sort((a, b) => byCode(a.id, b.id)),
    links,
    crosswalk: lines,
    crosswalkFailed: !crosswalk,
    counts: { review: count('het-hieu-luc'), soon: count('sap-het') },
  }
}
