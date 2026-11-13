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

async function build(gw, extra = {}) {
  const app = Fastify()
  app.setErrorHandler((err, _req, reply) => reply.code(err.status ?? err.statusCode ?? 500).send({ message: err instanceof HttpError ? err.message : 'loi' }))
  await app.register(checklistRoutes, { gw, bffToken: async () => 't', ...extra })
  return app
}

test('unknown code gives 404 with the Vietnamese message', async () => {
  const app = await build(async () => [])
  const res = await app.inject({ url: '/public/checklists/PCB-0000-00' })
  assert.equal(res.statusCode, 404)
  assert.equal(res.json().message, 'Không tìm thấy phiếu, có thể đã quá 30 ngày')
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
  assert.equal(body.checklist.summary, 'Đã có 1 trên 2 giấy bắt buộc. Còn thiếu: Giấy tuỳ thân. Nộp tại UBND xã.')
  assert.ok(body.speech.length >= 2)
  for (const piece of body.speech) assert.equal(typeof piece.token, 'string')
  // Without a signer the sheet is unchanged: nothing can be read aloud.
  const quiet = await (await build(gw)).inject({ url: '/public/checklists/PCB-7K2Q-9M' })
  assert.equal(quiet.json().speech, undefined)
})
