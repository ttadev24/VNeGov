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

/**
 * The entities of /do-thi and the links between them (DESIGN.md section 5, Graph page), from the linked-data graph (`graph`, the
 * answer of /id/graph.jsonld) and the view of one search (`view`, see `wardView`). Five kinds, as the design team's mockup names
 * them: administrative areas (old and new wards), procedures, the agency that decides them, the legal documents they cite and the
 * papers they ask for. Articles join only on request. Nothing is added that the data does not say: the agency is the provider
 * the data names ("UBND cấp xã"), and two papers are one only when their full names are the same.
 */
export const TYPES = ['area', 'service', 'agency', 'doc', 'paper', 'article']

export const TYPE_LABEL = {
  area: 'Địa giới hành chính', service: 'Thủ tục hành chính', agency: 'Cơ quan', doc: 'Căn cứ pháp lý', paper: 'Giấy tờ, biểu mẫu', article: 'Điều luật',
}

/** What one entity is, in the words of the detail panel and the bubbles. */
export function kindOf(n) {
  if (n.type === 'area') return n.sub === 'old' ? 'Phường/xã cũ' : 'Phường/xã mới'
  if (n.type === 'agency') return 'Cơ quan giải quyết'
  return TYPE_LABEL[n.type]
}

const PLURAL = { service: 'thủ tục', agency: 'cơ quan', doc: 'văn bản', paper: 'giấy tờ', article: 'điều luật' }

/** The name of a bubble holding several entities of one kind ("4 phường/xã cũ khác"). */
export function clusterName({ type, members, others }, nodes) {
  const what = type === 'area' ? (members.every((id) => nodes.get(id)?.sub === 'old') ? 'phường/xã cũ' : members.every((id) => nodes.get(id)?.sub === 'new') ? 'phường/xã mới' : 'phường/xã') : PLURAL[type]
  return `${members.length} ${what}${others ? ' khác' : ''}`
}

const COLLATOR = new Intl.Collator('vi')
/** Orders entities by name, the Vietnamese way. */
export const byName = (a, b) => COLLATOR.compare(a.name, b.name)

// The nodes of a published graph by id, built once per graph: every search reads the same graph.
const rawById = new WeakMap()
function rawOf(graph) {
  if (!graph) return new Map()
  if (!rawById.has(graph)) rawById.set(graph, new Map((graph['@graph'] ?? []).map((n) => [n['@id'], n])))
  return rawById.get(graph)
}

const asList = (v) => (v == null ? [] : Array.isArray(v) ? v : [v])

// A paper the data gives no short name keeps its name up to the first bracket or comma.
const shortPaper = (name) => name.split(/[(,]/)[0].trim()

function link(adj, a, b) {
  if (!adj.has(a)) adj.set(a, new Set())
  if (!adj.has(b)) adj.set(b, new Set())
  adj.get(a).add(b)
  adj.get(b).add(a)
}

/**
 * @param {object} graph the JSON-LD graph
 * @param {{ merges: object[], services: object[] }} view the search's view
 * @param {{ articles?: boolean }} [opts] articles: add each cited article, linked to its document
 * @returns {{ nodes: Map<string, object>, adj: Map<string, Set<string>> }}
 */
export function entityGraph(graph, view, { articles = false } = {}) {
  const raw = rawOf(graph)
  const cited = new Map() // document id -> the ids of its articles, across every procedure citing it
  const nodes = new Map()
  const adj = new Map()
  const put = (node) => {
    if (!nodes.has(node.id)) nodes.set(node.id, node)
    if (!adj.has(node.id)) adj.set(node.id, new Set())
    return nodes.get(node.id)
  }
  const merges = view?.merges ?? []
  for (const m of merges) {
    put({ id: m.area.id, type: 'area', sub: 'new', name: m.area.name, code: m.area.code, href: m.area.href, hit: m.area.hit })
    for (const o of m.olds) {
      put({ id: o.id, type: 'area', sub: 'old', name: o.name, district: o.district, split: o.splitInto > 1 ? o.splitInto : 0, href: o.href, hit: o.hit })
      link(adj, o.id, m.area.id)
    }
  }
  const services = merges.length ? view.services ?? [] : []
  for (const s of services) {
    const r = raw.get(s.id) ?? {}
    put({
      id: s.id, type: 'service', name: s.name, code: s.code, href: s.href, field: r.serviceType ?? '', provider: r.provider ?? '',
      days: r.processingTime ?? '',
    })
    for (const m of merges) link(adj, m.area.id, s.id)
    if (r.provider) {
      put({ id: `agency:${r.provider}`, type: 'agency', name: r.provider })
      link(adj, s.id, `agency:${r.provider}`)
    }
    for (const p of asList(r.documentsRequired)) {
      if (!p?.name || p['x:kind'] === 'note') continue
      const id = `paper:${p.name}`
      put({ id, type: 'paper', name: p['x:shortName'] ?? shortPaper(p.name), full: p.name })
      link(adj, s.id, id)
    }
    for (const d of s.documents) {
      put({ id: d.id, type: 'doc', name: d.title || d.code, code: d.code, title: d.title })
      link(adj, s.id, d.id)
      if (!cited.has(d.id)) cited.set(d.id, new Set())
      for (const a of d.articles) cited.get(d.id).add(a.id)
      if (!articles) continue
      for (const a of d.articles) {
        put({ id: a.id, type: 'article', name: a.name, href: a.href })
        link(adj, d.id, a.id)
      }
    }
  }
  // A document cited by several procedures counts each article once.
  for (const [id, seen] of cited) nodes.get(id).articles = seen.size
  return { nodes, adj }
}

/**
 * The entity a search opens on: the new ward when there is one; an old ward split between several new wards when that is the
 * one name found; else the first new ward holding a name found.
 */
export function centerOf(view) {
  const merges = view?.merges ?? []
  if (!merges.length) return null
  if (merges.length === 1) return merges[0].area.id
  const oldHits = [...new Set(merges.flatMap((m) => m.olds.filter((o) => o.hit).map((o) => o.id)))]
  if (oldHits.length === 1 && merges.filter((m) => m.olds.some((o) => o.id === oldHits[0])).length > 1) return oldHits[0]
  return (merges.find((m) => m.area.hit || m.olds.some((o) => o.hit)) ?? merges[0]).area.id
}

/** The counts of the whole published graph, for "Thống kê nhanh". */
export function graphTotals(graph) {
  const all = graph?.['@graph'] ?? []
  const services = all.filter((n) => n['@type'] === 'GovernmentService')
  const laws = all.filter((n) => n['@type'] === 'Legislation')
  const papers = new Set(services.flatMap((s) => asList(s.documentsRequired).filter((p) => p?.name && p['x:kind'] !== 'note').map((p) => p.name)))
  return {
    olds: all.filter((n) => n['@type'] === 'AdministrativeArea' && n.isReplacedBy).length,
    areas: all.filter((n) => n['@type'] === 'AdministrativeArea' && n.replaces).length,
    services: services.length,
    docs: new Set(laws.map((l) => l.isPartOf?.legislationIdentifier ?? l.isPartOf?.name).filter(Boolean)).size,
    articles: laws.length,
    papers: papers.size,
  }
}
