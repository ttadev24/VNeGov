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
import Fastify from 'fastify'
import { HttpError } from '../forms.js'
import paperRoutes from './papers.js'

const LIMIT = 10 * 1024 * 1024
const NUMBER = '125/2024/QĐST-HNGĐ'
const PNG = { 'content-type': 'image/png' }
const page = (lines) => ({ width: 800, height: 1000, lines })
const ocrPages = (...pages) => async () => new Response(JSON.stringify({ engine: 'tesseract', pages }))
const modelSays = async () => ({ tool_calls: [{ function: { name: 'doc_fields', arguments: JSON.stringify({ docType: 'quyet-dinh-ly-hon', fields: [{ id: 'number', line: 'p1-l1', value: NUMBER }] }) } }] })

async function build({ fetch = ocrPages(page([{ text: `Số: ${NUMBER}`, box: [10, 20, 300, 30] }])), chat = modelSays } = {}) {
  const calls = []
  const app = Fastify()
  // The parsers index.js registers for raw uploads.
  app.addContentTypeParser(['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'text/plain'], { parseAs: 'buffer', bodyLimit: LIMIT }, (_req, body, done) => done(null, body))
  app.setErrorHandler((err, _req, reply) => reply.code(err.status ?? err.statusCode ?? 500).send({ message: err instanceof HttpError ? err.message : 'loi' }))
  // Papers use the local model; the assistant's chat fails the test if it is reached.
  await app.register(paperRoutes, { gw: async (...call) => { calls.push(call) }, bffToken: async () => 't', chat: async () => { throw new Error('the assistant chat was used') }, localChat: chat, fetch })
  return { app, calls }
}
const post = (app, payload, headers = PNG, query = 'thuTuc=1.001193') => app.inject({ method: 'POST', url: `/public/papers/read?${query}`, headers, payload })

test('reads a paper and returns the fields with their boxes', async () => {
  const { app } = await build()
  const res = await post(app, Buffer.from('png'))
  assert.equal(res.statusCode, 200)
  const body = res.json()
  assert.equal(body.docType, 'quyet-dinh-ly-hon')
  assert.deepEqual(body.fields[0], { id: 'number', label: 'Số', value: NUMBER, lineId: 'p1-l1', page: 1, box: [10, 20, 300, 30] })
  assert.deepEqual(body.pages, [{ width: 800, height: 1000 }])
})

test('a PDF page keeps its preview in the answer', async () => {
  const preview = 'data:image/jpeg;base64,/9j/4AAQ'
  const { app } = await build({ fetch: ocrPages({ ...page([{ text: `Số: ${NUMBER}`, box: [10, 20, 300, 30] }]), preview }) })
  const res = await post(app, Buffer.from('%PDF'), { 'content-type': 'application/pdf' })
  assert.equal(res.statusCode, 200)
  assert.deepEqual(res.json().pages, [{ width: 800, height: 1000, preview }])
})

test('rejects 30 MB with 413', async () => {
  const { app } = await build()
  const res = await post(app, Buffer.alloc(30 * 1024 * 1024))
  assert.equal(res.statusCode, 413)
  assert.match(res.json().message, /quá lớn/)
})

test('rejects text/plain with 415', async () => {
  const { app } = await build()
  const res = await post(app, 'xin chào', { 'content-type': 'text/plain' })
  assert.equal(res.statusCode, 415)
  assert.match(res.json().message, /Chỉ đọc được/)
})

test('rejects a 10-page PDF beyond PAPER_MAX_PAGES with 413 and a Vietnamese message', async () => {
  let asked
  // The service stops at the maxPages it is given, so a file over the limit comes back with limit + 1 pages.
  const fetch = async (url) => { asked = url; return ocrPages(page([{ text: 'a', box: [0, 0, 1, 1] }]), page([{ text: 'b', box: [0, 0, 1, 1] }]), page([{ text: 'c', box: [0, 0, 1, 1] }]))() }
  const { app } = await build({ fetch })
  const res = await post(app, Buffer.from('%PDF-'), { 'content-type': 'application/pdf' })
  assert.match(asked, /maxPages=3$/)
  assert.equal(res.statusCode, 413)
  assert.equal(res.json().message, 'Giấy tờ dài quá 2 trang, hãy chọn tệp ngắn hơn')
})

test('blank image gives 422 "Không đọc được chữ trên ảnh"', async () => {
  const { app } = await build({ fetch: ocrPages(page([])) })
  const res = await post(app, Buffer.from('png'))
  assert.equal(res.statusCode, 422)
  assert.equal(res.json().message, 'Không đọc được chữ trên ảnh')
})

test('OCR disabled gives 503 "Chưa bật đọc giấy tờ"', async () => {
  const before = process.env.OCR_ENABLED
  process.env.OCR_ENABLED = 'false'
  try {
    const { app } = await build({ fetch: async () => assert.fail('the service must not be called') })
    const res = await post(app, Buffer.from('png'))
    assert.equal(res.statusCode, 503)
    assert.equal(res.json().message, 'Chưa bật đọc giấy tờ')
  } finally {
    if (before === undefined) delete process.env.OCR_ENABLED
    else process.env.OCR_ENABLED = before
  }
})

test('refuses a bad or empty procedure code with 400', async () => {
  const { app } = await build()
  assert.equal((await post(app, Buffer.from('png'), PNG, 'thuTuc=a%20b')).statusCode, 400)
  assert.equal((await post(app, Buffer.from('png'), PNG, 'thuTuc=')).statusCode, 400)
  assert.equal((await post(app, Buffer.from('png'), PNG, 'thuTuc=1.001193&thuTuc=1.004873')).statusCode, 400, 'a repeated code is not a code')
})

test('reads a paper with no procedure with no expected type, unless loai names some', async () => {
  const asked = []
  const chat = async (req) => { asked.push(JSON.stringify(req)); return modelSays() }
  const { app } = await build({ chat })
  const res = await post(app, Buffer.from('png'), PNG, 'anh=1')
  assert.equal(res.statusCode, 200)
  assert.equal(res.json().docType, 'quyet-dinh-ly-hon')
  // With no procedure and no loai the model gets the whole catalogue and no hint of which paper is expected.
  assert.match(asked[0], /giay-chung-tu/)
  assert.doesNotMatch(asked[0], /Giấy tờ đang cần/)
  asked.length = 0
  assert.equal((await post(app, Buffer.from('png'), PNG, 'loai=quyet-dinh-ly-hon')).statusCode, 200)
  assert.match(asked[0], /Giấy tờ đang cần thường là một trong: quyet-dinh-ly-hon\./)
})

test('a paper read with no procedure is counted with service_code null and nothing it said', async () => {
  const { app, calls } = await build()
  const res = await post(app, Buffer.from('png'), PNG, 'anh=1')
  assert.equal(res.statusCode, 200)
  assert.equal(calls.length, 1)
  const [, path, init] = calls[0]
  assert.equal(path, '/data/usage_events')
  assert.deepEqual(init.body, { kind: 'doc-giay', service_code: null, ward_code: null })
})

test('nothing is written: the fake gw sees only one POST to /data/usage_events and its body has no field values', async () => {
  const { app, calls } = await build()
  const res = await post(app, Buffer.from('png'))
  assert.equal(res.statusCode, 200)
  assert.equal(res.json().fields[0].value, NUMBER)
  assert.equal(calls.length, 1)
  const [, path, init] = calls[0]
  assert.equal(path, '/data/usage_events')
  assert.equal(init.method, 'POST')
  assert.deepEqual(init.body, { kind: 'doc-giay', service_code: '1.001193', ward_code: null })
  const sent = JSON.stringify(init.body)
  for (const secret of [NUMBER, '125', 'Số:', 'quyet-dinh-ly-hon']) assert.ok(!sent.includes(secret), `the usage event holds ${secret}`)
})
