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

const KEEP = 'Tôn trọng và bảo đảm quyền nhân thân của cá nhân.'
const toolCall = (args) => ({ role: 'assistant', content: '', tool_calls: [{ id: 'c', type: 'function', function: { name: 'ghep', arguments: JSON.stringify(args) } }] })
const oldNumberOf = (messages) => Number(/ĐIỀU LUẬT CŨ:\n<<<\nĐiều (\d+)\./.exec(messages[1].content)[1])

async function start(t, { db = tables(), roles = ['designer-bo'], username = 'quantri.bo', chat, jobs, gw, caps, latestUpdates } = {}) {
  const app = await buildApp({
    logger: false,
    verifyUser: async (header) => { if (!header) throw new HttpError(401, 'Chưa đăng nhập'); return { username, roles, token: 'user' } },
    bffToken: async () => 's',
    gw: gw ?? fakeGateway(db),
    chat: chat ?? (async () => { throw new Error('chat must not be called') }),
    lawUpdateJobs: jobs,
    lawUpdateCaps: caps,
    latestUpdates,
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
  assert.deepEqual(asked, [5, 11, 13, 16, 17, 18])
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
  assert.ok(res.json().errors.includes('Thủ tục 9.000001: Instance này không có dữ liệu của thủ tục'), res.body)
})
