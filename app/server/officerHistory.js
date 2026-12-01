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
import { DOC_TYPES, FORM_CODES, FORM_PREFIX, GENERIC } from './paperCatalog.js'

const MAX_TURNS = 6
const MAX_TURN = 500
const MAX_PAPERS = 10
const KNOWN_PAPERS = new Set([...DOC_TYPES.map((d) => d.code), GENERIC.code])

// Form ids may contain dots, so the code is checked by its prefix and the layout list, not by a pattern.
export const knownPaperCode = (code) => typeof code === 'string'
  && (KNOWN_PAPERS.has(code) || (code.startsWith(FORM_PREFIX) && FORM_CODES.includes(code.slice(FORM_PREFIX.length))))

/**
 * What the citizen asked before sending the question, as the page declares it. Only the citizen's own words and paper type codes
 * are kept: never a value read from a paper, never a printed name. A wrong part is dropped, not refused, as with facts.
 */
export function cleanHistory(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const turns = (Array.isArray(raw.turns) ? raw.turns : [])
    .flatMap((t) => (typeof t === 'string' && t.trim() ? [t.trim().slice(0, MAX_TURN)] : []))
    .slice(-MAX_TURNS)
  const papers = [...new Set(Array.isArray(raw.papers) ? raw.papers.filter(knownPaperCode) : [])].slice(0, MAX_PAPERS)
  // The citizen may drop every earlier turn from a summarised question: the officer still has to learn the question was written by the AI.
  if (!turns.length && !papers.length && raw.summarized !== true) return null
  return raw.summarized === true ? { turns, papers, summarized: true } : { turns, papers }
}

// The names are looked up here, not stored, so a renamed paper type reads right on old questions.
export function paperNames(codes, catalog) {
  const byCode = new Map(catalog.map((p) => [p.code, p.name]))
  return codes.flatMap((c) => (byCode.has(c) ? [byCode.get(c)] : []))
}
