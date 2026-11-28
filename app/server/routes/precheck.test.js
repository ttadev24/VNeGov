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
import { readFileSync } from 'node:fs'
import Fastify from 'fastify'
import rateLimit from '@fastify/rate-limit'
import { HttpError } from '../forms.js'
import precheckRoutes from './precheck.js'
import { createSigner } from '../speechToken.js'
import { speechFor } from '../speech.js'

const read = (path) => JSON.parse(readFileSync(new URL(`../../data/${path}`, import.meta.url), 'utf8'))
const jsonld = read('services/1.004873.jsonld')
const rules = read('rules/1.004873.json')
const NAME = 'Nguyễn Văn An'

async function build(gw, extra = {}, { limited = false } = {}) {
  const app = Fastify()
  app.setErrorHandler((err, _req, reply) => reply.code(err.status ?? err.statusCode ?? 500).send({ message: err instanceof HttpError ? err.message : 'loi' }))
  if (limited) await app.register(rateLimit, { global: false })
  await app.register(precheckRoutes, { gw, bffToken: async () => 't', ...extra })
  return app
}

function fakeGw({ service = jsonld, rows = [] } = {}) {
  const calls = []
  const gw = async (_svc, path, { method = 'GET', body } = {}) => {
    calls.push({ method, path, body })
    if (path.startsWith('/data/services?code=eq.')) return service ? [{ jsonld: service }] : []
    if (path.startsWith('/data/services')) return [{ code: '1.004873', jsonld }]
    if (path.startsWith('/data/service_rules')) return [{ body: rules }]
    if (path.startsWith('/data/checklists')) return rows.filter((r) => path.includes(`code=eq.${r.code}&`))
    return []
  }
  return { gw, calls }
}
const check = (app, payload = {}, code = '1.004873') => app.inject({ method: 'POST', url: `/public/precheck/${code}/check`, payload })

test('an unknown procedure is 404', async () => {
  const app = await build(fakeGw({ service: null }).gw)
  const res = await check(app)
  assert.equal(res.statusCode, 404)
  assert.equal(res.json().message, 'Không tìm thấy thủ tục')
})

test('a bad other-case text is 400', async () => {
  const app = await build(fakeGw().gw)
  for (const others of [{ 'cap-lai': 'a'.repeat(201) }, { 'cap-lai': 7 }, 'x']) {
    const res = await check(app, { others })
    assert.equal(res.statusCode, 400, JSON.stringify(others))
    assert.equal(res.json().message, 'Mô tả trường hợp khác không hợp lệ')
  }
})

test('a bad code, ward, paper or tick list is 400', async () => {
  const app = await build(fakeGw().gw)
  assert.equal((await check(app, {}, 'a%20b')).statusCode, 400)
  for (const payload of [{ wardCode: 'abc' }, { papers: 'x' }, { papers: [{ source: 'anh-1', docType: 'khong-co', fields: [] }] }, { ticked: 'x' }, { ticked: [1] }, { ticked: ['a b'] }]) {
    assert.equal((await check(app, payload)).statusCode, 400, JSON.stringify(payload))
  }
})

test('a tick for a paper that is not on the list is dropped, not refused', async () => {
  const res = await check(await build(fakeGw().gw), { ticked: ['khong-co', 'to-khai'] })
  assert.equal(res.statusCode, 200)
  assert.deepEqual(res.json().checklist.items.filter((i) => i.source === 'tu-danh-dau').map((i) => i.key), ['to-khai'])
})

test('the check answers the outcome and is never stored', async () => {
  const { gw, calls } = fakeGw()
  const app = await build(gw)
  const payload = { facts: {}, others: { 'cap-lai': 'Cấp lại ở nơi khác' }, confirmed: [{ docType: 'can-cuoc', source: 'anh-1' }], papers: [{ source: 'anh-1', docType: 'can-cuoc', fields: [{ id: 'holderName', value: NAME, checked: true }] }], ticked: ['to-khai'], form: { holderName: NAME }, unknownPapers: [] }
  const res = await check(app, payload)
  assert.equal(res.statusCode, 200)
  assert.equal(res.headers['cache-control'], 'no-store')
  const body = res.json()
  assert.equal(body.precheck.result.outcome, 'chua-du-can-cu')
  assert.equal(body.checklist.items.find((i) => i.key === 'to-khai').source, 'tu-danh-dau')
  assert.equal(body.speech, undefined, 'without a signer nothing can be read aloud')
  assert.deepEqual(calls.filter((c) => c.method !== 'GET'), [])
})

test('a check naming a saved file keeps its stored warnings and writes nothing', async () => {
  const row = { code: 'PCB-7K2Q-9M', service_code: '1.004873', issues: [{ kind: 'expired', fieldId: 'expiresAt', papers: ['can-cuoc'], seen: false }] }
  const { gw, calls } = fakeGw({ rows: [row] })
  const app = await build(gw)
  const kept = await check(app, { code: 'PCB-7K2Q-9M', confirmed: [{ docType: 'can-cuoc', source: 'anh-1' }] })
  assert.equal(kept.statusCode, 200)
  assert.equal(kept.json().checklist.issues.length, 1)
  assert.ok(kept.json().precheck.result.missing.some((t) => t.kind === 'issue'))
  for (const code of ['PCB-0000-00', 'nonsense', 7]) {
    const res = await check(app, { code })
    assert.equal(res.statusCode, 200, JSON.stringify(code))
    assert.deepEqual(res.json().checklist.issues, [])
  }
  assert.deepEqual(calls.filter((c) => c.method !== 'GET'), [])
})

test('an empty check opens a procedure that is not ready without a pre-check', async () => {
  const app = await build(fakeGw({ service: { ...jsonld, 'x:fields': [] } }).gw, { signer: createSigner() })
  const res = await check(app)
  assert.equal(res.statusCode, 200)
  assert.equal(res.json().precheck, null)
  assert.equal(res.json().speech, undefined)
})

test('with a signer the check carries speech for the next question and the result', async () => {
  // The same signer and clock-free comparison: the pieces' places say which sentence was signed.
  const signer = createSigner()
  const app = await build(fakeGw().gw, { signer })
  const places = (pieces) => pieces.map(({ start, end }) => ({ start, end }))
  const first = (await check(app, { facts: { 'tinh-trang-truoc': 'chua' } })).json()
  assert.equal(first.precheck.result.outcome, 'thieu')
  assert.deepEqual(places(first.speech.question), places(speechFor(rules.facts[1].question, signer)))
  assert.deepEqual(places(first.speech.result), places(speechFor(`Còn thiếu ${first.precheck.result.missing.length} việc`, signer)))
  for (const piece of [...first.speech.question, ...first.speech.result]) assert.equal(typeof piece.token, 'string')
  const done = (await check(app, { facts: { 'tinh-trang-truoc': 'chua', 'cap-lai': 'khong', 'uy-quyen': 'tu-nop' } })).json()
  assert.equal(done.speech.question, undefined)
  assert.ok(done.speech.result.length)
})

test('the check allows thirty requests a minute from one address', async () => {
  const app = await build(fakeGw().gw, {}, { limited: true })
  const codes = []
  for (let i = 0; i < 31; i += 1) codes.push((await check(app)).statusCode)
  assert.deepEqual([codes[29], codes[30]], [200, 429])
})
