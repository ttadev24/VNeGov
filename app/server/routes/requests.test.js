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

// The request rows the caller can see (RLS: their own), and every path the route asked for.
async function filing(username, rows) {
  const { buildApp } = await import('../index.js')
  const asked = []
  const gw = async (token, path) => {
    asked.push(path)
    if (path === '/data/requests?select=id') return Array.from({ length: rows }, (_, i) => ({ id: i }))
    return []
  }
  const app = await buildApp({ logger: false, bffToken: async () => 'service', gw, guestLimits: { perIpHour: 60, maxActive: 500, maxCases: 3 },
    verifyUser: async () => ({ token: 'user', username, roles: ['citizen'] }) })
  const r = await app.inject({ method: 'POST', url: '/api/requests', headers: { authorization: 'Bearer x' }, payload: { serviceCode: '1.004873', wardCode: '26740', values: {} } })
  await app.close()
  return { r, asked }
}

test('a guest with three cases cannot file a fourth', async () => {
  const { r } = await filing('khach-ab12cd34', 3)
  assert.equal(r.statusCode, 409)
  assert.equal(r.json().message, 'Phiên khách nộp tối đa 3 hồ sơ')
})

test('a guest with two cases goes on to file', async () => {
  const { r, asked } = await filing('khach-ab12cd34', 2)
  assert.notEqual(r.statusCode, 409)
  assert.ok(asked.length > 1, 'the route went past the count')
})

test('a citizen is never counted', async () => {
  const { r, asked } = await filing('dan.an', 10)
  assert.notEqual(r.statusCode, 409)
  assert.ok(!asked.includes('/data/requests?select=id'))
})
