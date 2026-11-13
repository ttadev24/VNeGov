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
import * as agent from './agent.js'

test('LLM_REASONING_EFFORT is sent when set and left out otherwise', async (t) => {
  const bodies = []
  t.mock.method(globalThis, 'fetch', async (_url, opts) => {
    bodies.push(JSON.parse(opts.body))
    return new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }))
  })
  const was = process.env.LLM_REASONING_EFFORT
  t.after(() => { if (was === undefined) delete process.env.LLM_REASONING_EFFORT; else process.env.LLM_REASONING_EFFORT = was })
  delete process.env.LLM_REASONING_EFFORT
  await agent.chat([{ role: 'user', content: 'x' }])
  process.env.LLM_REASONING_EFFORT = 'none'
  await agent.chat([{ role: 'user', content: 'x' }])
  assert.deepEqual(bodies.map((b) => b.reasoning_effort), [undefined, 'none'])
})

test('chat sends temperature 0.2 and no seed by default, and the sampling options a caller gives', async (t) => {
  const bodies = []
  t.mock.method(globalThis, 'fetch', async (_url, opts) => {
    bodies.push(JSON.parse(opts.body))
    return new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }))
  })
  await agent.chat([{ role: 'user', content: 'x' }], [])
  await agent.chat([{ role: 'user', content: 'x' }], [], { temperature: 0, seed: 7, signal: AbortSignal.timeout(1000) })
  assert.deepEqual(bodies.map((b) => [b.temperature, b.seed]), [[0.2, undefined], [0, 7]])
  assert.equal(bodies[1].signal, undefined)
})
