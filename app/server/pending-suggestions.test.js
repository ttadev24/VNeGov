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
import { pendingSuggestions } from './pending-suggestions.js'

const CV = { username: 'chuyenvien.an' }
const LD = { username: 'lanhdao.so' }
const READING = { kind: 'form', file_name: 'to-khai.docx', items: [{}, {}, {}], created_by: 'chuyenvien.an' }
const SUGGESTIONS = [{ rules: [{}], created_by: 'chuyenvien.an' }, { rules: [{}, {}], created_by: 'chuyenvien.an' }]

function start() {
  const calls = []
  const gw = async (_t, path) => {
    calls.push(path)
    const owner = /created_by=eq\.([^&]+)/.exec(path)?.[1]
    const rows = path.startsWith('/data/service_readings?') ? [READING] : path.startsWith('/data/rule_suggestions?') ? SUGGESTIONS : null
    if (!rows) throw new Error('Unexpected gateway request: ' + path)
    return rows.filter((r) => r.created_by === decodeURIComponent(owner))
  }
  return { calls, args: { gw, token: 't', code: 'dv.1' } }
}

test('open readings and rule suggestions become blockers', async () => {
  const { args, calls } = start()
  const found = await pendingSuggestions({ ...args, user: CV })
  assert.deepEqual(found, [
    { kind: 'thu-tuc', message: '«Tờ khai»: Còn 3 trường AI đọc từ «to-khai.docx» chưa rà. Hãy rà xong hoặc bỏ lần đọc đó.', pending: true, part: 'to-khai' },
    { kind: 'quy-tac', message: '«Quy tắc»: Còn 3 đề xuất của AI chưa dùng hoặc bỏ.', pending: true, part: 'quy-tac' },
  ])
  const reading = calls.find((p) => p.startsWith('/data/service_readings?'))
  for (const part of ['applied_at=is.null', 'dismissed_at=is.null', 'created_by=eq.chuyenvien.an', 'kind=in.(form,papers,steps)']) assert.ok(reading.includes(part), part)
})

test('an open steps reading says the AI sketched it from the workflow', async () => {
  const gw = async (_t, path) => (path.startsWith('/data/service_readings?') ? [{ kind: 'steps', file_name: null, items: [{}, {}] }] : [])
  assert.deepEqual(await pendingSuggestions({ gw, token: 't', code: 'dv.1', user: CV }), [
    { kind: 'thu-tuc', message: '«Quy trình»: Còn 2 bước AI phác từ quy trình chưa rà. Hãy rà xong hoặc bỏ lần đọc đó.', pending: true, part: 'quy-trinh' },
  ])
})

test("another officer's suggestions do not block", async () => {
  assert.deepEqual(await pendingSuggestions({ ...start().args, user: LD }), [])
})

test('no user, no blocker', async () => {
  const { args, calls } = start()
  assert.deepEqual(await pendingSuggestions(args), [])
  assert.deepEqual(calls, [])
})
