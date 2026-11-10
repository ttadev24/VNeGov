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

const fields = [
  { id: 'docType', name: 'Loại giấy', type: 'enum', writable: true, required: true, enumValues: [{ id: 'xe-buyt', name: 'Đi xe buýt' }] },
  { id: 'title', name: 'Mục đích', type: 'string', writable: true, required: true },
  { id: 'copies', name: 'Số bản', type: 'long', writable: true },
  { id: 'born', name: 'Ngày sinh', type: 'date', writable: true },
  { id: 'attachment', name: 'Tệp', type: 'string', writable: true },
  { id: 'initiator', name: 'Người gửi', type: 'string', writable: false },
]

function respond(t, name, value) {
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({
    choices: [{ message: { tool_calls: [{ function: { name, arguments: JSON.stringify(value) } }] } }],
  })))
}

test('draft keeps known fields only, without forcing unknown required answers', async (t) => {
  let sent
  t.mock.method(globalThis, 'fetch', async (_url, opts) => {
    sent = JSON.parse(opts.body)
    return new Response(JSON.stringify({ choices: [{ message: { tool_calls: [{ function: {
      name: 'fill_form', arguments: JSON.stringify({ title: ' Đi xe buýt ', attachment: 'invented', initiator: 'other', extra: 'x' }),
    } }] } }] }))
  })
  assert.deepEqual(await agent.draftForm('Giấy xác nhận', fields, 'Đi xe buýt'), { title: 'Đi xe buýt' })
  assert.deepEqual(sent.tools[0].function.parameters.required, [])
})

test('draft rejects a wrong tool instead of applying its arguments', async (t) => {
  respond(t, 'approve_request', { title: 'Đi xe buýt' })
  await assert.rejects(agent.draftForm('Giấy xác nhận', fields, 'Đi xe buýt'), { status: 422 })
})

test('draft rejects invalid model field types and enum values', async (t) => {
  for (const invalid of [{ docType: 'unknown' }, { title: { text: 'x' } }, { copies: 1.5 }, { copies: '2' }, { title: 'x'.repeat(2001) }]) {
    respond(t, 'fill_form', invalid)
    await assert.rejects(agent.draftForm('Giấy xác nhận', fields, 'Đi xe buýt'), { status: 422 })
    t.mock.restoreAll()
  }
})

test('malformed model JSON is a user-safe draft error', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({ choices: [{ message: { tool_calls: [
    { function: { name: 'fill_form', arguments: '{broken' } },
  ] } }] })))
  await assert.rejects(agent.draftForm('Giấy xác nhận', fields, 'Đi xe buýt'), { status: 422 })
})

test('draft reports unavailable model without leaking transport errors', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('private upstream address') })
  await assert.rejects(agent.draftForm('Giấy xác nhận', fields, 'Đi xe buýt'), (e) => e.status === 503 && !e.message.includes('private'))
})

test('draft turns dd/mm/yyyy dates into yyyy-mm-dd and leaves unreadable ones blank', async (t) => {
  for (const [given, expected] of [['01/10/2026', '2026-10-01'], ['1/2/2026', '2026-02-01'], ['05-11-2026', '2026-11-05'], ['2026-10-01', '2026-10-01'], ['30/02/2026', undefined], ['tháng 10', undefined]]) {
    respond(t, 'fill_form', { title: 'x', born: given })
    const draft = await agent.draftForm('Giấy xác nhận', fields, 'Đi xe buýt')
    assert.equal(draft.born, expected, given)
    assert.equal(draft.title, 'x')
    t.mock.restoreAll()
  }
})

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
