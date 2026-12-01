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
// Where the text of a cited source lives: /id/... answers JSON-LD to anyone (app/server/routes/id.js).
const PATHS = {
  article: (rest) => `/id/law/${rest}`,
  service: (rest) => `/id/service/${rest}`,
  'hoi-dap': (rest) => `/id/hoi-dap/${rest}`,
  area: (rest) => `/id/area/${rest}`,
}

/** A citation id ("article:nd-123-2015/dieu-22", "service:1.004873") -> the page of the source; null for an id this does not know. */
export function idPath(id) {
  const match = /^([a-z-]+):(.+)$/.exec(typeof id === 'string' ? id : '')
  const make = match && PATHS[match[1]]
  return make ? make(match[2].replace(/#p\d+$/, '')) : null
}

const isLink = (s) => /^https?:\/\//.test(s)

function strings(value, out = []) {
  if (typeof value === 'string') {
    if (!isLink(value)) out.push(value)
  } else if (Array.isArray(value)) {
    value.forEach((v) => strings(v, out))
  } else if (value && typeof value === 'object') {
    for (const [key, v] of Object.entries(value)) if (!key.startsWith('@')) strings(v, out)
  }
  return out
}

/** The readable text of a source's JSON-LD: an article's text, a knowledge item's answer, else every string a procedure holds. */
export function ldText(ld) {
  if (typeof ld?.text === 'string') return ld.text
  if (typeof ld?.acceptedAnswer?.text === 'string') return ld.acceptedAnswer.text
  return strings(ld).join('. ')
}

const WORD = /[\p{L}\p{N}]+(?:[.,][\p{N}]+)*%?/gu
const UNITS = new Set(['ngày', 'giờ', 'tháng', 'năm', 'đồng', 'triệu', 'nghìn', 'ngàn', 'tỷ', '%'])
const GRAM = 3
const isNumber = (w) => /^\p{N}/u.test(w)
// "03" and "3", "8.000" and "8000" are the same figure.
const figure = (w) => w.replace(/\D/g, '').replace(/^0+(?=\d)/, '')

const wordsOf = (text) => [...text.matchAll(WORD)].map((m) => ({ w: m[0].toLowerCase().normalize('NFC'), start: m.index, end: m.index + m[0].length }))

// The character ranges of the source the draft draws on: a run of three words the draft repeats, or a figure the draft states (with its unit).
function quotedRanges(source, draft) {
  const src = wordsOf(source)
  const dst = wordsOf(draft)
  const grams = new Set(dst.slice(0, Math.max(0, dst.length - GRAM + 1)).map((_, i) => dst.slice(i, i + GRAM).map((x) => x.w).join(' ')))
  const figures = new Set(dst.filter((x) => isNumber(x.w)).map((x) => figure(x.w)))
  const marked = new Array(src.length).fill(false)
  src.forEach((x, i) => {
    if (i + GRAM <= src.length && grams.has(src.slice(i, i + GRAM).map((y) => y.w).join(' '))) for (let k = i; k < i + GRAM; k++) marked[k] = true
    if (isNumber(x.w) && figures.has(figure(x.w))) {
      marked[i] = true
      if (UNITS.has(src[i + 1]?.w)) marked[i + 1] = true
    }
  })
  const ranges = []
  for (let i = 0; i < src.length; i++) {
    if (!marked[i]) continue
    let j = i
    while (marked[j + 1]) j++
    ranges.push([src[i].start, src[j].end])
    i = j
  }
  return ranges
}

const UNMARKED_EXCERPT = 280

/**
 * The part of a cited source to show next to a draft: [{ text, mark }], with mark true on what the draft quotes. Only the
 * neighbourhood of the quoted parts is kept (… where the source goes on); a source the draft does not quote shows its start.
 */
export function markSegments(source, draft, { pad = 100, maxWindows = 3 } = {}) {
  const text = String(source ?? '').replace(/\s+/g, ' ').trim()
  const ranges = quotedRanges(text, String(draft ?? '').replace(/\s+/g, ' '))
  if (!ranges.length) return [{ text: text.length > UNMARKED_EXCERPT ? `${text.slice(0, UNMARKED_EXCERPT).trimEnd()} …` : text, mark: false }]
  const windows = []
  for (const [start, end] of ranges) {
    const from = Math.max(0, start - pad)
    const to = Math.min(text.length, end + pad)
    const last = windows.at(-1)
    if (last && from <= last.to) last.to = Math.max(last.to, to)
    else windows.push({ from, to })
  }
  const segments = []
  windows.slice(0, maxWindows).forEach(({ from, to }, n) => {
    segments.push({ text: from > 0 ? (n === 0 ? '… ' : ' … ') : '', mark: false })
    let at = from
    for (const [start, end] of ranges.filter(([s, e]) => e > from && s < to)) {
      if (start > at) segments.push({ text: text.slice(at, start), mark: false })
      segments.push({ text: text.slice(Math.max(start, from), Math.min(end, to)), mark: true })
      at = Math.min(end, to)
    }
    if (at < to) segments.push({ text: text.slice(at, to), mark: false })
    if (to < text.length) segments.push({ text: ' …', mark: false })
  })
  return segments.filter((s) => s.text !== '')
}

const cache = new Map()

/** The text of a cited source, fetched once per page load; rejects with the server's status when the source is missing. */
export function sourceText(id) {
  const path = idPath(id)
  if (!path) return Promise.reject(new Error('Căn cứ này không có địa chỉ để mở'))
  if (!cache.has(path)) {
    const pending = fetch(path, { headers: { Accept: 'application/ld+json' } })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`Không mở được căn cứ (${res.status})`))))
      .then(ldText)
    cache.set(path, pending)
    // A failed fetch is tried again next time.
    pending.catch(() => cache.delete(path))
  }
  return cache.get(path)
}
