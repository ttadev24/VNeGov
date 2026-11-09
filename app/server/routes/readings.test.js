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
import { randomUUID } from 'node:crypto'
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

// PostgREST's select: plain columns and `alias:col->N->>key`, the only JSON path the routes use.
function project(row, columns) {
  return Object.fromEntries(columns.map((c) => {
    const m = /^(\w+):(\w+)->(\d+)->>(\w+)$/.exec(c)
    if (!m) return [c, row[c] ?? null]
    const value = row[m[2]]?.[Number(m[3])]?.[m[4]]
    return [m[1], value === undefined || value === null ? null : String(value)]
  }))
}

/** Rows by table; reads filter on `col=eq.value` and honour `limit` and `select`. A POST appends, unless `failPost` is set. */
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
    const limit = /(?:^|&)limit=(\d+)/.exec(query)
    const found = limit ? hits.slice(0, Number(limit[1])) : hits
    const select = /(?:^|&)select=([^&]*)/.exec(query)
    return select ? found.map((row) => project(row, select[1].split(','))) : found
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

test('an unknown failure gets the neutral reading-failed, and the log has neither its message nor the document', async (t) => {
  const logged = []
  const stream = new Writable({ write(chunk, _enc, cb) { logged.push(chunk.toString()); cb() } })
  const { chat } = fakeChat([{ answer: GOOD.slice(0, 40), throwAfter: new Error('Tiếp nhận, kiểm tra hồ sơ') }])
  const { read, rows } = await setup(t, { chat, logger: { level: 'error', stream } })
  const events = ndjson((await read()).body)
  assert.deepEqual(events.at(-1), { t: 'error', code: 'reading-failed', message: new ReadError('reading-failed').message })
  assert.equal(rows.length, 0)
  assert.ok(logged.length > 0)
  assert.ok(!logged.join('').includes('Tiếp nhận'))
})

test('an AI that is down or lacks the model is logged by code and HTTP status only', async (t) => {
  const logged = []
  const stream = new Writable({ write(chunk, _enc, cb) { logged.push(chunk.toString()); cb() } })
  const down = (code, status) => Object.assign(new ReadError(code), { cause: Object.assign(new Error('Tiếp nhận, kiểm tra hồ sơ'), { status }) })
  const { chat } = fakeChat([{ answer: '', throwAfter: down('ai-no-model', 404) }, { answer: '', throwAfter: down('ai-unavailable', 502) }])
  const { read } = await setup(t, { chat, logger: { level: 'error', stream } })
  assert.deepEqual(ndjson((await read()).body).at(-1), { t: 'error', code: 'ai-no-model', message: new ReadError('ai-no-model').message })
  assert.equal(ndjson((await read()).body).at(-1).code, 'ai-unavailable')
  const lines = logged.map((l) => JSON.parse(l))
  assert.deepEqual(lines.map((l) => [l.code, l.status]), [['ai-no-model', 404], ['ai-unavailable', 502]])
  assert.ok(!logged.join('').includes('Tiếp nhận'))
})

test('a failed audit insert sends reading-failed, which does not blame the model, instead of done', async (t) => {
  const { read, rows } = await setup(t, { failPost: true })
  const events = ndjson((await read()).body)
  assert.equal(events.at(-1).code, 'reading-failed')
  assert.equal(events.at(-1).message, 'Chưa đọc xong tài liệu vì lỗi của hệ thống. Thử lại sau ít phút; nếu vẫn lỗi, hãy báo quản trị viên.')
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

const BASE = '/api/designer/services/2.000528/readings'
const call = (app, method, url, { user = 'quantri', body } = {}) =>
  app.inject({ method, url, headers: { authorization: `Bearer ${user}` }, ...(body === undefined ? {} : { payload: body }) })
const FLOW_CONTEXT = { processingTime: 'P1D', xacMinh: null, fields: [], issuesCertificate: false, stepCodes: [] }
const stepItem = (i, { quote: _, ...value }) => ({ key: `s${i + 1}`, kind: 'step', value, quote: '', span: null, quoteStatus: 'missing', flags: [] })
const fieldItem = (i, value) => ({ key: `f${i + 1}`, kind: 'field', value, quote: '', span: null, quoteStatus: 'missing', flags: [] })
const BRANCH = { key: 'b1', kind: 'branch', value: { so_gio: 22.5, buoc: null, suggest: { buoc: 'tham-dinh' } }, quote: '', span: null, quoteStatus: 'missing', flags: [] }

/** A stored reading, as the reading route leaves it. */
function seed(rows, { kind = 'flow', items, by = 'quantri', code = '2.000528' }) {
  const id = randomUUID()
  rows.push({ id, service_code: code, kind, file_name: 'qt5.docx', pages: 1, chars: 100, model: 'fake-model', lines: [], items, created_by: by, created_at: new Date().toISOString(), applied: null, applied_at: null })
  return id
}
const accepted = (items, change = {}) => items.map((i) => change[i.key] ?? { key: i.key, action: 'accept' })
const flowItems = (steps = STEPS) => steps.map((s, i) => stepItem(i, s))

test('accepting every step of qt5 rebuilds the flow, records who applied it and lists the reading', async (t) => {
  const { app, read, rows } = await setup(t)
  const text = ndjson((await read()).body)[0]
  const [row] = rows
  const res = await call(app, 'POST', `${BASE}/${text.id}/apply`, { body: { items: accepted(row.items), context: FLOW_CONTEXT } })
  assert.equal(res.statusCode, 200, res.body)
  const out = res.json()
  assert.equal(out.kind, 'flow')
  assert.equal(out.flow.length, 6)
  for (const step of out.flow) assert.deepEqual(Object.keys(step), ['ma', 'ten', 'vai', 'so_gio'])
  assert.deepEqual(out.flow.map((s) => s.ten), STEPS.map((s) => s.ten))
  assert.equal(out.xacMinh, null)
  assert.deepEqual(out.notes, [])
  assert.deepEqual([out.fileName, out.appliedBy], ['tai-lieu', 'quantri'])
  assert.ok(!Number.isNaN(Date.parse(out.appliedAt)))

  assert.equal(row.applied.length, 6)
  assert.ok(row.applied.every((a) => a.by === 'quantri' && a.action === 'accept' && a.at === out.appliedAt))
  assert.deepEqual(row.applied.map((a) => a.before), row.items.map((i) => i.value))
  assert.deepEqual(row.applied.map((a) => a.after), out.flow)
  assert.equal(row.applied_at, out.appliedAt)

  const list = await call(app, 'GET', BASE)
  assert.equal(list.statusCode, 200)
  const [entry] = list.json()
  assert.deepEqual(Object.keys(entry).sort(), ['applied_at', 'applied_by', 'chars', 'created_at', 'created_by', 'file_name', 'id', 'kind', 'model', 'pages'])
  assert.deepEqual([entry.id, entry.applied_by], [text.id, 'quantri'])
})

test('every stored item needs exactly one known action', async (t) => {
  const { app, rows } = await setup(t)
  const items = flowItems()
  const id = seed(rows, { items })
  const apply = (list) => call(app, 'POST', `${BASE}/${id}/apply`, { body: { items: list, context: FLOW_CONTEXT } })
  const missing = await apply(accepted(items).slice(1))
  assert.equal(missing.statusCode, 422)
  assert.equal(missing.json().message, 'Chưa áp dụng được')
  assert.ok(missing.json().errors.includes('Còn 1 mục chưa xác nhận hoặc bỏ'))
  // More entries than items is refused as a bad request before any of them is looked at.
  assert.equal((await apply([...accepted(items), { key: 's1', action: 'reject' }])).statusCode, 400)
  assert.equal((await apply(accepted(items, { s2: { key: 's1', action: 'reject' } }))).statusCode, 422)
  assert.equal((await apply(accepted(items, { s2: { key: 's9', action: 'accept' } }))).statusCode, 422)
  assert.equal((await apply(accepted(items, { s1: { key: 's1', action: 'keep' } }))).statusCode, 422)
  assert.equal(rows[0].applied, null)
})

test('a step name with an expression is refused when accepted and applies once edited clean', async (t) => {
  const { app, rows } = await setup(t)
  const items = flowItems([{ ...STEPS[0], ten: 'Đặt tên ${process.exit()}' }, ...STEPS.slice(1)])
  const id = seed(rows, { items })
  const apply = (list) => call(app, 'POST', `${BASE}/${id}/apply`, { body: { items: list, context: FLOW_CONTEXT } })
  const bad = await apply(accepted(items))
  assert.equal(bad.statusCode, 422)
  assert.ok(bad.json().errors.includes('Bước 1: tên bước không được chứa "${" hoặc "#{"'))
  // The page sends the whole value back; the code it did not change is allowed through and rebuilt anyway.
  const edit = (ten) => ({ s1: { key: 's1', action: 'edit', value: { ...items[0].value, ten } } })
  assert.equal((await apply(accepted(items, edit('Đặt #​{x}')))).statusCode, 422)
  const good = await apply(accepted(items, edit('Tiếp nhận hồ sơ')))
  assert.equal(good.statusCode, 200, good.body)
  assert.equal(good.json().flow[0].ten, 'Tiếp nhận hồ sơ')
  assert.equal(good.json().flow[0].ma, 'tiep-nhan-ho-so')
  assert.deepEqual(rows[0].applied[0], { key: 's1', action: 'edit', before: items[0].value, after: good.json().flow[0], by: 'quantri', at: good.json().appliedAt })
})

test('an edit may only change known keys with values of the right type', async (t) => {
  const { app, rows } = await setup(t)
  const items = flowItems()
  const id = seed(rows, { items })
  const edit = (value) => call(app, 'POST', `${BASE}/${id}/apply`, {
    body: { items: accepted(items, { s2: { key: 's2', action: 'edit', value: { ...items[1].value, ...value } } }), context: FLOW_CONTEXT },
  })
  for (const value of [{ vai: 'quan-tri' }, { so_gio: -1 }, { so_gio: '2' }, { ma: 'start' }, { quote: 'x' }, { ten: 7 }]) {
    const res = await edit(value)
    assert.equal(res.statusCode, 422, JSON.stringify(value))
  }
  assert.equal((await call(app, 'POST', `${BASE}/${id}/apply`, {
    body: { items: accepted(items, { s2: { key: 's2', action: 'edit' } }), context: FLOW_CONTEXT },
  })).statusCode, 422)
  assert.equal((await edit({ so_gio: 1.5, ten: 'Thẩm định' })).statusCode, 200)
})

test('the rebuilt flow still has to pass the flow rules', async (t) => {
  const { app, rows } = await setup(t)
  const items = flowItems()
  const id = seed(rows, { items })
  const apply = (change) => call(app, 'POST', `${BASE}/${id}/apply`, { body: { items: accepted(items, change), context: FLOW_CONTEXT } })
  const reject = (k) => ({ key: k, action: 'reject' })
  const short = await apply({ s2: reject('s2'), s3: reject('s3'), s4: reject('s4'), s6: reject('s6') })
  assert.equal(short.statusCode, 422)
  assert.ok(short.json().errors.includes('Luồng xử lý cần từ 3 đến 12 bước'))
  const leader = await apply({ s1: { key: 's1', action: 'edit', value: { ...items[0].value, vai: 'lanh-dao' } } })
  assert.equal(leader.statusCode, 422)
  assert.ok(leader.json().errors.includes('Bước đầu tiên phải thuộc vai mot-cua (Một cửa)'))
})

test('an accepted branch gets the clerk role and the code of the step the page picked', async (t) => {
  const { app, rows } = await setup(t)
  const items = [...flowItems(), BRANCH]
  const id = seed(rows, { items })
  const apply = (change, context = FLOW_CONTEXT) => call(app, 'POST', `${BASE}/${id}/apply`, { body: { items: accepted(items, change), context } })
  const picked = await apply({ b1: { key: 'b1', action: 'edit', value: { ...BRANCH.value, buoc: 's2' } } })
  assert.equal(picked.statusCode, 200, picked.body)
  assert.deepEqual(picked.json().xacMinh, { vai: 'cong-chuc', so_gio: 22.5, buoc: 'tham-dinh-ho-so' })
  assert.deepEqual(rows[0].applied.at(-1).after, picked.json().xacMinh)
  // Accepted as read, the branch has no step yet: the designer has to pick one.
  const unpicked = await apply({})
  assert.equal(unpicked.statusCode, 422)
  assert.ok(unpicked.json().errors.includes('Nhánh xác minh: hãy chọn bước Công chức gắn nhánh'))
  assert.equal((await apply({ b1: { key: 'b1', action: 'edit', value: { ...BRANCH.value, so_gio: 15 } } })).statusCode, 422)
  assert.equal((await apply({ b1: { key: 'b1', action: 'edit', value: { ...BRANCH.value, buoc: 's9' } } })).statusCode, 422)
  // The page picked the signing step, which flowErrors refuses.
  assert.equal((await apply({ b1: { key: 'b1', action: 'edit', value: { ...BRANCH.value, buoc: 's5' } } })).statusCode, 422)
  assert.equal((await apply({ b1: { key: 'b1', action: 'edit', value: { ...BRANCH.value, suggest: { buoc: 'ky' } } } })).statusCode, 422)
})

test('without an accepted branch the page\'s branch is kept, and loses a step that is gone', async (t) => {
  const { app, rows } = await setup(t)
  const items = [...flowItems(), BRANCH]
  const id = seed(rows, { items })
  const apply = (xacMinh) => call(app, 'POST', `${BASE}/${id}/apply`, {
    body: { items: accepted(items, { b1: { key: 'b1', action: 'reject' } }), context: { ...FLOW_CONTEXT, xacMinh } },
  })
  const kept = await apply({ vai: 'cong-chuc', so_gio: 7.5, buoc: 'tham-dinh-ho-so' })
  assert.deepEqual([kept.json().xacMinh, kept.json().notes], [{ vai: 'cong-chuc', so_gio: 7.5, buoc: 'tham-dinh-ho-so' }, []])
  const gone = await apply({ vai: 'cong-chuc', so_gio: 7.5, buoc: 'buoc-cu' })
  assert.equal(gone.statusCode, 200, gone.body)
  assert.deepEqual(gone.json().xacMinh, { vai: 'cong-chuc', so_gio: 7.5 })
  assert.deepEqual(gone.json().notes, ['Nhánh xác minh gắn lại vào bước Công chức đầu tiên vì bước cũ không còn trong luồng'])
  assert.equal(rows[0].applied.at(-1).after, null)
})

test('a branch over the verification deadline is refused at apply, and only when the page sends the deadline', async (t) => {
  const { app, rows } = await setup(t)
  const items = [...flowItems(), BRANCH]
  const id = seed(rows, { items })
  const apply = (context) => call(app, 'POST', `${BASE}/${id}/apply`, {
    body: { items: accepted(items, { b1: { key: 'b1', action: 'edit', value: { ...BRANCH.value, so_gio: 31, buoc: 's2' } } }), context: { ...FLOW_CONTEXT, ...context } },
  })
  const over = await apply({ verificationTime: 'P5D' })
  assert.equal(over.statusCode, 422)
  assert.ok(over.json().errors.includes('Nhánh xác minh 31 giờ, tối đa 30 giờ (thời hạn khi xác minh 37.5 giờ, đường chính đã dùng 7.5 giờ)'), over.body)
  assert.equal(rows[0].applied, null)
  const free = await apply({})
  assert.equal(free.statusCode, 200, free.body)
  assert.equal(free.json().xacMinh.so_gio, 31)
  assert.equal((await apply({ verificationTime: 5 })).statusCode, 400)
})

const FORM = [
  { id: 'hoTen', label: 'Họ tên', type: 'text', required: true },
  { id: 'ngaySinh', label: 'Ngày sinh', type: 'date', required: true },
  { id: 'gioiTinh', label: 'Giới tính', type: 'choice', required: true, options: ['Nam', 'Nữ'] },
]
const formContext = (more = {}) => ({ fields: [{ id: 'hoTen', label: 'Họ và tên (làm tay)', type: 'text', required: true }], issuesCertificate: false, stepCodes: ['tiep-nhan'], ...more })

test('form fields are added after the hand-made ones and never take their ids', async (t) => {
  const { app, rows } = await setup(t)
  const items = FORM.map((f, i) => fieldItem(i, f))
  const id = seed(rows, { kind: 'form', items })
  const res = await call(app, 'POST', `${BASE}/${id}/apply`, { body: { items: accepted(items), context: formContext() } })
  assert.equal(res.statusCode, 200, res.body)
  const out = res.json()
  assert.equal(out.kind, 'form')
  assert.deepEqual(out.fields, [
    { id: 'hoTen', label: 'Họ và tên (làm tay)', type: 'text', required: true },
    { id: 'hoTen2', label: 'Họ tên', type: 'text', required: true },
    { id: 'ngaySinh', label: 'Ngày sinh', type: 'date', required: true },
    { id: 'gioiTinh', label: 'Giới tính', type: 'choice', required: true, options: ['Nam', 'Nữ'] },
  ])
  assert.deepEqual(rows[0].applied.map((a) => a.after), out.fields.slice(1))
  const label = (value) => call(app, 'POST', `${BASE}/${id}/apply`, {
    body: { items: accepted(items, { f3: { key: 'f3', action: 'edit', value: { ...items[2].value, ...value } } }), context: formContext() },
  })
  assert.equal((await label({ label: 'Giới #{tinh}' })).statusCode, 422)
  assert.equal((await label({ options: ['Nam', '${x}'] })).statusCode, 422)
  assert.equal((await label({ options: ['Nam'] })).statusCode, 422)
  assert.equal((await label({ required: 'yes' })).statusCode, 422)
})

test('the certificate holder fields replace the hand-made ones in place, only for a certificate', async (t) => {
  const { app, rows } = await setup(t)
  const items = FORM.map((f, i) => fieldItem(i, f))
  const id = seed(rows, { kind: 'form', items })
  const apply = (holder, context) => call(app, 'POST', `${BASE}/${id}/apply`, { body: { items: accepted(items), holder, context } })
  assert.equal((await apply({ holderName: 'f1' }, formContext())).statusCode, 422)
  const manual = [
    { id: 'diaChi', label: 'Địa chỉ', type: 'text', required: false },
    { id: 'holderName', label: 'Tên cũ', type: 'text', required: true },
  ]
  // The hand-made fields already lack holderBirthDate: that older problem does not block this apply.
  const res = await apply({ holderName: 'f1' }, formContext({ fields: manual, issuesCertificate: true }))
  assert.equal(res.statusCode, 200, res.body)
  assert.deepEqual(res.json().fields.map((f) => f.id), ['diaChi', 'holderName', 'ngaySinh', 'gioiTinh'])
  assert.deepEqual(res.json().fields[1], { id: 'holderName', label: 'Họ tên', type: 'text', required: true })
  const both = await apply({ holderName: 'f1', holderBirthDate: 'f2' }, formContext({ fields: [], issuesCertificate: true }))
  assert.deepEqual(both.json().fields.map((f) => [f.id, f.type, f.required]), [['holderName', 'text', true], ['holderBirthDate', 'date', true], ['gioiTinh', 'choice', true]])
  const certificate = formContext({ fields: [], issuesCertificate: true })
  for (const holder of [{ holderName: 'f9' }, { holderName: 'f1', holderBirthDate: 'f1' }, { other: 'f1' }]) {
    assert.equal((await apply(holder, certificate)).statusCode, 422, JSON.stringify(holder))
  }
  const rejected = await call(app, 'POST', `${BASE}/${id}/apply`, {
    body: { items: accepted(items, { f1: { key: 'f1', action: 'reject' } }), holder: { holderName: 'f1' }, context: certificate },
  })
  assert.equal(rejected.statusCode, 422)
})

test('a reading of another service, another designer or no reading at all is 404', async (t) => {
  const { app, rows } = await setup(t)
  const items = flowItems()
  const other = seed(rows, { items, code: '1.000001' })
  const theirs = seed(rows, { items, by: 'nguoi-khac' })
  const body = { items: accepted(items), context: FLOW_CONTEXT }
  for (const id of [other, theirs, randomUUID(), 'not-a-uuid']) {
    assert.equal((await call(app, 'POST', `${BASE}/${id}/apply`, { body })).statusCode, 404, id)
  }
  assert.equal((await call(app, 'POST', `${BASE}/${theirs}/apply`, { body, user: 'dan' })).statusCode, 403)
  assert.equal((await call(app, 'GET', BASE, { user: 'dan' })).statusCode, 403)
  assert.ok(rows.every((r) => r.applied === null))
})

test('applying again keeps the earlier audit after the newest, and a designer may apply twenty times a minute', async (t) => {
  const { app, rows } = await setup(t)
  const items = flowItems()
  const id = seed(rows, { items })
  const apply = (change) => call(app, 'POST', `${BASE}/${id}/apply`, { body: { items: accepted(items, change), context: FLOW_CONTEXT } })
  const first = (await apply({})).json()
  const second = (await apply({ s4: { key: 's4', action: 'reject' } })).json()
  assert.equal(rows[0].applied.length, 12)
  assert.deepEqual(rows[0].applied.map((a) => a.at), [...Array(6).fill(second.appliedAt), ...Array(6).fill(first.appliedAt)])
  assert.equal(rows[0].applied[3].after, null)
  assert.deepEqual(rows[0].applied[9].after, first.flow[3])
  assert.equal(rows[0].applied_at, second.appliedAt)
  for (let i = 2; i < 20; i++) assert.equal((await apply({})).statusCode, 200)
  assert.equal((await apply({})).statusCode, 429)
})

test('a field this apply builds is checked on its own, even where a hand-made field had the same problem', async (t) => {
  const { app, rows } = await setup(t)
  const items = FORM.map((f, i) => fieldItem(i, f))
  const id = seed(rows, { kind: 'form', items })
  const context = formContext({ fields: [{ id: 'holderName', label: '', type: 'text', required: true }], issuesCertificate: true })
  const apply = (label) => call(app, 'POST', `${BASE}/${id}/apply`, {
    body: { items: accepted(items, { f1: { key: 'f1', action: 'edit', value: { ...items[0].value, label } } }), holder: { holderName: 'f1' }, context },
  })
  const res = await apply('\u200B')
  assert.equal(res.statusCode, 422, res.body)
  assert.ok(res.json().errors.includes('Trường thứ 1 (holderName): thiếu nhãn (tối đa 200 ký tự)'), res.body)
  assert.equal((await apply('Họ tên')).statusCode, 200)
  const appended = await call(app, 'POST', `${BASE}/${id}/apply`, {
    body: { items: accepted(items, { f2: { key: 'f2', action: 'edit', value: { ...items[1].value, label: '\u200B' } } }), context: formContext() },
  })
  assert.equal(appended.statusCode, 422)
})

test('apply refuses more entries than items and a processing time that is not a duration', async (t) => {
  const { app, rows } = await setup(t)
  const items = flowItems()
  const id = seed(rows, { items })
  const apply = (list, context = FLOW_CONTEXT) => call(app, 'POST', `${BASE}/${id}/apply`, { body: { items: list, context } })
  const flood = await apply(Array.from({ length: 1000 }, () => ({})))
  assert.equal(flood.statusCode, 400)
  assert.ok(flood.body.length < 200)
  const bad = await apply(accepted(items), { ...FLOW_CONTEXT, processingTime: '${x}' })
  assert.equal(bad.statusCode, 422)
  assert.ok(bad.json().errors.includes('Thời hạn giải quyết phải theo ISO 8601, ví dụ P3D'))
})

test('the reading history lists only the designer\'s own readings, at most fifty', async (t) => {
  const { app, rows } = await setup(t)
  const mine = seed(rows, { items: flowItems() })
  seed(rows, { items: flowItems(), by: 'nguoi-khac' })
  const list = await call(app, 'GET', BASE)
  assert.deepEqual(list.json().map((r) => r.id), [mine])
  assert.equal((await call(app, 'GET', BASE, { user: 'nguoi-khac' })).json()[0].created_by, 'nguoi-khac')
  for (let i = 0; i < 60; i++) seed(rows, { items: [] })
  assert.equal((await call(app, 'GET', BASE)).json().length, 50)
  // Two calls so far; the history allows sixty a minute per designer.
  for (let i = 2; i < 60; i++) assert.equal((await call(app, 'GET', BASE)).statusCode, 200)
  assert.equal((await call(app, 'GET', BASE)).statusCode, 429)
  assert.equal((await call(app, 'GET', BASE, { user: 'nguoi-khac' })).statusCode, 200)
})
