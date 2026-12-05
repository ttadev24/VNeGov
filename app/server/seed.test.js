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
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { readData, seed, articleId, versionStart } from './seed.js'
import { hoursOf, validateService } from './designer.js'
import { loadWorkCalendar } from './workHours.js'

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
  assert.equal(data.services.length, 7)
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

test('every service links its own page on the new national portal, where the citizen picks the ward and submits', () => {
  for (const s of data.services) {
    assert.match(s['x:portalUrl'], /^https:\/\/dichvucong\.gov\.vn\/thu-tuc-hanh-chinh\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, s.identifier)
  }
})

test('no service keeps the flow, branch or certificate keys the workshop dropped', () => {
  for (const s of data.services) {
    const dropped = Object.keys(s).filter((key) => /^x:(flow|xac|issues)/.test(key))
    assert.deepEqual(dropped, [], s.identifier)
  }
})

test('the marriage-status sample shows its four steps, the third noting that verification time is not counted', () => {
  const s = data.services.find((x) => x.identifier === '1.004873')
  assert.deepEqual(s['x:steps'], [
    { title: 'Nộp tờ khai và giấy tờ' },
    { title: 'Công chức tư pháp - hộ tịch kiểm tra, xác minh' },
    { title: 'Xác minh nếu cần', note: 'thời gian xác minh không tính vào thời hạn' },
    { title: 'Nhận Giấy xác nhận tình trạng hôn nhân' },
  ])
  assert.equal(s['x:certificateValidityMonths'], 6)
})

// Amounts and deadlines as a procedure's text states them: 8.000, 24 giờ, 03 ngày làm việc, 6 tháng.
const CLAIMS = /\d{1,3}(\.\d{3})+|\d+ giờ|\d+ (\([^)]*\) )?ngày làm việc|\d+ tháng/g

test('every amount and deadline a service states is in an article it cites', () => {
  for (const s of data.services) {
    const claims = `${s.offers.description} ${s['x:processingTimeNote'] ?? ''}`
    const cited = s.legislation.map((id) => articles.get(id).text).join('\n')
    for (const token of new Set(claims.match(CLAIMS) ?? [])) assert.ok(cited.includes(token), `${s.identifier}: ${token} is not in a cited article`)
    if (s.offers.price > 0) assert.ok(cited.includes(s.offers.price.toLocaleString('de-DE')), `${s.identifier}: price is not in a cited article`)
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
      if (path.startsWith('/data/service_rules')) return []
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
  assert.deepEqual(published.map((p) => p.code).sort(), ['1.000894', '1.004746', '1.004873', '1.004884', '2.000815', '2.000884'])
  assert.ok(published.every((p) => p.svc === 'token' && p.actor === 'seed'))
  assert.equal(syncs, 1)
  const rows = writes.find((w) => w.path.startsWith('/data/law_articles')).body
  assert.ok(rows.some((r) => r.id === 'luat-ho-tich-2014/dieu-16' && r.law_slug === 'luat-ho-tich-2014' && r.number === 16))
  assert.deepEqual(counts, { laws: data.laws.length, articles: articles.size, services: 6 })
})

test('seed logs and goes on when a blank form cannot be stored', { skip: !existsSync(process.env.FONT_PATH ?? '/usr/share/fonts/truetype/noto/NotoSerif-Regular.ttf') }, async () => {
  const gw = async (_token, _path, opts = {}) => (!opts.method || opts.method === 'GET' ? [] : null)
  const warned = []
  const log = { warn: (obj, msg) => warned.push([obj.code, msg]) }
  const counts = await seed({ gw, svc: 'token', readData: () => data, sync: async () => ({}), publish: async () => ({}), putFile: async () => { throw new Error('s3 down') }, log })
  assert.deepEqual(warned.map((w) => w[0]).sort(), data.services.map((s) => s.identifier).sort())
  assert.equal(counts.laws, data.laws.length)
})

test('seed stores one blank declaration form per procedure when given putFile', { skip: !existsSync(process.env.FONT_PATH ?? '/usr/share/fonts/truetype/noto/NotoSerif-Regular.ttf') }, async () => {
  const gw = async (_token, _path, opts = {}) => (!opts.method || opts.method === 'GET' ? [] : null)
  const stored = []
  const counts = await seed({ gw, svc: 'token', readData: () => data, sync: async () => ({}), publish: async () => ({}), putFile: async (key, _body, type) => stored.push([key, type]) })
  assert.deepEqual(stored.map((s) => s[0]).sort(), data.services.map((s) => `mau/${s.identifier}.pdf`).sort())
  assert.ok(stored.every((s) => s[1] === 'application/pdf'))
  assert.equal(counts.laws, data.laws.length)
})

const seedGw = (existingServices, existingRules, writes) => async (_token, path, opts = {}) => {
  if (opts.method && opts.method !== 'GET') { writes.push({ path, ...opts }); return null }
  if (path.startsWith('/data/service_rules')) return existingRules
  if (path.startsWith('/data/services')) return existingServices
  return []
}

test('seed upserts rules only when absent or seeded', async () => {
  const run = async (existingRules) => {
    const writes = []
    await seed({
      gw: seedGw([], existingRules, writes), svc: 'token', readData: () => data, sync: async () => ({}), publish: async () => ({}),
    })
    return writes.find((w) => w.path === '/data/service_rules')
  }
  const absent = await run([])
  assert.equal(absent.method, 'POST')
  assert.equal(absent.prefer, 'resolution=merge-duplicates')
  assert.deepEqual(absent.body.map((r) => [r.service_code, r.updated_by, r.body.service]), [['1.004873', 'seed', '1.004873']])
  assert.ok(await run([{ service_code: '1.004873', updated_by: 'seed' }]))
  assert.equal(await run([{ service_code: '1.004873', updated_by: 'quantri' }]), undefined)
})

test('seed writes rules only for procedures that exist in the database', async () => {
  const writes = []
  await seed({
    gw: seedGw([], [], writes), svc: 'token', readData: () => data, sync: async () => ({}), publish: async () => ({}), seedServices: false,
  })
  assert.equal(writes.find((w) => w.path === '/data/service_rules'), undefined)
  assert.equal(writes.find((w) => w.path === '/data/service_versions'), undefined)
})

test('seed records one service version per procedure, starting on the latest law it cites', async () => {
  const writes = []
  const published = []
  const publish = async (_svc, service) => { published.push(service.identifier); return {} }
  await seed({ gw: seedGw([{ code: '1.001193', updated_by: 'quantri' }], [], writes), svc: 'token', readData: () => data, sync: async () => ({}), publish })
  const rows = writes.find((w) => w.path === '/data/service_versions').body
  assert.deepEqual(rows.map((r) => r.code).sort(), published.sort())
  assert.ok(!rows.some((r) => r.code === '1.001193'), 'a designer-edited procedure gets no seed version')
  for (const r of rows) {
    const service = data.services.find((x) => x.identifier === r.code)
    const days = service.legislation.map((id) => data.laws.find((l) => l.slug === id.split('/')[0]).effectiveFrom)
    assert.equal(r.effective_from, days.sort().at(-1), r.code)
    assert.equal(r.jsonld, service)
    assert.equal(r.approved_seq, undefined)
  }
  assert.equal(rows.find((r) => r.code === '1.000894').effective_from, '2026-06-19')
})

test('a version never starts before a law the procedure cites', () => {
  const laws = [{ slug: 'a', effectiveFrom: '2020-01-01' }, { slug: 'b', effectiveFrom: '2026-06-19' }, { slug: 'c', effectiveFrom: '2030-01-01' }]
  assert.equal(versionStart({ legislation: ['a/dieu-1', 'b/dieu-2', 'b/phu-luc'] }, laws), '2026-06-19')
  assert.equal(versionStart({ legislation: [] }, laws), null)
})

test('every document type a procedure or rule names is in the catalog', () => {
  const codes = new Set(data.docTypes.map((t) => t.code))
  assert.ok(data.docTypes.every((t) => t.fields.length > 0 && t.fields.every((f) => f.id && f.label)))
  for (const s of data.services) {
    const keys = s.documentsRequired.map((d) => d.key)
    assert.equal(new Set(keys).size, keys.length, `${s.identifier} keys are unique`)
    for (const d of s.documentsRequired) assert.ok(d.key && (d.docType === null || d.docType === 'to-khai' || codes.has(d.docType)), `${s.identifier} ${d.key}`)
  }
  for (const r of data.rules) {
    const service = data.services.find((s) => s.identifier === r.service)
    const keys = new Set(service.documentsRequired.map((d) => d.key))
    for (const rule of r.rules) for (const op of rule.then) {
      if (op.op === 'add-doc') assert.ok(codes.has(op.doc.docType), `${rule.id} docType`)
      else assert.ok(keys.has(op.key), `${rule.id} points at a document of the procedure`)
    }
  }
})

test('a note among the papers is marked x:kind note, has no paper type and is not required', () => {
  for (const s of data.services) for (const d of s.documentsRequired) {
    if (d['x:kind'] === undefined) continue
    assert.equal(d['x:kind'], 'note', `${s.identifier} ${d.key}`)
    assert.equal(d.docType, null, `${s.identifier} ${d.key}`)
    assert.equal(d.required, false, `${s.identifier} ${d.key}`)
  }
  const marriage = data.services.find((s) => s.identifier === '1.000894')
  assert.equal(marriage.documentsRequired.find((d) => d.key === 'khong-uy-quyen')['x:kind'], 'note')
})

test('every seeded rule quotes its article word for word', () => {
  const squash = (t) => t.replace(/\s+/g, ' ').trim()
  for (const r of data.rules) for (const rule of r.rules) {
    assert.ok(articles.has(rule.basis.article), `${rule.id} cites an existing article`)
    assert.ok(squash(articles.get(rule.basis.article).text).includes(squash(rule.basis.quote)), `${rule.id} quote is in the article`)
  }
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
