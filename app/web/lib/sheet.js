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
export const SAMPLE_PERSON = {
  name: 'Nguyễn Văn Mẫu',
  birthDate: '12/03/1961',
  residence: 'Số 1 đường Mẫu, phường Mẫu, Thành phố Hồ Chí Minh',
  idNumber: '079061000000',
}

export function normalize(text) {
  return String(text ?? '').normalize('NFC').replace(/\s+/g, ' ').trim()
}

// Normalised haystack with, per character, the original (chunk, offset) range it came from.
function flatten(chunks) {
  let text = ''
  const map = []
  const push = (ch, chunk, start, end) => {
    text += ch
    map.push({ chunk, start, end })
  }
  chunks.forEach((chunk, ci) => {
    let pos = 0
    for (const cluster of String(chunk).match(/\s+|\P{M}\p{M}*|\p{M}+/gu) ?? []) {
      const start = pos
      pos += cluster.length
      if (/^\s/.test(cluster)) {
        if (text && !text.endsWith(' ')) push(' ', ci, start, pos - 1)
        continue
      }
      for (const ch of cluster.normalize('NFC')) push(ch, ci, start, pos - 1)
    }
    if (text && !text.endsWith(' ')) push(' ', ci, Math.max(pos - 1, 0), Math.max(pos - 1, 0))
  })
  return { text, map }
}

export function locate(quote, chunks) {
  const q = normalize(quote)
  if (!q) return null
  const { text, map } = flatten(chunks)
  let hit = span(text, q, map)
  const bareQ = q.replace(/ /g, '')
  if (!hit && bareQ) {
    // A word split across two items of the text has no space between its halves: retry with every space dropped.
    const keep = [...text].flatMap((ch, i) => (ch === ' ' ? [] : [i]))
    const j = keep.map((i) => text[i]).join('').indexOf(bareQ)
    if (j >= 0) hit = [map[keep[j]], map[keep[j + bareQ.length - 1]]]
  }
  if (!hit) return null
  return {
    from: { chunk: hit[0].chunk, offset: hit[0].start },
    to: { chunk: hit[1].chunk, offset: hit[1].end },
  }
}

function span(text, q, map) {
  const i = text.indexOf(q)
  return i < 0 ? null : [map[i], map[i + q.length - 1]]
}

export function placeCells(cells, chunks) {
  const placed = []
  const missing = []
  for (const cell of cells) {
    const hit = cell.quote ? locate(cell.quote, chunks) : null
    if (hit) placed.push({ id: cell.id, ...hit })
    else missing.push(cell.id)
  }
  return { placed, missing }
}

function textValue(label) {
  const l = normalize(label).toLowerCase()
  if (l.includes('họ') || l.includes('tên')) return SAMPLE_PERSON.name
  if (l.includes('cư trú') || l.includes('địa chỉ')) return SAMPLE_PERSON.residence
  if (l.includes('số') && ['định danh', 'căn cước', 'giấy tờ'].some((k) => l.includes(k))) return SAMPLE_PERSON.idNumber
  return ''
}

// `values[id]`, when it is a string, takes the place of the sample person's value for that field.
export function citizenCopy(fields, { values } = {}) {
  return fields.map(({ id, label, type, required, options }) => {
    let value = ''
    if (typeof values?.[id] === 'string') value = values[id]
    else if (type === 'date') value = SAMPLE_PERSON.birthDate
    else if (type === 'choice') value = options?.[0] ?? ''
    else if (type === 'number') value = '1'
    else if (type === 'file') value = '(tệp đính kèm)'
    else if (type === 'text') value = textValue(label)
    return { id, label, type, required, value }
  })
}

const DROP = 'script|style|iframe|object|embed'

export function safeDocHtml(html) {
  return String(html ?? '')
    .replace(new RegExp(`<(${DROP})\\b[^>]*>[\\s\\S]*?</\\1\\s*>`, 'gi'), '')
    .replace(new RegExp(`</?(?:${DROP})\\b[^>]*>`, 'gi'), '')
    .replace(/<[a-z][^>]*>/gi, (tag) =>
      tag
        .replace(/\s+on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
        .replace(/\s+href\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, (attr, v) =>
          /^["']?https?:\/\//i.test(v) ? attr : '',
        ),
    )
}
