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
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const DATA = new URL('../data/', import.meta.url).pathname
const FROM = 'luat-ho-tich-2014'
const TO = 'luat-ho-tich-2026'
const FILE = `${FROM}-2026.json`
const CHANGES = ['giu-nguyen', 'doi-thoi-han', 'doi-noi-dung', 'bo', 'gop', 'cho-nghi-dinh']
const CONFIDENCES = ['cao', 'trung-binh', 'can-xac-minh']
// A removed rule has nothing to point at; a delegated one may point at the article that delegates it.
const NEEDS_TARGET = ['giu-nguyen', 'doi-thoi-han', 'doi-noi-dung', 'gop']

/** Quotes are compared after NFC, single spaces and trim: the source PDFs and a typist differ in exactly these. */
export const normalizeQuote = (s) => s.normalize('NFC').replace(/\s+/g, ' ').trim()

const readLaws = () => [FROM, TO].map((slug) => JSON.parse(readFileSync(join(DATA, 'laws', `${slug}.json`), 'utf8')))

function checkSide(side, law, label) {
  if (!side || !Number.isInteger(side.article) || typeof side.quote !== 'string' || !side.quote.trim()) {
    return `${label} needs an integer article and a non-empty quote`
  }
  const article = law.articles.find((a) => a.number === side.article)
  if (!article) return `${label}: ${law.slug} has no Điều ${side.article}`
  if (!normalizeQuote(article.text).includes(normalizeQuote(side.quote))) {
    return `${label}: quote is not a verbatim part of ${law.slug} Điều ${side.article}`
  }
  return null
}

function rowError(row, laws) {
  if (!CHANGES.includes(row.change)) return `unknown change '${row.change}'`
  if (!CONFIDENCES.includes(row.confidence)) return `unknown confidence '${row.confidence}'`
  if (typeof row.note !== 'string') return 'note must be a string'
  if (row.confidence === 'can-xac-minh' && !row.note.trim()) return 'note must say why the row needs verification'
  if (!Array.isArray(row.to)) return 'to must be an array'
  if (row.change === 'bo' && row.to.length) return "a row with change 'bo' has no 2026 side"
  if (NEEDS_TARGET.includes(row.change) && !row.to.length) return `a row with change '${row.change}' needs a 2026 side`
  const from = checkSide(row.from, laws[FROM], 'from')
  if (from) return from
  for (const [i, side] of row.to.entries()) {
    const err = checkSide(side, laws[TO], `to[${i}]`)
    if (err) return err
  }
  return null
}

/**
 * Reads and checks the hand-made table Luật Hộ tịch 2014 -> 2026. M07 uses it as the answer key for the AI mapping,
 * so a quote that drifts from the law text is an error, not a warning.
 * @param {string} [dir] directory that holds the table file
 * @param {object[]} [laws] law objects as stored in app/data/laws; default reads the two Luật Hộ tịch files
 */
export function readCrosswalk(dir = join(DATA, 'crosswalk'), laws = readLaws()) {
  const path = join(dir, FILE)
  let table
  try {
    table = JSON.parse(readFileSync(path, 'utf8'))
  } catch (e) {
    throw new Error(`crosswalk ${FILE} cannot be read: ${e.message}`, { cause: e })
  }
  if (table.from !== FROM || table.to !== TO || !Array.isArray(table.rows) || !table.rows.length) {
    throw new Error(`crosswalk ${FILE}: needs from '${FROM}', to '${TO}' and a non-empty rows array`)
  }
  const bySlug = Object.fromEntries(laws.map((l) => [l.slug, l]))
  for (const slug of [FROM, TO]) {
    if (!bySlug[slug]) throw new Error(`crosswalk ${FILE}: law ${slug} is not loaded`)
  }
  const seen = new Set()
  table.rows.forEach((row, i) => {
    if (row === null || typeof row !== 'object' || Array.isArray(row)) {
      throw new Error(`crosswalk #${i}: a row must be an object`)
    }
    const id = typeof row.id === 'string' && row.id ? row.id : `#${i}`
    if (seen.has(id)) throw new Error(`crosswalk ${id}: duplicate row id`)
    seen.add(id)
    const err = rowError(row, bySlug)
    if (err) throw new Error(`crosswalk ${id}: ${err}`)
  })
  return table
}
