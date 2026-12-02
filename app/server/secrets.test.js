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
import { loadSecrets } from './secrets.js'

const vaultWith = (data) => ({ read: async (path) => (path === 'kv/data/app' && data ? { data: { data } } : null) })
const FULL = { bff_client_secret: 'bff', s3_access_key: 'key', s3_secret_key: 'secret' }

test('the three secrets are read from kv/app', async () => {
  assert.deepEqual(await loadSecrets(vaultWith(FULL)), { bffClientSecret: 'bff', s3AccessKey: 'key', s3SecretKey: 'secret', guestClientSecret: null })
})

test('a missing secret is named in the error, never its value', async () => {
  await assert.rejects(loadSecrets(vaultWith({ ...FULL, s3_secret_key: '' })), /s3_secret_key/)
  await assert.rejects(loadSecrets(vaultWith({ bff_client_secret: 'bff' })), (e) => /s3_access_key/.test(e.message) && !e.message.includes('bff'))
  await assert.rejects(loadSecrets(vaultWith(null)), /bff_client_secret/)
})

test('the vnegov-guest client secret is read when kv/app has it, and is optional', async () => {
  assert.equal((await loadSecrets(vaultWith({ ...FULL, guest_client_secret: 'g' }))).guestClientSecret, 'g')
  assert.equal((await loadSecrets(vaultWith(FULL))).guestClientSecret, null)
  await assert.rejects(loadSecrets(vaultWith({ s3_access_key: 'key', s3_secret_key: 'secret', guest_client_secret: 'g' })), /bff_client_secret/)
})
