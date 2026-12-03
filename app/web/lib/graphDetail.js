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

/**
 * What the detail panel of /do-thi shows for the box a visitor picked, taken from the same `view` the drawing is laid out from
 * (see `graphLayout`), so the panel and the drawing always agree. Services and documents exist only with at least one new ward,
 * as in the drawing.
 */
const servicesOf = (view) => ((view.merges ?? []).length ? view.services ?? [] : [])
const ref = (x) => ({ key: x.id, name: x.name })
const article = (a) => ({ key: a.id, name: a.name, href: a.href })

/** Each article of `documents` once, in the order they first appear. */
function uniqueArticles(documents) {
  const seen = new Map()
  for (const d of documents) for (const a of d.articles) if (!seen.has(a.id)) seen.set(a.id, article(a))
  return [...seen.values()]
}

/** The counts of the drawing's column headers: each old ward, new ward, service, document and article once. */
export function graphSummary(view) {
  const merges = view.merges ?? []
  const services = servicesOf(view)
  const documents = services.flatMap((s) => s.documents)
  return {
    olds: new Set(merges.flatMap((g) => g.olds.map((o) => o.id))).size,
    areas: new Set(merges.map((g) => g.area.id)).size,
    services: new Set(services.map((s) => s.id)).size,
    docs: new Set(documents.map((d) => d.id)).size,
    articles: uniqueArticles(documents).length,
  }
}

/** The detail of the box `key` of `graphLayout`; `null` for no key, a folded group (`group:…`) or a key the view does not hold. */
export function graphDetail(view, key) {
  if (!key || key.startsWith('group:')) return null
  const merges = view.merges ?? []
  const services = servicesOf(view)

  const o = merges.flatMap((g) => g.olds).find((x) => x.id === key)
  if (o) {
    return { kind: 'old', name: o.name, district: o.district, split: o.splitInto > 1 ? o.splitInto : 0, href: o.href, areas: merges.filter((g) => g.olds.some((x) => x.id === key)).map((g) => ref(g.area)) }
  }

  const g = merges.find((x) => x.area.id === key)
  if (g) return { kind: 'area', name: g.area.name, code: g.area.code, href: g.area.href, olds: g.olds.map(ref), services: services.map(ref) }

  const s = services.find((x) => x.id === key)
  if (s) {
    return {
      kind: 'service', name: s.name, code: s.code, href: s.href, areas: merges.map((x) => ref(x.area)),
      oldCount: new Set(merges.flatMap((x) => x.olds.map((y) => y.id))).size,
      docs: s.documents.map((d) => ({ key: d.id, code: d.code, title: d.title, articles: d.articles.map(article) })),
      articleCount: uniqueArticles(s.documents).length,
    }
  }

  const citing = services.filter((x) => x.documents.some((d) => d.id === key))
  if (!citing.length) return null
  const d = citing[0].documents.find((x) => x.id === key)
  return { kind: 'doc', code: d.code, title: d.title, services: citing.map(ref), articles: uniqueArticles(citing.flatMap((x) => x.documents.filter((y) => y.id === key))) }
}
