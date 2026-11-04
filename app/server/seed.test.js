// SPDX-License-Identifier: Apache-2.0
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readData, seed, articleId } from './seed.js'

const data = readData()
const articles = new Map(data.laws.flatMap((l) => l.articles.map((a) => [articleId(l.slug, a), a])))

test('every law records its source and the date it was checked', () => {
  for (const law of data.laws) {
    assert.match(law.sourceUrl, /^https:\/\//, law.slug)
    assert.match(law.checkedAt, /^\d{4}-\d{2}-\d{2}$/, law.slug)
    assert.ok(law.articles.length > 0, law.slug)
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

test('annex text is a citable unit', () => {
  assert.equal(articleId('nq-18-2026-hdnd-hcm', { number: null, part: 'phu-luc' }), 'nq-18-2026-hdnd-hcm/phu-luc')
  assert.ok(articles.get('nq-18-2026-hdnd-hcm/phu-luc').text.includes('Cấp giấy xác nhận tình trạng hôn nhân: 4.000/bản'))
})

test('seed deletes articles and their chunks that are no longer in the data', async () => {
  const writes = []
  const gw = async (_token, path, opts = {}) => {
    if (!opts.method || opts.method === 'GET') return path.startsWith('/data/law_articles') ? [{ id: 'old-law/dieu-1' }, { id: 'luat-ho-tich-2014/dieu-16' }] : []
    writes.push({ path, ...opts })
    return null
  }
  await seed({ gw, svc: 'token', readData: () => data, sync: async () => ({}) })
  const deletes = writes.filter((w) => w.method === 'DELETE').map((w) => decodeURIComponent(w.path))
  assert.deepEqual(deletes, ['/data/chunks?source_kind=eq.article&source_id=in.("old-law/dieu-1")', '/data/law_articles?id=in.("old-law/dieu-1")'])
})

test('seed upserts and skips services edited by a designer', async () => {
  const writes = []
  const gw = async (_token, path, opts = {}) => {
    if (!opts.method || opts.method === 'GET') {
      if (path.startsWith('/data/law_articles')) return []
      assert.match(path, /^\/data\/services\?select=code,updated_by/)
      return [{ code: '1.001193', updated_by: 'quantri' }, { code: '1.004873', updated_by: 'seed' }]
    }
    writes.push({ path, ...opts })
    return null
  }
  const counts = await seed({ gw, svc: 'token', readData: () => data, sync: async () => ({}) })
  const services = writes.find((w) => w.path.startsWith('/data/services'))
  assert.ok(writes.every((w) => w.method === 'POST' && w.prefer === 'resolution=merge-duplicates'))
  assert.ok(writes.find((w) => w.path.startsWith('/data/law_articles')).body.some((r) => r.id === 'nq-18-2026-hdnd-hcm/phu-luc' && r.number === null))
  assert.deepEqual(services.body.map((r) => r.code).sort(), ['1.000894', '1.004873', '2.000815'])
  assert.ok(services.body.every((r) => r.status === 'xuat-ban' && r.updated_by === 'seed' && !('process_key' in r)))
  assert.equal(services.body.find((r) => r.code === '2.000815').jurisdiction, 'bat-ky')
  const rows = writes.find((w) => w.path.startsWith('/data/law_articles')).body
  assert.ok(rows.some((r) => r.id === 'luat-ho-tich-2014/dieu-16' && r.law_slug === 'luat-ho-tich-2014' && r.number === 16))
  assert.deepEqual(counts, { laws: data.laws.length, articles: articles.size, services: 3 })
})
