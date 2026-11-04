// SPDX-License-Identifier: Apache-2.0
// Loads the curated laws and procedures (app/data, see app/data/README.md) into the knowledge tables. Idempotent.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { syncChunks } from './rag.js'

const DATA = new URL('../data/', import.meta.url).pathname
const SEED = 'seed'
const upsert = { method: 'POST', prefer: 'resolution=merge-duplicates' }
const readJson = (dir, ext) =>
  readdirSync(join(DATA, dir)).filter((f) => f.endsWith(ext)).sort().map((f) => JSON.parse(readFileSync(join(DATA, dir, f), 'utf8')))

/** Article id: '<slug>/dieu-<n>', or '<slug>/<part>' for an annex (number null). */
export const articleId = (slug, a) => `${slug}/${a.number == null ? a.part : `dieu-${a.number}`}`
const inList = (ids) => encodeURIComponent(`(${ids.map((id) => `"${id}"`).join(',')})`)

export const readData = () => ({ laws: readJson('laws', '.json'), services: readJson('services', '.jsonld') })

/**
 * Upserts laws, articles and services, then refreshes the RAG chunks. A service a designer has edited
 * (updated_by not 'seed') is left alone.
 */
export async function seed({ gw, svc, readData: read = readData, sync = syncChunks }) {
  const { laws, services } = read()
  const lawRows = laws.map((l) => ({
    slug: l.slug, number: l.number, title: l.title, issuer: l.issuer,
    effective_from: l.effectiveFrom, checked_at: l.checkedAt, source_url: l.sourceUrl,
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

  const edited = new Set((await gw(svc, '/data/services?select=code,updated_by'))
    .filter((r) => r.updated_by !== SEED).map((r) => r.code))
  // process_key is left out so a later deployment's key survives a re-seed.
  const serviceRows = services.filter((s) => !edited.has(s.identifier)).map((s) => ({
    code: s.identifier, name: s.name, jsonld: s, jurisdiction: s['x:jurisdiction'], status: 'xuat-ban',
    updated_by: SEED, updated_at: new Date().toISOString(),
  }))
  if (serviceRows.length) await gw(svc, '/data/services', { ...upsert, body: serviceRows })
  return { laws: lawRows.length, articles: articleRows.length, services: serviceRows.length, ...(await sync({ gw, svc })) }
}
