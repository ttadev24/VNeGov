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
import { readFileSync } from 'node:fs'
import { FIELD_ID, RESERVED } from './designer.js'

const DOC_TYPE_CODES = new Set(JSON.parse(readFileSync(new URL('../data/doc-types.json', import.meta.url), 'utf8')).map((t) => t.code))

export const normText = (s) => String(s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim()
/** Names compared for sameness: the tone mark may sit in two places (ủy and uỷ), so marks are dropped, as are case and spacing. */
export const sameName = (a, b) => {
  const key = (s) => normText(s).normalize('NFD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLowerCase()
  return key(a) === key(b)
}
export const noBars = (s) => normText(String(s ?? '').replace(/\s\|\s/g, ' '))

const words = (s) => noBars(s).toLowerCase().split(/[\s,.;:()]+/).filter(Boolean)

function wordStream(lines) {
  const H = []
  const lineOf = []
  for (const l of lines) for (const w of words(l.text)) { H.push(w); lineOf.push(l.n) }
  return { H, lineOf }
}

/**
 * Where a quote sits in the extracted lines. `rebuilt` means every word is there in order within a short window,
 * which is what an honest quote looks like after a table cell was wrapped across lines; reordered or scattered words are `missing`.
 * `rebuilt` proves little for a short quote (a few common words appear in order almost anywhere): the caller applies the minimum-length rule.
 */
export function quoteSpan(quote, lines, fromLine = 1) {
  const missing = { status: 'missing', span: null }
  const q = noBars(quote)
  const Q = words(quote)
  if (!q || !Q.length) return missing

  const rows = lines.map((l) => ({ n: l.n, text: noBars(l.text) })).filter((l) => l.text)
  const starts = []
  let doc = ''
  for (const r of rows) {
    if (doc) doc += ' '
    starts.push(doc.length)
    doc += r.text
  }
  const lineAt = (offset) => {
    let k = 0
    while (k + 1 < starts.length && starts[k + 1] <= offset) k++
    return rows[k].n
  }
  const firstRow = rows.findIndex((r) => r.n >= fromLine)
  const at = doc.indexOf(q, firstRow < 0 ? doc.length : starts[firstRow])
  const found = at >= 0 ? at : doc.indexOf(q)
  if (found >= 0) return { status: 'verbatim', span: { from: lineAt(found), to: lineAt(found + q.length - 1) } }

  const { H, lineOf } = wordStream(rows)
  const limit = Q.length * 3 + 10
  const first = Math.max(0, lineOf.findIndex((n) => n >= fromLine))
  const order = [...H.keys()]
  // The tightest match from fromLine on (then before it) is taken: an honest wrapped cell is tight, while an earlier
  // scatter of the same common words that still fits the window would put the quote in the wrong row.
  for (const part of [order.slice(first), order.slice(0, first)]) {
    let best = null
    for (const s of part) {
      if (H[s] !== Q[0]) continue
      let j = 1
      let last = s
      for (let i = s + 1; i < H.length && i - s <= limit && j < Q.length; i++) if (H[i] === Q[j]) { j++; last = i }
      if (j === Q.length && (!best || last - s < best.last - best.s)) best = { s, last }
    }
    if (best) return { status: 'rebuilt', span: { from: lineOf[best.s], to: lineOf[best.last] } }
  }
  return missing
}

const plain = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd')

const ID_MAX = 31
const TAIL_MAX = 12
const camel = (text, upperFirst) => plain(text).split(/[^a-zA-Z0-9]+/).filter(Boolean)
  .map((w, i) => (i === 0 && !upperFirst ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1).toLowerCase())).join('')

/** Field ids from labels. A trailing "(…)" is the column or person, kept as the id's tail so it survives cutting. */
export function fieldIds(labels, taken = []) {
  const used = new Set([...taken, ...RESERVED])
  return labels.map((label) => {
    const m = /^(.*)\(([^()]*)\)\s*$/.exec(String(label ?? ''))
    let base = camel(m ? m[1] : label, false)
    let tail = m ? camel(m[2], true).slice(0, TAIL_MAX) : ''
    if (!base) { base = tail.replace(/^./, (c) => c.toLowerCase()); tail = '' }
    if (/^[0-9]/.test(base)) base = `truong${base[0].toUpperCase()}${base.slice(1)}`
    base = base.slice(0, ID_MAX - tail.length)
    if (base.length + tail.length < 2 || !/^[a-zA-Z]/.test(base)) { base = 'truong'; tail = '' }
    let id = base + tail
    for (let n = 2; used.has(id) || !FIELD_ID.test(id); n++) id = `${base.slice(0, ID_MAX - tail.length - String(n).length)}${tail}${n}`
    used.add(id)
    return id
  })
}

/** Drops characters outside XML 1.0's Char production. */
const xmlChars = (v) => String(v).replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')

// Everything that can hide or spoof text on a screen: control and format characters
// (zero-width, bidi overrides, soft hyphen), lone surrogates, U+FFFE/FFFF, then whatever XML 1.0 still refuses.
const strip = (s) => xmlChars(String(s ?? '').replace(/[\p{Cc}\p{Cf}\p{Cs}\uFFFE\uFFFF]/gu, ''))

/** Text from a document goes into the draft: no control or invisible characters, one line, bounded. */
export function cleanText(s, max) {
  const text = normText(strip(s))
  return text.length > max ? { text: text.slice(0, max).trimEnd(), cut: true } : { text, cut: false }
}

export const hasExpression = (s) => /[$#]\{/.test(normText(strip(s)))

// The designer accepts labels and options up to 200 characters.
const LABEL_MAX = 200
const OPTION_MAX = 200
const QUOTE_MAX = 1000
// A quote of fewer words that is only found scattered in order proves nothing: a few common words ("hồ sơ", "kết quả")
// line up inside a short window almost anywhere. Below this a quote must stand in the text word for word.
const MIN_REBUILT_WORDS = 6
const FIELD_TYPES = ['text', 'number', 'date', 'choice', 'file']

const flagOf = (code, message, suggest) => (suggest === undefined ? { code, message } : { code, message, suggest })
const textOf = (s) => (typeof s === 'string' ? cleanText(s, Infinity).text : '')

// shortcut: repeats the start-order scan of quoteSpan for an exact word run, merge the two when quoteSpan next changes.
function wordRun(Q, lines, fromLine) {
  const { H, lineOf } = wordStream(lines)
  const first = Math.max(0, lineOf.findIndex((n) => n >= fromLine))
  const order = [...H.keys()]
  for (const s of [...order.slice(first), ...order.slice(0, first)]) {
    if (Q.every((w, j) => H[s + j] === w)) return { from: lineOf[s], to: lineOf[s + Q.length - 1] }
  }
  return null
}

// A quote whose words stand together (letter case aside) is placed there before any scattered match, so a lower-case quote
// finds its own row and not an earlier scatter of the same words.
export function evidence(raw, lines, fromLine) {
  const quote = cleanText(raw.replace(/\s/g, ' '), QUOTE_MAX).text
  const found = quoteSpan(quote, lines, fromLine)
  if (found.status !== 'rebuilt') return { quote, ...found }
  const Q = words(quote)
  const run = wordRun(Q, lines, fromLine)
  if (run) return { quote, status: 'rebuilt', span: run }
  if (Q.length < MIN_REBUILT_WORDS) return { quote, status: 'missing', span: null, short: true }
  return { quote, ...found }
}

function quoteFlags({ status, short }) {
  if (status !== 'missing') return []
  return [flagOf('quote-missing', short
    ? 'Đoạn trích quá ngắn và các từ không đứng liền nhau trong văn bản, nên không dùng làm bằng chứng'
    : 'Không tìm thấy đoạn trích trong văn bản')]
}

function nameFlags(texts, name, max) {
  const flags = []
  if (texts.some(hasExpression)) flags.push(flagOf('name-expression', 'Tên chứa biểu thức (dấu $ hoặc # liền trước {); hãy sửa trước khi áp dụng'))
  if (name.cut) flags.push(flagOf('name-cut', `Tên dài hơn ${max} ký tự nên đã được cắt`))
  return flags
}

/** A form field as the model gave it, typed; null when it has no label or an unknown type. */
export function normalizeField(raw) {
  const label = textOf(raw?.label)
  if (!label || !FIELD_TYPES.includes(raw.type)) return null
  const field = { label, type: raw.type, required: raw.required === true, quote: typeof raw.quote === 'string' ? raw.quote : '' }
  if (raw.type === 'choice' && Array.isArray(raw.options)) field.options = raw.options.map(textOf).filter(Boolean)
  return field
}

const goodOptions = (o) => o.length >= 2 && o.length <= 20 && new Set(o).size === o.length && o.every((x) => x.length <= OPTION_MAX)

/** A label as a person would write it on the form: no list number, fill-in dots or trailing colon. Words in brackets stay. */
export function cleanLabel(text) {
  const t = normText(text)
  const s = normText(
    t.replace(/[…_]+|\.{2,}/g, ' ')
      .replace(/^(?:\(\d+\)|\d+[.)]|[A-Za-zĐđ][.)]|[IVXLC]+\.)\s+/, '')
      .replace(/(?:\s*(?::|\(\d+\)))+\s*$/, ''),
  )
  return s || t
}

/** One form field checked against the text. */
export function checkField(raw, { lines, index, fromLine }) {
  const field = normalizeField(raw)
  if (!field) return null
  const cleaned = cleanLabel(field.label)
  const label = cleanText(cleaned, LABEL_MAX)
  const options = field.options ?? []
  const ev = evidence(field.quote, lines, fromLine)
  const flags = [...nameFlags([cleaned, ...options], label, LABEL_MAX), ...quoteFlags(ev)]
  if (field.type === 'choice' && !goodOptions(options)) {
    flags.push(flagOf('choice-options', `Trường lựa chọn cần từ 2 đến 20 phương án khác nhau, mỗi phương án tối đa ${OPTION_MAX} ký tự`))
  }
  const value = { id: fieldIds([label.text])[0], label: label.text, type: field.type, required: field.required, ...(options.length ? { options } : {}) }
  return { key: `f${index + 1}`, kind: 'field', value, quote: ev.quote, span: ev.span, quoteStatus: ev.status, flags }
}

const PAPER_NAME_MAX = 1000
const DEPENDS = /nếu|trường hợp/i

/** One paper to hand in, checked against the text. `documents` holds the names already on the list. */
export function checkPaper(raw, { lines, index, fromLine, documents = [] }) {
  const name = cleanText(cleanLabel(textOf(raw?.name)), PAPER_NAME_MAX)
  if (!name.text) return null
  const ev = evidence(typeof raw.quote === 'string' ? raw.quote : '', lines, fromLine)
  const flags = [...nameFlags([name.text], name, PAPER_NAME_MAX), ...quoteFlags(ev)]
  if (documents.some((d) => sameName(d, name.text))) flags.push(flagOf('paper-exists', 'Đã có trong danh sách'))
  const value = { name: name.text, required: !DEPENDS.test(`${ev.quote} ${name.text}`) }
  if (typeof raw.docType === 'string' && DOC_TYPE_CODES.has(raw.docType)) value.docType = raw.docType
  return { key: `p${index + 1}`, kind: 'paper', value, quote: ev.quote, span: ev.span, quoteStatus: ev.status, flags }
}

/**
 * Checks that need the whole list: field ids over all items, and labels that repeat (a two-column form reads each label twice with no side).
 * Returns new items; calling it again gives the same result.
 */
export function finishItems(items) {
  const list = items.filter(Boolean)
    .map((it) => ({ ...it, value: { ...it.value }, flags: it.flags.filter((f) => f.code !== 'label-duplicate') }))
  const ids = fieldIds(list.map((it) => it.value.label))
  list.forEach((it, i) => { it.value.id = ids[i] })
  const sameLabel = (it) => normText(it.value.label).toLowerCase()
  const count = new Map()
  for (const it of list) count.set(sameLabel(it), (count.get(sameLabel(it)) ?? 0) + 1)
  for (const it of list) {
    if (count.get(sameLabel(it)) > 1) it.flags.push(flagOf('label-duplicate', 'Trường này trùng nhãn với trường khác: hãy ghi rõ của ai'))
  }
  return list
}
