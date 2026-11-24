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

// The reader reads its address at import, so it points at a closed port before the app is loaded.
process.env.OLLAMA_URL = 'http://127.0.0.1:9'
delete process.env.ANTHROPIC_API_KEY
const { buildApp } = await import('../index.js')
const { readerConfig } = await import('../readerLlm.js')
const { readMessage } = await import('../readErrors.js')

const H = 'a'.repeat(64)
const ndjson = (body) => body.trim().split('\n').map((l) => JSON.parse(l))
const gw = async (_token, path) => (path.startsWith('/data/workflow_sources?sha256=eq.')
  ? [{ sha256: H, name: 'qt.docx', lines: [{ n: 1, p: 1, text: 'Bước 1 | Tiếp nhận hồ sơ | | Bộ phận một cửa | 1 giờ' }] }]
  : [])

test('without an injected sketchChat the sketch reaches the model and says the AI is down', async (t) => {
  const app = await buildApp({
    logger: false,
    verifyUser: async () => ({ username: 'quantri', roles: ['chuyen-vien-so'], token: 'user' }),
    bffToken: async () => 'service',
    gw,
    putFile: async () => {},
    env: {},
    readerConfig: readerConfig({}),
  })
  t.after(() => app.close())
  const res = await app.inject({
    method: 'POST',
    url: '/api/designer/services/1.000894/workflow/sketch',
    headers: { authorization: 'Bearer quantri', 'content-type': 'application/json' },
    payload: JSON.stringify({ prompt: 'Phác quy trình', sources: [H] }),
  })
  assert.equal(res.statusCode, 200)
  const events = ndjson(res.body)
  assert.equal(events[0].t, 'start')
  assert.equal(events[0].provider, 'ollama')
  assert.deepEqual(events.at(-1), { t: 'error', code: 'ai-unavailable', message: readMessage('ai-unavailable') })
})
