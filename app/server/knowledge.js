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
import { createHash } from 'node:crypto'
import { knowledgeLd } from './ld.js'

export { knowledgeLd }

/** The text of an approved answer as one retrievable chunk; the first line is the header every part of a long chunk repeats. */
export const itemText = (item) => `Hỏi đáp ${item.id}. ${item.title}\n${item.answer}`

/** Slugs of the laws a knowledge item cites, in order, once each. */
export const citedLawSlugs = (item) =>
  [...new Set((item.citations ?? []).filter((c) => c.kind === 'law').map((c) => c.id.split('/')[0]))]

const sortKeys = (v) => {
  if (Array.isArray(v)) return v.map(sortKeys)
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])]))
  return v
}

/** SHA-256 (hex) of the JSON-LD with its keys sorted at every depth, so key order never changes the hash. */
export const contentHash = (ld) => createHash('sha256').update(JSON.stringify(sortKeys(ld)), 'utf8').digest('hex')

const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)

/**
 * items: knowledge item rows; laws: Map slug -> {effective_to}. Returns Map id -> {lawSlug, effectiveTo} for each item that
 * cites a law whose last day falls on or before today + horizonDays (a past day too: the law has already ended), naming the
 * citing law that ends first. A law the map does not know, or one with no end day, flags nothing.
 */
export function flagItems({ items, laws, today, horizonDays = 120 }) {
  const limit = addDays(today, horizonDays)
  const flagged = new Map()
  for (const item of items) {
    const ending = citedLawSlugs(item)
      .map((lawSlug) => ({ lawSlug, effectiveTo: laws.get(lawSlug)?.effective_to }))
      .filter((l) => l.effectiveTo && l.effectiveTo <= limit)
      .sort((a, b) => (a.effectiveTo < b.effectiveTo ? -1 : 1))
    if (ending.length) flagged.set(item.id, ending[0])
  }
  return flagged
}

/**
 * The hash the approval ledger stores for an answer: SHA-256 of {title, answer, citations, service_code} as they are stored in
 * the knowledge item, keys sorted. Nothing the database assigns at approval (the KT id, the time) is in it, so it can be
 * recomputed from the stored item at any later time.
 */
export const approvedHash = ({ title, answer, citations, service_code }) => contentHash({ title, answer, citations, service_code: service_code ?? null })
