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
const PLACES = ['dang-chay', 'ban-nhap', 'goi-da-giu', 'danh-muc']
const NATIONAL_LAYER = 'quoc-gia'
// law_updates.status as stored; 'chua-soan' is the absence of any update.
const STATUS = { nhap: 'ban-nhap', 'da-duyet': 'da-duyet', 'da-phat-hanh': 'da-phat-hanh' }
const NOT_DRAFTED = 'chua-soan'
const ARTICLE_NUMBER = /^\d{1,4}$/

const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const list = (name, value) => {
  if (!Array.isArray(value)) throw new TypeError(`lawImpact needs ${name} as a list`)
  return value
}

// A citation is a bare article id or an object carrying one, depending on who built the package; anything else cites nothing.
const idOf = (entry) => (typeof entry === 'string' ? entry : isRecord(entry) && typeof entry.id === 'string' ? entry.id : null)

// The article numbers this entry cites in the old law, by id.
function citedArticles(legislation, fromLaw) {
  const found = new Map()
  if (!Array.isArray(legislation)) return found
  const prefix = `${fromLaw}/dieu-`
  for (const entry of legislation) {
    const id = idOf(entry)
    if (id?.startsWith(prefix) && ARTICLE_NUMBER.test(id.slice(prefix.length))) found.set(id, Number(id.slice(prefix.length)))
  }
  return found
}

/**
 * Which procedures cite an article of `fromLaw`, wherever this instance knows them: running services, drafts, packages kept
 * in the Kho and the cached catalogs of the sources. One entry per code, however many places hold it.
 * @param {object} input
 * @param {string} input.fromLaw slug of the law being replaced
 * @param {string} input.toLaw slug of the law that replaces it
 * @param {{ from?: string, to?: string, rows?: object[] }} [input.crosswalk] article table as readCrosswalk returns; used only for this pair of laws
 * @param {object[]} input.services api.services rows: code, name, status, jsonld, draft
 * @param {object[]} input.packages api.packages rows: code, name, layer, legislation
 * @param {object[]} input.catalogs entries of the sources' cached catalogs: code, name, layer, legislation
 * @param {Record<string, { status: string }>} [input.updates] latest law update per code
 */
export function lawImpact({ fromLaw, toLaw, crosswalk = null, services, packages, catalogs, updates = {} }) {
  const places = [
    ['dang-chay', list('services', services).filter((s) => isRecord(s) && s.status === 'xuat-ban').map((s) => ({ ...s, legislation: s.jsonld?.legislation }))],
    ['ban-nhap', services.filter((s) => isRecord(s)).map((s) => ({ ...s, legislation: s.draft?.legislation }))],
    ['goi-da-giu', list('packages', packages)],
    ['danh-muc', list('catalogs', catalogs)],
  ]
  const table = crosswalk?.from === fromLaw && crosswalk?.to === toLaw && Array.isArray(crosswalk.rows) ? crosswalk.rows : []
  const rowsOf = (article) => table.filter((r) => r?.from?.article === article && typeof r.id === 'string').map((r) => r.id)

  const byCode = new Map()
  const national = new Set()
  for (const [place, entries] of places) {
    for (const entry of entries) {
      if (!isRecord(entry) || typeof entry.code !== 'string' || !entry.code) continue
      // A national package makes the code national even when it does not cite the old law itself: the release goes through it.
      if ((place === 'goi-da-giu' || place === 'danh-muc') && entry.layer === NATIONAL_LAYER) national.add(entry.code)
      const cited = citedArticles(entry.legislation, fromLaw)
      if (!cited.size) continue
      const found = byCode.get(entry.code) ?? { name: null, where: new Set(), cites: new Map() }
      found.name ??= typeof entry.name === 'string' && entry.name ? entry.name : null
      found.where.add(place)
      for (const [id, article] of cited) found.cites.set(id, article)
      byCode.set(entry.code, found)
    }
  }

  // Both lookups are own-key only: a code or a status named like an Object.prototype key is unknown, not a function.
  const statusOf = (code) => {
    const status = Object.hasOwn(updates ?? {}, code) ? updates[code]?.status : undefined
    return typeof status === 'string' && Object.hasOwn(STATUS, status) ? STATUS[status] : NOT_DRAFTED
  }
  const procedures = [...byCode]
    .map(([code, found]) => ({
      code,
      name: found.name ?? code,
      where: PLACES.filter((p) => found.where.has(p)),
      cites: [...found.cites].map(([id, article]) => ({ id, article, rows: rowsOf(article) })).sort((a, b) => a.article - b.article),
      status: statusOf(code),
      national: national.has(code),
    }))
    .sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0))
  return { from: fromLaw, to: toLaw, count: procedures.length, procedures }
}
