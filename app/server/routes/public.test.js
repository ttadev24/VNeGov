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
import { readFileSync } from 'node:fs'
import { buildApp } from '../index.js'

const rules = JSON.parse(readFileSync(new URL('../../data/rules/1.004873.json', import.meta.url), 'utf8'))
const CHUNK = { source_kind: 'service', source_id: '1.004873', text: 'Thủ tục: Cấp Giấy xác nhận tình trạng hôn nhân (mã 1.004873).\nThời hạn giải quyết: 03 ngày làm việc.' }
const answerCall = { tool_calls: [{ function: { name: 'answer', arguments: JSON.stringify({ text: 'Cần tờ khai.', citations: ['service:1.004873'] }) } }] }

// A fake platform: the lists the answerer loads, the rules of one procedure, and a usage_events table that can be made to fail.
async function start(t, { usageFails = false, ruleBody = rules, chat = async () => answerCall } = {}) {
  const usage = []
  const app = await buildApp({
    logger: false,
    bffToken: async () => 'service',
    gw: async (_token, path, opts = {}) => {
      if (path.startsWith('/data/usage_events')) {
        usage.push(opts.body)
        if (usageFails) throw new Error('write refused')
        return null
      }
      if (path.startsWith('/data/areas')) return [{ code: '26740', name: 'Phường Sài Gòn' }]
      if (path.startsWith('/data/legacy_areas')) return []
      if (path.startsWith('/data/laws')) return [{ slug: 'x', number: '1/2000/QH10', title: 'Luật' }]
      if (path.startsWith('/data/service_rules')) return ruleBody ? [{ body: ruleBody }] : []
      return []
    },
    retrieve: async () => [CHUNK],
    chat,
  })
  t.after(() => app.close())
  return { app, usage, ask: (payload) => app.inject({ method: 'POST', url: '/public/ask', payload }) }
}

test('facts with 11 keys is rejected 400', async (t) => {
  const { ask } = await start(t)
  const facts = Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`f${i}`, 'a']))
  assert.equal((await ask({ question: 'cần gì?', facts })).statusCode, 400)
  assert.equal((await ask({ question: 'cần gì?', facts: { a: 'x'.repeat(61) } })).statusCode, 400)
  assert.equal((await ask({ question: 'cần gì?', serviceCode: 'abc' })).statusCode, 400)
  assert.equal((await ask({ question: 'cần gì?', clarifyRounds: 3 })).statusCode, 400)
})

test('usage event write failure does not fail the answer', async (t) => {
  const { ask, usage } = await start(t, { usageFails: true, ruleBody: null })
  const r = await ask({ question: 'cần gì?' })
  assert.equal(r.statusCode, 200)
  assert.equal(r.json().kind, 'answer')
  assert.ok(Array.isArray(r.json().blocks))
  assert.deepEqual(usage[0].map((row) => row.kind), ['hoi', 'tra-loi-ngay'])
})

test('a rule question is answered as clarify and counted as hoi-lai, without the question text', async (t) => {
  const { ask, usage } = await start(t, { chat: async () => { throw new Error('the LLM must not be called') } })
  const r = await ask({ question: 'cần gì?', serviceCode: '1.004873' })
  assert.equal(r.statusCode, 200)
  assert.equal(r.json().kind, 'clarify')
  assert.deepEqual(usage[0].map((row) => row.kind), ['hoi', 'hoi-lai'])
  assert.ok(!JSON.stringify(usage).includes('cần gì'))
  const again = await ask({ question: 'cần gì?', serviceCode: '1.004873', facts: { 'tinh-trang-truoc': 'chua' }, clarifyRounds: 1 })
  assert.equal(again.json().fact, 'cap-lai')
  assert.deepEqual(usage[1].map((row) => row.kind), ['hoi-lai'])
})
