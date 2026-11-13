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
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { syncChunks } from './rag.js'
import { publish as publishService } from './designer.js'
import { storeBlank } from './toKhai.js'

const DATA = new URL('../data/', import.meta.url).pathname
const SEED = 'seed'
const upsert = { method: 'POST', prefer: 'resolution=merge-duplicates' }
const readJson = (dir, ext) =>
  readdirSync(join(DATA, dir)).filter((f) => f.endsWith(ext)).sort().map((f) => JSON.parse(readFileSync(join(DATA, dir, f), 'utf8')))

/** Article id: '<slug>/dieu-<n>', or '<slug>/<part>' for an annex (number null). */
export const articleId = (slug, a) => `${slug}/${a.number == null ? a.part : `dieu-${a.number}`}`
const inList = (ids) => encodeURIComponent(`(${ids.map((id) => `"${id}"`).join(',')})`)

// nationalOnly: procedures the national source publishes that no province instance seeds; seed() never reads them.
export const readData = () => ({
  laws: readJson('laws', '.json'), services: readJson('services', '.jsonld'), nationalOnly: readJson('national/services', '.jsonld'),
  rules: readJson('rules', '.json'), docTypes: JSON.parse(readFileSync(join(DATA, 'doc-types.json'), 'utf8')),
})

/** A procedure version cannot take effect before the laws it cites, so it starts on the latest of their effective days. */
export function versionStart(service, laws) {
  const slugs = new Set((service.legislation ?? []).map((id) => id.split('/')[0]))
  const days = laws.filter((l) => slugs.has(l.slug)).map((l) => l.effectiveFrom).sort()
  return days.at(-1) ?? null
}

/**
 * Upserts laws and articles, publishes the services (deploying their processes), records the seeded rules and one
 * version per published service, then refreshes the RAG chunks.
 * A service a designer has edited (updated_by not 'seed') is left alone, and so are rules someone else wrote.
 */
export async function seed({
  gw, svc, readData: read = readData, sync = syncChunks, publish = publishService, seedServices = process.env.SEED_SERVICES !== 'false', putFile, log = console,
}) {
  const { laws, services, rules = [] } = read()
  const lawRows = laws.map((l) => ({
    slug: l.slug, number: l.number, title: l.title, issuer: l.issuer,
    effective_from: l.effectiveFrom, effective_to: l.effectiveTo ?? null, checked_at: l.checkedAt, source_url: l.sourceUrl,
  }))
  const articleRows = laws.flatMap((l) => l.articles.map((a) => ({
    id: articleId(l.slug, a), law_slug: l.slug, number: a.number ?? null, title: a.title, text: a.text, replaced_by: a.replacedBy ?? null,
  })))
  await gw(svc, '/data/laws', { ...upsert, body: lawRows })
  await gw(svc, '/data/law_articles', { ...upsert, body: articleRows })
  // An article dropped from the data must not stay citable.
  const current = new Set(articleRows.map((r) => r.id))
  const stale = (await gw(svc, '/data/law_articles?select=id')).map((r) => r.id).filter((id) => !current.has(id))
  if (stale.length) {
    await gw(svc, `/data/chunks?source_kind=eq.article&source_id=in.${inList(stale)}`, { method: 'DELETE' })
    await gw(svc, `/data/law_articles?id=in.${inList(stale)}`, { method: 'DELETE' })
  }

  const existing = await gw(svc, '/data/services?select=code,updated_by')
  const edited = new Set(existing.filter((r) => r.updated_by !== SEED).map((r) => r.code))
  const fresh = seedServices ? services.filter((s) => !edited.has(s.identifier)) : []
  // Chunks are refreshed once below, not after each service.
  for (const s of fresh) await publish(svc, s, SEED, { gw, sync: async () => ({}) })

  // Both tables reference api.services, so only a procedure that exists there gets a row.
  const known = new Set([...existing.map((r) => r.code), ...fresh.map((s) => s.identifier)])
  const written = new Set((await gw(svc, '/data/service_rules?select=service_code,updated_by'))
    .filter((r) => r.updated_by !== SEED).map((r) => r.service_code))
  const ruleRows = rules.filter((r) => known.has(r.service) && !written.has(r.service))
    .map((r) => ({ service_code: r.service, body: r, updated_by: SEED }))
  if (ruleRows.length) await gw(svc, '/data/service_rules', { ...upsert, body: ruleRows })
  const versionRows = fresh.map((s) => ({ code: s.identifier, effective_from: versionStart(s, laws), jsonld: s }))
    .filter((r) => r.effective_from)
  if (versionRows.length) await gw(svc, '/data/service_versions', { ...upsert, body: versionRows })
  // Blank declaration forms live in object storage; the bucket exists by now (index.js creates it before seeding).
  // A template that cannot be stored must not stop the start: the next publish renders it again.
  if (putFile) {
    for (const s of seedServices ? services : []) {
      await storeBlank({ service: s, putFile }).catch((err) => log.warn({ err, code: s.identifier }, 'blank form not stored'))
    }
  }
  return { laws: lawRows.length, articles: articleRows.length, services: fresh.length, ...(await sync({ gw, svc })) }
}
