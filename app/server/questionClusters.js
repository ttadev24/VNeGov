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
import { OTHER, questionsOf, ruleFacts } from './precheck.js'

// Cosine similarity at which two open questions are shown as asking the same thing; a starting point to tune on real questions.
export const SIMILAR_MIN = 0.8
const OTHER_LABEL = 'Trường hợp khác'
const UNKNOWN_PAPERS = 'Giấy máy chưa biết loại'
const NO_PAPERS = 'Không có'

export const cosine = (a, b) => {
  let dot = 0
  let na = 0
  let nb = 0
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i] }
  return na && nb ? dot / Math.sqrt(na * nb) : 0
}

/**
 * The text a question is compared by. A pre-check question starts with the procedure name, which makes two different cases of
 * one procedure look alike, so the lines the citizen wrote are compared instead; with no such line, the question itself.
 */
export function clusterText(row) {
  const precheck = row.context?.precheck
  return [...Object.values(precheck?.others ?? {}), ...(precheck?.papers ?? [])].join('; ') || row.question
}

const byAge = (a, b) => new Date(a.created_at) - new Date(b.created_at) || String(a.id).localeCompare(String(b.id))
const procedureOf = (row) => row.context?.serviceCode ?? null

// The cluster of the same procedure whose representative is closest to the row, or null. Only a higher score passes an older one.
function closestCluster(row, clusters, vectors, min) {
  const vector = vectors?.get(row.id)
  if (!vector) return null
  let closest = null
  let best = -Infinity
  for (const cluster of clusters) {
    const [representative] = cluster.rows
    const other = vectors.get(representative.id)
    if (!other || procedureOf(representative) !== procedureOf(row)) continue
    const score = cosine(vector, other)
    if (score >= min && score > best) {
      closest = cluster
      best = score
    }
  }
  return closest
}

/**
 * Groups questions around their oldest one, the representative, first in `rows` of its cluster. A question joins only on its
 * closeness to a representative, never to another member, so a chain A~B~C does not become one cluster.
 * `vectors` is Map id -> embedding, or null; a question without one stays alone.
 */
export function clusterQuestions(rows, vectors, { min = SIMILAR_MIN } = {}) {
  const clusters = []
  for (const row of [...rows].sort(byAge)) {
    const cluster = closestCluster(row, clusters, vectors, min)
    if (cluster) cluster.rows.push(row)
    else clusters.push({ id: row.id, rows: [row] })
  }
  return clusters
}

const labelOf = (fact, value) => (value === OTHER ? OTHER_LABEL : fact?.options.find((o) => o.value === value)?.label ?? String(value))

const papersOf = (context) => (context.precheck?.papers ?? []).map((name) => name.trim()).filter(Boolean)
// A pre-check question sent with no line at all: whatever paper it is about was never named, so there is nothing to compare.
const undescribed = (context) => Boolean(context.precheck) && !Object.keys(context.precheck.others ?? {}).length && !papersOf(context).length

// One form for a name however it was typed: accent marks composed or apart, capital letters or small.
const nameKey = (name) => name.normalize('NFC').toLowerCase()

// Papers the machine does not know have nothing but their names to go by: two lists are alike when they hold the same names,
// whatever the order.
function samePapers(a, b) {
  const mine = new Set(a.map(nameKey))
  const theirs = new Set(b.map(nameKey))
  return mine.size === theirs.size && [...mine].every((name) => theirs.has(name))
}

/**
 * Compares the contexts of two questions on each situation question the rules ask, and on each one either side answered with
 * another case, whose free text cannot be compared; different unknown papers are a difference too. It fails closed: an answer
 * missing on either side is unknown, so are the papers of a pre-check question sent with no description, and nothing is the
 * same case without one procedure on both sides and a rule set that asks something about it.
 */
export function sameCase(a, b, ruleSet) {
  const differs = []
  const unknown = []
  if (!ruleSet || !a?.serviceCode || a.serviceCode !== b?.serviceCode) return { same: false, differs, unknown }
  const asked = questionsOf(ruleSet)
  const mine = ruleFacts(a.facts, a.precheck?.others)
  const theirs = ruleFacts(b.facts, b.precheck?.others)
  const ids = new Set([...asked.map((f) => f.id), ...Object.keys(a.precheck?.others ?? {}), ...Object.keys(b.precheck?.others ?? {})])
  for (const id of ids) {
    const fact = ruleSet.facts?.find((f) => f.id === id)
    const question = fact?.question ?? id
    if (!Object.hasOwn(mine, id) || !Object.hasOwn(theirs, id)) unknown.push(question)
    else if (mine[id] !== theirs[id]) differs.push({ question, a: labelOf(fact, mine[id]), b: labelOf(fact, theirs[id]) })
  }
  const myPapers = papersOf(a)
  const theirPapers = papersOf(b)
  if (undescribed(a) || undescribed(b)) unknown.push(UNKNOWN_PAPERS)
  else if (!samePapers(myPapers, theirPapers)) differs.push({ question: UNKNOWN_PAPERS, a: myPapers.join(', ') || NO_PAPERS, b: theirPapers.join(', ') || NO_PAPERS })
  return { same: asked.length > 0 && !differs.length && !unknown.length, differs, unknown }
}
