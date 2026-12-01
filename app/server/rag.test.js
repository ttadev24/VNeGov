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
import { embed, chunkSources, retrieve, syncChunks, sourceIdOf, expandLinks, buildGraph, MAX_EMBED_CHARS } from './rag.js'
import { readData, articleId } from './seed.js'

const data = readData()
const articles = data.laws.flatMap((l) => l.articles.map((a) => ({ id: articleId(l.slug, a), law_number: l.number, ...a })))
const areas = [{ code: '25750', name: 'Phường Phú Lợi', legacy: [{ name: 'Phường Hiệp Thành', district: 'Thành phố Thủ Dầu Một', province: 'Tỉnh Bình Dương' }] }]
const sources = chunkSources({ articles, services: data.services.map((s) => ({ code: s.identifier, jsonld: s })), areas })

test('chunkSources produces one chunk per article/service/ward with stable source_id', () => {
  const count = (kind) => new Set(sources.filter((c) => c.source_kind === kind).map((c) => sourceIdOf(c.source_id))).size
  assert.equal(count('article'), articles.length)
  assert.equal(count('service'), 4)
  assert.equal(count('area'), 1)
  assert.ok(sources.some((c) => c.source_kind === 'service' && sourceIdOf(c.source_id) === '1.000894'))
  assert.ok(sources.some((c) => c.source_kind === 'area' && c.source_id === '25750'))
  assert.equal(new Set(sources.map((c) => `${c.source_kind}/${c.source_id}`)).size, sources.length)
})

test('article chunk text starts with law number and Điều', () => {
  const dieu = sources.find((c) => c.source_id === 'luat-hon-nhan-gia-dinh-2014/dieu-8') // short: one chunk, plain id
  assert.ok(dieu.text.startsWith('52/2014/QH13 Điều 8. Điều kiện kết hôn'))
})

const annexParts = sources.filter((c) => sourceIdOf(c.source_id) === 'nq-18-2026-hdnd-hcm/phu-luc')

test('long article splits into parts with headers', () => {
  assert.ok(annexParts.length > 1)
  annexParts.forEach((c, i) => {
    assert.equal(c.source_id, `nq-18-2026-hdnd-hcm/phu-luc#p${i + 1}`)
    assert.match(c.text, /^18\/2026\/NQ-HĐND Phụ lục\. /)
  })
  const body = (c) => c.text.split('\n').slice(1).join('\n')
  assert.equal(annexParts.map(body).join('\n'), articles.find((a) => a.id === 'nq-18-2026-hdnd-hcm/phu-luc').text, 'no line is lost or reordered')
})

test('every part is ≤ 1400 chars', () => {
  assert.equal(MAX_EMBED_CHARS, 1400)
  for (const c of sources) assert.ok(c.text.length <= MAX_EMBED_CHARS, `${c.source_id} ${c.text.length}`)
})

test('sourceIdOf strips part suffix', () => {
  assert.equal(sourceIdOf('nq-18-2026-hdnd-hcm/phu-luc#p12'), 'nq-18-2026-hdnd-hcm/phu-luc')
  assert.equal(sourceIdOf('luat-ho-tich-2014/dieu-16'), 'luat-ho-tich-2014/dieu-16')
  assert.equal(sourceIdOf('1.000894#p2'), '1.000894')
})

test('service chunk states documents, fee, deadline and where to file', () => {
  const text = sources.filter((c) => sourceIdOf(c.source_id) === '1.000894').map((c) => c.text).join('\n')
  for (const s of ['Đăng ký kết hôn', 'Tờ khai đăng ký kết hôn', 'Miễn lệ phí', 'không quá 05 ngày làm việc', 'nộp tại UBND phường/xã nơi cư trú']) assert.ok(text.includes(s), s)
  assert.ok(text.includes('(không bắt buộc)'))
})

test('a note of the procedure is a "Lưu ý" of its chunk, not a paper to bring', () => {
  const text = sources.filter((c) => sourceIdOf(c.source_id) === '1.000894').map((c) => c.text).join('\n')
  const note = data.services.find((s) => s.identifier === '1.000894').documentsRequired.find((d) => d['x:kind'] === 'note')
  assert.ok(note, 'the 1.000894 data marks its note')
  const papers = text.slice(text.indexOf('Giấy tờ cần có:'), text.indexOf('Lưu ý:'))
  assert.ok(papers.includes('Tờ khai đăng ký kết hôn'))
  assert.ok(!papers.includes(note.name), 'the note is not listed among the papers')
  assert.ok(text.includes(`Lưu ý:\n- ${note.name}`))
})

test('ward chunk lists the old units it came from', () => {
  const text = sources.find((c) => c.source_kind === 'area').text
  assert.equal(text, 'Phường Phú Lợi được hình thành từ: Phường Hiệp Thành (Thành phố Thủ Dầu Một, Tỉnh Bình Dương).')
})

test('embed batches 70 texts into 3 calls', async (t) => {
  const sizes = []
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    const { input } = JSON.parse(opts.body)
    sizes.push(input.length)
    assert.match(url, /\/api\/embed$/)
    return Response.json({ embeddings: input.map(() => [0.5]) })
  })
  const out = await embed(Array.from({ length: 70 }, (_, i) => `t${i}`))
  assert.deepEqual(sizes, [32, 32, 6])
  assert.equal(out.length, 70)
})

test('embed sends only the head of a text longer than the model handles', async (t) => {
  let sent
  t.mock.method(globalThis, 'fetch', async (_u, o) => { sent = JSON.parse(o.body).input; return Response.json({ embeddings: [[1]] }) })
  await embed(['x'.repeat(5000)])
  assert.equal(sent[0].length, 1400)
})

test('embed rejects a response with the wrong number of vectors', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ embeddings: [] }))
  await assert.rejects(embed(['a']), /embeddings/)
})

test('retrieve passes k and returns rows', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ embeddings: [[0.25, 0.75]] }))
  const rows = [{ source_kind: 'service', source_id: '1.001193', text: 'x', score: 0.9 }]
  let call
  const gw = async (...args) => { call = args; return rows }
  assert.deepEqual(await retrieve('svc-token', 'khai sinh', 3, gw, new Map()), rows)
  assert.equal(call[1], '/data/rpc/match_chunks')
  assert.deepEqual(call[2].body, { query_embedding: '[0.25,0.75]', k: 9 }, 'over-fetches so wards cannot crowd out sources')
})

test('retrieve keeps at most one ward chunk, so a place name cannot push laws and procedures out', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ embeddings: [[1]] }))
  const row = (source_kind, source_id) => ({ source_kind, source_id, text: 'x', score: 0.5 })
  const rows = [row('area', '1'), row('area', '2'), row('article', 'l/a'), row('area', '3'), row('service', 's'), row('article', 'l/b')]
  const got = await retrieve('svc-token', 'phường X khai sinh', 3, async () => rows, new Map([['l', { effective_from: '2015-01-01' }]]))
  assert.deepEqual(got.map((c) => `${c.source_kind}:${c.source_id}`), ['area:1', 'article:l/a', 'service:s'])
})

test('retrieve drops articles of a law not yet in force before cutting to k', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ embeddings: [[1]] }))
  const row = (source_kind, source_id) => ({ source_kind, source_id, text: 'x', score: 0.5 })
  const rows = [row('article', 'luat-moi/dieu-1'), row('article', 'luat-moi/dieu-2#p2'), row('article', 'luat-cu/dieu-1'), row('service', 's'), row('article', 'luat-cu/dieu-2'), row('article', 'luat-moi-hon/dieu-1')]
  const laws = new Map([['luat-moi', { effective_from: '2027-03-01' }], ['luat-cu', { effective_from: '2015-01-01' }]])
  const ids = async (today) => (await retrieve('svc-token', 'q', 3, async () => rows, laws, today)).map((c) => c.source_id)
  assert.deepEqual(await ids('2027-02-28'), ['luat-cu/dieu-1', 's', 'luat-cu/dieu-2'], 'still k chunks; luat-moi-hon is a different, unknown law and is dropped too')
  assert.deepEqual(await ids('2027-03-01'), ['luat-moi/dieu-1', 'luat-moi/dieu-2#p2', 'luat-cu/dieu-1'])
})

test('retrieve drops articles of a law that has ended from its day after, and keeps k chunks', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ embeddings: [[1]] }))
  const row = (source_kind, source_id) => ({ source_kind, source_id, text: 'x', score: 0.5 })
  const rows = [row('article', 'luat-cu/dieu-1'), row('article', 'luat-cu/dieu-2#p2'), row('article', 'luat-moi/dieu-1'), row('service', 's'), row('article', 'luat-moi/dieu-2')]
  const laws = new Map([['luat-cu', { effective_from: '2015-01-01', effective_to: '2027-02-28' }], ['luat-moi', { effective_from: '2027-03-01' }]])
  const ids = async (today) => (await retrieve('svc-token', 'q', 3, async () => rows, laws, today)).map((c) => c.source_id)
  assert.deepEqual(await ids('2027-02-28'), ['luat-cu/dieu-1', 'luat-cu/dieu-2#p2', 's'], 'the last day still cites the old law; the new one waits')
  assert.deepEqual(await ids('2027-03-01'), ['luat-moi/dieu-1', 's', 'luat-moi/dieu-2'], 'the old law is gone and k chunks remain')
})

test('retrieve fails closed: an article of a law the caller does not know is dropped and reported', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ embeddings: [[1]] }))
  const row = (source_kind, source_id) => ({ source_kind, source_id, text: 'x', score: 0.5 })
  const rows = [row('article', 'luat-la/dieu-1#p2'), row('article', 'luat-cu/dieu-1'), row('service', 's')]
  const unknown = []
  const got = await retrieve('svc-token', 'q', 3, async () => rows, new Map([['luat-cu', { effective_from: '2015-01-01' }]]), '2027-01-01', (slug) => unknown.push(slug))
  assert.deepEqual(got.map((c) => c.source_id), ['luat-cu/dieu-1', 's'])
  assert.deepEqual(unknown, ['luat-la'])
})

test('retrieve without the law list throws instead of leaking every law', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ embeddings: [[1]] }))
  await assert.rejects(retrieve('svc-token', 'q', 3, async () => []), TypeError)
})

// A fake PostgREST over an in-memory chunks table.
function fakeGw(initial, items = []) {
  const chunks = new Map(initial.map((c, i) => [c.id ?? i + 1, { id: i + 1, embedding: null, ...c }]))
  let nextId = 100
  const writes = []
  const gw = async (_svc, path, { method = 'GET', body } = {}) => {
    if (method !== 'GET') writes.push(path)
    const [route, query = ''] = path.split('?')
    if (route === '/data/law_articles') return articles.map((a) => ({ id: a.id, number: a.number ?? null, title: a.title, text: a.text, replaced_by: null, laws: { number: a.law_number } }))
    if (route === '/data/services') return data.services.map((s) => ({ code: s.identifier, jsonld: s }))
    if (route === '/data/areas') return areas.map((a) => ({ code: a.code, name: a.name }))
    if (route === '/data/knowledge_items') return items
    if (route === '/data/legacy_areas') return areas.flatMap((a) => a.legacy.map((l) => ({ ...l, new_code: a.code })))
    if (method === 'GET') return [...chunks.values()].filter((c) => !query.includes('embedding=is.null') || c.embedding === null).map(({ embedding: _e, ...c }) => c)
    if (method === 'DELETE') { for (const id of decodeURIComponent(query).match(/\d+/g)) chunks.delete(Number(id)); return null }
    for (const row of body) {
      const hit = [...chunks.values()].find((c) => (row.id ? c.id === row.id : c.source_kind === row.source_kind && c.source_id === row.source_id))
      if (hit) Object.assign(hit, row)
      else chunks.set(nextId, { ...row, id: nextId++ })
    }
    return null
  }
  return { gw, chunks, writes }
}
const stubEmbed = (t, fail = false) => t.mock.method(globalThis, 'fetch', async (_u, o) => {
  if (fail) throw new Error('ollama down')
  return Response.json({ embeddings: JSON.parse(o.body).input.map(() => [1, 0]) })
})

test('syncChunks embeds new chunks, re-embeds changed text and drops stale chunks', async (t) => {
  stubEmbed(t)
  const stale = { id: 1, source_kind: 'article', source_id: 'gone/dieu-1', text: 'cũ' }
  const changed = { id: 2, source_kind: 'service', source_id: '2.000815', text: 'văn bản cũ', embedding: [9] }
  const { gw, chunks } = fakeGw([stale, changed])
  const res = await syncChunks({ gw, svc: 's' })
  assert.equal(res.pending, 0)
  assert.ok(!chunks.has(1))
  assert.notEqual(chunks.get(2).text, 'văn bản cũ')
  assert.equal(chunks.get(2).embedding, '[1,0]')
  assert.equal(chunks.size, sources.length)
  assert.ok([...chunks.values()].every((c) => c.embedding))
})

test('syncChunks leaves embeddings NULL and reports it when the embedding service is down', async (t) => {
  stubEmbed(t, true)
  const { gw, chunks } = fakeGw([])
  const res = await syncChunks({ gw, svc: 's' })
  assert.equal(res.pending, sources.length)
  assert.match(res.embedError, /ollama down/)
  assert.equal(chunks.size, sources.length)
})

test('syncChunks leaves a chunk with unchanged text and an embedding alone', async (t) => {
  const embedCalls = stubEmbed(t)
  const { gw, writes } = fakeGw(sources.map((c) => ({ ...c, embedding: '[9]' })))
  const res = await syncChunks({ gw, svc: 's' })
  assert.deepEqual(res, { chunks: sources.length, pending: 0 })
  assert.equal(embedCalls.mock.callCount(), 0)
  assert.deepEqual(writes, [])
})

test('syncChunks drops parts that no longer exist', async (t) => {
  stubEmbed(t)
  const ghost = { source_kind: 'article', source_id: 'nq-18-2026-hdnd-hcm/phu-luc#p99', text: 'x', embedding: '[9]' }
  const { gw, chunks } = fakeGw([...sources.map((c) => ({ ...c, embedding: '[9]' })), ghost])
  await syncChunks({ gw, svc: 's' })
  assert.ok(![...chunks.values()].some((c) => c.source_id.endsWith('#p99')))
})

test('syncChunks lets a database write error propagate', async (t) => {
  stubEmbed(t)
  const { gw } = fakeGw([])
  const failing = async (svc, path, opts = {}) => {
    if (opts.method === 'POST') throw new Error('PostgREST 500')
    return gw(svc, path, opts)
  }
  await assert.rejects(syncChunks({ gw: failing, svc: 's' }), /PostgREST 500/)
})

const hoiDap = { id: 'KT-0001', title: 'Làm khai sinh cần gì?', answer: 'Cần giấy chứng sinh.', replaced_by: null }

test('chunkSources makes one hoi-dap chunk per current knowledge item and skips a replaced one', () => {
  const got = chunkSources({ articles: [], services: [], areas: [], items: [hoiDap, { ...hoiDap, id: 'KT-0002', replaced_by: 'KT-0003' }] })
  assert.deepEqual(got.map((c) => [c.source_kind, c.source_id]), [['hoi-dap', 'KT-0001']])
  assert.match(got[0].text, /^Hỏi đáp KT-0001\. Làm khai sinh cần gì\?\nCần giấy chứng sinh\.$/)
})

test('syncChunks stores knowledge items as hoi-dap chunks', async (t) => {
  stubEmbed(t)
  const { gw, chunks } = fakeGw([], [hoiDap])
  await syncChunks({ gw, svc: 's' })
  assert.ok([...chunks.values()].some((c) => c.source_kind === 'hoi-dap' && c.source_id === 'KT-0001' && c.embedding))
})

test('retrieve drops a hoi-dap chunk once its cited law is out of force', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ embeddings: [[1]] }))
  const row = (source_kind, source_id) => ({ source_kind, source_id, text: 'x', score: 0.5 })
  const rows = [row('hoi-dap', 'KT-0001'), row('service', 's'), row('hoi-dap', 'KT-0002#p2')]
  const laws = new Map([['luat-ho-tich-2014', { effective_from: '2015-01-01', effective_to: '2027-02-28' }], ['luat-con', { effective_from: '2015-01-01' }]])
  const itemLaws = new Map([['KT-0001', ['luat-ho-tich-2014']], ['KT-0002', ['luat-con']]])
  const ids = async (today, extra = {}) => (await retrieve('svc-token', 'q', 5, async () => rows, laws, today, undefined, { itemLaws, ...extra })).map((c) => c.source_id)
  assert.deepEqual(await ids('2027-02-28'), ['KT-0001', 's', 'KT-0002#p2'], 'keeps it on the last day')
  assert.deepEqual(await ids('2027-03-01'), ['s', 'KT-0002#p2'], 'drops it the day after')
})

test('retrieve drops a hoi-dap chunk whose item or cited law is unknown and reports it', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ embeddings: [[1]] }))
  const row = (source_kind, source_id) => ({ source_kind, source_id, text: 'x', score: 0.5 })
  const rows = [row('hoi-dap', 'KT-0001'), row('hoi-dap', 'KT-0002'), row('hoi-dap', 'KT-0003')]
  const itemLaws = new Map([['KT-0001', ['luat-la']], ['KT-0002', []]])
  const unknown = []
  const got = await retrieve('svc-token', 'q', 5, async () => rows, new Map(), '2027-03-01', (x) => unknown.push(x), { itemLaws })
  assert.deepEqual(got.map((c) => c.source_id), ['KT-0002'], 'an item citing no law has nothing to expire')
  assert.deepEqual(unknown.sort(), ['KT-0003', 'luat-la'])
})

test('hoi-dap chunks are dropped when itemLaws is not given', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ embeddings: [[1]] }))
  const rows = [{ source_kind: 'hoi-dap', source_id: 'KT-0001', text: 'x', score: 0.5 }, { source_kind: 'service', source_id: 's', text: 'x', score: 0.5 }]
  const got = await retrieve('svc-token', 'q', 5, async () => rows, new Map(), '2027-03-01')
  assert.deepEqual(got.map((c) => c.source_id), ['s'])
})

// Link-following: S1 cites A1 and A2 (law gone on 2027-03-01); item K1 cites A1 and service S1.
const linkLaws = new Map([['luat-a', { effective_from: '2015-01-01' }], ['luat-het', { effective_from: '2015-01-01', effective_to: '2027-02-28' }]])
const linkGraph = () => buildGraph(
  [{ code: 'S1', legislation: ['luat-a/dieu-1', 'luat-het/dieu-2'] }, { code: 'S2', legislation: ['luat-a/dieu-1'] }],
  [{ id: 'K1', citations: [{ kind: 'law', id: 'luat-a/dieu-1' }, { kind: 'service', id: 'S1' }] }],
)
const picked = (source_kind, source_id, score = 0.5) => ({ source_kind, source_id, text: 'x', score })

test('expands a service to its cited articles', () => {
  const got = expandLinks([picked('service', 'S1', 0.8)], linkGraph(), { today: '2027-01-01', laws: linkLaws })
  assert.deepEqual(got.map((c) => `${c.source_kind}:${c.source_id}`), ['article:luat-a/dieu-1', 'article:luat-het/dieu-2'])
  assert.ok(got.every((c) => Math.abs(c.score - 0.72) < 1e-9), 'score is the origin score x 0.9')
})

test('expands an article to the services and knowledge items citing it, and an item to its articles and service', () => {
  const g = linkGraph()
  const fromArticle = expandLinks([picked('article', 'luat-a/dieu-1#p2')], g, { today: '2027-01-01', laws: linkLaws })
  assert.deepEqual(fromArticle.map((c) => `${c.source_kind}:${c.source_id}`), ['hoi-dap:K1', 'service:S1', 'service:S2'])
  const fromItem = expandLinks([picked('hoi-dap', 'K1')], g, { today: '2027-01-01', laws: linkLaws })
  assert.deepEqual(fromItem.map((c) => `${c.source_kind}:${c.source_id}`), ['article:luat-a/dieu-1', 'service:S1'])
})

test('drops an expired article reached by a link', () => {
  const got = expandLinks([picked('service', 'S1')], linkGraph(), { today: '2027-03-01', laws: linkLaws })
  assert.deepEqual(got.map((c) => c.source_id), ['luat-a/dieu-1'])
  const unknownLaw = expandLinks([picked('service', 'S1')], linkGraph(), { today: '2027-01-01', laws: new Map() })
  assert.deepEqual(unknownLaw, [], 'an article of a law the list does not know is dropped')
})

test('drops a knowledge item reached from an article when any article it cites is out of force', () => {
  const g = buildGraph([], [{ id: 'K2', citations: [{ kind: 'law', id: 'luat-a/dieu-1' }, { kind: 'law', id: 'luat-het/dieu-2' }] }])
  const via = () => expandLinks([picked('article', 'luat-a/dieu-1')], g, { today: '2027-03-01', laws: linkLaws })
  assert.deepEqual(via(), [])
})

test('does not repeat a chunk already chosen', () => {
  const got = expandLinks([picked('service', 'S1'), picked('article', 'luat-a/dieu-1')], linkGraph(), { today: '2027-01-01', laws: linkLaws })
  assert.deepEqual(got.map((c) => `${c.source_kind}:${c.source_id}`), ['hoi-dap:K1', 'article:luat-het/dieu-2', 'service:S2'])
})

test('never exceeds the limit', () => {
  const legislation = Array.from({ length: 20 }, (_, i) => `luat-a/dieu-${i + 1}`)
  const g = buildGraph([{ code: 'S', legislation }], [])
  assert.equal(expandLinks([picked('service', 'S')], g, { today: '2027-01-01', laws: linkLaws }).length, 8)
  assert.equal(expandLinks([picked('service', 'S')], g, { today: '2027-01-01', laws: linkLaws, limit: 3 }).length, 3)
})

test('prefers a knowledge item over an article at the same score', () => {
  const g = buildGraph(
    [{ code: 'S', legislation: ['luat-a/dieu-5'] }],
    [{ id: 'K9', citations: [{ kind: 'law', id: 'luat-a/dieu-1' }] }],
  )
  // Both chosen chunks score 0.6: the service links to an article, the article to the item.
  const got = expandLinks([picked('service', 'S', 0.6), picked('article', 'luat-a/dieu-1', 0.6)], g, { today: '2027-01-01', laws: linkLaws, limit: 2 })
  assert.deepEqual(got.map((c) => `${c.source_kind}:${c.source_id}`), ['hoi-dap:K9', 'article:luat-a/dieu-5'])
})

test('retrieve adds the linked chunks with their text from api.chunks, one query per kind', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ embeddings: [[1]] }))
  const calls = []
  const gw = async (_svc, path) => {
    calls.push(path)
    if (path.includes('match_chunks')) return [picked('service', 'S1', 0.8)]
    return [{ source_kind: 'article', source_id: 'luat-a/dieu-1#p1', text: 'dieu 1' }]
  }
  const got = await retrieve('svc-token', 'q', 5, gw, linkLaws, '2027-03-01', undefined, { graph: linkGraph(), itemLaws: new Map() })
  assert.deepEqual(got.map((c) => `${c.source_kind}:${c.source_id}:${c.text}`), ['service:S1:x', 'article:luat-a/dieu-1#p1:dieu 1'])
  assert.equal(calls.filter((p) => p.startsWith('/data/chunks')).length, 1)
})

test('retrieve with links never returns more than the total, the chosen chunks included', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ embeddings: [[1]] }))
  const legislation = Array.from({ length: 20 }, (_, i) => `luat-a/dieu-${i + 1}`)
  const graph = buildGraph([{ code: 'S', legislation }], [])
  const gw = async (_svc, path) => {
    if (path.includes('match_chunks')) return [picked('service', 'S', 0.8), picked('area', 'A')]
    return legislation.map((a) => ({ source_kind: 'article', source_id: a, text: a }))
  }
  const got = await retrieve('svc-token', 'q', 6, gw, linkLaws, '2027-01-01', undefined, { graph })
  assert.equal(got.length, 8)
  assert.equal((await retrieve('svc-token', 'q', 6, gw, linkLaws, '2027-01-01', undefined, { graph, limitTotal: 4 })).length, 4)
  assert.equal((await retrieve('svc-token', 'q', 6, gw, linkLaws, '2027-01-01', undefined, { graph, limitTotal: 1 })).length, 2, 'chosen chunks are never cut')
  assert.ok(got.slice(2).every((c) => c.linked))
})
