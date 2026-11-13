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

import { instance } from './instance.js'
import { formatRef } from './package.js'
import { lawStatus } from './lawTime.js'

export const CONTEXT = {
  '@vocab': 'https://schema.org/',
  dcterms: 'http://purl.org/dc/terms/',
  isReplacedBy: { '@id': 'dcterms:isReplacedBy', '@type': '@id' },
  replaces: { '@id': 'dcterms:replaces', '@type': '@id' },
  source: { '@id': 'dcterms:source', '@type': '@id' },
  legislation: { '@type': '@id' },
  validFrom: { '@type': 'http://www.w3.org/2001/XMLSchema#date' },
  validThrough: { '@type': 'http://www.w3.org/2001/XMLSchema#date' },
  // Our own terms for what schema.org lacks (jurisdiction, form fields, certificate validity).
  x: `${process.env.PUBLIC_URL ?? 'http://localhost:8000'}/vocab#`,
}

const LEGACY_END = '2025-07-01' // two-tier local government starts; old units stop existing
const unique = (list) => [...new Set(list)]

// Read PUBLIC_URL per call so tests and deployments can change it.
export const uri = (kind, ...parts) =>
  `${process.env.PUBLIC_URL ?? 'http://localhost:8000'}/id/${kind}/${parts.map(encodeURIComponent).join('/')}`

const provinceRef = () => ({ '@id': uri('area', instance().provinceCode) })

export const provinceLd = () => {
  const { provinceCode, provinceName } = instance()
  return { '@context': CONTEXT, '@id': uri('area', provinceCode), '@type': 'AdministrativeArea', identifier: provinceCode, name: provinceName }
}

/** area: api.areas row; legacyRows: api.legacy_areas rows whose new_code is this area. */
export const areaLd = (area, legacyRows) => ({
  '@context': CONTEXT,
  '@id': uri('area', area.code),
  '@type': 'AdministrativeArea',
  identifier: area.code,
  name: area.name,
  containedInPlace: provinceRef(),
  geo: { '@type': 'GeoCoordinates', latitude: area.lat, longitude: area.lon },
  replaces: unique(legacyRows.map((r) => uri('legacy-area', r.code))),
})

/** legacy: one api.legacy_areas row; newAreas: [{ code }] it was merged into (several when the ward was divided). */
export const legacyAreaLd = (legacy, newAreas) => ({
  '@context': CONTEXT,
  '@id': uri('legacy-area', legacy.code),
  '@type': 'AdministrativeArea',
  identifier: legacy.code,
  name: legacy.name,
  containedInPlace: { '@type': 'AdministrativeArea', name: legacy.district, containedInPlace: { '@type': 'AdministrativeArea', name: legacy.province } },
  'dcterms:valid': `end=${LEGACY_END}; scheme=W3C-DTF`,
  isReplacedBy: unique(newAreas.map((a) => uri('area', a.code))),
})

const articleUri = (id) => uri('law', ...id.split('/'))

// The stored document may carry any @id/@context; the URI scheme and vocabulary are ours.
// Stored legislation entries are article ids ('<slug>/dieu-<n>'); every service serves the instance's province.
export const serviceLd = (row) => ({
  ...row.jsonld,
  '@context': CONTEXT,
  '@id': uri('service', row.code),
  areaServed: provinceRef(),
  legislation: (row.jsonld?.legislation ?? []).map((id) => (id.startsWith('http') ? id : articleUri(id))),
})

// The status words of x:status, by what lawStatus says about the law on the day.
const STATUS_WORD = { ok: 'con-hieu-luc', pending: 'chua-hieu-luc', expired: 'het-hieu-luc' }

/** article: api.law_articles row (number null for an annex); law: its api.laws row; today: the YYYY-MM-DD day to state the status for (none, no status). */
export const articleLd = (article, law, today) => ({
  '@context': CONTEXT,
  '@id': articleUri(article.id),
  '@type': 'Legislation',
  name: article.number == null ? article.title : `Điều ${article.number}. ${article.title}`,
  text: article.text,
  legislationIdentifier: `${law.number} - ${article.number == null ? article.title : `Điều ${article.number}`}`,
  isPartOf: { '@type': 'Legislation', name: law.title, legislationIdentifier: law.number, url: law.source_url },
  source: law.source_url,
  validFrom: law.effective_from,
  ...(law.effective_to ? { validThrough: law.effective_to } : {}),
  ...(today ? { 'x:status': STATUS_WORD[lawStatus(law, today)] } : {}),
  ...(article.replaced_by ? { isReplacedBy: articleUri(article.replaced_by) } : {}),
})

// A citation of a knowledge item is {kind: 'law', id: '<slug>/dieu-<n>'} or {kind: 'service', id: '<code>'}.
const citationUri = (c) => (c.kind === 'law' ? articleUri(c.id) : uri('service', c.id))

/** item: api.knowledge_items row. Only the approving office is named, never the people who drafted or approved. */
export const knowledgeLd = (item) => ({
  '@context': CONTEXT,
  '@id': uri('hoi-dap', item.id),
  '@type': 'Question',
  name: item.title,
  acceptedAnswer: { '@type': 'Answer', text: item.answer, citation: (item.citations ?? []).map(citationUri) },
  dateCreated: new Date(item.approved_at).toISOString(),
  'x:approvedBy': 'Lãnh đạo Sở Tư pháp',
  ...(item.replaced_by ? { isReplacedBy: uri('hoi-dap', item.replaced_by) } : {}),
})

// A catalog is re-dated at the start of each Vietnam day even with no new package, so a quiet publisher never reads as stale;
// the bytes stay the same within a day and the date only moves forward.
export const catalogModified = (newestMs, now = new Date()) => {
  const dayStart = Date.parse(`${now.toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' })}T00:00:00+07:00`)
  return new Date(Math.max(newestMs, dayStart)).toISOString()
}

/**
 * publisher: { id, name, publicKey? } (a key only for an ngoai- signer); modified: catalogModified of the newest package;
 * packages: rows { code, publisher_id, version, layer, name, effective_from, reviewed, based_on, legislation, sha256, manifest_sha256, file,
 * chain?, publisher_key?, publisher_name? }.
 */
export const catalogLd = ({ publisher, modified, packages }) => ({
  '@context': { dcat: 'http://www.w3.org/ns/dcat#', dcterms: CONTEXT.dcterms, x: CONTEXT.x },
  '@type': 'dcat:Catalog',
  'dcterms:publisher': publisher.name,
  'x:publisherId': publisher.id,
  'dcterms:modified': modified,
  ...(publisher.publicKey ? { 'x:publicKey': publisher.publicKey } : {}),
  'dcat:dataset': packages.map((p) => ({
    '@type': 'dcat:Dataset',
    'dcterms:identifier': p.code,
    'dcterms:title': p.name,
    'dcat:version': p.version,
    'x:ref': formatRef(p.code, p.publisher_id, p.version),
    'x:publisherId': p.publisher_id,
    'x:layer': p.layer,
    'x:effectiveFrom': p.effective_from,
    'x:reviewed': p.reviewed,
    'x:basedOn': p.based_on,
    'x:legislation': p.legislation,
    'x:sha256': p.sha256,
    'x:manifestSha256': p.manifest_sha256,
    ...(p.chain ? { 'x:chain': p.chain } : {}),
    ...(p.publisher_key ? { 'x:publicKey': p.publisher_key, 'x:publisherName': p.publisher_name } : {}),
    // Relative on purpose: the catalog is served beside its files, wherever a mirror hosts them.
    'dcat:distribution': { '@type': 'dcat:Distribution', 'dcat:downloadURL': p.file, 'dcat:mediaType': 'application/gzip' },
  })),
})

const withoutContext = ({ '@context': _, ...node }) => node

/** all: { areas, legacy, services, articles, laws, items } as stored rows; every list may be empty. */
export function graphLd({ areas = [], legacy = [], services = [], articles = [], laws = [], items = [] }) {
  const lawBySlug = new Map(laws.map((l) => [l.slug, l]))
  const legacyByNew = Map.groupBy(legacy, (r) => r.new_code)
  const legacyByCode = Map.groupBy(legacy, (r) => r.code)
  const nodes = [
    provinceLd(),
    ...areas.map((a) => areaLd(a, legacyByNew.get(a.code) ?? [])),
    ...[...legacyByCode.values()].map((rows) => legacyAreaLd(rows[0], rows.map((r) => ({ code: r.new_code })))),
    ...services.map(serviceLd),
    ...articles.filter((a) => lawBySlug.has(a.law_slug)).map((a) => articleLd(a, lawBySlug.get(a.law_slug))),
    ...items.map(knowledgeLd),
  ]
  return { '@context': CONTEXT, '@graph': nodes.map(withoutContext) }
}
