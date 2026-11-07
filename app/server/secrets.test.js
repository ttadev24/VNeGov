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
import { appSecret, loadAppSecrets } from './secrets.js'
import { bffToken } from './platform.js'

const baoWith = (entry) => ({ kvGet: async (path) => (path === 'app/bff' ? entry : null) })

// Runs first: the module holds state once a load succeeds.
test('appSecret before loading throws instead of falling back to the environment', () => {
  process.env.BFF_CLIENT_SECRET = 'from-env'
  assert.throws(() => appSecret('bffClientSecret'), { message: 'Bí mật của app chưa được nạp từ OpenBao' })
})

test('a missing app/bff entry fails loading with the KV path in the message', async () => {
  await assert.rejects(loadAppSecrets(baoWith(null)), /app\/bff/)
  await assert.rejects(loadAppSecrets(baoWith({ data: {}, version: 1 })), /app\/bff/)
  assert.throws(() => appSecret('bffClientSecret'), /chưa được nạp/)
})

test('bffToken uses the secret read from OpenBao even when BFF_CLIENT_SECRET is set', async () => {
  process.env.BFF_CLIENT_SECRET = 'from-env'
  await loadAppSecrets(baoWith({ data: { client_secret: 'from-bao' }, version: 1 }))
  const realFetch = globalThis.fetch
  let sent
  globalThis.fetch = async (_url, init) => {
    sent = init.body
    return Response.json({ access_token: 't', expires_in: 300 })
  }
  try {
    assert.equal(await bffToken(), 't')
  } finally {
    globalThis.fetch = realFetch
  }
  assert.equal(sent.get('client_secret'), 'from-bao')
})
