// SPDX-License-Identifier: Apache-2.0
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as agent from './agent.js'

const fields = [
  { id: 'docType', name: 'Loại giấy', type: 'enum', writable: true, required: true, enumValues: [{ id: 'xe-buyt', name: 'Đi xe buýt' }] },
  { id: 'title', name: 'Mục đích', type: 'string', writable: true, required: true },
  { id: 'copies', name: 'Số bản', type: 'long', writable: true },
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
