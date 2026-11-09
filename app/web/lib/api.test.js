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
import { apiStream, kc } from './api.js'

test('apiStream hands the caller signal to fetch, so closing the screen stops the request', async (t) => {
  const seen = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    seen.push(options.signal)
    return new Response('{"t":"done"}\n', { status: 200 })
  })
  kc.authenticated = true
  t.mock.method(kc, 'updateToken', async () => true)
  t.after(() => { kc.authenticated = false })
  const controller = new AbortController()
  const lines = []
  await apiStream('/x', { body: new Blob(['a']), signal: controller.signal }, (l) => lines.push(l))
  assert.equal(seen[0], controller.signal)
  assert.deepEqual(lines, [{ t: 'done' }])
})
