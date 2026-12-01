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
import { tools } from './rules.js'

const A1 = 'luat-ho-tich-2014/dieu-16'
const A2 = 'luat-ho-tich-2014/dieu-17'
const TEXT = 'Người đi đăng ký khai sinh phải nộp tờ khai theo mẫu quy định.'
const SERVICE = { name: 'Đăng ký khai sinh', documentsRequired: [{ key: 'to-khai', name: 'Tờ khai', required: true }] }
const FACT = { id: 'cuTru', question: 'Nơi cư trú?', options: [{ value: 'trong', label: 'Trong' }, { value: 'ngoai', label: 'Ngoài' }] }
const RULE = { when: { any: [{ fact: 'cuTru', in: ['ngoai'] }] }, then: [{ op: 'note', text: 'Mang theo giấy xác nhận cư trú' }], quote: TEXT }
const KEPT = { when: RULE.when, then: RULE.then, basis: { article: A1, quote: TEXT } }
const run = (ctx, articles = [A1, A2]) => tools[0].run({ articles }, ctx)

function fakeCtx({ draftRules = { facts: [FACT], rules: [] }, live = null, fail, duringModel = () => {} } = {}) {
  const waiting = []
  const writes = []
  const calls = []
  const gw = async (_token, path, { method = 'GET', body } = {}) => {
    if (method !== 'GET') { writes.push({ method, path, body }); return null }
    if (path.startsWith('/data/drafts?kind=eq.quy-tac')) return draftRules ? [{ body: draftRules }] : []
    if (path.startsWith('/data/drafts?')) return waiting
    if (path.startsWith('/data/service_rules?')) return live ? [{ body: live }] : []
    if (path.startsWith('/data/services?')) return [{ jsonld: SERVICE, draft: null }]
    if (path.startsWith('/data/law_articles?')) return [A1, A2].filter((id) => path.includes(encodeURIComponent(id))).map((id) => ({ id, text: TEXT }))
    throw new Error(`unexpected ${path}`)
  }
  // The first article gets one rule, any other none.
  const local = async (messages, offered, options) => {
    calls.push({ messages, offered, options })
    if (fail) throw fail
    duringModel(waiting)
    const rules = messages[1].content.includes(`Điều luật ${A1}:`) ? [RULE] : []
    return { tool_calls: [{ function: { name: 'de_xuat_quy_tac', arguments: JSON.stringify({ rules }) } }] }
  }
  const ctx = { gw, bffToken: async () => 'svc', user: { username: 'cv1' }, code: '9.000001', chat: { local }, progress: () => {} }
  return { ctx, writes, calls, waiting }
}

test('one row of suggestions for each article that has some, under the officer who ran it', async () => {
  const { ctx, writes, calls } = fakeCtx()
  const r = await run(ctx, [A1, A2, 'khong-co/dieu-1'])
  assert.equal(calls.length, 2)
  const posts = writes.filter((w) => w.method === 'POST')
  assert.deepEqual(posts.map((w) => w.body), [{ service_code: '9.000001', created_by: 'cv1', article: A1, rules: [KEPT], source: '', option: null }])
  // As the suggest route does: an empty answer removes what an earlier one left for that article.
  assert.deepEqual(writes.filter((w) => w.method === 'DELETE').map((w) => w.path.includes(`article=eq.${encodeURIComponent(A2)}`)), [true])
  assert.deepEqual(r.data, { byArticle: { [A1]: [KEPT], [A2]: [] } })
  assert.deepEqual(r.sources, [{ article: A1 }, { article: A2 }])
  assert.equal(r.summary, 'Đề xuất 1 quy tắc từ 2 Điều luật.')
})

test('the questions come from the open rule draft, else from the rules in force', async () => {
  const live = fakeCtx({ draftRules: null, live: { facts: [FACT], rules: [] } })
  assert.deepEqual((await run(live.ctx, [A1])).data.byArticle[A1], [KEPT])
  const none = fakeCtx({ draftRules: { facts: [], rules: [] }, live: { facts: [FACT], rules: [] } })
  assert.deepEqual((await run(none.ctx, [A1])).data.byArticle[A1], [])
})

test('at most three articles are read', async () => {
  const { ctx, calls } = fakeCtx()
  await run(ctx, [A1, A2, 'x/dieu-1', A1, 'x/dieu-2', 'x/dieu-3'])
  assert.equal(calls.length, 2)
})

test('a procedure waiting for the leader is refused, before the model or while it works', async () => {
  const before = fakeCtx()
  before.waiting.push({ id: 'w' })
  await assert.rejects(run(before.ctx), { code: 'in-review' })
  assert.deepEqual([before.writes, before.calls], [[], []])
  const during = fakeCtx({ duringModel: (waiting) => waiting.push({ id: 'w' }) })
  await assert.rejects(run(during.ctx), { code: 'in-review' })
  assert.deepEqual(during.writes, [])
})

test('a cancelled run reaches the model, stores nothing and ends as a cancel', async () => {
  const stop = new AbortController()
  const { ctx, writes, calls } = fakeCtx({ duringModel: () => stop.abort() })
  await assert.rejects(run({ ...ctx, signal: stop.signal }), { name: 'AbortError' })
  assert.equal(calls[0].options.signal, stop.signal)
  assert.deepEqual(writes, [])
})

test('the cap on the answer reaches the model together with the signal of the run', async () => {
  const stop = new AbortController()
  const { ctx, calls } = fakeCtx()
  await run({ ...ctx, signal: stop.signal }, [A1])
  assert.deepEqual([calls[0].options.maxTokens, calls[0].options.signal], [1024, stop.signal])
})

test('a model that cannot be reached is an error, never an empty answer that clears the suggestions', async () => {
  const { ctx, writes } = fakeCtx({ fail: new Error('down') })
  await assert.rejects(run(ctx), { status: 502 })
  assert.deepEqual(writes, [])
})
