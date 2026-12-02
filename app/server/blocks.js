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
import { evaluateChecklist } from './rules.js'

const QUOTE_MAX = 240
const PORTAL_HOST = /(^|\.)dichvucong\.gov\.vn$/

const dots = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
const wants = (answer, type, service) => Boolean(service) || (answer.blocks ?? []).includes(type)

// The citation (1-based n) of the article a data field names in its own text: the law number must appear in the text,
// and the earliest "Điều N" mentioned wins. No match means no cite: a number is never pinned on a guessed article.
function citeFor(text, citations, laws) {
  let best = null
  citations.forEach((c, i) => {
    if (!c.id.startsWith('article:')) return
    const [slug, part] = c.id.slice('article:'.length).split('/')
    const number = laws?.get(slug)?.number
    if (!number || !text.includes(number)) return
    const dieu = /^dieu-(\d+)$/.exec(part)
    const at = dieu ? text.search(new RegExp(`Điều ${dieu[1]}(?!\\d)`)) : text.search(/Phụ lục/)
    const rank = at < 0 ? Infinity : at
    if (!best || rank < best.rank) best = { n: i + 1, rank }
  })
  return best?.n
}

function factsBlock(checklist, citations, laws) {
  const items = []
  const { fee, time } = checklist
  if (fee.amount !== null || fee.text) {
    const value = fee.amount !== null ? `${dots(fee.amount)} ${fee.currency === 'VND' ? 'đồng' : fee.currency}` : fee.text
    const cite = citeFor(fee.text, citations, laws)
    items.push({ key: 'fee', label: 'Lệ phí', value, ...(fee.amount !== null && { amount: fee.amount }), ...(cite && { cite }) })
  }
  const timeText = time.text ?? time.iso
  if (timeText) {
    const cite = citeFor(time.text ?? '', citations, laws)
    // iso is the raw duration, so the browser can show a short figure when value is a long legal note.
    items.push({ key: 'time', label: 'Thời hạn giải quyết', value: timeText, ...(time.iso && { iso: time.iso }), ...(cite && { cite }) })
  }
  if (checklist.validity) items.push({ key: 'validity', label: 'Giá trị sử dụng', value: checklist.validity })
  if (checklist.place) items.push({ key: 'place', label: 'Nơi nộp', value: checklist.place })
  return { type: 'facts', items }
}

const docsBlock = (checklist) => ({
  type: 'docs',
  items: checklist.items.map((i) => ({ name: i.name, required: i.required === 'yes', ...(i.condition && { condition: i.condition }) })),
})

// The part of the chunk around the first number the answer states, so the citizen sees where the figure comes from.
function quoteOf(chunk, text) {
  const body = chunk?.text ?? ''
  let from = 0
  for (const [token] of text.matchAll(/\d[\d.,]*/g)) {
    const at = body.indexOf(token)
    if (at >= 0) { from = Math.max(0, at - 80); break }
  }
  // A passage cut at either end says so, so the citizen never takes a cut sentence for the whole rule.
  const piece = body.slice(from, from + QUOTE_MAX)
  return `${from > 0 ? '…' : ''}${piece}${from + QUOTE_MAX < body.length ? '…' : ''}`
}

export function portalHref(service) {
  for (const url of [service?.['x:portalUrl'], service?.['dcterms:source']]) {
    try {
      const u = new URL(url)
      if (u.protocol === 'https:' && PORTAL_HOST.test(u.hostname)) return u.href
    } catch {
      // not a URL: no portal link
    }
  }
  return null
}

/**
 * buildBlocks({ answer: { text, citations, blocks?, chunks? }, service?, ruleSet?, facts?, ward?, laws, index })
 * Every figure comes from the service data and the approved rules, never from the model; the model only names block types.
 * `ward` may carry `old` and `candidates` (the old ward the citizen named and the new wards it maps to).
 */
export function buildBlocks({ answer, service, ruleSet, facts = {}, ward, laws }) {
  const citations = answer.citations ?? []
  const blocks = []
  if (ward?.old) blocks.push({ type: 'place', old: ward.old.name, now: ward.name })
  const checklist = service ? evaluateChecklist({ service, ruleSet, facts, ward: ward?.name }) : null
  if (checklist && wants(answer, 'facts', service)) blocks.push(factsBlock(checklist, citations, laws))
  if (checklist && wants(answer, 'docs', service)) blocks.push(docsBlock(checklist))
  if (service?.['x:steps']?.length && wants(answer, 'steps', service)) {
    blocks.push({ type: 'steps', items: service['x:steps'].map(({ title, note }) => ({ title, ...(note && { note }) })) })
  }
  if ((answer.blocks ?? []).includes('table') && ward?.old && ward.candidates?.length > 1) {
    const from = ward.old.district ? `${ward.old.name} (${ward.old.district})` : ward.old.name
    blocks.push({ type: 'table', columns: ['Phường/xã cũ', 'Phường/xã mới'], rows: ward.candidates.map((c) => [from, c.name]) })
  }
  if (citations.length) {
    blocks.push({
      type: 'basis',
      items: citations.map((c, i) => ({ n: i + 1, id: c.id, uri: c.uri, label: c.label, quote: quoteOf(answer.chunks?.get(c.id), answer.text ?? '') })),
    })
  }
  const href = portalHref(service)
  blocks.push({
    type: 'actions',
    items: [
      ...(service ? [{ kind: 'checklist' }, { kind: 'upload' }] : []),
      ...(href ? [{ kind: 'portal', href }] : []),
      { kind: 'read' },
      { kind: 'ask-officer' },
    ],
  })
  return blocks
}
