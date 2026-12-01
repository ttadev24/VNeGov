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
import { versionAt, promoteDueVersions, promoteDueParts } from './versions.js'

const rows = [
  { code: 'a', effective_from: '2026-01-01', jsonld: { v: 1 } },
  { code: 'a', effective_from: '2027-03-01', jsonld: { v: 2 } },
  { code: 'a', effective_from: '2028-01-01', jsonld: { v: 3 } },
]

test('versionAt picks the latest version not after asOf', async () => {
  const gw = async (_svc, path) => {
    const asOf = /effective_from=lte\.([\d-]+)/.exec(path)[1]
    return rows.filter((r) => r.effective_from <= asOf).sort((x, y) => y.effective_from.localeCompare(x.effective_from)).slice(0, 1)
  }
  assert.deepEqual(await versionAt({ gw, code: 'a', asOf: '2027-03-01' }), { jsonld: { v: 2 }, effectiveFrom: '2027-03-01' })
  assert.deepEqual(await versionAt({ gw, code: 'a', asOf: '2027-02-28' }), { jsonld: { v: 1 }, effectiveFrom: '2026-01-01' })
  assert.equal(await versionAt({ gw, code: 'a', asOf: '2025-12-31' }), null)
  await assert.rejects(versionAt({ gw, code: 'a', asOf: 'tomorrow' }), /YYYY-MM-DD/)
})

test('promote publishes a version whose day has come and leaves future ones', async () => {
  const gw = async (_svc, path) => {
    if (path.startsWith('/data/service_versions')) {
      const today = /lte\.([\d-]+)/.exec(path)[1]
      return rows.filter((r) => r.effective_from <= today).sort((x, y) => y.effective_from.localeCompare(x.effective_from))
    }
    return [{ code: 'a', status: 'xuat-ban', jsonld: { v: 1 } }, { code: 'b', status: 'xuat-ban', jsonld: { v: 1 } }]
  }
  const published = []
  const publishFn = async (svc, jsonld, actor, opts) => { published.push([jsonld, actor, typeof opts.sync]) }
  const sync = async () => {}

  assert.deepEqual(await promoteDueVersions({ gw, today: '2027-02-28', sync, publishFn }), [], 'version 2 is still in the future')
  assert.deepEqual(await promoteDueVersions({ gw, today: '2027-03-01', sync, publishFn }), ['a'])
  assert.deepEqual(published, [[{ v: 2 }, 'phien-ban', 'function']], 'the latest due version only, not the future v3')
})

test('promotes a due version even if a draft was saved on its effective day', async () => {
  const gw = async (_svc, path) => path.startsWith('/data/service_versions')
    ? [rows[1]]
    : [{ code: 'a', status: 'xuat-ban', jsonld: { v: 1 }, draft: { v: 'edit' }, updated_at: '2027-03-01T05:00:00Z' }]
  const published = []
  const done = await promoteDueVersions({ gw, today: '2027-03-01', publishFn: async (_s, jsonld) => { published.push(jsonld) } })
  assert.deepEqual(done, ['a'])
  assert.deepEqual(published, [{ v: 2 }])
})

test('does not republish when the running jsonld already equals the latest due version', async () => {
  const gw = async (_svc, path) => path.startsWith('/data/service_versions') ? [rows[1]] : [{ code: 'a', status: 'xuat-ban', jsonld: { v: 2 } }]
  const published = []
  await promoteDueVersions({ gw, today: '2027-03-10', publishFn: async (...a) => { published.push(a) } })
  assert.deepEqual(published, [])
})

test('promote logs a failed publish and goes on with the others', async () => {
  const gw = async (_svc, path) => path.startsWith('/data/service_versions')
    ? [{ code: 'a', effective_from: '2027-03-01', jsonld: { v: 2 } }, { code: 'b', effective_from: '2027-03-01', jsonld: { v: 9 } }]
    : [{ code: 'a', status: 'xuat-ban', jsonld: { v: 1 } }, { code: 'b', status: 'xuat-ban', jsonld: { v: 1 } }]
  const errors = []
  const publishFn = async (_s, jsonld) => { if (jsonld.v === 2) throw new Error('invalid') }
  const done = await promoteDueVersions({ gw, today: '2027-03-01', publishFn, log: { error: (...a) => errors.push(a) } })
  assert.deepEqual(done, ['b'])
  assert.equal(errors.length, 1)
})

test('a due version of a draft-status service is published', async () => {
  const gw = async (_svc, path) => path.startsWith('/data/service_versions') ? [rows[1]] : [{ code: 'a', status: 'nhap', jsonld: { v: 2 } }]
  const published = []
  const done = await promoteDueVersions({ gw, today: '2027-03-10', publishFn: async (_s, jsonld) => { published.push(jsonld) } })
  assert.deepEqual(done, ['a'])
  assert.deepEqual(published, [{ v: 2 }])
})

test('promoteDueParts posts today to the rpc and returns the changed codes', async () => {
  const calls = []
  const gw = async (svc, path, opts) => { calls.push([svc, path, opts]); return { rules: ['1.004873'], workflows: [] } }
  const done = await promoteDueParts({ gw, svc: 'tok', today: '2026-12-01' })
  assert.deepEqual(done, { rules: ['1.004873'], workflows: [] })
  assert.deepEqual(calls, [['tok', '/data/rpc/promote_due_parts', { method: 'POST', body: { p: { today: '2026-12-01' } } }]])
})

test('promoteDueParts logs and returns empty lists when the rpc fails', async () => {
  const errors = []
  const gw = async () => { throw new Error('down') }
  const done = await promoteDueParts({ gw, svc: 'tok', today: '2026-12-01', log: { error: (...a) => errors.push(a) } })
  assert.deepEqual(done, { rules: [], workflows: [] })
  assert.equal(errors.length, 1)
})
