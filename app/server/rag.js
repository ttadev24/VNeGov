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
import { gw as platformGw } from './platform.js'
import { lawInForce, todayVN } from './lawTime.js'
import { itemText } from './knowledge.js'

const OLLAMA = process.env.OLLAMA_URL || (process.env.LLM_URL ?? 'http://ollama:11434/v1').replace(/\/v1$/, '')
const EMBED_MODEL = process.env.EMBED_MODEL ?? 'bge-m3'
const BATCH = 32
const TIMEOUT_MS = 60_000
// Ollama 0.12.6 returns a wrong vector for bge-m3 inputs over 512 tokens (about 1800 characters; raising num_batch
// crashes the runner), so no chunk is longer than this. embed() still cuts a longer query rather than get a bad vector.
export const MAX_EMBED_CHARS = 1400
const FILING = { 'noi-cu-tru': 'nộp tại UBND phường/xã nơi cư trú', 'bat-ky': 'nộp tại bất kỳ UBND phường/xã nào' }
const inList = (items) => encodeURIComponent(`(${items.join(',')})`)

/** Embeds texts in batches of 32; returns one vector per text, in order. */
export async function embed(texts) {
  const out = []
  for (let i = 0; i < texts.length; i += BATCH) {
    const input = texts.slice(i, i + BATCH).map((t) => t.slice(0, MAX_EMBED_CHARS))
    const res = await fetch(`${OLLAMA}/api/embed`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: EMBED_MODEL, input }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (!res.ok) throw new Error(`embed: HTTP ${res.status}`)
    const { embeddings } = await res.json()
    if (embeddings?.length !== input.length) throw new Error('embed: wrong number of embeddings')
    out.push(...embeddings)
  }
  return out
}

const articleText = (a) => {
  const head = a.number == null ? 'Phụ lục' : `Điều ${a.number}`
  return `${a.law_number} ${head}. ${a.title}\n${a.text}`
}

export function serviceText({ jsonld: s }) {
  const docs = s.documentsRequired.map((d) => `- ${d.name}${d.required ? '' : ' (không bắt buộc)'}`).join('\n')
  return [
    `Thủ tục: ${s.name} (mã ${s.identifier}).`,
    `Giấy tờ cần có:\n${docs}`,
    `Lệ phí: ${s.offers.description}`,
    `Thời hạn giải quyết: ${s['x:processingTimeNote'] ?? s.processingTime}`,
    `Nơi nộp: ${FILING[s['x:jurisdiction']]}.`,
  ].join('\n')
}

const areaText = (a) =>
  `${a.name} được hình thành từ: ${a.legacy.map((l) => `${l.name} (${l.district}, ${l.province})`).join('; ')}.`

/** Splits one line longer than max at spaces (never mid-word, unless a word alone is longer). */
function wrapLine(line, max) {
  const out = []
  let rest = line
  while (rest.length > max) {
    const cut = rest.lastIndexOf(' ', max)
    out.push(rest.slice(0, cut > 0 ? cut : max))
    rest = rest.slice(cut > 0 ? cut + 1 : max)
  }
  return [...out, rest]
}

/** Texts of one source: whole if it fits, else parts at line (khoản) boundaries, each starting with the header line. */
function splitText(text) {
  if (text.length <= MAX_EMBED_CHARS) return [text]
  const [header, ...body] = text.split('\n')
  const room = MAX_EMBED_CHARS - header.length - 1
  const parts = []
  let current = ''
  for (const line of body.flatMap((l) => wrapLine(l, room))) {
    if (current && current.length + 1 + line.length > room) { parts.push(current); current = '' }
    current = current ? `${current}\n${line}` : line
  }
  if (current) parts.push(current)
  return parts.map((p) => `${header}\n${p}`)
}

const toChunks = (source_kind, source_id, text) => {
  const parts = splitText(text)
  return parts.map((t, i) => ({ source_kind, source_id: parts.length === 1 ? source_id : `${source_id}#p${i + 1}`, text: t }))
}

/** The source (article id, service code, area code) a chunk's source_id belongs to; strips the '#p<n>' part suffix. */
export const sourceIdOf = (chunkSourceId) => chunkSourceId.replace(/#p\d+$/, '')

/**
 * articles: {id, number|null, title, text, law_number}[]; services: {code, jsonld}[]; areas: {code, name, legacy: {name, district, province}[]}[];
 * items: knowledge items {id, title, answer, replaced_by}[] (an item with a replacement is left out).
 * A source that fits in MAX_EMBED_CHARS is one chunk with source_id = its id; a longer one becomes parts '<id>#p<n>'.
 */
export const chunkSources = ({ articles, services, areas, items = [] }) => [
  ...articles.flatMap((a) => toChunks('article', a.id, articleText(a))),
  ...services.flatMap((s) => toChunks('service', s.code, serviceText(s))),
  ...areas.filter((a) => a.legacy.length).flatMap((a) => toChunks('area', a.code, areaText(a))),
  ...items.filter((i) => !i.replaced_by).flatMap((i) => toChunks('hoi-dap', i.id, itemText(i))),
]

/**
 * Top-k chunks by cosine similarity to the query; articles replaced by a newer one are excluded in SQL. An article is kept
 * only when its law is in `laws` (slug -> {effective_from, effective_to}) and in force on `today`, checked before the cut to k so a
 * dropped chunk never takes a slot. A law the caller does not know is dropped (fail closed) and reported to onUnknown(slug),
 * so a caller holding a stale list can reload it. At most one ward chunk is kept: a question naming a place is otherwise
 * answered with wards only (the ward is resolved by lookup).
 * opts.itemLaws (Map item id -> cited law slugs): a knowledge item ('hoi-dap') is dropped when any law it cites is not in force on `today`.
 * Without itemLaws every knowledge item is dropped (fail closed). An item or a cited law the maps do not know is dropped too and reported to onUnknown, like an unknown article law.
 */
export async function retrieve(svc, query, k, gw, laws, today = todayVN(), onUnknown = () => {}, opts = {}) {
  if (!(laws instanceof Map)) throw new TypeError('retrieve needs the law list (a Map of slug to law) to leave out laws not in force')
  const [vector] = await embed([query])
  const rows = await gw(svc, '/data/rpc/match_chunks', { method: 'POST', body: { query_embedding: JSON.stringify(vector), k: 3 * k } })
  const unknown = new Set()
  const { itemLaws } = opts
  const usable = rows.filter((c) => {
    if (c.source_kind === 'hoi-dap') {
      if (!itemLaws) return false
      const itemId = sourceIdOf(c.source_id)
      const cited = itemLaws.get(itemId)
      if (!cited) { unknown.add(itemId); return false }
      return cited.every((slug) => {
        const law = laws.get(slug)
        if (!law) unknown.add(slug)
        return law !== undefined && lawInForce(law, today)
      })
    }
    if (c.source_kind !== 'article') return true
    const slug = c.source_id.split('/')[0]
    const law = laws.get(slug)
    if (!law) unknown.add(slug)
    return law !== undefined && lawInForce(law, today)
  })
  unknown.forEach(onUnknown)
  return usable.filter((c, i) => c.source_kind !== 'area' || usable.findIndex((x) => x.source_kind === 'area') === i).slice(0, k)
}

async function loadSources(gw, svc) {
  const [articles, services, areas, legacy, items] = await Promise.all([
    gw(svc, '/data/law_articles?select=id,number,title,text,laws(number)'),
    gw(svc, '/data/services?select=code,jsonld&status=eq.xuat-ban'),
    gw(svc, '/data/areas?select=code,name'),
    gw(svc, '/data/legacy_areas?select=name,district,province,new_code&order=code'),
    // Before 019 is applied the table is absent (404): no items, not a failed sync.
    gw(svc, '/data/knowledge_items?select=id,title,answer,replaced_by').catch((e) => { if (e.status === 404) return []; throw e }),
  ])
  return chunkSources({
    articles: articles.map(({ laws, ...a }) => ({ ...a, law_number: laws.number })),
    services,
    areas: areas.map((a) => ({ ...a, legacy: legacy.filter((l) => l.new_code === a.code) })),
    items,
  })
}

/**
 * Makes api.chunks match the sources: new or changed text is stored with a NULL embedding, vanished sources are
 * deleted, then every NULL embedding is filled. If Ollama is unavailable the NULLs stay (retried at the next start);
 * a failed database write is not caught.
 */
export async function syncChunks({ gw, svc }) {
  const wanted = await loadSources(gw, svc)
  const key = (c) => `${c.source_kind}/${c.source_id}`
  const have = new Map((await gw(svc, '/data/chunks?select=id,source_kind,source_id,text')).map((c) => [key(c), c]))
  const fresh = wanted.filter((c) => have.get(key(c))?.text !== c.text).map((c) => ({ ...c, embedding: null }))
  if (fresh.length) await gw(svc, '/data/chunks?on_conflict=source_kind,source_id', { method: 'POST', prefer: 'resolution=merge-duplicates', body: fresh })
  const names = new Set(wanted.map(key))
  const stale = [...have.values()].filter((c) => !names.has(key(c))).map((c) => c.id)
  if (stale.length) await gw(svc, `/data/chunks?id=in.${inList(stale)}`, { method: 'DELETE' })

  const todo = await gw(svc, '/data/chunks?embedding=is.null&select=id,source_kind,source_id,text')
  for (let i = 0; i < todo.length; i += BATCH) {
    const rows = todo.slice(i, i + BATCH)
    let vectors
    try {
      vectors = await embed(rows.map((r) => r.text))
    } catch (e) {
      return { chunks: wanted.length, pending: todo.length - i, embedError: e.message }
    }
    const body = rows.map((r, j) => ({ ...r, embedding: JSON.stringify(vectors[j]) }))
    await gw(svc, '/data/chunks?on_conflict=id', { method: 'POST', prefer: 'resolution=merge-duplicates', body })
  }
  return { chunks: wanted.length, pending: 0 }
}
