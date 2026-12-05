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
import { readFileSync } from 'node:fs'
import Fastify from 'fastify'
import rateLimit from '@fastify/rate-limit'
import { HttpError } from '../forms.js'
import precheckRoutes from './precheck.js'
import { createSigner } from '../speechToken.js'
import { speechFor } from '../speech.js'
import { pathText } from '../basisPath.js'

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

const SAID = ['tôi ly hôn ở Hàn Quốc năm 2019']
const tool = (name, args) => ({ tool_calls: [{ function: { name, arguments: args } }] })
const ask = (app, kind, payload, code = '1.004873') => app.inject({ method: 'POST', url: `/public/precheck/${code}/${kind}`, payload })

test('guess answers what the model read in the words of the citizen, stores nothing and is not cached', async () => {
  const guesses = [{ fact: 'tinh-trang-truoc', value: 'ly-hon', quote: SAID[0] }]
  const { gw, calls } = fakeGw()
  const res = await ask(await build(gw, { chat: async () => tool('doan_hoan_canh', { guesses }) }), 'guess', { said: SAID })
  assert.equal(res.statusCode, 200)
  assert.equal(res.headers['cache-control'], 'no-store')
  assert.deepEqual(res.json(), { guesses, down: false })
  assert.ok(calls[0].path.includes('status=eq.xuat-ban'))
  assert.deepEqual(calls.filter((c) => c.method !== 'GET'), [])
})

test('fill answers the cells of the approved declaration', async () => {
  const values = [{ field: 'holderName', value: 'Lê Văn An', quote: 'tên tôi là Lê Văn An' }]
  const { gw, calls } = fakeGw()
  const res = await ask(await build(gw, { chat: async () => tool('dien_to_khai', { values }) }), 'fill', { said: ['tên tôi là Lê Văn An'] })
  assert.equal(res.statusCode, 200)
  assert.equal(res.headers['cache-control'], 'no-store')
  assert.deepEqual(res.json(), { values, down: false })
  assert.deepEqual(calls.filter((c) => c.method !== 'GET'), [])
})

test('a model that is down still answers 200 with down true', async () => {
  const app = await build(fakeGw().gw, { chat: async () => { throw new Error('LLM HTTP 500') } })
  for (const [kind, empty] of [['guess', { guesses: [] }], ['fill', { values: [] }]]) {
    const res = await ask(app, kind, { said: SAID })
    assert.equal(res.statusCode, 200)
    assert.deepEqual(res.json(), { ...empty, down: true })
  }
})

test('21 lines or a line of 501 characters is 400', async () => {
  let asked = 0
  const app = await build(fakeGw().gw, { chat: async () => { asked += 1; return tool('doan_hoan_canh', { guesses: [] }) } })
  for (const kind of ['guess', 'fill']) {
    for (const payload of [{ said: Array(21).fill('tôi ly hôn') }, { said: ['a'.repeat(501)] }, { said: [7] }, { said: 'tôi ly hôn' }, {}]) {
      const res = await ask(app, kind, payload)
      assert.equal(res.statusCode, 400, JSON.stringify(payload).slice(0, 60))
      assert.equal(res.json().message, 'Lời kể không hợp lệ')
    }
  }
  assert.equal(asked, 0)
  assert.equal((await ask(app, 'guess', { said: Array(20).fill('a'.repeat(500)) })).statusCode, 200)
})

test('a procedure that is unknown or not ready for a pre-check is 404', async () => {
  const chat = async () => { throw new Error('must not be called') }
  for (const service of [null, { ...jsonld, 'x:fields': [] }]) {
    const app = await build(fakeGw({ service }).gw, { chat })
    for (const kind of ['guess', 'fill']) assert.equal((await ask(app, kind, { said: SAID })).statusCode, 404)
  }
  assert.equal((await ask(await build(fakeGw().gw, { chat }), 'guess', { said: SAID }, 'a%20b')).statusCode, 400)
})

test('guess and fill each allow ten requests a minute from one address', async () => {
  const app = await build(fakeGw().gw, {}, { limited: true })
  for (const kind of ['guess', 'fill']) {
    const codes = []
    for (let i = 0; i < 11; i += 1) codes.push((await ask(app, kind, { said: [] })).statusCode)
    assert.deepEqual([codes[9], codes[10]], [200, 429], kind)
  }
})

const preview = (app, payload, code = '1.004873') => app.inject({ method: 'POST', url: `/public/precheck/${code}/preview`, payload })

test('the preview has no form value, hides names, stores nothing and is not cached', async () => {
  const { gw, calls } = fakeGw()
  const seen = []
  const chat = async (messages) => { seen.push(JSON.stringify(messages)); return tool('che_ten_nguoi', { names: [NAME] }) }
  const app = await build(gw, { chat })
  const res = await preview(app, { facts: { 'cap-lai': 'co' }, others: { 'tinh-trang-truoc': `Vợ cũ là ${NAME}` }, unknownPapers: [{ source: 'anh-2', name: 'Giấy lạ' }], form: { holderName: 'Giá-trị-tờ-khai' } })
  assert.equal(res.statusCode, 200)
  assert.equal(res.headers['cache-control'], 'no-store')
  const body = res.json()
  assert.equal(body.named, true)
  assert.deepEqual(body.lines.map((l) => l.kind), ['fact', 'other', 'paper'])
  assert.equal(body.lines[1].text, 'Vợ cũ là [đã ẩn]')
  assert.ok(!res.body.includes('Giá-trị-tờ-khai') && !seen.join().includes('Giá-trị-tờ-khai'))
  assert.deepEqual(calls.filter((c) => c.method !== 'GET'), [])
})

test('a preview with a model that is down is 200 with named false', async () => {
  const app = await build(fakeGw().gw, { chat: async () => { throw new Error('LLM HTTP 500') } })
  const res = await preview(app, { others: { 'cap-lai': 'một câu' } })
  assert.equal(res.statusCode, 200)
  assert.equal(res.json().named, false)
})

test('a bad preview body, or a procedure not ready, is refused', async () => {
  const app = await build(fakeGw().gw, { chat: async () => { throw new Error('x') } })
  for (const payload of [{ others: { 'cap-lai': 'a'.repeat(201) } }, { facts: 'x' }, { unknownPapers: 'x' }]) assert.equal((await preview(app, payload)).statusCode, 400, JSON.stringify(payload))
  assert.equal((await preview(await build(fakeGw({ service: null }).gw), {})).statusCode, 404)
  assert.equal((await preview(await build(fakeGw({ service: { ...jsonld, 'x:fields': [] } }).gw), {})).statusCode, 404)
})

test('the preview allows ten requests a minute', async () => {
  const app = await build(fakeGw().gw, { chat: async () => { throw new Error('x') } }, { limited: true })
  const codes = []
  for (let i = 0; i < 11; i += 1) codes.push((await preview(app, {})).statusCode)
  assert.deepEqual([codes[9], codes[10]], [200, 429])
})

const FROM = '3f2c1b8e-0000-4000-8000-000000000001'
const CLOCK = () => new Date('2027-03-01T05:00:00Z')

// A platform where the divorce option was learned from an answered question. The rows hold more than the reads ask for.
function taughtGw({ broken = false } = {}) {
  const base = fakeGw()
  const ruleSet = structuredClone(rules)
  ruleSet.facts[0].options.find((o) => o.value === 'ly-hon').from = FROM
  const gw = async (svc, path, options) => {
    if (path.startsWith('/data/service_rules')) return [{ body: ruleSet }]
    if (path.startsWith('/data/questions')) {
      if (broken) throw new Error('read refused')
      return [{ id: FROM, code: 'HD-0001-AAAA', merged_into: null, knowledge_id: 'KT-0007', question: 'LOI NGUOI KHAC', drafted_by: 'chuyen.vien' }]
    }
    if (path.startsWith('/data/knowledge_items')) return [{ id: 'KT-0007', title: 'Ly hôn rồi cần gì?', approved_at: '2027-03-01T01:00:00Z', replaced_by: null, approved_by: 'lanh.dao', answer: 'LOI NGUOI KHAC' }]
    if (path.startsWith('/data/service_rule_versions')) return [{ body: ruleSet, approved_seq: 5, approved_by: 'lanh.dao' }]
    if (path.startsWith('/data/approval_events')) return [{ at: '2027-02-01T00:00:00Z', approved_by: 'lanh.dao' }]
    return base.gw(svc, path, options)
  }
  return { gw }
}
const DIVORCED = { 'tinh-trang-truoc': 'ly-hon', 'cap-lai': 'khong', 'uy-quyen': 'tu-nop' }
const INTERNAL = /HD-|PCB-|[0-9a-f]{8}-[0-9a-f]{4}-|lanh\.dao|chuyen\.vien|LOI NGUOI KHAC/

test('an unreadable questions table leaves the check without paths and still 200', async () => {
  const app = await build(taughtGw({ broken: true }).gw, { signer: createSigner(), now: CLOCK })
  const res = await check(app, { facts: DIVORCED })
  assert.equal(res.statusCode, 200)
  const body = res.json()
  assert.equal(body.precheck.result.outcome, 'thieu')
  assert.equal(body.precheck.paths, undefined)
  assert.deepEqual(body.speech.paths, {})
  assert.ok(body.speech.result.length)
})

test('the check answer holds no HD code and no uuid', async () => {
  const signer = createSigner()
  const app = await build(taughtGw().gw, { signer, now: CLOCK })
  const res = await check(app, { facts: DIVORCED, form: { holderName: NAME }, wardCode: '26740' })
  assert.equal(res.statusCode, 200)
  const body = res.json()
  const [{ key, steps }] = body.precheck.paths
  assert.equal(key, 'thong-tin-ly-hon')
  assert.deepEqual([steps.at(-1).kind, steps.at(-1).id, steps.at(-1).today], ['knowledge', 'KT-0007', true])
  assert.equal(steps.find((s) => s.kind === 'rule').approvedOn, '2027-02-01')
  // A token is random base64: its words are read below, the rest of the body here. The portal link carries the national
  // portal's own public page id, not a record of ours, so it is checked on its own.
  const portalUrls = []
  assert.doesNotMatch(JSON.stringify(body, (name, value) => {
    if (name === 'portalUrl') { portalUrls.push(value); return undefined }
    return name === 'token' ? undefined : value
  }), INTERNAL)
  for (const url of portalUrls) assert.match(url, /^https:\/\/dichvucong\.gov\.vn\/thu-tuc-hanh-chinh\/[0-9a-f-]{36}$/)
  const places = (pieces) => pieces.map(({ start, end }) => ({ start, end }))
  assert.deepEqual(places(body.speech.paths[key]), places(speechFor(pathText(steps), signer)))
  const said = body.speech.paths[key].map((piece) => signer.verify(piece.token)).join(' ')
  assert.match(said, /Bạn chọn/)
  assert.doesNotMatch(said, INTERNAL)
  assert.ok(!said.includes(NAME) && !JSON.stringify(body.precheck.paths).includes(NAME))
})

test('a path that cannot be read aloud leaves the check as it is', async () => {
  const real = createSigner()
  const signer = { ...real, sign: (spoken) => { if (spoken.startsWith('Bạn chọn')) throw new Error('not signed'); return real.sign(spoken) } }
  const app = await build(taughtGw().gw, { signer, now: CLOCK })
  const res = await check(app, { facts: DIVORCED })
  assert.equal(res.statusCode, 200)
  const body = res.json()
  assert.equal(body.precheck.paths.length, 1)
  assert.deepEqual(body.speech.paths, {})
  assert.ok(body.speech.result.length)
})
