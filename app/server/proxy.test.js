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
import { buildApp } from './index.js'

async function ipSeenBy(t, trustProxy) {
  const was = process.env.TRUST_PROXY
  if (trustProxy === undefined) delete process.env.TRUST_PROXY
  else process.env.TRUST_PROXY = trustProxy
  const app = await buildApp({ logger: false, bffToken: async () => 'service' })
  t.after(async () => {
    await app.close()
    if (was === undefined) delete process.env.TRUST_PROXY
    else process.env.TRUST_PROXY = was
  })
  app.get('/ip-seen', async (req) => req.ip)
  const res = await app.inject({ url: '/ip-seen', remoteAddress: '172.18.0.5', headers: { 'x-forwarded-for': '203.0.113.7' } })
  return res.body
}

test('without TRUST_PROXY the client address is the proxy address', async (t) => {
  assert.equal(await ipSeenBy(t, undefined), '172.18.0.5')
})

test('with TRUST_PROXY set to the proxy range the client address is the forwarded one', async (t) => {
  assert.equal(await ipSeenBy(t, '172.16.0.0/12'), '203.0.113.7')
})
