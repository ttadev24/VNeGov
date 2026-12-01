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
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { tools } from './form.js'

const BODY = readFileSync(new URL('../../../eval/docs/qt5-khai-sinh-o-gop.docx', import.meta.url))
const SHA = createHash('sha256').update(BODY).digest('hex')
const ANSWER = JSON.stringify({ fields: [
  { id: 'tiepNhan', label: 'Tiếp nhận hồ sơ', type: 'text', required: true, quote: 'Tiếp nhận, kiểm tra hồ sơ, cấp giấy hẹn trả kết quả' },
  { id: 'trinhKy', label: 'Trình ký', type: 'text', required: false, quote: 'Trình ký' },
] })
const FILE = { name: 'to-khai.docx', label: 'Mẫu tờ khai', body: BODY, docKind: 'docx' }
const run = (input, ctx) => tools[0].run(input, ctx)

function fakeCtx({ duringRead = () => {} } = {}) {
  const waiting = []
  const writes = []
  const stored = []
  const progress = []
  const calls = []
  const gw = async (_token, path, { method = 'GET', body } = {}) => {
    if (method !== 'GET') { writes.push({ method, path, body }); return null }
    return path.startsWith('/data/drafts?') ? waiting : []
  }
  const reader = async (_messages, { signal, onContent }) => {
    calls.push(signal)
    onContent(ANSWER)
    duringRead({ waiting })
    return { model: 'fake-model', seconds: 1, promptTokens: 10 }
  }
  const ctx = {
    gw, bffToken: async () => 'svc', putFile: async (key) => { stored.push(key) }, user: { username: 'cv1' }, code: '9.000001',
    files: { get: (id, username) => (id === 'f1' && username === 'cv1' ? FILE : null) }, chat: { reader }, progress: (t) => progress.push(t),
  }
  return { ctx, writes, stored, progress, calls, waiting }
}

test('a file that is no longer held is asked for again', async () => {
  const { ctx, writes, calls } = fakeCtx()
  await assert.rejects(run({ fileId: 'f9' }, ctx), { name: 'ToolError', code: 'file-expired' })
  await assert.rejects(run({ fileId: 'f1' }, { ...ctx, user: { username: 'cv2' } }), { code: 'file-expired' })
  assert.deepEqual([writes, calls], [[], []])
})

test('the reading is stored for the officer who ran it, with every field the model gave', async () => {
  const { ctx, writes, stored, progress } = fakeCtx()
  const r = await run({ fileId: 'f1' }, ctx)
  assert.deepEqual(writes.map((w) => w.method), ['POST', 'PATCH'])
  const row = writes[0].body
  assert.deepEqual([row.service_code, row.kind, row.file_name, row.file_sha256, row.created_by], ['9.000001', 'form', 'to-khai.docx', SHA, 'cv1'])
  assert.deepEqual(stored, [`nguon/${SHA}.docx`])
  assert.deepEqual(r.data, { readingId: row.id, count: 2, items: row.items })
  assert.deepEqual(r.data.items.map((i) => i.value.label), ['Tiếp nhận hồ sơ', 'Trình ký'])
  assert.deepEqual(r.sources, [{ sha256: SHA }])
  assert.equal(r.summary, 'Đã đọc 2 ô cần điền trong tệp «to-khai.docx».')
  assert.deepEqual(progress, ['Đang đọc tệp «to-khai.docx»', 'Đã đọc 1 ô', 'Đã đọc 2 ô'])
})

test('a procedure waiting for the leader is refused before the model is asked', async () => {
  const { ctx, writes, stored, calls, waiting } = fakeCtx()
  waiting.push({ id: 'd1' })
  await assert.rejects(run({ fileId: 'f1' }, ctx), { code: 'in-review' })
  assert.deepEqual([writes, stored, calls], [[], [], []])
})

test('a procedure sent for approval while the model reads gets nothing written', async () => {
  const { ctx, writes, stored } = fakeCtx({ duringRead: ({ waiting }) => waiting.push({ id: 'd1' }) })
  await assert.rejects(run({ fileId: 'f1' }, ctx), { code: 'in-review' })
  assert.deepEqual([writes, stored], [[], []])
})

test('a cancelled run writes nothing', async () => {
  const stop = new AbortController()
  const { ctx, writes, stored } = fakeCtx({ duringRead: () => stop.abort() })
  await assert.rejects(run({ fileId: 'f1' }, { ...ctx, signal: stop.signal }), { name: 'AbortError' })
  assert.deepEqual([writes, stored], [[], []])
})
