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
import { tools } from './bundle.js'

function fakeCtx({ service = null, readings = [] } = {}) {
  const paths = []
  const gw = async (_token, path, { method = 'GET' } = {}) => {
    assert.equal(method, 'GET', 'công cụ chỉ đọc')
    paths.push(path)
    if (path.startsWith('/data/services?')) return service ? [service] : []
    if (path.startsWith('/data/service_readings?')) return readings
    return []
  }
  return { paths, ctx: { gw, bffToken: async () => 'svc', user: { username: 'cv1' }, code: '9.000001', now: () => new Date('2026-11-25T00:00:00Z'), progress: () => {} } }
}

test('kiem_goi gives every blocker, with what this officer still has open from the AI', async () => {
  const { ctx, paths } = fakeCtx({ readings: [{ file_name: 'tk.docx', items: [{}, {}] }] })
  const r = await tools[0].run({}, ctx)
  assert.deepEqual(r.data, { blockers: [{ kind: 'thu-tuc', pending: true, part: 'to-khai', message: '«Tờ khai»: Còn 2 trường AI đọc từ «tk.docx» chưa rà. Hãy rà xong hoặc bỏ lần đọc đó.' }], changed: false })
  assert.equal(r.summary, 'Còn 1 việc trước khi trình.')
  assert.deepEqual(r.sources, [])
  assert.ok(paths.some((p) => p.startsWith('/data/service_readings?') && p.includes('created_by=eq.cv1')))
})

test('kiem_goi says there is nothing to send rather than that nothing is left to do', async () => {
  const r = await tools[0].run({}, fakeCtx().ctx)
  assert.deepEqual([r.data.blockers, r.data.changed, r.summary], [[], false, 'Chưa có thay đổi nào để trình.'])
})

test('kiem_goi counts the failed checks of a changed part', async () => {
  const draft = { identifier: '9.000001', name: 'Thủ tục thử', documentsRequired: [], legislation: [], 'x:fields': [], 'x:steps': [] }
  const r = await tools[0].run({}, fakeCtx({ service: { code: '9.000001', status: 'nhap', jsonld: draft, draft } }).ctx)
  assert.ok(r.data.blockers.length > 0)
  assert.ok(r.data.blockers.every((b) => b.kind === 'thu-tuc'))
  assert.deepEqual([...new Set(r.data.blockers.map((b) => b.part))].sort(), ['giay-to', 'quy-trinh', 'thong-tin'])
  assert.equal(r.data.changed, true)
  assert.equal(r.summary, `Còn ${r.data.blockers.length} việc trước khi trình.`)
})
