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
import Fastify from 'fastify'
import QRCode from 'qrcode'
import { HttpError } from '../forms.js'
import checklistRoutes from './checklists.js'
import { createSigner } from '../speechToken.js'

async function build(gw, extra = {}, options = {}) {
  const app = Fastify(options)
  app.setErrorHandler((err, _req, reply) => reply.code(err.status ?? err.statusCode ?? 500).send({ message: err instanceof HttpError ? err.message : 'loi' }))
  await app.register(checklistRoutes, { gw, bffToken: async () => 't', ...extra })
  return app
}

test('unknown code gives 404 with the Vietnamese message', async () => {
  const app = await build(async () => [])
  const res = await app.inject({ url: '/public/checklists/PCB-0000-00' })
  assert.equal(res.statusCode, 404)
  assert.equal(res.json().message, 'Không tìm thấy phiếu, có thể phiếu đã hết hạn')
  const bad = await app.inject({ url: '/public/checklists/nonsense' })
  assert.equal(bad.statusCode, 404)
})

test('qr.svg points at /phieu?ma=', async () => {
  const before = process.env.PUBLIC_URL
  process.env.PUBLIC_URL = 'http://example.test'
  try {
    const app = await build(async () => [])
    const res = await app.inject({ url: '/public/checklists/pcb%207k2q%209m/qr.svg' })
    assert.equal(res.statusCode, 200)
    assert.match(res.headers['content-type'], /^image\/svg\+xml/)
    assert.equal(res.body, await QRCode.toString('http://example.test/phieu?ma=PCB-7K2Q-9M', { type: 'svg' }))
  } finally {
    if (before === undefined) delete process.env.PUBLIC_URL
    else process.env.PUBLIC_URL = before
  }
})

test('create records a lap-phieu usage event and rejects a bad ward', async () => {
  const posts = []
  const gw = async (_svc, path, { method, body } = {}) => {
    if (path.startsWith('/data/services')) return [{ jsonld: { identifier: 'S1', provider: 'UBND', documentsRequired: [] } }]
    if (path.startsWith('/data/service_rules')) return []
    if (method === 'POST') posts.push({ path, body })
    return [body]
  }
  const app = await build(gw)
  const bad = await app.inject({ method: 'POST', url: '/public/checklists', payload: { serviceCode: 'S1', wardCode: 'abc', facts: {} } })
  assert.equal(bad.statusCode, 400)
  const res = await app.inject({ method: 'POST', url: '/public/checklists', payload: { serviceCode: 'S1', facts: {}, confirmed: [] } })
  assert.equal(res.statusCode, 200)
  assert.match(res.json().code, /^PCB-/)
  assert.deepEqual(posts.find((p) => p.path === '/data/usage_events').body, { kind: 'lap-phieu', service_code: 'S1', ward_code: null })
})

test('the checklist summary is signed for reading aloud', async () => {
  const gw = async (_svc, path) => {
    if (path.startsWith('/data/services')) return [{ jsonld: { identifier: 'S1', provider: 'UBND xã', documentsRequired: [{ key: 'a', name: 'Tờ khai', required: true, docType: 'to-khai' }, { key: 'b', name: 'Giấy tuỳ thân', required: true }] } }]
    if (path.startsWith('/data/service_rules')) return []
    if (path.startsWith('/data/checklists')) return [{ service_code: 'S1', ward_code: null, facts: {}, confirmed: [{ docType: 'to-khai', source: 'tai-xuong' }] }]
    return []
  }
  const app = await build(gw, { signer: createSigner() })
  const res = await app.inject({ url: '/public/checklists/PCB-7K2Q-9M' })
  assert.equal(res.statusCode, 200)
  const body = res.json()
  assert.equal(body.checklist.summary, 'Đã có 1 trên 2 giấy bắt buộc. Còn thiếu: Giấy tuỳ thân. Việc tiếp theo: Chuẩn bị: Giấy tuỳ thân. Nộp tại UBND xã.')
  assert.ok(body.speech.length >= 2)
  for (const piece of body.speech) assert.equal(typeof piece.token, 'string')
  // Without a signer the sheet is unchanged: nothing can be read aloud.
  const quiet = await (await build(gw)).inject({ url: '/public/checklists/PCB-7K2Q-9M' })
  assert.equal(quiet.json().speech, undefined)
})

const NAME = 'Nguyễn Văn An'
const ID_NUMBER = '079123456789'
const reading = (source, docType, fields) => ({ source, docType, fields: fields.map(([id, value]) => ({ id, value, checked: true })) })
const papers = () => [reading('anh-1', 'can-cuoc', [['holderName', NAME], ['id_number', ID_NUMBER]]), reading('anh-2', 'giay-khai-sinh', [['holderName', `${NAME}h`]])]

// One stored sheet behind a gateway that records every write.
function sheetGw() {
  const writes = []
  const row = { code: 'PCB-7K2Q-9M', service_code: 'S1', ward_code: null, facts: {}, confirmed: [], ticked: [], issues: [], updated_at: '2026-12-01T00:00:00.000Z' }
  const gw = async (_svc, path, { method = 'GET', body } = {}) => {
    if (method !== 'GET') writes.push({ method, path, body })
    if (path.startsWith('/data/services')) return [{ jsonld: { identifier: 'S1', provider: 'UBND', documentsRequired: [{ key: 'cc', name: 'Căn cước', required: true, docType: 'can-cuoc' }] } }]
    if (path.startsWith('/data/service_rules')) return []
    if (path.startsWith('/data/checklists') && method === 'PATCH') return Object.assign(row, body) && null
    if (path.startsWith('/data/checklists') && method === 'GET') return [row]
    return [body]
  }
  return { gw, writes, row }
}
const patch = (app, payload, code = 'PCB-7K2Q-9M') => app.inject({ method: 'PATCH', url: `/public/checklists/${code}`, payload })

test('patching a sheet that does not exist gives 404 with the new message', async () => {
  const app = await build(async () => [])
  const res = await patch(app, { seen: true })
  assert.equal(res.statusCode, 404)
  assert.equal(res.json().message, 'Không tìm thấy phiếu, có thể phiếu đã hết hạn')
  assert.equal((await patch(app, {}, 'nonsense')).statusCode, 404)
})

test('papers of the wrong shape are refused on both POST and PATCH', async () => {
  const { gw } = sheetGw()
  const app = await build(gw)
  const bad = [
    [{ docType: 'can-cuoc' }],
    'nope',
    [{ ...papers()[0], docType: 'khong-co-loai-nay' }],
    Array.from({ length: 11 }, (_, i) => reading(`anh-${i + 1}`, 'can-cuoc', [])),
  ]
  for (const value of bad) {
    assert.equal((await patch(app, { papers: value })).statusCode, 400)
    assert.equal((await app.inject({ method: 'POST', url: '/public/checklists', payload: { serviceCode: 'S1', facts: {}, papers: value } })).statusCode, 400)
  }
})

test('tick lists, seen and the ward are checked before anything is written', async () => {
  const { gw, writes } = sheetGw()
  const app = await build(gw)
  for (const payload of [{ tick: 'cc' }, { untick: [1] }, { seen: 'yes' }, { wardCode: 'abc' }, { tick: ['khong-co'] }]) {
    assert.equal((await patch(app, payload)).statusCode, 400, JSON.stringify(payload))
  }
  assert.deepEqual(writes, [])
})

test('PATCH updates in place, answers with the sheet and the expiry, and records no usage event', async () => {
  const { gw, writes, row } = sheetGw()
  const app = await build(gw)
  const res = await patch(app, { tick: ['cc'] })
  assert.equal(res.statusCode, 200)
  assert.equal(res.headers['cache-control'], 'no-store')
  const body = res.json()
  assert.equal(body.code, 'PCB-7K2Q-9M')
  assert.equal(body.checklist.items[0].source, 'tu-danh-dau')
  assert.match(body.expiresAt, /^\d{4}-\d\d-\d\dT/)
  assert.deepEqual(row.ticked, ['cc'])
  assert.deepEqual(writes.map((w) => w.method), ['PATCH'])
})

test('POST records one usage event and PATCH none', async () => {
  const { gw, writes } = sheetGw()
  const app = await build(gw)
  await app.inject({ method: 'POST', url: '/public/checklists', payload: { serviceCode: 'S1', facts: {} } })
  assert.equal(writes.filter((w) => w.path === '/data/usage_events').length, 1)
  await patch(app, { seen: true })
  assert.equal(writes.filter((w) => w.path === '/data/usage_events').length, 1)
})

test('the CHECKLIST_TTL_DAYS setting decides the expiry, falling back to 30 days', async () => {
  const before = process.env.CHECKLIST_TTL_DAYS
  try {
    const { gw } = sheetGw()
    const app = await build(gw)
    process.env.CHECKLIST_TTL_DAYS = '10'
    assert.equal((await patch(app, {})).json().expiresAt.slice(0, 10), new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10))
    process.env.CHECKLIST_TTL_DAYS = 'many'
    assert.equal((await patch(app, {})).json().expiresAt.slice(0, 10), new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10))
  } finally {
    if (before === undefined) delete process.env.CHECKLIST_TTL_DAYS
    else process.env.CHECKLIST_TTL_DAYS = before
  }
})

test('values sent for the checks reach neither a gateway write nor the log', async () => {
  const { gw, writes, row } = sheetGw()
  const lines = []
  const app = await build(gw, {}, { logger: { level: 'trace', stream: { write: (line) => lines.push(line) } } })
  const made = await app.inject({ method: 'POST', url: '/public/checklists', payload: { serviceCode: 'S1', facts: {}, papers: papers() } })
  assert.equal(made.statusCode, 200)
  const res = await patch(app, { papers: papers() })
  assert.equal(res.statusCode, 200)
  assert.equal(res.json().checklist.issues.length, 1, 'the warning itself is worked out in memory')
  for (const text of [JSON.stringify(writes), JSON.stringify(row), lines.join('')]) {
    assert.ok(!text.includes(NAME))
    assert.ok(!text.includes(ID_NUMBER))
  }
  assert.ok(lines.length > 0, 'the log was captured')
})
