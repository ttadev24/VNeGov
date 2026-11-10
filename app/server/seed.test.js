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
import { readData, seed, articleId } from './seed.js'
import { guardErrors, hoursOf } from './layers.js'
import { loadWorkCalendar } from './workHours.js'
import { validateService } from './designer.js'

const data = readData()
const articles = new Map(data.laws.flatMap((l) => l.articles.map((a) => [articleId(l.slug, a), a])))

test('every law records its source and the date it was checked', () => {
  for (const law of data.laws) {
    assert.match(law.sourceUrl, /^https:\/\//, law.slug)
    assert.match(law.checkedAt, /^\d{4}-\d{2}-\d{2}$/, law.slug)
    assert.ok(law.articles.length > 0, law.slug)
  }
})

test('the old Luật Hộ tịch ends on 2027-02-28, and a law with an end day starts before it', () => {
  assert.equal(data.laws.find((l) => l.slug === 'luat-ho-tich-2014').effectiveTo, '2027-02-28')
  for (const law of data.laws.filter((l) => l.effectiveTo !== undefined)) {
    assert.match(law.effectiveTo, /^\d{4}-\d{2}-\d{2}$/, law.slug)
    assert.ok(law.effectiveTo >= law.effectiveFrom, `${law.slug} ends before it starts`)
  }
})

test('every service cites at least one article that exists in the law files', () => {
  assert.equal(data.services.length, 4)
  for (const s of data.services) {
    assert.ok(s.legislation.length > 0, s.identifier)
    for (const id of s.legislation) assert.ok(articles.has(id), `${s.identifier} cites missing ${id}`)
  }
})

test('no cited article has replacedBy', () => {
  for (const s of data.services) for (const id of s.legislation) assert.equal(articles.get(id).replacedBy, undefined, id)
})

test('every service has ≥1 required document and a sourceUrl', () => {
  for (const s of data.services) {
    assert.ok(s.documentsRequired.some((d) => d.required), s.identifier)
    assert.match(s['dcterms:source'], /^https:\/\/([a-z]+\.)?dichvucong\.gov\.vn\//, s.identifier)
  }
})

test('the five-step sample passes the publish guards, with its branch at the second clerk step', () => {
  const s = data.services.find((x) => x.identifier === '1.004873')
  assert.deepEqual(guardErrors({ service: s, excerpts: [], articles: [] }), [])
  assert.deepEqual(s['x:flow'].map((step) => step.ma), ['nhan-ho-so', 'kiem-tra', 'tham-dinh', 'trinh-ky', 'ky'])
  assert.equal(s['x:xacMinh'].buoc, s['x:flow'].filter((step) => step.vai === 'cong-chuc')[1].ma)
})

test('every amount and deadline a service states is in an article it cites', () => {
  for (const s of data.services) {
    const cited = s.legislation.map((id) => articles.get(id).text).join('\n')
    const claims = `${s.offers.description} ${s['x:processingTimeNote'] ?? ''}`
    for (const token of claims.match(/\d{1,3}(\.\d{3})+|\d+ giờ|\d+ (\([^)]*\) )?ngày làm việc|\d+ tháng/g) ?? []) {
      assert.ok(cited.includes(token), `${s.identifier}: "${token}" is not in a cited article`)
    }
    if (s.offers.price > 0) assert.ok(cited.includes(s.offers.price.toLocaleString('de-DE')), `${s.identifier}: price ${s.offers.price}`)
  }
})

test('a verification ceiling is in the note and fits the sample flow', () => {
  for (const s of data.services.filter((x) => x['x:verificationTime'] !== undefined)) {
    const days = hoursOf(s['x:verificationTime']) / loadWorkCalendar().dayHours
    assert.ok(Number.isInteger(days), s.identifier)
    assert.ok(s['x:processingTimeNote'].includes(`${String(days).padStart(2, '0')} ngày làm việc`), `${s.identifier}: note does not state the ceiling`)
  }
  assert.equal(data.services.find((x) => x.identifier === '1.000894')['x:verificationTime'], 'P5D')
})

test('annex text is a citable unit', () => {
  assert.equal(articleId('nq-18-2026-hdnd-hcm', { number: null, part: 'phu-luc' }), 'nq-18-2026-hdnd-hcm/phu-luc')
  assert.ok(articles.get('nq-18-2026-hdnd-hcm/phu-luc').text.includes('Cấp giấy xác nhận tình trạng hôn nhân: 4.000/bản'))
})

test('seed writes effective_to from the law file, and null when the file has none', async () => {
  const writes = []
  const gw = async (_token, path, opts = {}) => {
    if (!opts.method || opts.method === 'GET') return []
    writes.push({ path, ...opts })
    return null
  }
  const two = [
    { ...data.laws.find((l) => l.slug === 'luat-ho-tich-2014'), effectiveTo: '2027-02-28' },
    { ...data.laws.find((l) => l.slug === 'tt-281-2016-btc'), effectiveTo: undefined },
  ]
  await seed({ gw, svc: 'token', readData: () => ({ ...data, laws: two }), sync: async () => ({}), publish: async () => ({}) })
  const rows = writes.find((w) => w.path === '/data/laws').body
  assert.deepEqual(rows.map((r) => [r.slug, r.effective_to]), [['luat-ho-tich-2014', '2027-02-28'], ['tt-281-2016-btc', null]])
})

test('seed deletes articles and their chunks that are no longer in the data', async () => {
  const writes = []
  const gw = async (_token, path, opts = {}) => {
    if (!opts.method || opts.method === 'GET') return path.startsWith('/data/law_articles') ? [{ id: 'old-law/dieu-1' }, { id: 'luat-ho-tich-2014/dieu-16' }] : []
    writes.push({ path, ...opts })
    return null
  }
  await seed({ gw, svc: 'token', readData: () => data, sync: async () => ({}), publish: async () => ({}) })
  const deletes = writes.filter((w) => w.method === 'DELETE').map((w) => decodeURIComponent(w.path))
  assert.deepEqual(deletes, ['/data/chunks?source_kind=eq.article&source_id=in.("old-law/dieu-1")', '/data/law_articles?id=in.("old-law/dieu-1")'])
})

test('seed publishes the services not edited by a designer, as seed, then syncs once', async () => {
  const writes = []
  const published = []
  const gw = async (_token, path, opts = {}) => {
    if (!opts.method || opts.method === 'GET') {
      if (path.startsWith('/data/law_articles')) return []
      assert.match(path, /^\/data\/services\?select=code,updated_by/)
      return [{ code: '1.001193', updated_by: 'quantri' }, { code: '1.004873', updated_by: 'seed' }]
    }
    writes.push({ path, ...opts })
    return null
  }
  const publish = async (svc, service, actor, deps) => { published.push({ svc, code: service.identifier, actor, deps: await deps.sync() }); return {} }
  let syncs = 0
  const counts = await seed({ gw, svc: 'token', readData: () => data, sync: async () => { syncs++; return {} }, publish })
  assert.ok(writes.every((w) => w.method === 'POST' && w.prefer === 'resolution=merge-duplicates'))
  assert.ok(writes.find((w) => w.path.startsWith('/data/law_articles')).body.some((r) => r.id === 'nq-18-2026-hdnd-hcm/phu-luc' && r.number === null))
  assert.deepEqual(published.map((p) => p.code).sort(), ['1.000894', '1.004873', '2.000815'])
  assert.ok(published.every((p) => p.svc === 'token' && p.actor === 'seed'))
  assert.equal(syncs, 1)
  const rows = writes.find((w) => w.path.startsWith('/data/law_articles')).body
  assert.ok(rows.some((r) => r.id === 'luat-ho-tich-2014/dieu-16' && r.law_slug === 'luat-ho-tich-2014' && r.number === 16))
  assert.deepEqual(counts, { laws: data.laws.length, articles: articles.size, services: 3 })
})

test('every seeded service passes the designer validation', () => {
  for (const s of data.services) assert.deepEqual(validateService(s, [], [...articles.keys()]), [], s.identifier)
})

test('SEED_SERVICES=false seeds laws but publishes no service', async () => {
  let published = 0
  const gw = async () => []
  await seed({ gw, svc: 'token', readData: () => data, sync: async () => ({}), publish: async () => { published++ }, seedServices: false })
  assert.equal(published, 0)
})

const nationalOnly = data.nationalOnly.find((x) => x.identifier === '2.000635')

test('2.000635 is national-only: read from national/services, never among the services seed publishes', () => {
  assert.ok(nationalOnly, 'app/data/national/services/2.000635.jsonld is missing')
  assert.ok(!data.services.some((x) => x.identifier === '2.000635'))
})

test('every amount and deadline the national-only procedure states is in an article it cites', () => {
  const cited = nationalOnly.legislation.map((id) => articles.get(id).text).join('\n')
  const claims = `${nationalOnly.offers.description} ${nationalOnly['x:processingTimeNote'] ?? ''}`
  const tokens = claims.match(/\d{1,3}(\.\d{3})+|\d+ giờ|\d+ (\([^)]*\) )?ngày làm việc|\d+ tháng/g) ?? []
  assert.ok(tokens.includes('8.000') && tokens.includes('15 giờ'), `the check found nothing to verify: ${tokens}`)
  for (const token of tokens) assert.ok(cited.includes(token), `2.000635: "${token}" is not in a cited article`)
  assert.equal(nationalOnly.offers.price, 8000)
  assert.ok(cited.includes((8000).toLocaleString('de-DE')), 'the price 8.000 is not in a cited article')
})

test('the national-only procedure cites existing, unreplaced articles and has a required document and a portal source', () => {
  assert.ok(nationalOnly.legislation.length > 0)
  for (const id of nationalOnly.legislation) {
    assert.ok(articles.has(id), `2.000635 cites missing ${id}`)
    assert.equal(articles.get(id).replacedBy, undefined, id)
  }
  assert.ok(nationalOnly.documentsRequired.some((d) => d.required))
  assert.match(nationalOnly['dcterms:source'], /^https:\/\/([a-z]+\.)?dichvucong\.gov\.vn\//)
})

test('the fee is described as the civil registry database access fee under TT 281/2016, with no exemption sentence', () => {
  const text = JSON.stringify(nationalOnly)
  assert.match(nationalOnly.offers.description, /Phí khai thác, sử dụng thông tin trong cơ sở dữ liệu hộ tịch/)
  assert.match(nationalOnly.offers.description, /281\/2016\/TT-BTC Điều 4/)
  assert.ok(nationalOnly.legislation.includes('tt-281-2016-btc/dieu-4'))
  assert.doesNotMatch(text, /[Mm]iễn/)
})

test('seed publishes none of the national-only procedures', async () => {
  const published = []
  const gw = async (_token, path, opts = {}) => (!opts.method || opts.method === 'GET' ? [] : null)
  await seed({ gw, svc: 'token', readData: () => data, sync: async () => ({}), publish: async (_svc, service) => { published.push(service.identifier) } })
  assert.ok(published.length > 0)
  assert.ok(!published.includes('2.000635'))
})
