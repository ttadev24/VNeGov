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
import { RESERVED_PREFIX, RESERVED_STEPS, xmlChars } from './flow.js'
import { RESERVED } from './designer.js'

export const normText = (s) => String(s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim()
export const noBars = (s) => normText(String(s ?? '').replace(/\s\|\s/g, ' '))

const words = (s) => noBars(s).toLowerCase().split(/[\s,.;:()]+/).filter(Boolean)

/**
 * Where a quote sits in the extracted lines. `rebuilt` means every word is there in order within a short window,
 * which is what an honest quote looks like after a table cell was wrapped across lines; reordered or scattered words are `missing`.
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

  const H = []
  const lineOf = []
  for (const r of rows) for (const w of words(r.text)) { H.push(w); lineOf.push(r.n) }
  const limit = Q.length * 3 + 10
  const first = Math.max(0, lineOf.findIndex((n) => n >= fromLine))
  const order = [...H.keys()]
  for (const s of [...order.slice(first), ...order.slice(0, first)]) {
    if (H[s] !== Q[0]) continue
    let j = 1
    let last = s
    for (let i = s + 1; i < H.length && i - s <= limit && j < Q.length; i++) if (H[i] === Q[j]) { j++; last = i }
    if (j === Q.length) return { status: 'rebuilt', span: { from: lineOf[s], to: lineOf[last] } }
  }
  return missing
}

const plain = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd')

/** Unique step codes made from names: the model's own codes are never trusted. */
export function stepCodes(names) {
  const used = new Set()
  return names.map((name) => {
    let root = plain(name).toLowerCase().replace(/[^a-z0-9]+/g, '-')
    // A code starting with the process-id prefix cannot be fixed by a number suffix, so the prefix is dropped.
    while (root.replace(/^[^a-z]+/, '').startsWith(RESERVED_PREFIX)) root = root.replace(/^[^a-z]+/, '').slice(RESERVED_PREFIX.length)
    root = root.replace(/^[^a-z]+/, '').slice(0, 40).replace(/-+$/, '') || 'buoc'
    let code = root
    for (let n = 2; used.has(code) || RESERVED_STEPS.includes(code); n++) code = `${root.slice(0, 40 - String(n).length - 1).replace(/-+$/, '')}-${n}`
    used.add(code)
    return code
  })
}

const ID_MAX = 31
const camel = (text, upperFirst) => plain(text).split(/[^a-zA-Z0-9]+/).filter(Boolean)
  .map((w, i) => (i === 0 && !upperFirst ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1).toLowerCase())).join('')

/** Field ids from labels. A trailing "(…)" is the column or person, kept as the id's tail so it survives cutting. */
export function fieldIds(labels, taken = []) {
  const used = new Set([...taken, ...RESERVED])
  return labels.map((label) => {
    const m = /^(.*)\(([^()]*)\)\s*$/.exec(String(label ?? ''))
    let base = camel(m ? m[1] : label, false)
    let tail = m ? camel(m[2], true) : ''
    if (!base) { base = tail.replace(/^./, (c) => c.toLowerCase()); tail = '' }
    if (/^[0-9]/.test(base)) base = `truong${base[0].toUpperCase()}${base.slice(1)}`
    base = base.slice(0, ID_MAX - tail.length)
    if (base.length + tail.length < 2) { base = 'truong'; tail = '' }
    let id = base + tail
    for (let n = 2; used.has(id); n++) id = `${base.slice(0, ID_MAX - tail.length - String(n).length)}${tail}${n}`
    used.add(id)
    return id
  })
}

/** Text from a document goes into BPMN names: no control characters, one line, bounded. */
export function cleanText(s, max) {
  const text = normText(String(s ?? '').replace(/\p{Cc}/gu, ''))
  return text.length > max ? { text: text.slice(0, max).trimEnd(), cut: true } : { text, cut: false }
}

export const hasExpression = (s) => /[$#]\{/.test(xmlChars(s))
