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
import Fastify from 'fastify'
import { HttpError } from '../forms.js'
import paperRoutes, { NOT_PAPER, UNREADABLE, UNKNOWN } from './papers.js'

const LIMIT = 10 * 1024 * 1024
const NUMBER = '125/2024/QĐST-HNGĐ'
const PNG = { 'content-type': 'image/png' }
const page = (lines) => ({ width: 800, height: 1000, lines })
const ocrPages = (...pages) => async () => new Response(JSON.stringify({ engine: 'tesseract', pages }))
const modelSays = async () => ({ tool_calls: [{ function: { name: 'doc_fields', arguments: JSON.stringify({ docType: 'quyet-dinh-ly-hon', fields: [{ id: 'number', line: 'p1-l1', value: NUMBER }] }) } }] })

const visionSays = (args) => async () => ({ tool_calls: [{ function: { name: 'paper_read', arguments: JSON.stringify(args) } }] })
const noServices = { publishedServices: async () => [] }

async function build({ fetch = ocrPages(page([{ text: `Số: ${NUMBER}`, box: [10, 20, 300, 30] }])), chat = modelSays, visionChat = async () => assert.fail('the vision model must not be called'), provider = 'local', catalog = noServices, logger = false, assistant = async () => { throw new Error('the assistant chat was used') }, areaIndex = async () => null } = {}) {
  const calls = []
  const app = Fastify({ logger })
  // The parsers index.js registers for raw uploads.
  app.addContentTypeParser(['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'text/plain'], { parseAs: 'buffer', bodyLimit: LIMIT }, (_req, body, done) => done(null, body))
  app.setErrorHandler((err, _req, reply) => reply.code(err.status ?? err.statusCode ?? 500).send({ message: err instanceof HttpError ? err.message : 'loi' }))
  // Papers use the local model; the assistant's chat fails the test if it is reached.
  await app.register(paperRoutes, { gw: async (...call) => { calls.push(call) }, bffToken: async () => 't', chat: assistant, localChat: chat, areaIndex, visionChat, paperProvider: () => provider, catalog, fetch })
  return { app, calls }
}
const post = (app, payload, headers = PNG, query = 'thuTuc=1.001193') => app.inject({ method: 'POST', url: `/public/papers/read?${query}`, headers, payload })

test('reads a paper and returns the fields with their boxes', async () => {
  const { app } = await build()
  const res = await post(app, Buffer.from('png'))
  assert.equal(res.statusCode, 200)
  const body = res.json()
  assert.equal(body.docType, 'quyet-dinh-ly-hon')
  assert.equal(body.kind, 'paper')
  assert.equal(body.provider, 'local')
  assert.deepEqual(body.fields[0], { id: 'number', label: 'Số', value: NUMBER, checked: true, page: 1, box: [10, 20, 300, 30] })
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

test('a blank photo on the local path is unreadable, not an error', async () => {
  const { app, calls } = await build({ fetch: ocrPages(page([])) })
  const res = await post(app, Buffer.from('png'))
  assert.equal(res.statusCode, 200)
  const body = res.json()
  assert.equal(body.kind, 'unreadable')
  assert.equal(body.message, UNREADABLE)
  assert.equal(body.provider, 'local')
  assert.deepEqual(body.pages, [{ width: 800, height: 1000 }])
  assert.equal(calls.length, 1, 'the reading is counted like any other')
})

test('a paper the local model cannot place is not-paper with the unknown message', async () => {
  const chat = async () => ({ tool_calls: [{ function: { name: 'doc_fields', arguments: JSON.stringify({ docType: 'khong-co', fields: [] }) } }] })
  const { app } = await build({ chat })
  const res = await post(app, Buffer.from('png'))
  assert.equal(res.statusCode, 200)
  assert.deepEqual({ kind: res.json().kind, message: res.json().message }, { kind: 'not-paper', message: UNKNOWN })
})

test('local reading marks every field checked', async () => {
  const lines = [{ text: `Số: ${NUMBER}`, box: [10, 20, 300, 30] }, { text: 'Bị đơn: Nguyễn Văn A', box: [10, 60, 300, 30] }]
  const chat = async () => ({ tool_calls: [{ function: { name: 'doc_fields', arguments: JSON.stringify({ docType: 'quyet-dinh-ly-hon', fields: [{ id: 'number', line: 'p1-l1', value: NUMBER }, { id: 'number', line: 'p1-l2', value: 'khong co tren giay' }] }) } }] })
  const { app } = await build({ fetch: ocrPages(page(lines)), chat })
  const { fields } = (await post(app, Buffer.from('png'))).json()
  assert.ok(fields.length > 0)
  assert.ok(fields.every((f) => f.checked === true && !('lineId' in f)))
})

test('anthropic reading returns not-paper with its message', async () => {
  const { app } = await build({ provider: 'anthropic', fetch: ocrPages(page([])), visionChat: visionSays({ kind: 'not-paper', summary: 'Ảnh một con mèo' }) })
  const res = await post(app, Buffer.from('png'))
  assert.equal(res.statusCode, 200)
  const body = res.json()
  assert.equal(body.kind, 'not-paper')
  assert.equal(body.message, NOT_PAPER)
  assert.equal(body.provider, 'anthropic')
  assert.ok(!('fields' in body))
})

test('anthropic reading of a paper type outside the catalogue gets the unknown message', async () => {
  for (const args of [{ kind: 'paper', docType: 'hoa-don', fields: [] }, { kind: 'paper', fields: [] }]) {
    const { app } = await build({ provider: 'anthropic', fetch: ocrPages(page([])), visionChat: visionSays(args) })
    const body = (await post(app, Buffer.from('png'))).json()
    assert.deepEqual({ kind: body.kind, message: body.message, provider: body.provider }, { kind: 'not-paper', message: UNKNOWN, provider: 'anthropic' }, JSON.stringify(args))
  }
})

test('anthropic reading of any other paper returns giay-to-khac with its printed title and labels', async () => {
  const visionChat = visionSays({ kind: 'paper', docType: 'giay-to-khac', name: 'Biên lai thu phí, lệ phí', summary: 'Một biên lai.', fields: [{ label: 'Số', value: NUMBER, line: 'p1-l1' }, { label: 'Nội dung thu', value: 'Lệ phí' }] })
  const { app } = await build({ provider: 'anthropic', visionChat })
  const body = (await post(app, Buffer.from('png'))).json()
  assert.deepEqual({ kind: body.kind, docType: body.docType, name: body.name, provider: body.provider }, { kind: 'paper', docType: 'giay-to-khac', name: 'Biên lai thu phí, lệ phí', provider: 'anthropic' })
  assert.deepEqual(body.fields.map((f) => [f.id, f.label, f.checked]), [['f1', 'Số', true], ['f2', 'Nội dung thu', false]])
})

test('anthropic reading returns unreadable with its message', async () => {
  const { app } = await build({ provider: 'anthropic', fetch: ocrPages(page([])), visionChat: visionSays({ kind: 'unreadable' }) })
  const body = (await post(app, Buffer.from('png'))).json()
  assert.deepEqual({ kind: body.kind, message: body.message, provider: body.provider }, { kind: 'unreadable', message: UNREADABLE, provider: 'anthropic' })
})

test('anthropic reading keeps the checked flag and never sends a line id', async () => {
  const seen = []
  const visionChat = async (messages, tools, options) => { seen.push(options.toolName); return visionSays({ kind: 'paper', docType: 'quyet-dinh-ly-hon', summary: 'Quyết định ly hôn', fields: [{ id: 'number', value: NUMBER, line: 'p1-l1' }, { id: 'issuer', value: 'Toà án nhân dân Quận 1' }] })() }
  const { app } = await build({ provider: 'anthropic', visionChat })
  const body = (await post(app, Buffer.from('png'))).json()
  assert.deepEqual(seen, ['paper_read'])
  assert.equal(body.kind, 'paper')
  assert.equal(body.provider, 'anthropic')
  assert.equal(body.summary, 'Quyết định ly hôn')
  assert.ok(body.fields.every((f) => !('lineId' in f)))
  assert.deepEqual(body.fields.map((f) => [f.id, f.checked]).sort(), [['issuer', false], ['number', true]])
  assert.deepEqual(body.fields.find((f) => f.id === 'number').box, [10, 20, 300, 30])
})

test('anthropic failure falls back to the local reader', async () => {
  let ocrCalls = 0
  let localCalls = 0
  const fetch = async () => { ocrCalls++; return ocrPages(page([{ text: `Số: ${NUMBER}`, box: [10, 20, 300, 30] }]))() }
  const chat = async () => { localCalls++; return modelSays() }
  const { app } = await build({ provider: 'anthropic', fetch, chat, visionChat: async () => null })
  const res = await post(app, Buffer.from('png'))
  assert.equal(res.statusCode, 200)
  const body = res.json()
  assert.equal(ocrCalls, 1)
  assert.equal(localCalls, 1)
  assert.equal(body.kind, 'paper')
  assert.equal(body.provider, 'local')
  assert.equal(body.fields[0].checked, true)
})

test('anthropic failure on a photo with no text is unreadable and the OCR ran once', async () => {
  let ocrCalls = 0
  const fetch = async () => { ocrCalls++; return ocrPages(page([]))() }
  const { app } = await build({ provider: 'anthropic', fetch, visionChat: async () => null })
  const body = (await post(app, Buffer.from('png'))).json()
  assert.equal(ocrCalls, 1)
  assert.deepEqual({ kind: body.kind, message: body.message, provider: body.provider }, { kind: 'unreadable', message: UNREADABLE, provider: 'local' })
})

test('the vision model is offered the procedure forms of the published services', async () => {
  const service = { identifier: '1.004873', name: 'Cấp Giấy xác nhận tình trạng hôn nhân', 'x:fields': [{ id: 'fullName', label: 'Họ tên', type: 'text', required: true }] }
  let tools
  const visionChat = async (_messages, offered) => { tools = JSON.stringify(offered); return visionSays({ kind: 'unreadable' })() }
  const catalog = { publishedServices: async () => [{ code: '1.004873', jsonld: service }, { code: 'x', jsonld: { identifier: 'x', name: 'y' } }] }
  const { app } = await build({ provider: 'anthropic', fetch: ocrPages(page([])), visionChat, catalog })
  assert.equal((await post(app, Buffer.from('png'))).statusCode, 200)
  assert.match(tools, /to-khai-1\.004873/)
  assert.doesNotMatch(tools, /to-khai-x/)
})

test('the reading never logs a value', async () => {
  const lines = []
  const logger = { level: 'info', stream: { write: (line) => lines.push(line) } }
  const vision = visionSays({ kind: 'paper', docType: 'quyet-dinh-ly-hon', summary: 'Một quyết định', fields: [{ id: 'number', value: NUMBER, line: 'p1-l1' }] })
  for (const provider of ['local', 'anthropic']) {
    const { app } = await build({ provider, logger, visionChat: vision })
    assert.equal((await post(app, Buffer.from('png'))).statusCode, 200)
    await app.close()
  }
  const logged = lines.join('')
  assert.match(logged, /paper read/)
  assert.match(logged, /"checked":1/)
  assert.match(logged, /"provider":"anthropic"/)
  assert.ok(!logged.includes('NUMBER') && !logged.includes(NUMBER) && !logged.includes('125/2024'), 'a value reached the log')
})

test('the reading logs its kind and an unknown type, never the title or a label of a generic paper', async () => {
  const lines = []
  const logger = { level: 'info', stream: { write: (line) => lines.push(line) } }
  const said = [
    { kind: 'paper', docType: 'giay-to-khac', name: 'Hợp đồng thuê nhà Lê Văn Tám', fields: [{ label: 'Bên cho thuê Lê Văn Tám', value: NUMBER, line: 'p1-l1' }] },
    { kind: 'paper', docType: 'hoa-don', fields: [] },
    { kind: 'unreadable' },
  ]
  for (const args of said) {
    const { app } = await build({ provider: 'anthropic', logger, visionChat: visionSays(args) })
    assert.equal((await post(app, Buffer.from('png'))).statusCode, 200)
    await app.close()
  }
  const read = lines.map((l) => JSON.parse(l)).filter((l) => l.msg === 'paper read')
  assert.deepEqual(read.map((l) => [l.kind, l.unknown, l.docType]), [['paper', undefined, 'giay-to-khac'], ['not-paper', true, undefined], ['unreadable', undefined, undefined]])
  const logged = lines.join('')
  assert.ok(!logged.includes('Lê Văn Tám') && !logged.includes('Hợp đồng') && !logged.includes(NUMBER), 'a title, label or value reached the log')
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

const ID_NUMBER = '079185001234'
const cardReading = (source = 'anh-1') => ({ source, docType: 'can-cuoc', fields: [{ id: 'holderName', value: 'TRẦN THỊ BÍCH PHƯỢNG', checked: true }, { id: 'id_number', value: ID_NUMBER, checked: false }] })
const postReply = (app, payload) => app.inject({ method: 'POST', url: '/public/papers/reply', payload })
const replySays = (args) => async () => ({ tool_calls: [{ function: { name: 'paper_reply', arguments: JSON.stringify(args) } }] })

test('reply refuses an unknown docType with 400', async () => {
  const { app } = await build()
  const res = await postReply(app, { message: '', readings: [{ ...cardReading(), docType: 'khong-co' }] })
  assert.equal(res.statusCode, 400)
  assert.match(res.json().message, /Loại giấy/)
})

test('reply answers 503 in Vietnamese when the published procedures cannot be read', async () => {
  const catalog = { publishedServices: async () => { throw Object.assign(new Error('gateway down'), { status: 502 }) } }
  const { app } = await build({ catalog, assistant: replySays({ text: 'Đây là căn cước của bạn.' }) })
  const res = await postReply(app, { readings: [cardReading()] })
  assert.equal(res.statusCode, 503)
  assert.match(res.json().message, /^Chưa kiểm được giấy tờ lúc này/)
})

test('reply refuses 11 readings with 400', async () => {
  const { app } = await build()
  const res = await postReply(app, { readings: Array.from({ length: 11 }, (_, i) => cardReading(`anh-${i + 1}`)) })
  assert.equal(res.statusCode, 400)
})

test('reply refuses a long message, a long value or a bad procedure code with 400', async () => {
  const { app } = await build()
  for (const body of [
    { message: 'a'.repeat(501), readings: [cardReading()] },
    { readings: [{ ...cardReading(), fields: [{ id: 'holderName', value: 'a'.repeat(201), checked: true }] }] },
    { readings: [cardReading()], serviceCode: '1.0048' },
    { readings: [] },
  ]) assert.equal((await postReply(app, body)).statusCode, 400, JSON.stringify(body).slice(0, 80))
})

test('reply answers from the server checks with the assistant model, writes nothing and logs no value', async () => {
  const lines = []
  const logger = { level: 'info', stream: { write: (line) => lines.push(line) } }
  const service = { identifier: '1.004873', name: 'Cấp Giấy xác nhận tình trạng hôn nhân', documentsRequired: [{ name: 'Căn cước', docType: 'can-cuoc' }] }
  const catalog = { publishedServices: async () => [{ code: '1.004873', jsonld: service }] }
  const assistant = replySays({ text: 'Tôi đã đọc căn cước của bạn.', serviceCode: '1.004873', suggestions: ['Căn cước này dùng làm được thủ tục gì?', 'Tôi cần thêm giấy gì?'] })
  const { app, calls } = await build({ logger, catalog, assistant })
  const res = await postReply(app, { message: 'Tôi muốn xin xác nhận độc thân', readings: [cardReading(), { source: 'anh-2', docType: 'to-khai-1.004873', fields: [] }] })
  assert.equal(res.statusCode, 200)
  const body = res.json()
  assert.equal(body.text, 'Tôi đã đọc căn cước của bạn.')
  assert.equal(body.serviceCode, '1.004873')
  assert.deepEqual(body.blocks.at(-1), { type: 'actions', items: [{ kind: 'checklist' }, { kind: 'upload' }] })
  assert.equal(body.suggestions.length, 2)
  assert.equal(calls.length, 0, 'a reply writes nothing, not even a usage event')
  const logged = lines.join('')
  assert.match(logged, /paper reply/)
  assert.match(logged, /"papers":2/)
  assert.match(logged, /"warnings":0/)
  assert.match(logged, /"lead":"model"/)
  assert.ok(!logged.includes('Tôi đã đọc căn cước'), 'the lead is logged as its source, never its text')
  assert.ok(!logged.includes(ID_NUMBER) && !logged.includes('PHƯỢNG') && !logged.includes('độc thân'), 'a value reached the log')
})

test('reply refuses a body past 64 KB with 413 in Vietnamese and takes one past 32 KB', async () => {
  const { app } = await build()
  const big = { readings: [{ ...cardReading(), fields: [{ id: 'holderName', value: 'a'.repeat(70_000), checked: true }] }] }
  const res = await postReply(app, big)
  assert.equal(res.statusCode, 413)
  assert.match(res.json().message, /quá lớn/)
  // Ten papers of 20 fields each at 190 characters: past the old 32 KB, within 64 KB.
  const fields = Array.from({ length: 20 }, (_, i) => ({ id: `f${i}`, value: 'b'.repeat(190), checked: true }))
  const wide = { readings: Array.from({ length: 10 }, (_, i) => ({ ...cardReading(`anh-${i + 1}`), fields })) }
  assert.ok(JSON.stringify(wide).length > 32768 && JSON.stringify(wide).length < 65536)
  assert.equal((await postReply(app, wide)).statusCode, 200)
})

test('reply checks the turn against the papers confirmed before, drops one of an unknown type and keeps ten papers in all', async () => {
  const { app } = await build({ assistant: replySays({ text: 'Đây là giấy của bạn.' }) })
  const older = (source, date, docType = 'giay-khai-sinh') => ({ source, docType, fields: [{ id: 'holderName', value: 'TRẦN THỊ BÍCH PHƯỢNG' }, { id: 'holderBirthDate', value: date }] })
  const turn = { ...cardReading('anh-3'), fields: [...cardReading('anh-3').fields, { id: 'holderBirthDate', value: '14/03/1985', checked: true }] }
  const res = await postReply(app, { readings: [turn], earlier: [older('anh-1', '15/03/1985'), older('anh-2', '15/03/1985', 'khong-co'), older('anh-3', '01/01/2000')] })
  assert.equal(res.statusCode, 200)
  const items = res.json().blocks.find((b) => b.type === 'paper-issues').items
  assert.deepEqual(items.map((i) => [i.a.source, i.b.source]), [['anh-3', 'anh-1']], 'the unknown type is dropped and the turn\'s own anh-3 wins')
  assert.equal((await postReply(app, { readings: [turn], earlier: Array.from({ length: 10 }, (_, i) => older(`anh-${i + 10}`, '15/03/1985')) })).statusCode, 400, 'eleven papers in all')
  for (const earlier of ['x', [{ source: 'anh-1', docType: 'can-cuoc', fields: 'x' }], [null]]) {
    assert.equal((await postReply(app, { readings: [turn], earlier })).statusCode, 400, JSON.stringify(earlier))
  }
})

const diploma = (over = {}) => ({ source: 'anh-2', docType: 'giay-to-khac', name: 'Bằng tốt nghiệp trung học phổ thông', fields: [{ id: 'f1', label: 'Họ và tên', value: 'TRẦN THỊ BÍCH PHƯỢNG', checked: true }], ...over })

test('reply takes a generic paper with its title and labels, and refuses one without them or with them too long', async () => {
  let user
  const assistant = async (messages) => { user = messages[1].content; return replySays({ text: 'Tôi đã đọc bằng của bạn.' })() }
  const { app } = await build({ assistant })
  const res = await postReply(app, { readings: [diploma({ name: '  Bằng tốt nghiệp\ntrung học phổ thông ' })], earlier: [cardReading()] })
  assert.equal(res.statusCode, 200)
  assert.match(user, /ảnh 2, Bằng tốt nghiệp trung học phổ thông: Họ và tên: TRẦN THỊ BÍCH PHƯỢNG/)
  for (const bad of [
    diploma({ name: undefined }), diploma({ name: 'a'.repeat(121) }), diploma({ name: 7 }),
    diploma({ fields: [{ id: 'f1', value: 'x' }] }), diploma({ fields: [{ id: 'f1', label: 'a'.repeat(81), value: 'x' }] }),
  ]) assert.equal((await postReply(app, { readings: [bad] })).statusCode, 400, JSON.stringify(bad).slice(0, 90))
  assert.equal((await postReply(app, { readings: [cardReading()], earlier: [diploma({ name: undefined })] })).statusCode, 400, 'an earlier paper is checked the same way')
})

test('reply refuses a reading with 21 fields with 400', async () => {
  const { app } = await build()
  const fields = Array.from({ length: 21 }, (_, i) => ({ id: `f${i}`, value: 'x', checked: true }))
  assert.equal((await postReply(app, { readings: [{ ...cardReading(), fields }] })).statusCode, 400)
})

test('an unrecognised type is flagged unknown', async () => {
  const unplaced = async () => ({ tool_calls: [{ function: { name: 'doc_fields', arguments: JSON.stringify({ docType: 'khong-co', fields: [] }) } }] })
  for (const options of [{ chat: unplaced }, { provider: 'anthropic', fetch: ocrPages(page([])), visionChat: visionSays({ kind: 'paper', docType: 'hoa-don', fields: [] }) }]) {
    const { app } = await build(options)
    const body = (await post(app, Buffer.from('png'))).json()
    assert.deepEqual([body.kind, body.unknown], ['not-paper', true])
  }
})

test('a picture that is not a paper has no unknown flag', async () => {
  for (const kind of ['not-paper', 'unreadable']) {
    const { app } = await build({ provider: 'anthropic', fetch: ocrPages(page([])), visionChat: visionSays({ kind }) })
    const body = (await post(app, Buffer.from('png'))).json()
    assert.equal(body.kind, kind)
    assert.ok(!('unknown' in body))
  }
})
