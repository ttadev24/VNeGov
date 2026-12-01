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
import { tools } from './lookup.js'

const run = (input, ctx) => tools[0].run(input, ctx)
const SNAPSHOT = {
  '@type': 'GovernmentService', identifier: '9.000002', name: 'Thủ tục có ảnh chụp', serviceType: 'Hộ tịch',
  offers: { '@type': 'Offer', price: 5000, priceCurrency: 'VND', description: 'Lệ phí' }, processingTime: 'P3D',
  documentsRequired: [{ key: 'to-khai', name: 'Tờ khai', required: true }], legislation: ['luat-ho-tich-2014/dieu-16'],
  'x:jurisdiction': 'bat-ky', source: 'snapshot', locked: false, reviewed: false,
}

function fakeCtx({ rows = [], waiting = [], code = '9.000002' } = {}) {
  const services = structuredClone(rows)
  const writes = []
  const gw = async (_token, path, { method = 'GET', body } = {}) => {
    if (method !== 'GET') {
      writes.push({ method, path, body })
      if (path === '/data/services') services.push(...structuredClone(body))
      return null
    }
    if (path.startsWith('/data/drafts?')) return waiting
    if (path.startsWith('/data/services?')) return services.filter((r) => path.includes(`code=eq.${r.code}&`))
    return []
  }
  const ctx = { gw, bffToken: async () => 'svc', user: { username: 'cv1' }, code, snapshots: new Map([['9.000002', SNAPSHOT]]), now: () => new Date('2026-11-25T00:00:00Z'), progress: () => {} }
  return { ctx, writes }
}

test('a catalogue code is written into the draft once, with the national values as the page fills them', async () => {
  const { ctx, writes } = fakeCtx()
  const r = await run({}, ctx)
  assert.deepEqual(writes.map((w) => [w.method, w.path]), [['POST', '/data/services']])
  const [row] = writes[0].body
  assert.deepEqual([row.code, row.name, row.jurisdiction, row.status, row.updated_by], ['9.000002', SNAPSHOT.name, 'bat-ky', 'nhap', 'cv1'])
  // The blank draft of the page, with every national key of the snapshot on top; nothing marks them as waiting for review.
  const { source, locked, reviewed, ...national } = SNAPSHOT
  assert.deepEqual(row.draft, { provider: 'UBND cấp xã', 'x:processingTimeNote': '', 'x:fields': [], 'x:steps': [], ...national })
  assert.deepEqual(row.jsonld, row.draft)
  assert.deepEqual(r.data, { source: 'snapshot', legislation: SNAPSHOT.legislation, nationalFields: Object.keys(national).filter((k) => k !== '@type'), draft: row.draft })
  assert.deepEqual(r.sources, [])

  const again = await run({}, ctx)
  assert.equal(writes.length, 1)
  assert.deepEqual(again.data, { source: 'row', legislation: SNAPSHOT.legislation, nationalFields: [] })
})

test('a procedure the province already has is left as it is, and its own articles are the basis', async () => {
  const draft = { name: 'Bản đang soạn', legislation: ['luat-ho-tich-2014/dieu-17', 7] }
  const { ctx, writes } = fakeCtx({ rows: [{ code: '9.000002', status: 'nhap', draft, jsonld: SNAPSHOT }] })
  const r = await run({ name: 'Tên khác', jurisdiction: 'bat-ky' }, ctx)
  assert.deepEqual(writes, [])
  assert.deepEqual(r.data, { source: 'row', legislation: ['luat-ho-tich-2014/dieu-17'], nationalFields: [] })
})

test('a code outside the catalogue without a name and a place writes nothing', async () => {
  for (const input of [{}, { name: 'Tên' }, { jurisdiction: 'bat-ky' }, { name: '  ', jurisdiction: 'bat-ky' }, { name: 'Tên', jurisdiction: 'o-dau-cung-duoc' }]) {
    const { ctx, writes } = fakeCtx({ code: '9.000001' })
    const r = await run(input, ctx)
    assert.deepEqual(r.data, { source: 'none', legislation: [], nationalFields: [] }, JSON.stringify(input))
    assert.deepEqual(writes, [])
  }
})

test('a code outside the catalogue with a name and a place gets the smallest draft the page can open', async () => {
  const { ctx, writes } = fakeCtx({ code: '9.000001' })
  const r = await run({ name: '  Cấp bản sao  ', jurisdiction: 'bat-ky' }, ctx)
  assert.equal(writes.length, 1)
  const [row] = writes[0].body
  assert.deepEqual(row.draft, {
    '@type': 'GovernmentService', identifier: '9.000001', name: 'Cấp bản sao', serviceType: '', provider: 'UBND cấp xã',
    offers: { '@type': 'Offer', price: 0, priceCurrency: 'VND', description: '' },
    processingTime: 'P1D', 'x:processingTimeNote': '', documentsRequired: [{ name: '', required: true }], legislation: [],
    'x:jurisdiction': 'bat-ky', 'x:fields': [], 'x:steps': [],
  })
  assert.deepEqual(r.data, { source: 'none', legislation: [], nationalFields: [], draft: row.draft })
})

test('a procedure waiting for the leader is refused before anything is written', async () => {
  const { ctx, writes } = fakeCtx({ waiting: [{ id: 'd1' }] })
  await assert.rejects(run({}, ctx), { name: 'ToolError', code: 'in-review' })
  assert.deepEqual(writes, [])
})
