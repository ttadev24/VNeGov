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
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { buildApp } from '../index.js'
import { HttpError } from '../forms.js'
import { readerConfig } from '../readerLlm.js'
import { ReadError } from '../readErrors.js'
import { fileName, readForm, readPapers } from './readings.js'

const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const sample = (name) => readFileSync(new URL(`../../eval/docs/${name}`, import.meta.url))
const QT5 = sample('qt5-khai-sinh-o-gop.docx')
const SCAN = sample('edge-scan.pdf')
const pause = (ms) => new Promise((resolve) => { setTimeout(resolve, ms) })

// Fields read from qt5-khai-sinh-o-gop.docx (any Word file will do: the model is faked), quoted word for word from its table.
const FIELDS = [
  { id: 'tiepNhan', label: 'Tiếp nhận hồ sơ', type: 'text', required: true, quote: 'Tiếp nhận, kiểm tra hồ sơ, cấp giấy hẹn trả kết quả' },
  { id: 'thamDinh', label: 'Thẩm định hồ sơ', type: 'text', required: false, quote: 'Thẩm định hồ sơ, đối chiếu Giấy chứng sinh và giấy tờ của cha, mẹ' },
  { id: 'capNhat', label: 'Cập nhật phần mềm hộ tịch', type: 'text', required: false, quote: 'Cập nhật Phần mềm đăng ký, quản lý hộ tịch điện tử dùng chung, in Giấy khai sinh' },
  { id: 'trinhKy', label: 'Trình ký', type: 'text', required: false, quote: 'Trình ký' },
  { id: 'ky', label: 'Ký giấy khai sinh', type: 'text', required: false, quote: 'Ký Giấy khai sinh' },
  { id: 'traKetQua', label: 'Trả kết quả', type: 'text', required: false, quote: 'Trả kết quả, thu phí cấp bản sao (nếu có)' },
]
const GOOD = JSON.stringify({ fields: FIELDS })
/**
 * A reader chat that streams `answer` in small chunks, like the real one. A behaviour per call (else the last one):
 * { answer, throwAfter }.
 */
function fakeChat(behaviours = [{ answer: GOOD }]) {
  const calls = []
  const chat = async (messages, { onContent }) => {
    const b = behaviours[Math.min(calls.length, behaviours.length - 1)]
    calls.push({ messages })
    for (let i = 0; i < b.answer.length; i += 7) onContent(b.answer.slice(i, i + 7))
    if (b.throwAfter) throw b.throwAfter
    return { content: b.answer, model: 'fake-model', seconds: 1.5, promptTokens: 321, evalTokens: 99, doneReason: 'stop' }
  }
  return { chat, calls }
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
function fakeGateway(tables, { failPost = false, rpc } = {}) {
  const gw = async (_token, path, opts = {}) => {
    const method = opts.method ?? 'GET'
    if (path.startsWith('/data/rpc/')) return rpc(path.slice('/data/rpc/'.length), opts.body)
    const [, table, query] = /^\/data\/(\w+)\??(.*)$/.exec(path)
    tables[table] ??= []
    if (method === 'POST') {
      if (failPost) throw Object.assign(new HttpError(502, 'Nền tảng từ chối yêu cầu'), { detail: 'POST -> 500' })
      tables[table].push(structuredClone(opts.body))
      return null
    }
    const filters = query.split('&').map((q) => q.split('=eq.')).filter((f) => f.length === 2).map(([k, v]) => [k, decodeURIComponent(v)])
    const neq = query.split('&').map((q) => q.split('=neq.')).filter((f) => f.length === 2)
    const nulls = query.split('&').filter((q) => q.endsWith('=is.null')).map((q) => q.split('=')[0])
    const hits = tables[table].filter((row) => filters.every(([k, v]) => String(row[k]) === v) && neq.every(([k, v]) => String(row[k]) !== v) && nulls.every((k) => row[k] == null))
    if (method === 'PATCH') hits.forEach((r) => Object.assign(r, opts.body))
    const limit = /(?:^|&)limit=(\d+)/.exec(query)
    const found = limit ? hits.slice(0, Number(limit[1])) : hits
    const select = /(?:^|&)select=([^&]*)/.exec(query)
    return select ? found.map((row) => project(row, select[1].split(','))) : found
  }
  return gw
}

// The bearer token is the username; "dan" has no department role, everyone else is a chuyên viên. `read` stores a
// reading the way the agent's form tool does, in the same tables and files the routes read.
async function setup(t, { chat = fakeChat().chat, config = {}, failPost = false, rpc } = {}) {
  const tables = { service_readings: [] }
  const files = new Map()
  const gw = fakeGateway(tables, { failPost, rpc })
  const putFile = async (key, body, type) => { files.set(key, { body, type }) }
  const app = await buildApp({
    logger: false,
    verifyUser: async (header) => {
      if (!header) throw new HttpError(401, 'Chưa đăng nhập')
      const username = header.replace('Bearer ', '')
      return { username, roles: username === 'dan' ? [] : ['chuyen-vien-so'], token: 'user' }
    },
    bffToken: async () => 'service',
    gw,
    putFile,
    getFile: async (key) => {
      if (!files.has(key)) throw new HttpError(404, 'Không tìm thấy tệp')
      return new Response(files.get(key).body)
    },
  })
  t.after(() => app.close())
  const read = ({ name = 'to-khai.docx', body = QT5, docKind = 'docx', ...rest } = {}) => readForm({
    gw, token: async () => 'service', putFile, chat, config: { ...readerConfig({}), ...config }, code: '2.000528',
    user: { username: 'quantri' }, name, body, docKind, ...rest,
  })
  const readP = (extra = {}) => readPapers({
    gw, token: async () => 'service', putFile, config: { ...readerConfig({}), ...config }, code: '2.000528', user: { username: 'quantri' },
    name: 'quy-trinh.docx', body: QT5, docKind: 'docx', chat: fakeChat([{ answer: JSON.stringify({ papers: [{ name: 'Giấy khai sinh', required: true, quote: 'Giấy khai sinh' }] }) }]).chat, ...extra,
  })
  return { app, read, readP, rows: tables.service_readings, files }
}

test('a reading stores the file and one row with its lines and each item as it was last sent', async (t) => {
  const { read, rows } = await setup(t)
  const sent = []
  const result = await read({ onItem: (item) => sent.push(item) })
  assert.equal(rows.length, 1)
  const [row] = rows
  assert.equal(row.id, result.id)
  assert.match(row.file_sha256, /^[0-9a-f]{64}$/)
  assert.equal(result.sha256, row.file_sha256)
  assert.deepEqual([row.service_code, row.kind, row.created_by, row.model, row.file_name, row.file_bytes, row.pages],
    ['2.000528', 'form', 'quantri', 'fake-model', 'to-khai.docx', QT5.length, 1])
  assert.ok(row.lines.some((l) => l.text.startsWith('5 | Ký Giấy khai sinh')))
  assert.equal(row.chars, row.lines.map((l) => l.text).join('\n').length)
  assert.ok(sent.length >= FIELDS.length)
  assert.deepEqual(row.items, [...new Map(sent.map((item) => [item.key, item])).values()])
  assert.deepEqual(result.items, row.items)
})

test('source file is stored under its sha256 and downloads for any department user', async (t) => {
  const { app, read, rows, files } = await setup(t)
  await read({ name: 'Quy trình.docx' })
  const [row] = rows
  assert.deepEqual([...files.keys()], [`nguon/${row.file_sha256}.docx`])
  assert.equal(files.get(`nguon/${row.file_sha256}.docx`).type, DOCX)
  assert.ok(files.get(`nguon/${row.file_sha256}.docx`).body.equals(QT5))

  const get = (user, id = row.id) => app.inject({ method: 'GET', url: `/api/readings/${id}/source`, headers: { authorization: `Bearer ${user}` } })
  const ok = await get('nguoikhac')
  assert.equal(ok.statusCode, 200)
  assert.equal(ok.headers['content-type'], DOCX)
  assert.match(ok.headers['content-disposition'], /^attachment; filename\*=UTF-8''Quy%20tr%C3%ACnh\.docx$/)
  assert.ok(ok.rawPayload.equals(QT5))
  assert.equal((await get('dan')).statusCode, 403)
  assert.equal((await get('nguoikhac', randomUUID())).statusCode, 404)
  assert.equal((await get('nguoikhac', 'khong-phai-uuid')).statusCode, 404)
})

test('a source download without an extension in its name is named tai-lieu.<kind>', async (t) => {
  const { app, read, rows } = await setup(t)
  await read({ name: 'Quy trình' })
  const res = await app.inject({ method: 'GET', url: `/api/readings/${rows[0].id}/source`, headers: { authorization: 'Bearer quantri' } })
  assert.equal(res.statusCode, 200)
  assert.match(res.headers['content-disposition'], /filename\*=UTF-8''tai-lieu\.docx$/)
})

test('a reading whose stored file is gone answers 404 instead of an empty download', async (t) => {
  const { app, read, rows, files } = await setup(t)
  await read()
  files.clear()
  const res = await app.inject({ method: 'GET', url: `/api/readings/${rows[0].id}/source`, headers: { authorization: 'Bearer quantri' } })
  assert.equal(res.statusCode, 404)
})

test('a file name header is optional and never longer than 120 characters', () => {
  assert.equal(fileName(undefined), 'tai-lieu')
  // A malformed escape keeps the raw header.
  const raw = `%ZZ${'a'.repeat(200)}`
  assert.equal(fileName(raw), raw.slice(0, 120))
  assert.equal(fileName(encodeURIComponent('\u0001\u0002')), 'tai-lieu')
})

test('a file name loses control and format characters such as bidi overrides and zero-width spaces', () => {
  assert.equal(fileName(encodeURIComponent('Quy\u0007 trình khai sinh.docx')), 'Quy trình khai sinh.docx')
  assert.equal(fileName(encodeURIComponent('hoa-don\u202Excod\u200B.docx')), 'hoa-donxcod.docx')
})

test('a scanned PDF is refused as no-text and records nothing', async (t) => {
  const { chat, calls } = fakeChat()
  const { read, rows, files } = await setup(t, { chat })
  await assert.rejects(read({ body: SCAN, docKind: 'pdf' }), { code: 'no-text' })
  assert.deepEqual([rows.length, files.size, calls.length], [0, 0, 0])
})

test('text longer than READER_MAX_CHARS is refused without calling the model', async (t) => {
  const { chat, calls } = fakeChat()
  const { read, rows, files } = await setup(t, { chat, config: { maxChars: 100 } })
  await assert.rejects(read(), (e) => e instanceof ReadError && e.code === 'too-long' && e.message.includes('tối đa 100'))
  assert.deepEqual([rows.length, files.size, calls.length], [0, 0, 0])
})

test('a model that fails midway, or a row that cannot be written, leaves no row', async (t) => {
  const prefix = `{"fields":[${JSON.stringify(FIELDS[0])},${JSON.stringify(FIELDS[1])},{"id":`
  const overflow = await setup(t, { chat: fakeChat([{ answer: prefix, throwAfter: new ReadError('too-long') }]).chat })
  await assert.rejects(overflow.read(), { code: 'too-long' })
  assert.deepEqual([overflow.rows.length, overflow.files.size], [0, 0])
  const refused = await setup(t, { failPost: true })
  await assert.rejects(refused.read(), { status: 502 })
  assert.equal(refused.rows.length, 0)
})

test('a bad first answer is read again, and the caller is told to start over', async (t) => {
  const { read, rows } = await setup(t, { chat: fakeChat([{ answer: 'không phải JSON' }, { answer: GOOD }]).chat })
  const events = []
  await read({ onItem: () => events.push('item'), onReset: () => events.push('reset') })
  const at = events.indexOf('reset')
  assert.ok(at >= 0, JSON.stringify(events))
  assert.ok(events.slice(at + 1).includes('item'))
  assert.equal(rows.length, 1)
})

test('a signal aborted during extraction calls no model and records nothing', async (t) => {
  const { chat, calls } = fakeChat()
  const { read, rows, files } = await setup(t, { chat })
  const leave = new AbortController()
  const reading = read({ signal: leave.signal })
  leave.abort()
  await assert.rejects(reading, { name: 'AbortError' })
  assert.deepEqual([calls.length, rows.length, files.size], [0, 0, 0])
})

test('the citizen paper-reading route does not take Word files', async (t) => {
  const { app } = await setup(t)
  const res = await app.inject({ method: 'POST', url: '/public/papers/read?thuTuc=2.000528', headers: { 'content-type': DOCX }, payload: QT5 })
  assert.equal(res.statusCode, 415)
})

const BASE = '/api/designer/services/2.000528/readings'
const call = (app, method, url, { user = 'quantri', body } = {}) =>
  app.inject({ method, url, headers: { authorization: `Bearer ${user}` }, ...(body === undefined ? {} : { payload: body }) })
const fieldItem = (i, value) => ({ key: `f${i + 1}`, kind: 'field', value, quote: '', span: null, quoteStatus: 'missing', flags: [] })

/** A stored reading, as readForm leaves it. */
function seed(rows, { kind = 'form', items, by = 'quantri', code = '2.000528', applied_at = null, dismissed_at = null }) {
  const id = randomUUID()
  rows.push({ id, service_code: code, kind, file_name: 'to-khai.docx', pages: 1, chars: 100, model: 'fake-model', lines: [], items, created_by: by, created_at: new Date().toISOString(), applied: null, applied_at, dismissed_at })
  return id
}
const accepted = (items, change = {}) => items.map((i) => change[i.key] ?? { key: i.key, action: 'accept' })

const FORM = [
  { id: 'hoTen', label: 'Họ tên', type: 'text', required: true },
  { id: 'ngaySinh', label: 'Ngày sinh', type: 'date', required: true },
  { id: 'gioiTinh', label: 'Giới tính', type: 'choice', required: true, options: ['Nam', 'Nữ'] },
]
const formItems = () => FORM.map((f, i) => fieldItem(i, f))
const formContext = (more = {}) => ({ fields: [{ id: 'hoTen', label: 'Họ và tên (làm tay)', type: 'text', required: true }], ...more })

test('accepting every field rebuilds the list, records who applied it and lists the reading', async (t) => {
  const { app, read, rows } = await setup(t)
  const { id } = await read({ name: 'tai-lieu' })
  const [row] = rows
  const res = await call(app, 'POST', `${BASE}/${id}/apply`, { body: { items: accepted(row.items), context: { fields: [] } } })
  assert.equal(res.statusCode, 200, res.body)
  const out = res.json()
  assert.equal(out.kind, 'form')
  assert.equal(out.fields.length, FIELDS.length)
  assert.deepEqual(out.fields.map((f) => f.label), FIELDS.map((f) => f.label))
  assert.deepEqual([out.appliedBy, out.fileName], ['quantri', 'tai-lieu'])
  assert.equal(row.applied.length, FIELDS.length)
  assert.deepEqual(row.applied.map((a) => a.after), out.fields)
  assert.equal(row.applied_at, out.appliedAt)
  const list = (await call(app, 'GET', BASE)).json()
  assert.deepEqual([list[0].id, list[0].applied_by], [id, 'quantri'])
})

test('every stored item needs exactly one known action', async (t) => {
  const { app, rows } = await setup(t)
  const items = formItems()
  const id = seed(rows, { items })
  const apply = (list) => call(app, 'POST', `${BASE}/${id}/apply`, { body: { items: list, context: formContext() } })
  const missing = await apply(accepted(items).slice(1))
  assert.equal(missing.statusCode, 422)
  assert.equal(missing.json().message, 'Chưa áp dụng được')
  assert.ok(missing.json().errors.includes('Còn 1 mục chưa xác nhận hoặc bỏ'))
  // More entries than items is refused as a bad request before any of them is looked at.
  assert.equal((await apply([...accepted(items), { key: 'f1', action: 'reject' }])).statusCode, 400)
  assert.equal((await apply(accepted(items, { f2: { key: 'f1', action: 'reject' } }))).statusCode, 422)
  assert.equal((await apply(accepted(items, { f2: { key: 'f9', action: 'accept' } }))).statusCode, 422)
  assert.equal((await apply(accepted(items, { f1: { key: 'f1', action: 'keep' } }))).statusCode, 422)
  assert.equal(rows[0].applied, null)
})

test('an edit may only change known keys with values of the right type', async (t) => {
  const { app, rows } = await setup(t)
  const items = formItems()
  const id = seed(rows, { items })
  const edit = (value) => call(app, 'POST', `${BASE}/${id}/apply`, {
    body: { items: accepted(items, { f2: { key: 'f2', action: 'edit', value: { ...items[1].value, ...value } } }), context: formContext() },
  })
  for (const value of [{ type: 7 }, { required: 'yes' }, { options: 'Nam' }, { id: 'start' }, { quote: 'x' }, { label: 7 }]) {
    const res = await edit(value)
    assert.equal(res.statusCode, 422, JSON.stringify(value))
  }
  assert.equal((await call(app, 'POST', `${BASE}/${id}/apply`, {
    body: { items: accepted(items, { f2: { key: 'f2', action: 'edit' } }), context: formContext() },
  })).statusCode, 422)
  assert.equal((await edit({ label: 'Ngày tháng năm sinh', required: false })).statusCode, 200)
})

test('form fields are added after the hand-made ones and never take their ids', async (t) => {
  const { app, rows } = await setup(t)
  const items = formItems()
  const id = seed(rows, { items })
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

test('holderName and holderBirthDate are ordinary ids for a field this apply builds', async (t) => {
  const { app, rows } = await setup(t)
  const items = [fieldItem(0, { id: 'x', label: 'Holder name', type: 'text', required: true })]
  const id = seed(rows, { items })
  const res = await call(app, 'POST', `${BASE}/${id}/apply`, { body: { items: accepted(items), context: { fields: [] } } })
  assert.equal(res.statusCode, 200, res.body)
  assert.equal(res.json().fields[0].id, 'holderName')
})

test('a reading of another service, another designer or no reading at all is 404', async (t) => {
  const { app, rows } = await setup(t)
  const items = formItems()
  const other = seed(rows, { items, code: '1.000001' })
  const theirs = seed(rows, { items, by: 'nguoi-khac' })
  const body = { items: accepted(items), context: formContext() }
  for (const id of [other, theirs, randomUUID(), 'not-a-uuid']) {
    assert.equal((await call(app, 'POST', `${BASE}/${id}/apply`, { body })).statusCode, 404, id)
  }
  assert.equal((await call(app, 'POST', `${BASE}/${theirs}/apply`, { body, user: 'dan' })).statusCode, 403)
  assert.equal((await call(app, 'GET', BASE, { user: 'dan' })).statusCode, 403)
  assert.ok(rows.every((r) => r.applied === null))
})

test('a reading of a flow, made before the workshop dropped them, is refused as gone', async (t) => {
  const { app, rows } = await setup(t)
  const id = seed(rows, { kind: 'flow', items: [] })
  const res = await call(app, 'POST', `${BASE}/${id}/apply`, { body: { items: [], context: formContext() } })
  assert.equal(res.statusCode, 410)
  assert.equal(rows[0].applied, null)
})

test('applying again keeps the earlier audit after the newest, and a designer may apply twenty times a minute', async (t) => {
  const { app, rows } = await setup(t)
  const items = formItems()
  const id = seed(rows, { items })
  const apply = (change) => call(app, 'POST', `${BASE}/${id}/apply`, { body: { items: accepted(items, change), context: formContext() } })
  const first = (await apply({})).json()
  const second = (await apply({ f2: { key: 'f2', action: 'reject' } })).json()
  assert.equal(rows[0].applied.length, 6)
  assert.deepEqual(rows[0].applied.map((a) => a.at), [...Array(3).fill(second.appliedAt), ...Array(3).fill(first.appliedAt)])
  assert.equal(rows[0].applied[1].after, null)
  assert.deepEqual(rows[0].applied[4].after, first.fields[2])
  assert.equal(rows[0].applied_at, second.appliedAt)
  for (let i = 2; i < 20; i++) assert.equal((await apply({})).statusCode, 200)
  assert.equal((await apply({})).statusCode, 429)
})

test('a field this apply builds is checked on its own, even where a hand-made field had the same problem', async (t) => {
  const { app, rows } = await setup(t)
  const items = formItems()
  const id = seed(rows, { items })
  const context = formContext({ fields: [{ id: 'hoTen', label: '', type: 'text', required: true }] })
  const apply = (label) => call(app, 'POST', `${BASE}/${id}/apply`, {
    body: { items: accepted(items, { f1: { key: 'f1', action: 'edit', value: { ...items[0].value, label } } }), context },
  })
  const res = await apply('\u200B')
  assert.equal(res.statusCode, 422, res.body)
  assert.ok(res.json().errors.includes('Trường thứ 2 (truong): thiếu nhãn (tối đa 200 ký tự)'), res.body)
  assert.equal((await apply('Họ tên')).statusCode, 200)
})

test('apply refuses more entries than items and a context that is not a field list', async (t) => {
  const { app, rows } = await setup(t)
  const items = formItems()
  const id = seed(rows, { items })
  const apply = (list, context = formContext()) => call(app, 'POST', `${BASE}/${id}/apply`, { body: { items: list, context } })
  const flood = await apply(Array.from({ length: 1000 }, () => ({})))
  assert.equal(flood.statusCode, 400)
  assert.ok(flood.body.length < 200)
  for (const context of [null, {}, { fields: 'x' }, { fields: [1] }]) assert.equal((await apply(accepted(items), context)).statusCode, 400, JSON.stringify(context))
})

test('the reading history lists only the designer\'s own readings, at most fifty', async (t) => {
  const { app, rows } = await setup(t)
  const mine = seed(rows, { items: formItems() })
  seed(rows, { items: formItems(), by: 'nguoi-khac' })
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

test('get returns the lines and items of an open reading', async (t) => {
  const { app, rows } = await setup(t)
  const items = formItems()
  const id = seed(rows, { items })
  rows[0].lines = [{ n: 1, text: 'Họ tên' }]
  const res = await call(app, 'GET', `${BASE}/${id}`)
  assert.equal(res.statusCode, 200, res.body)
  assert.deepEqual(res.json(), { id, kind: 'form', name: 'to-khai.docx', pages: 1, lines: rows[0].lines, items, decisions: {} })
  assert.equal(res.json().items.length, FORM.length)
})

test('a reading of another designer answers as missing', async (t) => {
  const { app, rows } = await setup(t)
  const id = seed(rows, { items: formItems(), by: 'chuyenvien.binh' })
  assert.equal((await call(app, 'GET', `${BASE}/${id}`, { user: 'chuyenvien.an' })).statusCode, 404)
  assert.equal((await call(app, 'POST', `${BASE}/${id}/dismiss`, { user: 'chuyenvien.an' })).statusCode, 404)
  assert.equal(rows[0].dismissed_at, null)
  assert.equal((await call(app, 'GET', `${BASE}/not-a-uuid`)).statusCode, 404)
  assert.equal((await call(app, 'GET', `/api/designer/services/9.999999/readings/${id}`, { user: 'chuyenvien.binh' })).statusCode, 404)
})

test('get refuses an applied or dismissed reading', async (t) => {
  const { app, rows } = await setup(t)
  const applied = seed(rows, { items: formItems(), applied_at: new Date().toISOString() })
  const dismissed = seed(rows, { items: formItems(), dismissed_at: new Date().toISOString() })
  for (const id of [applied, dismissed]) {
    const res = await call(app, 'GET', `${BASE}/${id}`)
    assert.equal(res.statusCode, 409)
    assert.equal(res.json().message, 'Lần đọc này đã được áp dụng hoặc đã bỏ')
  }
})

test('dismiss sets dismissed_at once', async (t) => {
  const { app, rows } = await setup(t)
  const id = seed(rows, { items: formItems() })
  const first = await call(app, 'POST', `${BASE}/${id}/dismiss`)
  assert.equal(first.statusCode, 200, first.body)
  assert.equal(first.json().dismissedAt, rows[0].dismissed_at)
  await pause(5)
  const second = await call(app, 'POST', `${BASE}/${id}/dismiss`)
  assert.equal(second.statusCode, 200)
  assert.equal(second.json().dismissedAt, first.json().dismissedAt)
  const applied = seed(rows, { items: formItems(), applied_at: new Date().toISOString() })
  const refused = await call(app, 'POST', `${BASE}/${applied}/dismiss`)
  assert.equal(refused.statusCode, 409)
  assert.equal(refused.json().message, 'Lần đọc này đã được áp dụng')
  assert.equal(rows[1].dismissed_at, null)
  assert.equal((await call(app, 'GET', BASE)).json().find((r) => r.id === id).dismissed_at, first.json().dismissedAt)
})

test('apply refuses a dismissed reading', async (t) => {
  const { app, rows } = await setup(t)
  const items = formItems()
  const id = seed(rows, { items, dismissed_at: new Date().toISOString() })
  const res = await call(app, 'POST', `${BASE}/${id}/apply`, { body: { items: accepted(items), context: formContext() } })
  assert.equal(res.statusCode, 409)
  assert.equal(res.json().message, 'Lần đọc này đã bỏ, hãy đọc lại tài liệu')
  assert.equal(rows[0].applied, null)
  assert.equal(rows[0].applied_at, null)
})

test('a new reading dismisses the older open ones', async (t) => {
  const { read, rows } = await setup(t)
  const applied = seed(rows, { items: formItems(), applied_at: new Date().toISOString() })
  const otherUser = seed(rows, { items: formItems(), by: 'nguoi-khac' })
  const otherService = seed(rows, { items: formItems(), code: '1.000001' })
  const first = (await read()).id
  const second = (await read()).id
  const byId = (id) => rows.find((r) => r.id === id)
  assert.ok(byId(first).dismissed_at)
  assert.equal(byId(second).dismissed_at ?? null, null)
  for (const id of [applied, otherUser, otherService]) assert.equal(byId(id).dismissed_at, null)
})

const DECIDE = (id, key) => `${BASE}/${id}/decisions/${key}`
const rpcCalls = () => {
  const calls = []
  return { calls, rpc: async (name, body) => { calls.push([name, body]); return { f1: body.p_decision } } }
}

test('a decision on one cell is saved through the database function and comes back', async (t) => {
  const { calls, rpc } = rpcCalls()
  const { app, rows } = await setup(t, { rpc })
  const id = seed(rows, { items: formItems() })
  const res = await call(app, 'PUT', DECIDE(id, 'f1'), { body: { action: 'accept' } })
  assert.equal(res.statusCode, 200, res.body)
  assert.deepEqual(res.json(), { decisions: { f1: { action: 'accept' } } })
  assert.deepEqual(calls, [['decide_reading_item', { p_id: id, p_user: 'quantri', p_key: 'f1', p_decision: { action: 'accept' } }]])
  const edit = await call(app, 'PUT', DECIDE(id, 'f1'), { body: { action: 'edit', value: { label: 'Tên' }, was: 'x' } })
  assert.equal(edit.statusCode, 200, edit.body)
  assert.deepEqual(calls[1][1].p_decision, { action: 'edit', value: { id: 'hoTen', label: 'Tên', type: 'text', required: true } })
})

test('an action of null takes the decision back', async (t) => {
  const { calls, rpc } = rpcCalls()
  const { app, rows } = await setup(t, { rpc })
  const id = seed(rows, { items: formItems() })
  assert.equal((await call(app, 'PUT', DECIDE(id, 'f1'), { body: { action: null } })).statusCode, 200)
  assert.equal(calls[0][1].p_decision, null)
})

test('a decision that apply would refuse is a 422, and nothing reaches the database', async (t) => {
  const { calls, rpc } = rpcCalls()
  const { app, rows } = await setup(t, { rpc })
  const id = seed(rows, { items: formItems() })
  const put = (body, key = 'f1') => call(app, 'PUT', DECIDE(id, key), { body })
  assert.equal((await put({ action: 'edit', value: { label: 5 } })).statusCode, 422)
  assert.equal((await put({ action: 'edit', value: { id: 'khac' } })).statusCode, 422)
  assert.equal((await put({ action: 'edit' })).statusCode, 422)
  assert.equal((await put({ action: 'keep' })).statusCode, 422)
  assert.equal((await put({ action: 'accept' }, 'f9')).statusCode, 422)
  assert.equal((await put([])).statusCode, 422)
  assert.equal(calls.length, 0)
})

test('P0409 is a 409, P0002 a 404, and a wrong code, id or role is refused', async (t) => {
  let code = 'P0409'
  const rpc = async () => { throw Object.assign(new HttpError(502, 'x'), { detail: `{"code":"${code}"}` }) }
  const { app, rows } = await setup(t, { rpc })
  const id = seed(rows, { items: formItems() })
  assert.equal((await call(app, 'PUT', DECIDE(id, 'f1'), { body: { action: 'accept' } })).statusCode, 409)
  code = 'P0002'
  assert.equal((await call(app, 'PUT', DECIDE(id, 'f1'), { body: { action: 'accept' } })).statusCode, 404)
  assert.equal((await call(app, 'PUT', DECIDE('khong-phai-uuid', 'f1'), { body: { action: 'accept' } })).statusCode, 404)
  assert.equal((await call(app, 'PUT', `/api/designer/services/..x/readings/${id}/decisions/f1`, { body: { action: 'accept' } })).statusCode, 404)
  assert.equal((await call(app, 'PUT', DECIDE(id, 'f1'), { user: 'dan', body: { action: 'accept' } })).statusCode, 403)
  assert.equal((await call(app, 'PUT', DECIDE(randomUUID(), 'f1'), { body: { action: 'accept' } })).statusCode, 404)
  code = '22023'
  assert.equal((await call(app, 'PUT', DECIDE(id, 'f1'), { body: { action: 'accept' } })).statusCode, 422)
})

test("another officer's reading is a 404 to read or decide", async (t) => {
  const { calls, rpc } = rpcCalls()
  const { app, rows } = await setup(t, { rpc })
  const theirs = seed(rows, { items: formItems(), by: 'nguoi-khac' })
  assert.equal((await call(app, 'GET', `${BASE}/${theirs}`)).statusCode, 404)
  assert.equal((await call(app, 'PUT', DECIDE(theirs, 'f1'), { body: { action: 'accept' } })).statusCode, 404)
  assert.equal(calls.length, 0)
})

test('the open reading comes back with its decisions, {} when there are none', async (t) => {
  const { app, rows } = await setup(t)
  const id = seed(rows, { items: formItems() })
  assert.deepEqual((await call(app, 'GET', `${BASE}/${id}`)).json().decisions, {})
  rows[0].decisions = { f1: { action: 'reject' } }
  assert.deepEqual((await call(app, 'GET', `${BASE}/${id}`)).json().decisions, { f1: { action: 'reject' } })
})

const paperItem = (i, value) => ({ key: `p${i + 1}`, kind: 'paper', value, quote: 'Giấy', span: null, quoteStatus: 'ok', flags: [] })
const stepItem = (i, value) => ({ key: `s${i + 1}`, kind: 'step', value, flags: [] })
const applyTo = (app, id, items, context) => call(app, 'POST', `${BASE}/${id}/apply`, { body: { items, context } })

test('a paper cell may change its required flag but not its quote', async (t) => {
  const { calls, rpc } = rpcCalls()
  const { app, rows } = await setup(t, { rpc })
  const id = seed(rows, { kind: 'papers', items: [paperItem(0, { name: 'Căn cước', required: false })] })
  const ok = await call(app, 'PUT', DECIDE(id, 'p1'), { body: { action: 'edit', value: { required: true } } })
  assert.equal(ok.statusCode, 200, ok.body)
  assert.deepEqual(calls[0][1].p_decision, { action: 'edit', value: { name: 'Căn cước', required: true } })
  const bad = await call(app, 'PUT', DECIDE(id, 'p1'), { body: { action: 'edit', value: { quote: 'khác' } } })
  assert.equal(bad.statusCode, 422)
})

test('applying papers adds them after the existing ones and skips a name already there', async (t) => {
  const { app, rows } = await setup(t)
  const items = [
    paperItem(0, { name: 'Giấy khai sinh', required: true, docType: 'giay-khai-sinh' }),
    paperItem(1, { name: 'Ảnh thẻ 3x4', required: false }),
    paperItem(2, { name: 'căn cước công dân', required: true }),
  ]
  const id = seed(rows, { kind: 'papers', items })
  const context = { documentsRequired: [{ key: 'cccd', name: 'Căn cước Công dân', required: true }] }
  const res = await applyTo(app, id, accepted(items), context)
  assert.equal(res.statusCode, 200, res.body)
  const out = res.json()
  assert.equal(out.kind, 'papers')
  assert.deepEqual(out.documentsRequired, [
    context.documentsRequired[0],
    { key: 'giay-khai-sinh', name: 'Giấy khai sinh', required: true, docType: 'giay-khai-sinh' },
    { key: 'anh-the-3x4', name: 'Ảnh thẻ 3x4', required: false },
  ])
  assert.equal(rows[0].applied[2].after, null)
})

test('a new paper never takes the key of one already there', async (t) => {
  const { app, rows } = await setup(t)
  const items = [paperItem(0, { name: 'Tờ khai', required: true })]
  const id = seed(rows, { kind: 'papers', items })
  const res = await applyTo(app, id, accepted(items), { documentsRequired: [{ key: 'to-khai', name: 'Mẫu khác', required: true }] })
  assert.equal(res.json().documentsRequired[1].key, 'to-khai-2')
})

test('applying steps replaces the steps, at most ten', async (t) => {
  const { app, rows } = await setup(t)
  const items = [stepItem(0, { title: 'Nộp hồ sơ', note: 'Tại phường' }), stepItem(1, { title: 'Nhận kết quả' })]
  const id = seed(rows, { kind: 'steps', items })
  const res = await applyTo(app, id, accepted(items, { s2: { key: 's2', action: 'edit', value: { title: 'Nhận giấy' } } }), { steps: [{ title: 'Cũ' }] })
  assert.equal(res.statusCode, 200, res.body)
  assert.deepEqual(res.json(), { kind: 'steps', steps: [{ title: 'Nộp hồ sơ', note: 'Tại phường' }, { title: 'Nhận giấy' }], fileName: 'to-khai.docx', appliedBy: 'quantri', appliedAt: rows[0].applied_at })

  const many = Array.from({ length: 11 }, (_, i) => stepItem(i, { title: `Bước ${i + 1}` }))
  const id2 = seed(rows, { kind: 'steps', items: many })
  const over = await applyTo(app, id2, accepted(many), { steps: [] })
  assert.equal(over.statusCode, 422)
  assert.deepEqual(over.json().errors, ['Tối đa 10 bước'])
  // Every suggestion dropped: no error, the steps the officer has stay as they are.
  const none = await applyTo(app, id2, many.map((i) => ({ key: i.key, action: 'reject' })), { steps: [{ title: 'Cũ' }] })
  assert.equal(none.statusCode, 200, none.body)
  assert.deepEqual(none.json().steps, [{ title: 'Cũ' }])
})

test('papers and steps need the context of their kind', async (t) => {
  const { app, rows } = await setup(t)
  const p = [paperItem(0, { name: 'A', required: true })]
  const s = [stepItem(0, { title: 'A' })]
  const pid = seed(rows, { kind: 'papers', items: p })
  const sid = seed(rows, { kind: 'steps', items: s })
  assert.equal((await applyTo(app, pid, accepted(p), { fields: [] })).statusCode, 400)
  assert.equal((await applyTo(app, sid, accepted(s), { documentsRequired: [] })).statusCode, 400)
})

test('a new papers reading dismisses the older open papers readings, not the form ones', async (t) => {
  const { readP, rows } = await setup(t)
  const oldPapers = seed(rows, { kind: 'papers', items: [paperItem(0, { name: 'Căn cước', required: true })] })
  const form = seed(rows, { items: formItems() })
  const first = (await readP()).id
  const byId = (id) => rows.find((r) => r.id === id)
  assert.ok(byId(oldPapers).dismissed_at)
  assert.equal(byId(form).dismissed_at, null)
  assert.equal(byId(first).kind, 'papers')
  assert.equal(byId(first).items[0].kind, 'paper')
})

test('get returns the kind of a papers reading', async (t) => {
  const { app, rows } = await setup(t)
  const id = seed(rows, { kind: 'papers', items: [paperItem(0, { name: 'Căn cước', required: true })] })
  const res = await call(app, 'GET', `${BASE}/${id}`)
  assert.equal(res.statusCode, 200, res.body)
  assert.equal(res.json().kind, 'papers')
})

test('a paper may be edited by name and type, but an empty name is a 422', async (t) => {
  const { app, rows } = await setup(t)
  const items = [paperItem(0, { name: 'Căn cước', required: true })]
  const id = seed(rows, { kind: 'papers', items })
  const apply = (value) => applyTo(app, id, accepted(items, { p1: { key: 'p1', action: 'edit', value: { ...items[0].value, ...value } } }), { documentsRequired: [] })
  assert.equal((await apply({ name: '  ' })).statusCode, 422)
  const ok = await apply({ name: 'Căn cước công dân', docType: 'can-cuoc' })
  assert.equal(ok.statusCode, 200, ok.body)
  assert.equal(ok.json().documentsRequired[0].name, 'Căn cước công dân')
  assert.equal(ok.json().documentsRequired[0].docType, 'can-cuoc')
})

test('a paper already there is matched whichever way the tone mark is placed', async (t) => {
  const { app, rows } = await setup(t)
  const items = [paperItem(0, { name: 'Giấy ủy quyền', required: false })]
  const id = seed(rows, { kind: 'papers', items })
  const res = await applyTo(app, id, accepted(items), { documentsRequired: [{ key: 'uq', name: 'Giấy uỷ quyền', required: false }] })
  assert.equal(res.json().documentsRequired.length, 1)
})

test('a papers reading with no paper stores nothing and leaves the open reading', async (t) => {
  const { readP, rows, files } = await setup(t)
  const open = seed(rows, { kind: 'papers', items: [paperItem(0, { name: 'Căn cước', required: true })] })
  const r = await readP({ chat: fakeChat([{ answer: JSON.stringify({ papers: [] }) }]).chat })
  assert.deepEqual([r.id, r.items], [null, []])
  assert.equal(rows.length, 1)
  assert.equal(rows.find((x) => x.id === open).dismissed_at, null)
  assert.equal(files.size, 0)
})

test('a failed write leaves the designer\'s open reading open, for a form and for papers', async (t) => {
  const { read, readP, rows } = await setup(t, { failPost: true })
  const form = seed(rows, { items: formItems() })
  const papers = seed(rows, { kind: 'papers', items: [paperItem(0, { name: 'Căn cước', required: true })] })
  await assert.rejects(read())
  await assert.rejects(readP())
  for (const id of [form, papers]) assert.equal(rows.find((r) => r.id === id).dismissed_at, null)
})
