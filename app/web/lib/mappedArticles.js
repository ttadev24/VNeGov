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
import { formatDay } from './asOf.js'
import { idPath } from './sourceText.js'

// '<law slug>/dieu-<n>', as the server's /id/law pages take it.
const ARTICLE = /^[a-z0-9-]{1,80}\/dieu-\d{1,4}$/
const MOST = 10

/** The articles `?dieu=` names: the well-formed parts, once each, at most ten; any other part is dropped. */
export function parseArticles(value) {
  if (typeof value !== 'string') return []
  return [...new Set(value.split(',').filter((part) => ARTICLE.test(part)))].slice(0, MOST)
}

/** What the table says the entry's ended articles became, read from a graph of GET /api/knowledge/graph (none without one). */
export function mappedArticles(graph, itemId) {
  const bases = new Set((graph?.links ?? []).filter(([item]) => item === itemId).map(([, article]) => article))
  const targets = (graph?.crosswalk ?? []).filter((line) => bases.has(line.from)).flatMap((line) => line.to)
  return parseArticles(targets.join(','))
}

/** Where a revision draft is edited, naming the articles to set beside it. */
export const revisionPath = (draftId, articles = []) =>
  `/so/tri-thuc?soan=${draftId}${articles.length ? `&dieu=${articles.join(',')}` : ''}`

/**
 * The named articles the store holds, each { id, from } with the first day of its law; one the store does not have is left out.
 * Any other failure rejects, so the page can say so and ask again.
 */
export async function readArticles(ids, fetcher = fetch) {
  const read = await Promise.all(ids.map(async (id) => {
    const res = await fetcher(idPath(`article:${id}`), { headers: { Accept: 'application/ld+json' } })
    if (res.status === 404) return null
    if (!res.ok) throw new Error(`GET /id/law/${id} answered ${res.status}`)
    const { validFrom } = await res.json()
    return { id, from: validFrom ?? null }
  }))
  return read.filter(Boolean)
}

/** What stands in the way of an article not yet in force on `today` (the real day, which drafting follows); '' when nothing does. */
export const waitNote = (from, today) => (from && from > today ? `Chưa trình được trước ${formatDay(from)}` : '')
