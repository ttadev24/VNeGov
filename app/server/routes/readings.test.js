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
import { request } from 'node:http'
import { Writable } from 'node:stream'
import { buildApp } from '../index.js'
import { HttpError } from '../forms.js'
import { readerConfig } from '../readerLlm.js'
import { ReadError } from '../readErrors.js'

const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const PDF = 'application/pdf'
const sample = (name) => readFileSync(new URL(`../../eval/docs/${name}`, import.meta.url))
const QT5 = sample('qt5-khai-sinh-o-gop.docx')
const SCAN = sample('edge-scan.pdf')
const ndjson = (body) => body.trim().split('\n').map((l) => JSON.parse(l))
const pause = (ms) => new Promise((resolve) => { setTimeout(resolve, ms) })
const URL_FLOW = '/api/designer/services/2.000528/readings?kind=flow'

// Steps of qt5-khai-sinh-o-gop.docx, quoted word for word from its table.
const STEPS = [
  { ma: 'tiep-nhan', ten: 'Tiếp nhận hồ sơ', vai: 'mot-cua', so_gio: 1, quote: 'Tiếp nhận, kiểm tra hồ sơ, cấp giấy hẹn trả kết quả' },
  { ma: 'tham-dinh', ten: 'Thẩm định hồ sơ', vai: 'cong-chuc', so_gio: 2, quote: 'Thẩm định hồ sơ, đối chiếu Giấy chứng sinh và giấy tờ của cha, mẹ' },
  { ma: 'cap-nhat', ten: 'Cập nhật phần mềm hộ tịch', vai: 'cong-chuc', so_gio: 1, quote: 'Cập nhật Phần mềm đăng ký, quản lý hộ tịch điện tử dùng chung, in Giấy khai sinh' },
  { ma: 'trinh-ky', ten: 'Trình ký', vai: 'cong-chuc', so_gio: 0.5, quote: 'Trình ký' },
  { ma: 'ky', ten: 'Ký giấy khai sinh', vai: 'lanh-dao', so_gio: 2, quote: 'Ký Giấy khai sinh' },
  { ma: 'tra-ket-qua', ten: 'Trả kết quả', vai: 'mot-cua', so_gio: 1, quote: 'Trả kết quả, thu phí cấp bản sao (nếu có)' },
]
const GOOD = JSON.stringify({ buoc: STEPS })
const abortError = () => new DOMException('Aborted', 'AbortError')

/**
 * A readerChat that streams `answer` in small chunks, like the real one. A behaviour per call (else the last one):
 * { answer, gate, throwAfter }. `gate` is awaited before streaming; an aborted signal rejects with AbortError.
 */
function fakeChat(behaviours = [{ answer: GOOD }]) {
  const calls = []
  let called
  const firstCall = new Promise((resolve) => { called = resolve })
  const chat = async (messages, { signal, onContent }) => {
    const b = behaviours[Math.min(calls.length, behaviours.length - 1)]
    const call = { messages, signal }
    calls.push(call)
    called(call)
    if (b.gate) await Promise.race([b.gate, new Promise((_, reject) => signal.addEventListener('abort', () => reject(abortError()), { once: true }))])
    for (let i = 0; i < b.answer.length; i += 7) {
      if (signal?.aborted) throw abortError()
      onContent(b.answer.slice(i, i + 7))
      await new Promise(setImmediate)
    }
    if (b.throwAfter) throw b.throwAfter
    return { content: b.answer, model: 'fake-model', seconds: 1.5, promptTokens: 321, evalTokens: 99, doneReason: 'stop' }
  }
  return { chat, calls, firstCall }
}

/** Rows by table; reads filter on `col=eq.value`. A POST appends, unless `failPost` is set. */
function fakeGateway(tables, { failPost = false } = {}) {
  const gw = async (_token, path, opts = {}) => {
    const method = opts.method ?? 'GET'
    const [, table, query] = /^\/data\/(\w+)\??(.*)$/.exec(path)
    tables[table] ??= []
    if (method === 'POST') {
      if (failPost) throw Object.assign(new HttpError(502, 'Nền tảng từ chối yêu cầu'), { detail: 'POST -> 500' })
      tables[table].push(structuredClone(opts.body))
      return null
    }
    const filters = query.split('&').map((q) => q.split('=eq.')).filter((f) => f.length === 2).map(([k, v]) => [k, decodeURIComponent(v)])
    const hits = tables[table].filter((row) => filters.every(([k, v]) => String(row[k]) === v))
    if (method === 'PATCH') hits.forEach((r) => Object.assign(r, opts.body))
    return hits
  }
  return gw
}

// The bearer token is the username; "dan" is a citizen, everyone else a designer.
async function setup(t, { chat = fakeChat().chat, config = {}, failPost = false, logger = false } = {}) {
  const tables = { service_readings: [] }
  const app = await buildApp({
    logger,
    verifyUser: async (header) => {
      if (!header) throw new HttpError(401, 'Chưa đăng nhập')
      const username = header.replace('Bearer ', '')
      return { username, roles: username === 'dan' ? ['citizen'] : ['designer'], token: 'user' }
    },
    bffToken: async () => 'service',
    gw: fakeGateway(tables, { failPost }),
    readerChat: chat,
    readerConfig: { ...readerConfig({}), ...config },
  })
  t.after(() => app.close())
  const read = ({ user = 'quantri', url = URL_FLOW, body = QT5, type = DOCX, headers = {} } = {}) =>
    app.inject({ method: 'POST', url, headers: { authorization: `Bearer ${user}`, 'content-type': type, ...headers }, payload: body })
  return { app, read, rows: tables.service_readings }
}

test('a Word procedure streams its text first, then each item, then done, and records the reading', async (t) => {
  const { read, rows } = await setup(t)
  const res = await read({ headers: { 'x-file-name': encodeURIComponent('Quy\u0007 trình khai sinh.docx') } })
  assert.equal(res.statusCode, 200)
  assert.match(res.headers['content-type'], /^application\/x-ndjson/)
  assert.equal(res.headers['cache-control'], 'no-store')
  assert.equal(res.headers['x-accel-buffering'], 'no')
  const events = ndjson(res.body)
  const [text, ...rest] = events
  const done = rest.pop()
  assert.equal(text.t, 'text')
  assert.match(text.id, /^[0-9a-f-]{36}$/)
  assert.equal(text.name, 'Quy trình khai sinh.docx')
  assert.equal(text.pages, 1)
  assert.ok(text.lines.some((l) => l.text.startsWith('5 | Ký Giấy khai sinh')))
  assert.equal(text.chars, text.lines.map((l) => l.text).join('\n').length)
  assert.ok(rest.length >= STEPS.length && rest.every((e) => e.t === 'item'))
  assert.deepEqual(done, { t: 'done', model: 'fake-model', seconds: 1.5, promptTokens: 321, count: STEPS.length })

  assert.equal(rows.length, 1)
  const [row] = rows
  assert.equal(row.id, text.id)
  assert.match(row.file_sha256, /^[0-9a-f]{64}$/)
  assert.deepEqual([row.service_code, row.kind, row.created_by, row.model, row.file_name, row.file_bytes, row.pages, row.chars],
    ['2.000528', 'flow', 'quantri', 'fake-model', 'Quy trình khai sinh.docx', QT5.length, 1, text.chars])
  assert.deepEqual(row.lines, text.lines)
  // The row keeps each item as it was last sent.
  const last = new Map(rest.map(({ t: _, ...item }) => [item.key, item]))
  assert.deepEqual(row.items, [...last.values()])
})

test('a file name header is optional and never longer than 120 characters', async (t) => {
  const { read } = await setup(t)
  assert.equal(ndjson((await read()).body)[0].name, 'tai-lieu')
  // A malformed escape keeps the raw header.
  const raw = `%ZZ${'a'.repeat(200)}`
  assert.equal(ndjson((await read({ headers: { 'x-file-name': raw } })).body)[0].name, raw.slice(0, 120))
  assert.equal(ndjson((await read({ headers: { 'x-file-name': encodeURIComponent('\u0001\u0002') } })).body)[0].name, 'tai-lieu')
})

test('a scanned PDF answers 200 with one no-text error and records nothing', async (t) => {
  const { chat, calls } = fakeChat()
  const { read, rows } = await setup(t, { chat })
  const res = await read({ body: SCAN, type: PDF })
  assert.equal(res.statusCode, 200)
  const events = ndjson(res.body)
  assert.equal(events.length, 1)
  assert.equal(events[0].t, 'error')
  assert.equal(events[0].code, 'no-text')
  assert.equal(events[0].message, new ReadError('no-text').message)
  assert.deepEqual([rows.length, calls.length], [0, 0])
})

test('text longer than READER_MAX_CHARS is refused after the text line, without calling the model', async (t) => {
  const { chat, calls } = fakeChat()
  const { read, rows } = await setup(t, { chat, config: { maxChars: 100 } })
  const events = ndjson((await read()).body)
  assert.deepEqual(events.map((e) => e.t), ['text', 'error'])
  assert.equal(events[1].code, 'too-long')
  assert.equal(events[1].message, new ReadError('too-long', { chars: events[0].chars, max: 100 }).message)
  assert.deepEqual([rows.length, calls.length], [0, 0])
})

test('a model overflow after two items ends with an error, no done and no row', async (t) => {
  const prefix = `{"buoc":[${JSON.stringify(STEPS[0])},${JSON.stringify(STEPS[1])},{"ma":`
  const { chat } = fakeChat([{ answer: prefix, throwAfter: new ReadError('too-long') }])
  const { read, rows } = await setup(t, { chat })
  const events = ndjson((await read()).body)
  assert.equal(events[0].t, 'text')
  assert.ok(events.filter((e) => e.t === 'item').length >= 2)
  assert.deepEqual(events.at(-1), { t: 'error', code: 'too-long', message: new ReadError('too-long').message })
  assert.ok(!events.some((e) => e.t === 'done'))
  assert.equal(rows.length, 0)
})

test('an unknown failure is reader-failed, and the log has neither its message nor the document', async (t) => {
  const logged = []
  const stream = new Writable({ write(chunk, _enc, cb) { logged.push(chunk.toString()); cb() } })
  const { chat } = fakeChat([{ answer: GOOD.slice(0, 40), throwAfter: new Error('Tiếp nhận, kiểm tra hồ sơ') }])
  const { read, rows } = await setup(t, { chat, logger: { level: 'error', stream } })
  const events = ndjson((await read()).body)
  assert.deepEqual(events.at(-1), { t: 'error', code: 'reader-failed', message: new ReadError('reader-failed').message })
  assert.equal(rows.length, 0)
  assert.ok(logged.length > 0)
  assert.ok(!logged.join('').includes('Tiếp nhận'))
})

test('a failed audit insert sends reader-failed instead of done', async (t) => {
  const { read, rows } = await setup(t, { failPost: true })
  const events = ndjson((await read()).body)
  assert.equal(events.at(-1).code, 'reader-failed')
  assert.ok(!events.some((e) => e.t === 'done'))
  assert.equal(rows.length, 0)
})

test('requests that cannot be read are refused with an HTTP status before the stream starts', async (t) => {
  const { read } = await setup(t)
  const cases = [
    [{ user: 'dan' }, 403],
    [{ url: '/api/designer/services/XY/readings?kind=flow' }, 404],
    [{ url: '/api/designer/services/2.000528/readings?kind=abc' }, 400],
    [{ url: '/api/designer/services/2.000528/readings' }, 400],
    [{ body: { a: 1 }, type: 'application/json' }, 415],
    [{ body: 'văn bản', type: 'text/plain' }, 415],
    [{ body: Buffer.from('%PDF-1.7 giả'), type: DOCX }, 415],
    [{ body: QT5, type: PDF }, 415],
    [{ body: Buffer.alloc(0), type: PDF }, 400],
    [{ body: Buffer.alloc(10 * 1024 * 1024 + 1), type: PDF }, 413],
    [{ body: Buffer.alloc(10 * 1024 * 1024 + 1), type: DOCX }, 413],
  ]
  // A designer per case, so the six-a-minute limit is not what answers.
  for (const [i, [opts, status]] of cases.entries()) {
    const res = await read({ user: `thiet-ke-${i}`, ...opts })
    assert.equal(res.statusCode, status, `${JSON.stringify({ ...opts, body: undefined })} -> ${res.body}`)
    assert.equal(typeof res.json().message, 'string')
  }
})

test('the citizen upload route does not take Word files', async (t) => {
  const { app } = await setup(t)
  const res = await app.inject({ method: 'POST', url: '/api/files', headers: { authorization: 'Bearer dan', 'content-type': DOCX }, payload: QT5 })
  assert.equal(res.statusCode, 415)
})

test('one reading at a time per designer: a second one is 409, another designer still reads', async (t) => {
  let open
  const gate = new Promise((resolve) => { open = resolve })
  const { chat, firstCall } = fakeChat([{ answer: GOOD, gate }, { answer: GOOD }])
  const { read } = await setup(t, { chat })
  const first = read()
  await Promise.race([firstCall, first])
  const second = await read()
  assert.equal(second.statusCode, 409)
  assert.equal(second.json().message, 'Đang đọc một tài liệu')
  assert.equal((await read({ user: 'other' })).statusCode, 200)
  open()
  const done = await first
  assert.equal(ndjson(done.body).at(-1).t, 'done')
  // Released once the first reading ended.
  assert.equal((await read()).statusCode, 200)
})

test('a designer may start six readings a minute', async (t) => {
  const { read } = await setup(t)
  for (let i = 0; i < 6; i++) assert.equal((await read()).statusCode, 200)
  assert.equal((await read()).statusCode, 429)
  assert.equal((await read({ user: 'other' })).statusCode, 200)
})

test('leaving the page aborts the model call, records nothing and frees the designer at once', async (t) => {
  const { chat, calls, firstCall } = fakeChat([{ answer: GOOD, gate: new Promise(() => {}) }, { answer: GOOD }])
  const { app, read, rows } = await setup(t, { chat })
  const base = await app.listen({ port: 0, host: '127.0.0.1' })
  const leave = new AbortController()
  const res = await fetch(base + URL_FLOW, { method: 'POST', headers: { authorization: 'Bearer quantri', 'content-type': DOCX }, body: QT5, signal: leave.signal })
  assert.equal(res.status, 200)
  const reader = res.body.getReader()
  let got = ''
  while (!got.includes('\n')) {
    const { done, value } = await reader.read()
    if (done) break
    got += new TextDecoder().decode(value)
  }
  assert.equal(JSON.parse(got.split('\n')[0]).t, 'text')
  await firstCall
  leave.abort()
  await new Promise((resolve) => { calls[0].signal.aborted ? resolve() : calls[0].signal.addEventListener('abort', resolve) })
  await pause(20)
  assert.equal(rows.length, 0)
  const again = await read()
  assert.equal(again.statusCode, 200)
  assert.equal(ndjson(again.body).at(-1).t, 'done')
  assert.equal(rows.length, 1)
})

test('a file name loses format characters such as bidi overrides and zero-width spaces', async (t) => {
  const { read } = await setup(t)
  const res = await read({ headers: { 'x-file-name': encodeURIComponent('hoa-don‮xcod​.docx') } })
  assert.equal(ndjson(res.body)[0].name, 'hoa-donxcod.docx')
})

test('a reset from the reader is passed to the page before the second attempt', async (t) => {
  const { read } = await setup(t, { chat: fakeChat([{ answer: 'không phải JSON' }, { answer: GOOD }]).chat })
  const events = ndjson((await read()).body)
  const at = events.findIndex((e) => e.t === 'reset')
  assert.ok(at > 0, JSON.stringify(events.map((e) => e.t)))
  assert.equal(events[0].t, 'text')
  assert.ok(events.slice(at + 1).some((e) => e.t === 'item'))
  assert.equal(events.at(-1).t, 'done')
})

/** Starts a reading on a listening app and leaves as soon as its first line arrives. */
async function leaveAfterFirstLine(base) {
  const leave = new AbortController()
  const res = await fetch(base + URL_FLOW, { method: 'POST', headers: { authorization: 'Bearer quantri', 'content-type': DOCX }, body: QT5, signal: leave.signal })
  assert.equal(res.status, 200)
  leave.abort()
}

test('leaving during extraction calls no model, records nothing and frees the designer', async (t) => {
  const { chat, calls } = fakeChat()
  const { app, read, rows } = await setup(t, { chat })
  const base = new URL(await app.listen({ port: 0, host: '127.0.0.1' }))
  // Headers wait for the first line, so the socket is closed once the body is sent, while the text is still being extracted.
  await new Promise((resolve) => {
    const req = request({ host: base.hostname, port: base.port, path: URL_FLOW, method: 'POST', headers: { authorization: 'Bearer quantri', 'content-type': DOCX } })
    req.on('error', resolve)
    req.end(QT5, () => setTimeout(() => { req.destroy(); resolve() }, 20))
  })
  await pause(1000)
  assert.deepEqual([calls.length, rows.length], [0, 0])
  const again = await read()
  assert.equal(ndjson(again.body).at(-1).t, 'done')
})

test('a failure after the designer left is still logged by kind, an abort is not', async (t) => {
  const logged = []
  const stream = new Writable({ write(chunk, _enc, cb) { logged.push(chunk.toString()); cb() } })
  let calls = 0
  // Each call waits for its own page to leave, then fails: first with a plain error, then with an abort.
  const chat = async (_messages, { signal }) => {
    await new Promise((resolve) => { signal.addEventListener('abort', resolve, { once: true }) })
    throw calls++ === 0 ? new Error('Tiếp nhận, kiểm tra hồ sơ') : abortError()
  }
  const { app } = await setup(t, { chat, logger: { level: 'error', stream } })
  const base = await app.listen({ port: 0, host: '127.0.0.1' })
  await leaveAfterFirstLine(base)
  await pause(100)
  assert.equal(logged.filter((l) => l.includes('document reading failed')).length, 1)
  assert.ok(!logged.join('').includes('Tiếp nhận'))
  await leaveAfterFirstLine(base)
  await pause(100)
  assert.equal(logged.filter((l) => l.includes('document reading failed')).length, 1)
})
