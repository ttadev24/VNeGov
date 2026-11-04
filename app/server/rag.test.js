// SPDX-License-Identifier: Apache-2.0
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { embed, chunkSources, retrieve, syncChunks } from './rag.js'
import { readData, articleId } from './seed.js'

const data = readData()
const articles = data.laws.flatMap((l) => l.articles.map((a) => ({ id: articleId(l.slug, a), law_number: l.number, ...a })))
const areas = [{ code: '25750', name: 'Phường Phú Lợi', legacy: [{ name: 'Phường Hiệp Thành', district: 'Thành phố Thủ Dầu Một', province: 'Tỉnh Bình Dương' }] }]
const sources = chunkSources({ articles, services: data.services.map((s) => ({ code: s.identifier, jsonld: s })), areas })

test('chunkSources produces one chunk per article/service/ward with stable source_id', () => {
  const count = (kind) => sources.filter((c) => c.source_kind === kind).length
  assert.equal(count('article'), articles.length)
  assert.equal(count('service'), 4)
  assert.equal(count('area'), 1)
  assert.ok(sources.some((c) => c.source_kind === 'service' && c.source_id === '1.000894'))
  assert.ok(sources.some((c) => c.source_kind === 'area' && c.source_id === '25750'))
  assert.equal(new Set(sources.map((c) => `${c.source_kind}/${c.source_id}`)).size, sources.length)
})

test('article chunk text starts with law number and Điều', () => {
  const dieu = sources.find((c) => c.source_id === 'luat-hon-nhan-gia-dinh-2014/dieu-8')
  assert.ok(dieu.text.startsWith('52/2014/QH13 Điều 8. Điều kiện kết hôn'))
  const annex = sources.find((c) => c.source_id === 'nq-18-2026-hdnd-hcm/phu-luc')
  assert.match(annex.text, /^18\/2026\/NQ-HĐND Phụ lục\. /)
})

test('service chunk states documents, fee, deadline and where to file', () => {
  const text = sources.find((c) => c.source_id === '1.000894').text
  for (const s of ['Đăng ký kết hôn', 'Tờ khai đăng ký kết hôn', 'Miễn lệ phí', 'không quá 05 ngày làm việc', 'nộp tại UBND phường/xã nơi cư trú']) assert.ok(text.includes(s), s)
  assert.ok(text.includes('(không bắt buộc)'))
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
  assert.deepEqual(await retrieve('svc-token', 'khai sinh', 3, gw), rows)
  assert.equal(call[1], '/data/rpc/match_chunks')
  assert.deepEqual(call[2].body, { query_embedding: '[0.25,0.75]', k: 3 })
})

// A fake PostgREST over an in-memory chunks table.
function fakeGw(initial) {
  const chunks = new Map(initial.map((c, i) => [c.id ?? i + 1, { id: i + 1, embedding: null, ...c }]))
  let nextId = 100
  const gw = async (_svc, path, { method = 'GET', body } = {}) => {
    const [route, query = ''] = path.split('?')
    if (route === '/data/law_articles') return articles.map((a) => ({ id: a.id, number: a.number ?? null, title: a.title, text: a.text, replaced_by: null, laws: { number: a.law_number } }))
    if (route === '/data/services') return data.services.map((s) => ({ code: s.identifier, jsonld: s }))
    if (route === '/data/areas') return areas.map((a) => ({ code: a.code, name: a.name }))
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
  return { gw, chunks }
}
const stubEmbed = (t, fail = false) => t.mock.method(globalThis, 'fetch', async (_u, o) => {
  if (fail) throw new Error('ollama down')
  return Response.json({ embeddings: JSON.parse(o.body).input.map(() => [1, 0]) })
})

test('syncChunks embeds new chunks, re-embeds changed text and drops stale chunks', async (t) => {
  stubEmbed(t)
  const stale = { id: 1, source_kind: 'article', source_id: 'gone/dieu-1', text: 'cũ' }
  const changed = { id: 2, source_kind: 'service', source_id: '1.000894', text: 'văn bản cũ', embedding: [9] }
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
