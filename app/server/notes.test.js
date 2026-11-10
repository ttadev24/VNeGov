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
import { missingDocuments, aiNotesHandler } from './notes.js'

const SERVICE = {
  identifier: '1.001193', name: 'Đăng ký khai sinh',
  documentsRequired: [{ name: 'Tờ khai đăng ký khai sinh', required: true }],
  legislation: ['luat-ho-tich-2014/dieu-16', 'nd-123-2015/dieu-2'],
  'x:fields': [
    { id: 'child_name', label: 'Họ tên trẻ', type: 'text', required: true },
    { id: 'birth_file', label: 'Giấy chứng sinh', type: 'file', required: true },
    { id: 'proxy_file', label: 'Văn bản ủy quyền', type: 'file', required: false },
    { id: 'id_file', label: 'Giấy tờ tùy thân', type: 'file', required: true },
  ],
}
const laws = [{ slug: 'luat-ho-tich-2014', number: '60/2014/QH13', title: 'Luật Hộ tịch' }]
const chunks = [
  { source_kind: 'article', source_id: 'luat-ho-tich-2014/dieu-16', text: '60/2014/QH13 Điều 16. Thủ tục đăng ký khai sinh\n1. Người đi đăng ký khai sinh nộp tờ khai và giấy chứng sinh.' },
  { source_kind: 'service', source_id: '1.001193', text: 'Thủ tục: Đăng ký khai sinh (mã 1.001193).\nThời hạn giải quyết: 03 ngày làm việc.' },
]
const log = { info() {}, error() {} }
const job = { id: 'j1', processInstanceId: 'p1' }
const vars = { serviceCode: '1.001193', child_name: 'Nguyễn Văn An', birth_file: 'abc/chung-sinh.pdf', id_file: '' }
const notesCall = (notes) => ({ tool_calls: [{ function: { name: 'notes', arguments: JSON.stringify({ notes }) } }] })

function handler(chat, status = 'xuat-ban') {
  const gw = async (_token, path) => {
    if (path.startsWith('/data/services?')) return status === 'nhap' && path.includes('status=eq.xuat-ban') ? [] : [{ jsonld: SERVICE }]
    if (path.startsWith('/data/laws?')) return laws
    throw new Error(`Unexpected gateway request: ${path}`)
  }
  return aiNotesHandler(log, { gw, bffToken: async () => 'service', retrieve: async () => chunks, chat })
}
const aiNotes = (variables) => {
  assert.deepEqual(variables.map((v) => [v.name, v.type]), [['aiNotes', 'string']])
  return JSON.parse(variables[0].value)
}

test('missingDocuments lists empty required file fields with citation', () => {
  const missing = missingDocuments(SERVICE, { birth_file: 'abc/chung-sinh.pdf', id_file: '  ' }, new Map(laws.map((l) => [l.slug, l])))
  assert.deepEqual(missing, [{
    message: 'Thiếu: Giấy tờ tùy thân',
    citation: { id: 'article:luat-ho-tich-2014/dieu-16', uri: 'http://localhost:8000/id/law/luat-ho-tich-2014/dieu-16', label: 'Luật Hộ tịch 2014, Điều 16' },
  }])
  assert.deepEqual(missingDocuments(SERVICE, { birth_file: 'a', id_file: 'b' }), [])
})

test('aiNotes keeps cited LLM notes after the missing documents', async () => {
  const notes = aiNotes(await handler(async () => notesCall([
    { message: 'Thời hạn giải quyết 03 ngày làm việc.', citations: ['service:1.001193'] },
    { message: 'Cần đối chiếu giấy chứng sinh.', citations: ['[1]'] },
  ]))(job, vars))
  assert.deepEqual(notes.map((n) => [n.message, n.citation.id]), [
    ['Thiếu: Giấy tờ tùy thân', 'article:luat-ho-tich-2014/dieu-16'],
    ['Thời hạn giải quyết 03 ngày làm việc.', 'service:1.001193'],
    ['Cần đối chiếu giấy chứng sinh.', 'article:luat-ho-tich-2014/dieu-16'],
  ])
  assert.equal(notes[1].citation.uri, 'http://localhost:8000/id/service/1.001193')
})

test('a request filed before the procedure was removed still gets its notes', async () => {
  const notes = aiNotes(await handler(async () => { throw new Error('LLM HTTP 500') }, 'nhap')(job, vars))
  assert.deepEqual(notes.map((n) => n.message), ['Thiếu: Giấy tờ tùy thân'])
})

test('aiNotes drops LLM notes with invalid citations', async () => {
  const notes = aiNotes(await handler(async () => notesCall([
    { message: 'Không có căn cứ.', citations: [] },
    { message: 'Căn cứ bịa.', citations: ['article:luat-khac/dieu-1'] },
    { message: 'Thời hạn 15 ngày.', citations: ['service:1.001193'] }, // number not in the cited source
    { message: 'Hồ sơ cần tờ khai.', citations: ['article:luat-ho-tich-2014/dieu-16'] },
    { message: 'Ghi chú thứ năm.', citations: ['service:1.001193'] }, // beyond the 3 notes allowed
  ]))(job, vars))
  assert.deepEqual(notes.map((n) => n.message), ['Thiếu: Giấy tờ tùy thân'])
})

test('aiNotes falls back to missingDocuments when LLM throws', async () => {
  const notes = aiNotes(await handler(async () => { throw new Error('LLM HTTP 500') })(job, vars))
  assert.deepEqual(notes.map((n) => n.message), ['Thiếu: Giấy tờ tùy thân'])
  const garbled = aiNotes(await handler(async () => ({ content: 'xin chào' }))(job, vars))
  assert.deepEqual(garbled.map((n) => n.message), ['Thiếu: Giấy tờ tùy thân'])
})

test('aiNotes retrieves with the law list, so a law that has ended never reaches the prompt', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ embeddings: [[1]] }))
  const rows = [
    { source_kind: 'article', source_id: 'luat-da-het/dieu-1', text: 'LUẬT ĐÃ HẾT HIỆU LỰC' },
    { source_kind: 'article', source_id: 'luat-ho-tich-2014/dieu-16', text: 'LUẬT ĐANG HIỆU LỰC' },
  ]
  const gw = async (_token, path) => {
    if (path.startsWith('/data/services?')) return [{ jsonld: SERVICE }]
    if (path.startsWith('/data/laws?')) return [...laws, { slug: 'luat-da-het', number: '1/2000/QH10', title: 'Luật đã hết', effective_from: '2000-01-01', effective_to: '2000-12-31' }]
    if (path === '/data/rpc/match_chunks') return rows
    throw new Error(`Unexpected gateway request: ${path}`)
  }
  let prompt
  const chat = async (messages) => { prompt = JSON.stringify(messages); return notesCall([]) }
  await aiNotesHandler(log, { gw, bffToken: async () => 'service', chat })(job, vars)
  assert.match(prompt, /LUẬT ĐANG HIỆU LỰC/)
  assert.doesNotMatch(prompt, /LUẬT ĐÃ HẾT HIỆU LỰC/)
})

test('aiNotes retrieves with the law list, so a law not yet in force never reaches the prompt', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ embeddings: [[1]] }))
  const rows = [
    { source_kind: 'article', source_id: 'luat-tuong-lai/dieu-1', text: 'LUẬT CHƯA HIỆU LỰC' },
    { source_kind: 'article', source_id: 'luat-ho-tich-2014/dieu-16', text: 'LUẬT ĐANG HIỆU LỰC' },
  ]
  const gw = async (_token, path) => {
    if (path.startsWith('/data/services?')) return [{ jsonld: SERVICE }]
    if (path.startsWith('/data/laws?')) return [...laws, { slug: 'luat-tuong-lai', number: '99/2999/QH99', title: 'Luật tương lai', effective_from: '2999-01-01' }]
    if (path === '/data/rpc/match_chunks') return rows
    throw new Error(`Unexpected gateway request: ${path}`)
  }
  let prompt
  const chat = async (messages) => { prompt = JSON.stringify(messages); return notesCall([]) }
  await aiNotesHandler(log, { gw, bffToken: async () => 'service', chat })(job, vars)
  assert.match(prompt, /LUẬT ĐANG HIỆU LỰC/)
  assert.doesNotMatch(prompt, /LUẬT CHƯA HIỆU LỰC/)
})
