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
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { buildApp } from './index.js'
import { HttpError } from './forms.js'
import { CONTEXT, uri, areaLd, legacyAreaLd, serviceLd, articleLd, graphLd, provinceLd, catalogLd } from './ld.js'

const PUBLIC = process.env.PUBLIC_URL ?? 'http://localhost:8000'
const legacyRow = (code, new_code) => ({ code, name: 'Phường Hiệp Thành', district: 'Thành phố Thủ Dầu Một', province: 'Tỉnh Bình Dương', new_code, is_default: true })
const area = { code: '25750', name: 'Phường Phú Lợi', type: 'phuong', lat: 10.98, lon: 106.67 }

test('uri uses PUBLIC_URL', () => {
  const saved = process.env.PUBLIC_URL
  process.env.PUBLIC_URL = 'https://dvc.example'
  try {
    assert.equal(uri('area', '26740'), 'https://dvc.example/id/area/26740')
    assert.equal(uri('law', 'nd-123-2015', 'dieu-16'), 'https://dvc.example/id/law/nd-123-2015/dieu-16')
  } finally {
    if (saved === undefined) delete process.env.PUBLIC_URL
    else process.env.PUBLIC_URL = saved
  }
})

test('legacy area isReplacedBy every candidate', () => {
  const ld = legacyAreaLd(legacyRow('25741', '25750'), [{ code: '25750' }, { code: '25747' }])
  assert.equal(ld['@id'], uri('legacy-area', '25741'))
  assert.equal(ld['@type'], 'AdministrativeArea')
  assert.deepEqual(ld.isReplacedBy, [uri('area', '25750'), uri('area', '25747')])
  assert.match(ld['dcterms:valid'], /end=2025-07-01/)
})

test('new area replaces its legacy units', () => {
  const ld = areaLd(area, [legacyRow('25741', '25750'), legacyRow('25741', '25750'), legacyRow('25742', '25750')])
  assert.equal(ld['@id'], uri('area', '25750'))
  assert.deepEqual(ld.replaces, [uri('legacy-area', '25741'), uri('legacy-area', '25742')])
  assert.deepEqual(ld.containedInPlace, { '@id': uri('area', '79') })
  assert.deepEqual(ld.geo, { '@type': 'GeoCoordinates', latitude: 10.98, longitude: 106.67 })
})

test('service keeps its stored data but not a foreign @id or @context', () => {
  const ld = serviceLd({ code: '1.001193', jsonld: { '@id': 'http://evil/x', '@context': 'http://evil/ctx', '@type': 'GovernmentService', name: 'Khai sinh' } })
  assert.deepEqual([ld['@id'], ld['@context'], ld.name], [uri('service', '1.001193'), CONTEXT, 'Khai sinh'])
})

test('service links its articles and TP.HCM by URI', () => {
  const ld = serviceLd({ code: '1.001193', jsonld: { name: 'Khai sinh', legislation: ['luat-ho-tich-2014/dieu-16'] } })
  assert.deepEqual(ld.legislation, [uri('law', 'luat-ho-tich-2014', 'dieu-16')])
  assert.deepEqual(ld.areaServed, { '@id': uri('area', '79') })
  assert.equal(CONTEXT.x, `${PUBLIC}/vocab#`)
  assert.deepEqual(serviceLd({ code: 'x', jsonld: { legislation: ['https://example.org/law'] } }).legislation, ['https://example.org/law'])
})

test('an annex is named by its title, not as an article', () => {
  const law = { slug: 'nq-18', number: '18/2026/NQ-HĐND', title: 'Nghị quyết 18', source_url: 'https://x' }
  const ld = articleLd({ id: 'nq-18/phu-luc', law_slug: 'nq-18', number: null, title: 'Phụ lục: Mức thu', text: 'x' }, law)
  assert.deepEqual([ld['@id'], ld.name, ld.legislationIdentifier], [uri('law', 'nq-18', 'phu-luc'), 'Phụ lục: Mức thu', '18/2026/NQ-HĐND - Phụ lục: Mức thu'])
})

test('article links to its law and to the article replacing it', () => {
  const law = { slug: 'nd-123-2015', number: '123/2015/NĐ-CP', title: 'Nghị định 123', source_url: 'https://vbpl.vn/x' }
  const ld = articleLd({ id: 'nd-123-2015/dieu-16', law_slug: 'nd-123-2015', number: 16, title: 'Thẩm quyền', text: 'Nội dung', replaced_by: 'nd-999/dieu-3' }, law)
  assert.equal(ld['@id'], uri('law', 'nd-123-2015', 'dieu-16'))
  assert.equal(ld.isReplacedBy, uri('law', 'nd-999', 'dieu-3'))
  assert.equal(ld.isPartOf.name, 'Nghị định 123')
})

test('article carries the day its law takes effect, and the context knows the term', () => {
  const law = { slug: 'luat-moi', number: '03/2026/QH16', title: 'Luật Hộ tịch', source_url: 'https://x', effective_from: '2027-03-01' }
  const ld = articleLd({ id: 'luat-moi/dieu-1', law_slug: 'luat-moi', number: 1, title: 'Phạm vi', text: 'x' }, law)
  assert.equal(ld.validFrom, '2027-03-01')
  assert.deepEqual(CONTEXT.validFrom, { '@type': 'http://www.w3.org/2001/XMLSchema#date' })
})

test('article carries validThrough only for a law that has an end day', () => {
  const law = { slug: 'luat-cu', number: '60/2014/QH13', title: 'Luật Hộ tịch', source_url: 'https://x', effective_from: '2016-01-01', effective_to: '2027-02-28' }
  const article = { id: 'luat-cu/dieu-1', law_slug: 'luat-cu', number: 1, title: 'Phạm vi', text: 'x' }
  assert.equal(articleLd(article, law).validThrough, '2027-02-28')
  assert.equal('validThrough' in articleLd(article, { ...law, effective_to: null }), false)
  assert.equal('validThrough' in articleLd(article, { ...law, effective_to: undefined }), false)
  assert.deepEqual(CONTEXT.validThrough, { '@type': 'http://www.w3.org/2001/XMLSchema#date' })
})

test('articleLd states its status on the given day, and leaves it out when no day is given', () => {
  const article = { id: 'luat-cu/dieu-1', law_slug: 'luat-cu', number: 1, title: 'Phạm vi', text: 'x' }
  const law = { slug: 'luat-cu', number: '60/2014/QH13', title: 'Luật Hộ tịch', source_url: 'https://x', effective_from: '2016-01-01', effective_to: '2027-02-28' }
  const at = (day) => articleLd(article, law, day)['x:status']
  assert.deepEqual([at('2015-12-31'), at('2016-01-01'), at('2027-02-28'), at('2027-03-01')], ['chua-hieu-luc', 'con-hieu-luc', 'con-hieu-luc', 'het-hieu-luc'])
  assert.equal('x:status' in articleLd(article, law), false)
  assert.equal(articleLd(article, { ...law, effective_from: undefined, effective_to: undefined }, '2030-01-01')['x:status'], 'con-hieu-luc')
})

test('graphLd is valid JSON with one @context', () => {
  const g = JSON.parse(JSON.stringify(graphLd({ areas: [area], legacy: [legacyRow('25741', '25750')], services: [], articles: [], laws: [] })))
  assert.deepEqual(g['@context'], CONTEXT)
  assert.equal(JSON.stringify(g).split('"@context"').length - 1, 1)
  const ids = g['@graph'].map((n) => n['@id'])
  assert.ok(ids.includes(uri('area', '25750')) && ids.includes(uri('legacy-area', '25741')) && ids.includes(uri('area', '79')))
  assert.deepEqual(g['@graph'].find((n) => n['@id'] === uri('legacy-area', '25741')).isReplacedBy, [uri('area', '25750')])
})

async function fixture(t) {
  const app = await buildApp({ logger: false, bffToken: async () => 'service',
    gw: async (_token, path) => {
      if (path === '/data/areas') return [area]
      if (path === '/data/legacy_areas') return [legacyRow('25741', '25750')]
      if (path.startsWith('/data/areas?code=eq.25750')) return [area]
      if (path.startsWith('/data/legacy_areas?new_code=eq.25750')) return [legacyRow('25741', '25750')]
      if (path.startsWith('/data/legacy_areas?code=eq.25741')) return [legacyRow('25741', '25750'), legacyRow('25741', '25747')]
      if (path.startsWith('/data/areas?')) return []
      throw new HttpError(404, 'relation does not exist') // services and law_articles before Task 4
    } })
  t.after(() => app.close())
  return (url, accept) => app.inject({ method: 'GET', url, headers: accept ? { accept } : {} })
}

test('area route answers JSON-LD with its own URI', async (t) => {
  const get = await fixture(t)
  const res = await get('/id/area/25750', 'application/ld+json')
  assert.equal(res.statusCode, 200)
  assert.match(res.headers['content-type'], /^application\/ld\+json/)
  assert.equal(res.json()['@id'], `${PUBLIC}/id/area/25750`)
  assert.equal((await get('/id/area/25750?format=jsonld')).json()['@id'], `${PUBLIC}/id/area/25750`)
})

test('legacy area route lists every new ward', async (t) => {
  const get = await fixture(t)
  assert.deepEqual((await get('/id/legacy-area/25741', 'application/ld+json')).json().isReplacedBy, [uri('area', '25750'), uri('area', '25747')])
})

test('province 79 resolves without a row', async (t) => {
  const get = await fixture(t)
  assert.equal((await get('/id/area/79', 'application/ld+json')).json().name, 'Thành phố Hồ Chí Minh')
})

test('unknown or malformed ids answer 404', async (t) => {
  const get = await fixture(t)
  for (const url of ['/id/area/00000', '/id/legacy-area/00000', '/id/service/1.001193', '/id/law/nd-123-2015/dieu-16', '/id/area/a,b', '/id/law/x/not-an-article', '/id/law/x/phu-luc-A']) {
    assert.equal((await get(url, 'application/ld+json')).statusCode, 404, url)
  }
})

async function lawFixture(t) {
  const articles = { 'luat-cu/dieu-1': { id: 'luat-cu/dieu-1', law_slug: 'luat-cu', number: 1, title: 'Phạm vi', text: 'x', replaced_by: null } }
  const laws = { 'luat-cu': { slug: 'luat-cu', number: '60/2014/QH13', title: 'Luật Hộ tịch', source_url: 'https://x', effective_from: '2021-01-01', effective_to: '2027-02-28' } }
  const app = await buildApp({ logger: false, bffToken: async () => 'service',
    gw: async (_token, path) => {
      const [, table, key] = /^\/data\/(\w+)\?(?:id|slug)=eq\.(.+)$/.exec(path) ?? []
      if (table === 'law_articles') return articles[key] ? [articles[key]] : []
      if (table === 'laws') return laws[key] ? [laws[key]] : []
      throw new HttpError(404, 'relation does not exist')
    } })
  t.after(() => app.close())
  return (url) => app.inject({ method: 'GET', url, headers: { accept: 'application/ld+json' } })
}

test('the law route states its status on the asked day, with the validity interval', async (t) => {
  const get = await lawFixture(t)
  const at = async (query) => (await get(`/id/law/luat-cu/dieu-1${query}`)).json()
  const early = await at('?asOf=2020-06-01')
  assert.deepEqual([early['x:status'], early.validFrom, early.validThrough], ['chua-hieu-luc', '2021-01-01', '2027-02-28'])
  assert.equal((await at('?asOf=2027-02-28'))['x:status'], 'con-hieu-luc')
  assert.equal((await at('?asOf=2027-03-01'))['x:status'], 'het-hieu-luc')
  assert.match((await at(''))['x:status'], /^(con|chua|het)-hieu-luc$/, 'no asOf means today')
})

test('the law route refuses a bad asOf with 400 and does not fall back to today', async (t) => {
  const get = await lawFixture(t)
  for (const query of ['?asOf=abc', '?asOf=2027-02-30', '?asOf=2027-03-01&asOf=2027-03-02', '?asOf=2041-01-01']) {
    const res = await get(`/id/law/luat-cu/dieu-1${query}`)
    assert.equal(res.statusCode, 400, query)
  }
})

test('GET /id/hoi-dap/KT-0001 returns ld+json', async (t) => {
  const item = { id: 'KT-0001', title: 'Khai sinh cần gì?', answer: 'Giấy chứng sinh.', citations: [{ kind: 'law', id: 'luat-ho-tich-2014/dieu-16' }], drafted_by: 'a', approved_by: 'b', approved_at: '2027-02-01T03:00:00Z', replaced_by: null }
  const app = await buildApp({ logger: false, bffToken: async () => 'service',
    gw: async (_token, path) => {
      if (path === '/data/knowledge_items?id=eq.KT-0001') return [item]
      if (path.startsWith('/data/knowledge_items')) return []
      throw new HttpError(404, 'relation does not exist')
    } })
  t.after(() => app.close())
  const get = (url) => app.inject({ method: 'GET', url, headers: { accept: 'application/ld+json' } })
  const res = await get('/id/hoi-dap/KT-0001')
  assert.equal(res.statusCode, 200)
  assert.match(res.headers['content-type'], /^application\/ld\+json/)
  assert.equal(res.json()['@id'], `${PUBLIC}/id/hoi-dap/KT-0001`)
  assert.equal(res.json()['@type'], 'Question')
  assert.equal(res.json().acceptedAnswer.citation[0], `${PUBLIC}/id/law/luat-ho-tich-2014/dieu-16`)
  assert.equal((await get('/id/hoi-dap/KT-0002')).statusCode, 404)
  assert.equal((await get('/id/hoi-dap/KT-1')).statusCode, 404, 'malformed id')
  assert.ok((await get('/id/graph.jsonld')).statusCode, 'graph route still answers')
})

test('graphLd carries knowledge items', () => {
  const item = { id: 'KT-0001', title: 't', answer: 'a', citations: [], approved_at: '2027-02-01T03:00:00Z' }
  assert.ok(graphLd({ items: [item] })['@graph'].some((n) => n['@id'] === uri('hoi-dap', 'KT-0001') && n['@type'] === 'Question'))
})

test('graph route is JSON-LD without the Accept header', async (t) => {
  const get = await fixture(t)
  const res = await get('/id/graph.jsonld')
  assert.match(res.headers['content-type'], /^application\/ld\+json/)
  assert.ok(Array.isArray(res.json()['@graph']))
})

test('a browser gets the entity page', { skip: !existsSync(new URL('../web/out/id.html', import.meta.url)) && 'app/web/out not built' }, async (t) => {
  const get = await fixture(t)
  const res = await get('/id/area/25750', 'text/html')
  assert.equal(res.statusCode, 200)
  assert.match(res.headers['content-type'], /^text\/html/)
})

test('service and province follow the instance', (t) => {
  process.env.INSTANCE_PROVINCE_CODE = '75'
  process.env.INSTANCE_PROVINCE_NAME = 'Tỉnh Đồng Nai'
  t.after(() => { delete process.env.INSTANCE_PROVINCE_CODE; delete process.env.INSTANCE_PROVINCE_NAME })
  assert.match(serviceLd({ code: 'x', jsonld: {} }).areaServed['@id'], /\/id\/area\/75$/)
  assert.equal(provinceLd().name, 'Tỉnh Đồng Nai')
})

test('catalog uses DCAT with a relative download URL', () => {
  const publisher = { id: 'hcm', name: 'Sở TP.HCM' }
  const row = {
    code: '2.000815', publisher_id: 'hcm', version: '1.0.0', layer: 'tinh', name: 'Chứng thực bản sao', effective_from: '2026-11-01', reviewed: true,
    based_on: { quoc_gia: '2.000815/quoc-gia@1.0.0', tinh: null }, legislation: [{ id: 'nd-23-2015/dieu-5', trich: 'Điều 5' }],
    sha256: 'sha256:abc', file: '2.000815-hcm-1.0.0.tar.gz',
  }
  const c = catalogLd({ publisher, modified: '2026-11-01T00:00:00.000Z', packages: [{ ...row, manifest_sha256: 'sha256:m', chain: 'PEM' }] })
  assert.equal(c['dcterms:modified'], '2026-11-01T00:00:00.000Z')
  assert.equal(c['@type'], 'dcat:Catalog')
  assert.equal(c['x:publicKey'], undefined)
  assert.equal(catalogLd({ publisher: { ...publisher, publicKey: 'k' }, modified: 'm', packages: [] })['x:publicKey'], 'k')
  assert.equal(c['x:publisherId'], 'hcm')
  assert.equal(c['dcterms:publisher'], publisher.name)
  assert.equal(c['@context'].dcat, 'http://www.w3.org/ns/dcat#')
  const d = c['dcat:dataset'][0]
  assert.equal(d['@type'], 'dcat:Dataset')
  assert.equal(d['dcat:version'], '1.0.0')
  assert.equal(d['x:ref'], '2.000815/hcm@1.0.0')
  assert.equal(d['x:layer'], 'tinh')
  assert.equal(d['x:effectiveFrom'], '2026-11-01')
  assert.equal(d['x:reviewed'], true)
  assert.deepEqual(d['x:basedOn'], row.based_on)
  assert.deepEqual(d['x:legislation'], row.legislation)
  assert.equal(d['x:sha256'], 'sha256:abc')
  assert.deepEqual([d['x:manifestSha256'], d['x:chain']], ['sha256:m', 'PEM'])
  assert.equal(d['dcat:distribution']['dcat:downloadURL'], '2.000815-hcm-1.0.0.tar.gz')
})
