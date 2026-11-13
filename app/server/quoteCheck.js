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
import { normalizeQuote } from './crosswalk.js'

// A model that copies a few words or the whole article has not located anything (D8).
export const MIN_QUOTE = 20
const WHOLE_ARTICLE = 0.95
const NO_MATCH = 'Không ghép được: đoạn trích không có trong điều luật'
export const NO_TARGET = ['bo', 'cho-nghi-dinh']

const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)

const SPACE = /\s/

// The text with every run of whitespace as one space, and for each of its characters the index it came from.
function collapsed(text) {
  const chars = []
  const from = []
  for (let i = 0; i < text.length; i++) {
    const space = SPACE.test(text[i])
    if (space && chars.at(-1) === ' ') continue
    chars.push(space ? ' ' : text[i])
    from.push(i)
  }
  return { flat: chars.join(''), from }
}

/**
 * The span of the article text the quote matches, letting any run of whitespace stand for any other, or null. Callers
 * store the span, not the quote: the excerpt guard (layers.excerptErrors) compares raw text without normalising. A plain
 * substring search on the collapsed text, never a pattern built from the quote: the quote is data, may come from the
 * model at any length, and must not be able to throw or stall the check.
 */
function rawSpan(quote, text, strict) {
  if (typeof quote !== 'string' || typeof text !== 'string') return null
  const q = normalizeQuote(quote)
  if (!q || q.length > text.length) return null
  const { flat, from } = collapsed(text)
  const at = flat.indexOf(q)
  if (at < 0) return null
  // q is trimmed, so its first and last characters are not whitespace and map to exact positions in the text.
  const span = text.slice(from[at], from[at + q.length - 1] + 1)
  return !strict || (span.length >= MIN_QUOTE && span.length < text.length * WHOLE_ARTICLE) ? span : null
}

// Crosswalk lines quote each clause of the old article on its own, so the old side may be several pieces.
function checkedOld(quote, oldArticle, strict) {
  const pieces = Array.isArray(quote) ? quote : [quote]
  const spans = pieces.map((q) => rawSpan(q, oldArticle?.text, strict))
  if (!pieces.length || spans.some((s) => s === null)) return { ok: false, quote_old: quote }
  return { ok: true, quote_old: Array.isArray(quote) ? spans : spans[0] }
}

// The checked form of one target, or null when its article is unknown or its quote is not verbatim.
function checkedEntry(entry, newArticles, strict) {
  if (!isRecord(entry) || !Number.isInteger(entry.article)) return null
  const article = newArticles.find((a) => a.number === entry.article)
  const span = article ? rawSpan(entry.quote_new, article.text, strict) : null
  return span ? { article: entry.article, quote_new: span } : null
}

/**
 * Keeps only the targets whose quote is verbatim in the cited article of the new law (D8). Law text and model output are
 * data: they are only compared, never run or interpolated.
 * @param {object} proposal { to: [{article, quote_new}], quote_old: string | string[], note, ... }
 * @param {{ oldArticle?: {text: string}, newArticles: {number: number, text: string}[] }} articles
 * @param {{ strict?: boolean }} [options] strict for model output: a quote under 20 characters or the whole article fails
 * @returns {object} a new proposal with the kept `to`, `checks: {old, new}` aligned with it, and the note
 */
export function checkQuotes(proposal, { oldArticle, newArticles = [] } = {}, { strict = false } = {}) {
  const input = isRecord(proposal) ? structuredClone(proposal) : {}
  const given = Array.isArray(input.to) ? input.to : []
  const to = given.map((e) => checkedEntry(e, newArticles, strict)).filter(Boolean)
  const note = typeof input.note === 'string' ? input.note : ''
  const lost = given.length > 0 && to.length === 0 && !note.includes(NO_MATCH)
  const old = checkedOld(input.quote_old, oldArticle, strict)
  return {
    ...input,
    to,
    quote_old: old.quote_old,
    checks: { old: old.ok, new: to.map(() => true) },
    note: lost ? [note, NO_MATCH].filter(Boolean).join('\n') : note,
  }
}

/**
 * Whether a quote is verbatim in a text, letting any run of whitespace stand for any other. A quote under `minChars`
 * characters has not located anything, so it never passes.
 * @param {string} quote the text claimed to be quoted
 * @param {string} text the text it must appear in
 * @param {{ minChars?: number }} [options]
 * @returns {{ ok: boolean, span: { start: number, end: number } | null }} offsets of the match in `text`
 */
export function quoteIn(quote, text, { minChars = MIN_QUOTE } = {}) {
  const none = { ok: false, span: null }
  if (typeof quote !== 'string' || typeof text !== 'string' || quote.trim().length < minChars) return none
  const span = rawSpan(quote, text, false)
  if (span === null) return none
  const start = text.indexOf(span)
  return { ok: true, span: { start, end: start + span.length } }
}
