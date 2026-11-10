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
import { randomUUID } from 'node:crypto'
import { buildApp } from '../index.js'
import { HttpError } from '../forms.js'
import { BO_ONLY } from '../designer.js'
import { articleId, readData } from '../seed.js'
import { BUSY, createJobs } from '../lawUpdateJobs.js'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { sign } from 'node:crypto'
import { buildNationalSource, loadReleases } from '../nationalSource.js'
import { readPackage } from '../package.js'

const FROM = 'luat-ho-tich-2014'
const TO = 'luat-ho-tich-2026'
const OLD = [5, 11, 13, 16, 17, 18].map((n) => `${FROM}/dieu-${n}`)
const NOW = () => new Date('2026-11-10T03:00:00.000Z')
const data = readData()
const national = data.nationalOnly.find((s) => s.identifier === '2.000635')

const DEFAULTS = {
  law_updates: { status: 'nhap', model: null, expected_items: 0, approved_by: null, approved_at: null, published: [] },
  law_update_items: { decision: 'chua', final: null, review: [] },
  law_update_notes: { note_old: null, note_final: null, desc_old: null, desc_final: null, check_result: null },
}
const UNIQUE = { law_update_items: ['update_id', 'old_article'], law_update_notes: ['update_id', 'code'] }

function tables() {
  return {
    laws: data.laws.map((l) => ({ slug: l.slug, effective_from: l.effectiveFrom, effective_to: l.effectiveTo ?? null })),
    law_articles: data.laws.flatMap((l) => l.articles.map((a) => ({ id: articleId(l.slug, a), law_slug: l.slug, number: a.number ?? null, title: a.title, text: a.text }))),
    services: data.services.map((s) => ({ code: s.identifier, name: s.name, status: 'xuat-ban', jsonld: s, draft: null })),
    packages: [{ code: '2.000635', name: national.name, layer: 'quoc-gia', version: '1.0.0', legislation: national.legislation, service: national }],
    package_sources: [],
    law_updates: [],
    law_update_items: [],
    law_update_notes: [],
  }
}

// The value at a PostgREST JSON path such as review->0 or check_result->trail->1.
function at(row, path) {
  let value = row
  for (const key of path.split('->')) value = value === null || value === undefined ? undefined : Array.isArray(value) ? value[Number(key)] : value[key]
  return value
}

function matches(row, key, raw) {
  const v = decodeURIComponent(raw)
  const value = at(row, key)
  if (v === 'is.null') return value === null || value === undefined
  if (v === 'not.is.null') return value !== null && value !== undefined
  if (v.startsWith('eq.')) return String(value) === v.slice(3)
  if (v.startsWith('in.(')) return v.slice(4, -1).split(',').map((x) => x.replace(/^"|"$/g, '')).includes(String(value))
  throw new Error(`fake gateway: unknown filter ${key}=${v}`)
}

/** An in-memory data gateway answering the reads and writes the routes make, as PostgREST would. */
function fakeGateway(db, { beforeRead = async () => {}, failInsert = () => false } = {}) {
  let clock = 0
  const gw = async (_token, path, { method = 'GET', body, prefer } = {}) => {
    const [, table, query = ''] = /^\/data\/(\w+)\??(.*)$/.exec(path)
    const params = query ? query.split('&').map((q) => [q.slice(0, q.indexOf('=')), q.slice(q.indexOf('=') + 1)]) : []
    const filters = params.filter(([k]) => !['select', 'order', 'limit', 'on_conflict'].includes(k))
    const rows = db[table] ?? []
    const hits = () => rows.filter((row) => filters.every(([k, v]) => matches(row, k, v)))
    if (method === 'GET') {
      await beforeRead(table)
      return structuredClone(hits())
    }
    if (method === 'POST') {
      if (failInsert(table)) throw new HttpError(502, 'Nền tảng từ chối yêu cầu')
      const added = []
      for (const one of Array.isArray(body) ? body : [body]) {
        const keys = UNIQUE[table]
        if (keys && rows.some((r) => keys.every((k) => r[k] === one[k]))) {
          if (prefer?.includes('ignore-duplicates')) continue
          throw new HttpError(409, 'duplicate')
        }
        const row = { id: randomUUID(), ...DEFAULTS[table], created_at: `2026-11-10T03:00:${String(clock++).padStart(2, '0')}Z`, ...structuredClone(one) }
        rows.push(row)
        added.push(row)
      }
      db[table] = rows
      return prefer?.includes('return=minimal') ? null : structuredClone(added)
    }
    if (method === 'PATCH') {
      if (table === 'law_update_items' && 'proposal' in body) throw new HttpError(502, 'proposal is immutable')
      const found = hits()
      for (const row of found) Object.assign(row, structuredClone(body))
      return prefer?.includes('return=representation') ? structuredClone(found) : null
    }
    throw new Error(`fake gateway: ${method}`)
  }
  return gw
}

const noBase = (code) => `Không đọc được dữ liệu quốc gia của thủ tục ${code}: kéo lại gói quốc gia (tải lại, thay thế) rồi thử lại.`
const KEEP = 'Tôn trọng và bảo đảm quyền nhân thân của cá nhân.'
const toolCall = (args) => ({ role: 'assistant', content: '', tool_calls: [{ id: 'c', type: 'function', function: { name: 'ghep', arguments: JSON.stringify(args) } }] })
const oldNumberOf = (messages) => Number(/ĐIỀU LUẬT CŨ:\n<<<\nĐiều (\d+)\./.exec(messages[1].content)[1])

async function start(t, { db = tables(), roles = ['designer-bo'], username = 'quantri.bo', chat, jobs, gw, caps, latestUpdates, nationalSourceUrl, fetch, pki, store } = {}) {
  const app = await buildApp({
    logger: false,
    verifyUser: async (header) => { if (!header) throw new HttpError(401, 'Chưa đăng nhập'); return { username, roles, token: 'user' } },
    bffToken: async () => 's',
    gw: gw ?? fakeGateway(db),
    chat: chat ?? (async () => { throw new Error('chat must not be called') }),
    lawUpdateJobs: jobs,
    lawUpdateCaps: caps,
    latestUpdates,
    nationalSourceUrl,
    fetch,
    pki,
    store,
    now: NOW,
  })
  t.after(() => app.close())
  const call = (method, url, payload) => app.inject({ method, url, headers: { authorization: 'Bearer x' }, ...(payload === undefined ? {} : { payload }) })
  return { app, db, call }
}

const create = (call, source = 'bang-doi-chieu') => call('POST', '/api/law-updates', { from: FROM, to: TO, source })
const decisionUrl = (id, old) => `/api/law-updates/${id}/items/${encodeURIComponent(old)}/decision`
const REASON = 'Chờ nghị định hướng dẫn thi hành'

// Accepts each line whose proposal passes the check, refuses the others with a reason.
async function decideAll(call, id) {
  for (const old of OLD) {
    const res = await call('POST', decisionUrl(id, old), { action: 'chap-nhan' })
    if (res.statusCode === 409) assert.equal((await call('POST', decisionUrl(id, old), { action: 'bac', reason: REASON })).statusCode, 200, old)
    else assert.equal(res.statusCode, 200, `${old}: ${res.body}`)
  }
}

test('a crosswalk draft has one line per cited old article and one note per procedure, without the model', async (t) => {
  const { call, db } = await start(t)
  const res = await create(call)
  assert.equal(res.statusCode, 201, res.body)
  const { id, status, count } = res.json()
  assert.equal(status, 'nhap')
  assert.equal(count, 6)
  const [row] = db.law_updates
  assert.equal(row.created_by, 'quantri.bo')
  assert.equal(row.effective_from, '2027-03-01')
  assert.equal(row.expected_items, 6)
  assert.equal(row.model, null)
  const detail = (await call('GET', `/api/law-updates/${id}`)).json()
  assert.equal(detail.drafting, false)
  assert.deepEqual(detail.items.map((i) => i.old_article), OLD)
  assert.ok(detail.items.every((i) => i.proposal.source === 'bang-doi-chieu' && i.decision === 'chua'))
  assert.deepEqual(detail.notes.map((n) => [n.code, n.national]), [['1.000894', false], ['1.001193', false], ['2.000635', true]])
  assert.equal(detail.notes[2].note_old, national['x:processingTimeNote'])
  assert.equal(detail.notes[2].desc_old, national.offers.description)
  assert.equal(detail.notes[2].check.ok, false) // nothing is decided yet: every old citation is unresolved
  assert.deepEqual(detail.score, { correct: null, total: null, rate: null, rows: [] })
  assert.deepEqual(detail.caps, { nationalSource: false })
  assert.ok(detail.newArticles.length > 20 && detail.newArticles.every((a) => Number.isInteger(a.number) && typeof a.text === 'string'))
  const list = (await call('GET', '/api/law-updates')).json()
  assert.deepEqual(list.map((u) => u.id), [id])
})

test('the caps helper is injected and its answer reaches the detail', async (t) => {
  const { call } = await start(t, { caps: async () => ({ nationalSource: true }) })
  const { id } = (await create(call)).json()
  assert.deepEqual((await call('GET', `/api/law-updates/${id}`)).json().caps, { nationalSource: true })
})

test('an AI draft maps each old article once, in order, one call at a time; a model error still gives its line', async (t) => {
  let inFlight = 0
  let most = 0
  const asked = []
  const chat = async (messages) => {
    inFlight++
    most = Math.max(most, inFlight)
    const n = oldNumberOf(messages)
    asked.push(n)
    await new Promise((r) => setImmediate(r))
    inFlight--
    if (n === 11) throw new Error('LLM HTTP 503')
    return toolCall({ dieu_moi: [3], trich_cu: n === 5 ? KEEP : 'không có trong điều', trich_moi: [KEEP], ghi_chu: 'Giữ nguyên.' })
  }
  const jobs = createJobs()
  const { call, db } = await start(t, { chat, jobs })
  const res = await create(call, 'ai')
  assert.equal(res.statusCode, 201, res.body)
  await jobs.idle()
  // An answer outside an article's shortlist is asked again once (lawMapping.js), so an article may come twice in a row.
  assert.deepEqual([...new Set(asked)], [5, 11, 13, 16, 17, 18])
  assert.deepEqual(asked, [...asked].sort((a, b) => a - b))
  assert.ok([...new Set(asked)].every((n) => asked.filter((m) => m === n).length <= 2))
  assert.equal(most, 1)
  assert.equal(db.law_updates[0].model, process.env.LLM_MODEL ?? 'qwen3:4b-instruct')
  const detail = (await call('GET', `/api/law-updates/${res.json().id}`)).json()
  assert.equal(detail.drafting, false)
  assert.equal(detail.items.length, 6)
  const line11 = detail.items.find((i) => i.old_article === OLD[1])
  assert.equal(line11.proposal.error, 'Trợ lý AI đang không khả dụng')
  assert.deepEqual(line11.proposal.to, [])
  assert.equal(detail.score.total, 6)
  assert.equal(detail.score.rows.find((r) => r.old_article === OLD[1]).ok, false)
})

test('an AI draft still writing is drafting, cannot be approved, and a third job is refused with 503', async (t) => {
  const gates = []
  const chat = () => new Promise((resolve) => gates.push(() => resolve(toolCall({ dieu_moi: [], trich_cu: KEEP, trich_moi: [], ghi_chu: 'Bỏ.' }))))
  const jobs = createJobs()
  const { call, db } = await start(t, { chat, jobs })
  const first = await create(call, 'ai')
  assert.equal((await create(call, 'ai')).statusCode, 201)
  const third = await create(call, 'ai')
  assert.equal(third.statusCode, 503)
  assert.equal(third.json().message, BUSY)
  assert.equal(db.law_updates.length, 2) // the refused draft wrote nothing
  const { id } = first.json()
  const detail = (await call('GET', `/api/law-updates/${id}`)).json()
  assert.equal(detail.drafting, true)
  assert.equal(detail.running, true)
  const approve = await call('POST', `/api/law-updates/${id}/approve`)
  assert.equal(approve.statusCode, 409)
  assert.ok(approve.json().errors.includes('Còn 6 dòng đang soạn'), approve.body)
  assert.equal((await call('POST', `/api/law-updates/${id}/resume`)).statusCode, 409) // its job is still running
  while (jobs.running(id) || jobs.running(db.law_updates[1].id)) {
    gates.splice(0).forEach((open) => open())
    await new Promise((r) => setImmediate(r))
  }
  await jobs.idle()
  assert.equal((await call('GET', `/api/law-updates/${id}`)).json().drafting, false)
})

test('a draft whose job stopped is continued by resume, which answers 409 once it is complete', async (t) => {
  let insertsLeft = 2
  const db = tables()
  const gw = fakeGateway(db, { failInsert: (table) => table === 'law_update_items' && insertsLeft-- <= 0 })
  const chat = async () => toolCall({ dieu_moi: [], trich_cu: KEEP, trich_moi: [], ghi_chu: 'Bỏ.' })
  const jobs = createJobs({ log: { error: () => {} } })
  const { call } = await start(t, { db, gw, chat, jobs })
  const { id } = (await create(call, 'ai')).json()
  await jobs.idle()
  assert.equal(db.law_update_items.length, 2)
  assert.equal((await call('GET', `/api/law-updates/${id}`)).json().drafting, true)
  insertsLeft = Infinity
  const res = await call('POST', `/api/law-updates/${id}/resume`)
  assert.equal(res.statusCode, 200, res.body)
  assert.equal(res.json().missing, 4)
  await jobs.idle()
  assert.deepEqual(db.law_update_items.map((i) => i.old_article), OLD)
  assert.equal((await call('POST', `/api/law-updates/${id}/resume`)).statusCode, 409)
})

test('a decision records the Bộ user in the trail and leaves the proposal as it was', async (t) => {
  const { call, db } = await start(t)
  const { id } = (await create(call)).json()
  const before = structuredClone(db.law_update_items.find((i) => i.old_article === OLD[0]).proposal)
  const res = await call('POST', decisionUrl(id, OLD[0]), { action: 'chap-nhan' })
  assert.equal(res.statusCode, 200, res.body)
  const item = res.json()
  assert.equal(item.decision, 'chap-nhan')
  assert.equal(item.review.length, 1)
  assert.equal(item.review[0].by, 'quantri.bo')
  assert.equal(item.review[0].at, NOW().toISOString())
  assert.deepEqual(item.proposal, before)
  assert.deepEqual(db.law_update_items.find((i) => i.old_article === OLD[0]).proposal, before)
  const refused = await call('POST', decisionUrl(id, OLD[0]), { action: 'bac', reason: 'ngắn' })
  assert.equal(refused.statusCode, 400)
})

test('decision bodies and ids are untrusted', async (t) => {
  const { call } = await start(t)
  const { id } = (await create(call)).json()
  const bad = [
    { action: 'xoa' }, { action: ['chap-nhan'] }, { action: 'sua', to: 'Điều 3' }, { action: 'sua', to: [{ article: '3', quote_new: KEEP }] },
    { action: 'sua', to: [{ article: 3, quote_new: 5 }] }, { action: 'sua', to: [1, 2, 3, 4].map((article) => ({ article, quote_new: KEEP })) },
    { action: 'bac', reason: 'x'.repeat(2001) }, { action: 'sua', note: {} },
  ]
  for (const body of bad) assert.equal((await call('POST', decisionUrl(id, OLD[0]), body)).statusCode, 400, JSON.stringify(body).slice(0, 80))
  assert.equal((await call('POST', decisionUrl('khong-phai-id', OLD[0]), { action: 'chap-nhan' })).statusCode, 404)
  assert.equal((await call('POST', decisionUrl(id, 'luat/khac'), { action: 'chap-nhan' })).statusCode, 404)
  assert.equal((await call('POST', decisionUrl(id, `${FROM}/dieu-99`), { action: 'chap-nhan' })).statusCode, 404)
  assert.equal((await call('POST', `/api/law-updates/${randomUUID()}/approve`)).statusCode, 404)
  assert.equal((await call('PUT', `/api/law-updates/${id}/notes/2.000635`, { note_final: 7 })).statusCode, 400)
  assert.equal((await call('PUT', `/api/law-updates/${id}/notes/2.000635`, {})).statusCode, 400)
  assert.equal((await call('PUT', `/api/law-updates/${id}/notes/9.999999`, { note_final: 'x' })).statusCode, 404)
  assert.equal((await call('POST', '/api/law-updates', { from: FROM, to: TO, source: 'tay' })).statusCode, 400)
  assert.equal((await call('POST', '/api/law-updates', { from: FROM, to: 'Luat Xau', source: 'ai' })).statusCode, 400)
})

test('a Sở designer cannot write a law update, and the routes answer it with the Bộ sentence', async (t) => {
  const db = tables()
  const bo = await start(t, { db })
  const { id } = (await create(bo.call)).json()
  const so = await start(t, { db, roles: ['designer'], username: 'quantri.so' })
  for (const [method, url, body] of [['POST', '/api/law-updates', { from: FROM, to: TO, source: 'ai' }], ['POST', decisionUrl(id, OLD[0]), { action: 'chap-nhan' }], ['PUT', `/api/law-updates/${id}/notes/2.000635`, { note_final: 'x' }], ['POST', `/api/law-updates/${id}/approve`]]) {
    const res = await so.call(method, url, body)
    assert.equal(res.statusCode, 403, url)
    assert.equal(res.json().message, BO_ONLY)
  }
  assert.equal((await so.call('GET', `/api/law-updates/${id}`)).statusCode, 200)
  assert.equal(db.law_update_items.every((i) => i.review.length === 0), true)
})

test('approve names the lines still undecided and the numbers a note lacks, then approves once both are fixed', async (t) => {
  const { call, db } = await start(t)
  const { id } = (await create(call)).json()
  const early = await call('POST', `/api/law-updates/${id}/approve`)
  assert.equal(early.statusCode, 409)
  for (const old of OLD) assert.ok(early.json().errors.includes(`Dòng ${old} chưa có quyết định`), old)

  await decideAll(call, id)
  const noted = await call('POST', `/api/law-updates/${id}/approve`)
  assert.equal(noted.statusCode, 409)
  const errors = noted.json().errors
  // Only the national procedure is checked (D18): the two the province runs alone are not named.
  assert.deepEqual(errors, ['Thủ tục 2.000635: thời hạn 15 giờ'])

  const note = 'Trường hợp không quy định thời hạn thì giải quyết trong 24 giờ kể từ thời điểm nhận đủ hồ sơ hợp lệ.'
  const put = await call('PUT', `/api/law-updates/${id}/notes/2.000635`, { note_final: note })
  assert.equal(put.statusCode, 200, put.body)
  const check = put.json().check
  const stored = db.law_update_notes.find((n) => n.code === '2.000635')
  assert.equal(stored.note_final, note)
  assert.equal(stored.check_result.trail[0].by, 'quantri.bo')
  assert.deepEqual(stored.check_result.problems, check.problems)
  // 24 giờ is in Luật 2026 Điều 3; the 8.000 fee stays backed by TT 281, a citation of another law kept as it was.
  assert.deepEqual(check, { ...check, ok: true, problems: [] })
  // Re-deciding the line that gives 24 giờ makes the stored pass stale: the detail shows only the live check.
  assert.equal((await call('POST', decisionUrl(id, OLD[0]), { action: 'bac', reason: REASON })).statusCode, 200)
  const stale = (await call('GET', `/api/law-updates/${id}`)).json().notes.find((n) => n.code === '2.000635')
  assert.equal(stale.check.ok, false)
  assert.equal('check_result' in stale, false)
  assert.equal(stale.trail[0].by, 'quantri.bo')
  assert.equal((await call('POST', decisionUrl(id, OLD[0]), { action: 'chap-nhan' })).statusCode, 200)
  const ok = await call('POST', `/api/law-updates/${id}/approve`)
  assert.equal(ok.statusCode, 200, ok.body)
  assert.deepEqual(ok.json(), { id, status: 'da-duyet', approved_by: 'quantri.bo', approved_at: NOW().toISOString() })
  assert.equal(db.law_updates[0].status, 'da-duyet')

  // After approval every write is refused.
  for (const [method, url, body] of [['POST', decisionUrl(id, OLD[0]), { action: 'bac', reason: REASON }], ['PUT', `/api/law-updates/${id}/notes/2.000635`, { note_final: 'x' }], ['POST', `/api/law-updates/${id}/approve`], ['POST', `/api/law-updates/${id}/resume`]]) {
    assert.equal((await call(method, url, body)).statusCode, 409, url)
  }
})

test('approve refuses an update whose date is not the new law\'s, and a citation of a law not in force that day', async (t) => {
  const { call, db } = await start(t)
  const { id } = (await create(call)).json()
  await decideAll(call, id)
  db.law_updates[0].effective_from = '2027-01-01'
  const res = await call('POST', `/api/law-updates/${id}/approve`)
  assert.equal(res.statusCode, 409)
  assert.ok(res.json().errors.includes(`Ngày áp dụng 2027-01-01 khác ngày hiệu lực của ${TO}`))
  assert.ok(res.json().errors.some((e) => e.includes('luật không còn hiệu lực vào ngày áp dụng luat-ho-tich-2026')), res.body)
})

test('two Bộ users deciding one line at once both stay in the trail (one process)', async (t) => {
  const db = tables()
  const a = await start(t, { db, username: 'bo.mot' })
  const { id } = (await create(a.call)).json()
  const [x, y] = await Promise.all([
    a.call('POST', decisionUrl(id, OLD[1]), { action: 'bac', reason: REASON }),
    a.call('POST', decisionUrl(id, OLD[1]), { action: 'bac', reason: `${REASON} lần hai` }),
  ])
  assert.equal(x.statusCode, 200)
  assert.equal(y.statusCode, 200)
  assert.equal(db.law_update_items.find((i) => i.old_article === OLD[1]).review.length, 2)
})

test('two BFF processes deciding one line after reading the same row: the later write retries and keeps both', async (t) => {
  const db = tables()
  let reads = 0
  let release
  const bothRead = new Promise((r) => { release = r })
  // The first two reads of the line wait for each other, so both decide on the same trail.
  const beforeRead = async (table) => {
    if (table !== 'law_update_items' || !holding) return
    if (++reads === 2) release()
    if (reads <= 2) await bothRead
  }
  let holding = false
  const gw = fakeGateway(db, { beforeRead })
  const one = await start(t, { db, gw, username: 'bo.mot' })
  const two = await start(t, { db, gw, username: 'bo.hai' })
  const { id } = (await create(one.call)).json()
  holding = true
  const [x, y] = await Promise.all([
    one.call('POST', decisionUrl(id, OLD[1]), { action: 'bac', reason: REASON }),
    two.call('POST', decisionUrl(id, OLD[1]), { action: 'bac', reason: `${REASON} lần hai` }),
  ])
  assert.equal(x.statusCode, 200, x.body)
  assert.equal(y.statusCode, 200, y.body)
  const review = db.law_update_items.find((i) => i.old_article === OLD[1]).review
  assert.deepEqual(review.map((r) => r.by).sort(), ['bo.hai', 'bo.mot'])
  assert.equal(review[0].before.decision, 'bac') // the later step saw the earlier one
})

test('a decision that loses the race twice is refused with 409, and nothing is overwritten', async (t) => {
  const db = tables()
  const gw0 = fakeGateway(db)
  let meddle = false
  // Another writer adds a step between every read and write.
  const gw = async (token, path, opts) => {
    const out = await gw0(token, path, opts)
    if (meddle && path.startsWith('/data/law_update_items?') && (opts?.method ?? 'GET') === 'GET') {
      db.law_update_items.find((i) => i.old_article === OLD[1]).review.unshift({ action: 'bac', by: 'khac' })
    }
    return out
  }
  const { call } = await start(t, { db, gw })
  const { id } = (await create(call)).json()
  meddle = true
  const res = await call('POST', decisionUrl(id, OLD[1]), { action: 'bac', reason: REASON })
  assert.equal(res.statusCode, 409)
  const item = db.law_update_items.find((i) => i.old_article === OLD[1])
  assert.equal(item.decision, 'chua')
  assert.deepEqual(item.review.map((r) => r.by), ['khac', 'khac'])
})

test('the app reads the impact statuses from the stored updates of the same pair of laws, not an empty stub', async (t) => {
  const db = tables()
  const { call } = await start(t, { db })
  const status = async () => Object.fromEntries((await call('GET', `/api/law-impact?from=${FROM}&to=${TO}`)).json().procedures.map((p) => [p.code, p.status]))
  assert.deepEqual(await status(), { '1.000894': 'chua-soan', '1.001193': 'chua-soan', '2.000635': 'chua-soan' })
  // An update of another pair of laws that lists the same code says nothing about this pair.
  db.law_updates.push({ id: 'u-other', from_law: 'nd-123-2015', to_law: TO, status: 'da-duyet', created_at: '2026-11-10T02:00:00Z' })
  db.law_update_notes.push({ update_id: 'u-other', code: '2.000635' })
  assert.equal((await status())['2.000635'], 'chua-soan')
  const { id } = (await create(call)).json()
  assert.deepEqual(await status(), { '1.000894': 'ban-nhap', '1.001193': 'ban-nhap', '2.000635': 'ban-nhap' })
  db.law_updates.find((u) => u.id === id).status = 'da-duyet'
  assert.equal((await status())['2.000635'], 'da-duyet')
})

test('a national procedure known only from a source catalog fails its check closed, so the update cannot be approved', async (t) => {
  const db = tables()
  const entry = { ref: '9.000001/quoc-gia@1.0.0', version: '1.0.0', layer: 'quoc-gia', name: 'Chỉ có trong danh mục', legislation: [OLD[0]] }
  db.package_sources = [{ name: 'Nguồn', enabled: true, catalog: { packages: [entry] } }]
  const { call } = await start(t, { db })
  const { id } = (await create(call)).json()
  await decideAll(call, id)
  const note = (await call('GET', `/api/law-updates/${id}`)).json().notes.find((n) => n.code === '9.000001')
  assert.equal(note.national, true)
  assert.equal(note.note_old, null)
  assert.equal(note.check.ok, false)
  const res = await call('POST', `/api/law-updates/${id}/approve`)
  assert.equal(res.statusCode, 409)
  assert.ok(res.json().errors.includes(noBase('9.000001')), res.body)
})

test('a draft of a new law without a start date is refused before anything is written', async (t) => {
  const db = tables()
  db.laws.find((l) => l.slug === TO).effective_from = null
  const { call } = await start(t, { db })
  const res = await create(call)
  assert.equal(res.statusCode, 409)
  assert.match(res.json().message, /chưa có ngày hiệu lực/)
  assert.deepEqual([db.law_updates.length, db.law_update_items.length, db.law_update_notes.length], [0, 0, 0])
})

// Publishing (M07 D11, D16): the instance signs one release request per national procedure and records each answer.
const fxPki = (name) => readFileSync(new URL(`../fixtures/pki/${name}.pem`, import.meta.url), 'utf8')
const HCM_SIGNER = { sign: (bytes) => sign('sha256', bytes, fxPki('nha-phat-hanh-hcm.key')).toString('base64'), chainPem: fxPki('nha-phat-hanh-hcm') + fxPki('tinh-hcm') }
const BO_SIGNER = { sign: (bytes) => sign('sha256', bytes, fxPki('bo.key')).toString('base64'), chainPem: fxPki('bo') }
const URL_NATIONAL = 'http://quoc-gia.test:8000'
const NOT_CONNECTED = 'Instance này chưa nối Nguồn quốc gia để phát hành'
const NOTE_24H = 'Trường hợp không quy định thời hạn thì giải quyết trong 24 giờ kể từ thời điểm nhận đủ hồ sơ hợp lệ.'
const publishUrl = (id) => `/api/law-updates/${id}/publish`

// The national source of nationalSource.js itself, reached through a fake fetch: the request is checked by the real rules.
async function realNational() {
  const source = await buildNationalSource({
    releases: loadReleases('data/national/releases.json'), readData, signer: BO_SIGNER, publisher: { id: 'quoc-gia', name: 'Bộ Tư pháp (mô phỏng)' },
    now: NOW, rootPems: [fxPki('goc')], crl: { check: async () => ({ state: 'ok' }) }, publishers: ['hcm'],
  })
  const calls = []
  const fetch = async (url, init = {}) => {
    // The instance reads the catalog before it retries a request whose answer it did not get.
    if ((init.method ?? 'GET') === 'GET') {
      const signed = await source.signedCatalog()
      if (url.endsWith('/packages/catalog.jsonld')) return new Response(signed.bytes, { status: 200 })
      if (url.endsWith('/packages/catalog.jsonld.sig')) return new Response(signed.sig, { status: 200 })
      return new Response('', { status: 404 })
    }
    calls.push({ url, init })
    const { status, body } = await source.release(Buffer.from(init.body), init.headers)
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
  }
  return { source, calls, fetch }
}

const nationalRefs = (source) => [...source.archives.keys()].filter((f) => f.startsWith('2.000635-'))

async function approved(t, options = {}) {
  const ctx = await start(t, { nationalSourceUrl: URL_NATIONAL, pki: () => ({ signer: HCM_SIGNER, rootPems: [fxPki('goc')], federated: true }), ...options })
  const { id } = (await create(ctx.call)).json()
  await decideAll(ctx.call, id)
  assert.equal((await ctx.call('PUT', `/api/law-updates/${id}/notes/2.000635`, { note_final: NOTE_24H })).statusCode, 200)
  assert.equal((await ctx.call('POST', `/api/law-updates/${id}/approve`)).statusCode, 200)
  return { ...ctx, id }
}

test('publish sends a signed release that the national source accepts, records it and marks the update released', async (t) => {
  const national = await realNational()
  const { call, db, id } = await approved(t, { fetch: national.fetch })
  const res = await call('POST', publishUrl(id))
  assert.equal(res.statusCode, 200, res.body)
  assert.equal(national.calls.length, 1)
  const { url, init } = national.calls[0]
  assert.equal(url, `${URL_NATIONAL}/releases`)
  assert.equal(init.redirect, 'error')
  assert.ok(init.signal, 'the call has a timeout')
  const sent = JSON.parse(init.body)
  assert.deepEqual([sent.code, sent.version, sent.effectiveFrom, sent.request.approvedBy], ['2.000635', '2.0.0', '2027-03-01', 'quantri.bo'])
  assert.equal(sent.overrides['x:processingTimeNote'], NOTE_24H)
  assert.ok(sent.overrides.legislation.every((c) => typeof c.trich === 'string' && c.trich.length > 0), 'every citation carries its excerpt')
  const row = db.law_updates[0]
  assert.equal(row.status, 'da-phat-hanh')
  assert.deepEqual(row.published, [{ code: '2.000635', ref: '2.000635/quoc-gia@2.0.0', version: '2.0.0', at: NOW().toISOString(), by: 'quantri.bo' }])
  const body = res.json()
  assert.equal(body.status, 'da-phat-hanh')
  assert.deepEqual(body.results.filter((r) => r.local).map((r) => [r.code, r.message]), [['1.000894', 'Thủ tục do tỉnh quản lý: tỉnh tự cập nhật trong Xưởng'], ['1.001193', 'Thủ tục do tỉnh quản lý: tỉnh tự cập nhật trong Xưởng']])
  const pkg = readPackage(national.source.archives.get('2.000635-quoc-gia-2.0.0.tar.gz'))
  assert.ok(pkg.data['thu-tuc.yaml'].legislation.some((c) => c.id === `${TO}/dieu-3`))
  assert.equal(pkg.manifest.hieu_luc_tu, '2027-03-01')
  // Released: nothing more to send, and no second call.
  assert.equal((await call('POST', publishUrl(id))).statusCode, 409)
  assert.equal(national.calls.length, 1)
})

test('a refusal of the national source is recorded, the update stays approved, and a second call retries the same version', async (t) => {
  const answers = [
    () => new Response(JSON.stringify({ error: 'Số trong lời ghi chú không có trong căn cứ: thời hạn 15 giờ' }), { status: 422 }),
    () => new Response('<html>not json</html>', { status: 502 }),
    () => new Response(JSON.stringify({ ref: '9.999999/quoc-gia@2.0.0', version: '2.0.0' }), { status: 201 }),
    () => new Response(JSON.stringify({ ref: '2.000635/quoc-gia@2.0.0', version: '2.0.0', effectiveFrom: '2027-03-01', sha256: 'x' }), { status: 201 }),
  ]
  const versions = []
  const fetch = async (_url, init = {}) => {
    if ((init.method ?? 'GET') === 'GET') return new Response('', { status: 404 })
    versions.push(JSON.parse(init.body).version)
    return answers[versions.length - 1]()
  }
  const { call, db, id } = await approved(t, { fetch })
  const first = await call('POST', publishUrl(id))
  assert.equal(first.statusCode, 200, first.body)
  assert.equal(db.law_updates[0].status, 'da-duyet')
  assert.deepEqual(db.law_updates[0].published, [{ code: '2.000635', error: 'Số trong lời ghi chú không có trong căn cứ: thời hạn 15 giờ', version: '2.0.0', at: NOW().toISOString(), by: 'quantri.bo' }])
  await call('POST', publishUrl(id))
  await call('POST', publishUrl(id))
  assert.deepEqual(db.law_updates[0].published.slice(1).map((p) => p.error), ['Nguồn quốc gia trả mã HTTP 502', 'Nguồn quốc gia trả kết quả không đúng thủ tục hay phiên bản đã gửi'])
  assert.equal(db.law_updates[0].status, 'da-duyet')
  const last = await call('POST', publishUrl(id))
  assert.equal(last.statusCode, 200)
  assert.deepEqual(versions, ['2.0.0', '2.0.0', '2.0.0', '2.0.0'])
  assert.equal(db.law_updates[0].status, 'da-phat-hanh')
  assert.equal(db.law_updates[0].published.at(-1).ref, '2.000635/quoc-gia@2.0.0')

  // A procedure already released is skipped: with the status put back, a call sends nothing and only closes the update.
  db.law_updates[0].status = 'da-duyet'
  const again = await call('POST', publishUrl(id))
  assert.equal(again.statusCode, 200)
  assert.equal(versions.length, 4)
  assert.equal(db.law_updates[0].status, 'da-phat-hanh')
})

test('publish answers 409 without a national source or a signer, and for an update not approved; the Sở gets 403', async (t) => {
  const db = tables()
  const calls = []
  const fetch = async () => { calls.push(1); return new Response('{}', { status: 500 }) }
  const bo = await start(t, { db, fetch, nationalSourceUrl: URL_NATIONAL, pki: () => ({ signer: HCM_SIGNER, federated: true }) })
  const { id } = (await create(bo.call)).json()
  const draft = await bo.call('POST', publishUrl(id))
  assert.equal(draft.statusCode, 409)
  assert.match(draft.json().message, /chưa được duyệt/)
  for (const options of [{ nationalSourceUrl: '' }, { nationalSourceUrl: URL_NATIONAL, pki: () => null }, { nationalSourceUrl: 'ftp://quoc-gia' }, { nationalSourceUrl: URL_NATIONAL, pki: () => ({ signer: HCM_SIGNER, federated: false }) }]) {
    const other = await start(t, { db, fetch, pki: () => ({ signer: HCM_SIGNER, federated: true }), ...options })
    const res = await other.call('POST', publishUrl(id))
    assert.equal(res.statusCode, 409, JSON.stringify(options))
    assert.equal(res.json().message, NOT_CONNECTED)
    assert.deepEqual((await other.call('GET', `/api/law-updates/${id}`)).json().caps, { nationalSource: false })
  }
  assert.deepEqual((await bo.call('GET', `/api/law-updates/${id}`)).json().caps, { nationalSource: true })
  const so = await start(t, { db, roles: ['designer'], username: 'quantri.so', fetch, nationalSourceUrl: URL_NATIONAL, pki: () => ({ signer: HCM_SIGNER, federated: true }) })
  const res = await so.call('POST', publishUrl(id))
  assert.equal(res.statusCode, 403)
  assert.equal(res.json().message, BO_ONLY)
  assert.equal(calls.length, 0)
})

test('publish does not follow a redirect and caps the answer it reads', async (t) => {
  let followed = 0
  const elsewhere = createServer((_req, res) => { followed++; res.writeHead(201, { 'content-type': 'application/json' }).end('{}') })
  elsewhere.listen(0, '127.0.0.1')
  await once(elsewhere, 'listening')
  t.after(() => elsewhere.close())
  let mode = 'redirect'
  const national = createServer((req, res) => {
    req.resume()
    if (mode === 'redirect') return res.writeHead(307, { location: `http://127.0.0.1:${elsewhere.address().port}/releases` }).end()
    return res.writeHead(422, { 'content-type': 'application/json' }).end(JSON.stringify({ error: 'x'.repeat(100_000) }))
  })
  national.listen(0, '127.0.0.1')
  await once(national, 'listening')
  t.after(() => national.close())
  const { call, db, id } = await approved(t, { nationalSourceUrl: `http://127.0.0.1:${national.address().port}` })
  assert.equal((await call('POST', publishUrl(id))).statusCode, 200)
  assert.equal(followed, 0)
  assert.equal(db.law_updates[0].published[0].error, 'Không gọi được Nguồn quốc gia')
  mode = 'big'
  assert.equal((await call('POST', publishUrl(id))).statusCode, 200)
  assert.equal(db.law_updates[0].published[1].error, 'Nguồn quốc gia trả mã HTTP 422')
  assert.equal(db.law_updates[0].status, 'da-duyet')
})

test('a 201 lost on the way back is found in the national catalog on retry, so nothing is sent twice', async (t) => {
  const national = await realNational()
  let lose = true
  const fetch = async (url, init) => {
    const res = await national.fetch(url, init)
    if (init?.method === 'POST' && lose) {
      lose = false
      throw new TypeError('fetch failed')
    }
    return res
  }
  const { call, db, id } = await approved(t, { fetch })
  assert.equal((await call('POST', publishUrl(id))).statusCode, 200)
  assert.deepEqual(db.law_updates[0].published.map((p) => [p.code, p.version, p.unknown, p.pending]), [['2.000635', '2.0.0', true, undefined]])
  assert.equal(db.law_updates[0].status, 'da-duyet')
  const retry = await call('POST', publishUrl(id))
  assert.equal(retry.statusCode, 200, retry.body)
  assert.equal(national.calls.length, 1, 'found in the catalog, not sent again')
  assert.equal(db.law_updates[0].status, 'da-phat-hanh')
  assert.equal(db.law_updates[0].published.at(-1).ref, '2.000635/quoc-gia@2.0.0')
  assert.deepEqual(nationalRefs(national.source), ['2.000635-quoc-gia-1.0.0.tar.gz', '2.000635-quoc-gia-2.0.0.tar.gz'])
})

// The gateway fails the write that follows the call to the national source, once: the process "crashed" in between.
function crashAfterCall(db) {
  const gw = fakeGateway(db)
  let writes = 0
  let crashed = false
  return async (token, path, opts = {}) => {
    if (opts.method === 'PATCH' && path.startsWith('/data/law_updates?') && Array.isArray(opts.body?.published) && !crashed) {
      writes++
      if (writes === 2) {
        crashed = true
        throw new HttpError(502, 'Nền tảng từ chối yêu cầu')
      }
    }
    return gw(token, path, opts)
  }
}

test('a crash after the call leaves the pending entry, and the retry records the release the source made', async (t) => {
  const db = tables()
  const national = await realNational()
  const { call, id } = await approved(t, { db, gw: crashAfterCall(db), fetch: national.fetch })
  assert.equal((await call('POST', publishUrl(id))).statusCode, 502)
  assert.deepEqual(db.law_updates[0].published, [{ code: '2.000635', version: '2.0.0', pending: true, by: 'quantri.bo', at: NOW().toISOString() }])
  const retry = await call('POST', publishUrl(id))
  assert.equal(retry.statusCode, 200, retry.body)
  assert.equal(national.calls.length, 1)
  assert.deepEqual(db.law_updates[0].published, [{ code: '2.000635', ref: '2.000635/quoc-gia@2.0.0', version: '2.0.0', at: NOW().toISOString(), by: 'quantri.bo' }])
  assert.equal(db.law_updates[0].status, 'da-phat-hanh')
})

test('with a pending entry and an unreadable catalog the retry resends the same version, never the next major', async (t) => {
  const db = tables()
  const national = await realNational()
  const catalogDown = true
  const fetch = async (url, init) => ((init?.method ?? 'GET') === 'GET' && catalogDown ? new Response('', { status: 503 }) : national.fetch(url, init))
  const { call, id } = await approved(t, { db, gw: crashAfterCall(db), fetch })
  assert.equal((await call('POST', publishUrl(id))).statusCode, 502)
  // The instance now holds 2.0.0 as well, so a fresh count would give 3.0.0.
  db.packages.push({ code: '2.000635', name: 'Cấp bản sao trích lục', layer: 'quoc-gia', version: '2.0.0', legislation: [], service: db.packages[0].service })
  const retry = await call('POST', publishUrl(id))
  assert.equal(retry.statusCode, 200, retry.body)
  assert.deepEqual(national.calls.map((c) => JSON.parse(c.init.body).version), ['2.0.0', '2.0.0'])
  assert.equal(db.law_updates[0].published.at(-1).ref, '2.000635/quoc-gia@2.0.0')
  assert.deepEqual(nationalRefs(national.source), ['2.000635-quoc-gia-1.0.0.tar.gz', '2.000635-quoc-gia-2.0.0.tar.gz'], 'no 3.0.0')
})

// A province that runs a national procedure runs it composed: its own fee in offers and an extra citation (ghi-de can_cu_them).
const PROVINCE_LAW = 'nq-18-2026-hdnd-hcm/phu-luc'
const PROVINCE_DESC = 'Lệ phí 1.234.567 đồng theo Nghị quyết 18/2026/NQ-HĐND của Thành phố.'
function composedTables({ offers = { ...national.offers, price: 1234567, description: PROVINCE_DESC } } = {}) {
  const db = tables()
  db.services.push({ code: '2.000635', name: national.name, status: 'xuat-ban', draft: null, jsonld: { ...national, legislation: [...national.legislation, PROVINCE_LAW], offers } })
  return db
}

test('a national procedure is checked and released from the national layer, never from the province composed service', async (t) => {
  const db = composedTables()
  const source = await realNational()
  // The province fee 1.234.567 is in no cited article: approve passes only because it checks the national price.
  const { call, id } = await approved(t, { db, fetch: source.fetch })
  const note = (await call('GET', `/api/law-updates/${id}`)).json().notes.find((n) => n.code === '2.000635')
  assert.equal(note.desc_old, national.offers.description)
  assert.equal((await call('POST', publishUrl(id))).statusCode, 200)
  assert.equal(source.calls.length, 1)
  const sent = JSON.parse(source.calls[0].init.body)
  assert.equal(sent.overrides['offers.description'], national.offers.description)
  const ids = sent.overrides.legislation.map((c) => c.id)
  assert.ok(!ids.includes(PROVINCE_LAW), 'no province citation in the national layer')
  assert.deepEqual(ids.filter((c) => !c.startsWith(`${TO}/`)), national.legislation.filter((c) => !c.startsWith(`${FROM}/`)))
  assert.ok(ids.some((c) => c.startsWith(`${TO}/`)), 'the decided lines replace the old law')
})

test('the national base is the newest held national package by version number, not by text order', async (t) => {
  const db = tables()
  const row = db.packages[0]
  // Rows come back in insertion order here: text order would put 2.0.0 after 10.0.0.
  db.packages = [{ ...row, version: '10.0.0', service: { ...national, 'x:processingTimeNote': NOTE_24H } }, { ...row, version: '2.0.0', service: national }]
  const { call } = await start(t, { db })
  const { id } = (await create(call)).json()
  const note = (await call('GET', `/api/law-updates/${id}`)).json().notes.find((n) => n.code === '2.000635')
  assert.equal(note.note_old, NOTE_24H)
})

test('a national procedure whose held package keeps no national values fails closed at approve and at publish', async (t) => {
  const db = composedTables({ offers: national.offers })
  db.packages[0].service = null
  // The held copy is gone as well, so the values cannot be read from it either.
  const store = { lookup: async () => { throw new HttpError(404, 'Không tìm thấy gói 2.000635/quoc-gia@1.0.0 trong kho') } }
  const { call } = await start(t, { db, store })
  const { id } = (await create(call)).json()
  await decideAll(call, id)
  assert.equal((await call('PUT', `/api/law-updates/${id}/notes/2.000635`, { note_final: NOTE_24H })).statusCode, 200)
  const res = await call('POST', `/api/law-updates/${id}/approve`)
  assert.equal(res.statusCode, 409, res.body)
  assert.ok(res.json().errors.includes(noBase('2.000635')), res.body)

  const other = composedTables({ offers: national.offers })
  const source = await realNational()
  const ctx = await approved(t, { db: other, fetch: source.fetch, store })
  other.packages[0].service = null
  assert.equal((await ctx.call('POST', publishUrl(ctx.id))).statusCode, 200)
  assert.equal(source.calls.length, 0, 'nothing is built from the composed service')
  assert.ok(other.law_updates[0].published[0].error.includes(noBase('2.000635')), other.law_updates[0].published[0].error)
  assert.equal(other.law_updates[0].status, 'da-duyet')
})

test('a procedure national at approve whose national package is gone at publish is refused, not labelled the province\'s own', async (t) => {
  const db = tables()
  const source = await realNational()
  const { call, id } = await approved(t, { db, fetch: source.fetch })
  assert.equal(db.law_update_notes.find((n) => n.code === '2.000635').check_result.national, true)
  db.packages = []
  const res = await call('POST', publishUrl(id))
  assert.equal(res.statusCode, 409, res.body)
  assert.equal(res.json().message, 'Không tìm thấy gói quốc gia của 2.000635; kiểm tra nguồn quốc gia')
  assert.equal(source.calls.length, 0)
  assert.equal(db.law_updates[0].status, 'da-duyet')
})

test('approve fails closed on a cited law without a start date, as the national source does', async (t) => {
  const db = tables()
  const { call } = await start(t, { db })
  const { id } = (await create(call)).json()
  await decideAll(call, id)
  assert.equal((await call('PUT', `/api/law-updates/${id}/notes/2.000635`, { note_final: NOTE_24H })).statusCode, 200)
  db.laws.find((l) => l.slug === 'tt-281-2016-btc').effective_from = null
  const res = await call('POST', `/api/law-updates/${id}/approve`)
  assert.equal(res.statusCode, 409, res.body)
  assert.ok(res.json().errors.some((e) => e.includes('luật không còn hiệu lực vào ngày áp dụng tt-281-2016-btc')), res.body)
})

test('a citation id that is no article id never reaches a gateway filter and reads as unresolved', async (t) => {
  const db = tables()
  const hostile = 'x")&select=*,evil/dieu-1'
  const row = db.services.find((s) => s.code === '1.000894')
  Object.assign(row, { status: 'nhap', draft: { ...row.jsonld, legislation: [...row.jsonld.legislation, hostile] } })
  const paths = []
  const inner = fakeGateway(db)
  const gw = (token, path, opts) => { paths.push(path); return inner(token, path, opts) }
  const { call } = await start(t, { db, gw })
  const { id } = (await create(call)).json()
  const res = await call('GET', `/api/law-updates/${id}`)
  assert.equal(res.statusCode, 200, res.body)
  assert.ok(!paths.some((p) => decodeURIComponent(p).includes('evil')), 'the id is not put into a filter')
  const note = res.json().notes.find((n) => n.code === '1.000894')
  assert.ok(note.check.problems.some((p) => p.kind === 'unresolved' && p.value === hostile), JSON.stringify(note.check.problems))
})

// A national row held before migration 011 keeps no values: they are read from its held copy, never downloaded.
async function heldBeforeService(t, lookup) {
  const db = tables()
  db.packages[0].service = null
  const asked = []
  const store = { lookup: async (code, options) => { asked.push([code, options]); return lookup(code) } }
  const { call } = await start(t, { db, store })
  const { id } = (await create(call)).json()
  await decideAll(call, id)
  await call('PUT', `/api/law-updates/${id}/notes/2.000635`, { note_final: NOTE_24H })
  return { call, id, asked, res: await call('POST', `/api/law-updates/${id}/approve`) }
}

test('a held national row without kept values gets them from its held copy, read only, and approve passes', async (t) => {
  const { res, asked } = await heldBeforeService(t, async () => ({ source: 'national', locked: true, ref: '2.000635/quoc-gia@1.0.0', reviewed: false, service: national }))
  assert.equal(res.statusCode, 200, res.body)
  assert.ok(asked.length > 0 && asked.every(([code, options]) => code === '2.000635' && options?.heldOnly === true), JSON.stringify(asked))
})

test('a held copy that cannot be read, or one of another version, gives no national base: approve says to pull it again', async (t) => {
  const missing = await heldBeforeService(t, async () => { throw new HttpError(502, 'Không đọc được gói (đã thử 1 bản)') })
  assert.equal(missing.res.statusCode, 409, missing.res.body)
  assert.ok(missing.res.json().errors.includes(noBase('2.000635')), missing.res.body)
  const other = await heldBeforeService(t, async () => ({ source: 'national', locked: true, ref: '2.000635/quoc-gia@2.0.0', reviewed: false, service: national }))
  assert.equal(other.res.statusCode, 409, other.res.body)
  assert.ok(other.res.json().errors.includes(noBase('2.000635')), other.res.body)
  const snapshot = await heldBeforeService(t, async () => ({ source: 'snapshot', locked: false, ref: null, reviewed: false, service: national }))
  assert.equal(snapshot.res.statusCode, 409, snapshot.res.body)
})

test('a key store not ready while reading the held national copy answers 503, not a refusal', async (t) => {
  const db = tables()
  db.packages[0].service = null
  const store = { lookup: async () => { throw new HttpError(503, 'Kho khoá chưa sẵn sàng') } }
  const { call } = await start(t, { db, store })
  assert.equal((await create(call)).statusCode, 503)
})
