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
import { validateService, publish, RESERVED, hoursOf, citationStatus, SERVICE_ERROR_PART } from './designer.js'
import { loadWorkCalendar } from './workHours.js'
import { buildApp } from './index.js'
import { promoteDueVersions } from './versions.js'
import { HttpError } from './forms.js'

const ARTICLES = ['luat-ho-tich-2014/dieu-16']
const ARTICLE_ROWS = [
  { id: 'luat-ho-tich-2014/dieu-16', law_slug: 'luat-ho-tich-2014', number: 16, title: 'Thủ tục đăng ký khai sinh', replaced_by: null, text: 'Điều 16. Thủ tục đăng ký khai sinh' },
  { id: 'luat-ho-tich-2014/dieu-3', law_slug: 'luat-ho-tich-2014', number: 3, title: 'Nội dung đăng ký hộ tịch', replaced_by: 'luat-ho-tich-2014/dieu-16', text: 'Điều 3. Nội dung đăng ký hộ tịch' },
  { id: 'luat-ho-tich-2014/phu-luc', law_slug: 'luat-ho-tich-2014', number: null, title: 'Phụ lục biểu mẫu', replaced_by: null, text: 'Phụ lục biểu mẫu' },
]
const LAW_ROWS = [{ slug: 'luat-ho-tich-2014', number: '60/2014/QH13', title: 'Luật Hộ tịch', effective_from: '2015-01-01' }]
const service = (over = {}) => ({
  '@type': 'GovernmentService',
  identifier: '9.000001',
  name: 'Thủ tục thử nghiệm',
  offers: { '@type': 'Offer', price: 0, priceCurrency: 'VND', description: 'Miễn phí' },
  processingTime: 'P1D',
  documentsRequired: [{ name: 'Tờ khai', required: true }],
  legislation: ['luat-ho-tich-2014/dieu-16'],
  'x:jurisdiction': 'noi-cu-tru',
  'x:fields': [
    { id: 'full_name', label: 'Họ tên', type: 'text', required: true },
    { id: 'count', label: 'Số bản', type: 'number', required: true },
    { id: 'when', label: 'Ngày', type: 'date', required: false },
    { id: 'kind', label: 'Loại', type: 'choice', required: true, options: ['A', 'B'] },
    { id: 'scan', label: 'Bản chụp', type: 'file', required: false },
  ],
  'x:steps': [{ title: 'Nộp hồ sơ' }, { title: 'Nhận kết quả', note: 'trong ngày' }],
  ...over,
})

test('a valid service has no errors', () => {
  assert.deepEqual(validateService(service(), [], ARTICLES), [])
})

test('x:verificationTime is optional, must be an hour-convertible duration when present', () => {
  assert.deepEqual(validateService(service({ 'x:verificationTime': 'P5D' }), [], ARTICLES), [])
  for (const bad of ['P5', 'P1M', '5 ngày', null, 5]) {
    assert.deepEqual(validateService(service({ 'x:verificationTime': bad }), [], ARTICLES), ['Thời hạn khi xác minh phải theo ISO 8601 quy ra giờ được, ví dụ P5D'], String(bad))
  }
})

test('rejects duplicate code', () => {
  assert.equal(validateService(service(), ['9.000001'], ARTICLES).length, 1)
  assert.match(validateService(service(), ['9.000001'], ARTICLES)[0], /Mã thủ tục/)
})

test('rejects reserved field id', () => {
  const fields = [...service()['x:fields'], { id: 'decision', label: 'Quyết định', type: 'text' }]
  assert.match(validateService(service({ 'x:fields': fields }), [], ARTICLES).join('\n'), /decision/)
})

test('rejects missing legislation / unknown article', () => {
  assert.equal(validateService(service({ legislation: [] }), [], ARTICLES).length, 1)
  assert.match(validateService(service({ legislation: ['khong-co/dieu-1'] }), [], ARTICLES).join('\n'), /khong-co\/dieu-1/)
})

test('rejects no required document', () => {
  assert.equal(validateService(service({ documentsRequired: [{ name: 'Bản sao', required: false }] }), [], ARTICLES).length, 1)
})

test('rejects bad field shapes, jurisdiction, duration and price', () => {
  const errors = validateService(service({
    'x:fields': [
      { id: '1bad', label: 'X', type: 'text' },
      { id: 'dup', label: 'X', type: 'text' },
      { id: 'dup', label: 'Y', type: 'text' },
      { id: 'pick', label: 'Z', type: 'choice', options: ['only'] },
      { id: 'blob', label: 'W', type: 'image' },
    ],
    'x:jurisdiction': 'tinh',
    processingTime: '3 ngày',
    offers: { price: -1, description: 'Miễn phí' },
  }), [], ARTICLES)
  assert.equal(errors.length, 7, errors.join('\n'))
})

test('x:certificateValidityMonths is optional, a whole number of months from 1 to 120 when present', () => {
  assert.deepEqual(validateService(service({ 'x:certificateValidityMonths': 6 }), [], ARTICLES), [])
  for (const bad of [0, 121, 1.5, '6', null]) {
    assert.deepEqual(validateService(service({ 'x:certificateValidityMonths': bad }), [], ARTICLES), ['Thời hạn của giấy phải từ 1 đến 120 tháng'], String(bad))
  }
})

test('holderName and holderBirthDate are ordinary field ids, and a field named like a step is not forged', () => {
  const holder = [{ id: 'holderName', label: 'Họ tên', type: 'text', required: true }, { id: 'holderBirthDate', label: 'Ngày sinh', type: 'date', required: true }, { id: 'ky_by', label: 'Ai ký', type: 'text' }]
  assert.deepEqual(validateService(service({ 'x:fields': holder }), [], ARTICLES), [])
})

const STEP_ERROR = 'Các bước người dân thấy cần từ 1 đến 10 bước'
test('x:steps is a list of 1 to 10 steps, each with a title of 1 to 120 characters and an optional note', () => {
  const steps = (n) => Array.from({ length: n }, (_, i) => ({ title: `Bước ${i + 1}` }))
  assert.deepEqual(validateService(service({ 'x:steps': steps(10) }), [], ARTICLES), [])
  for (const bad of [undefined, null, 'bước', [], steps(11)]) assert.deepEqual(validateService(service({ 'x:steps': bad }), [], ARTICLES), [STEP_ERROR], JSON.stringify(bad))
  assert.deepEqual(validateService(service({ 'x:steps': [{ title: 'a'.repeat(120) }] }), [], ARTICLES), [])
  for (const title of ['', '  ', 'a'.repeat(121), 5, undefined]) {
    assert.deepEqual(validateService(service({ 'x:steps': [{ title: 'Đầu' }, { title }] }), [], ARTICLES), ['Bước người dân thấy thứ 2: tiêu đề cần từ 1 đến 120 ký tự'], String(title))
  }
  assert.deepEqual(validateService(service({ 'x:steps': [{ title: 'Đầu', note: 5 }] }), [], ARTICLES), ['Bước người dân thấy thứ 1: ghi chú tối đa 300 ký tự'])
  assert.deepEqual(validateService(service({ 'x:steps': [null] }), [], ARTICLES), ['Bước người dân thấy thứ 1: tiêu đề cần từ 1 đến 120 ký tự'])
})

test('every sentence of validateService belongs to exactly one part of the procedure', () => {
  const field = (over) => ({ id: 'ok_id', label: 'Nhãn', type: 'text', ...over })
  // Between them these drafts reach every refusal of validateService.
  const errors = [
    validateService({}, [], ARTICLES),
    validateService(service({
      legislation: ['khong-co/dieu-1'],
      'x:fields': [field({ id: '1bad' }), field(), field(), field({ id: 'decision' }), field({ id: 'no_label', label: '' }), field({ id: 'odd', type: 'image' }), field({ id: 'pick', type: 'choice' })],
      'x:steps': [null, { title: 'Đầu', note: 5 }],
      'x:verificationTime': 'P5',
      'x:certificateValidityMonths': 0,
    }), ['9.000001'], ARTICLES),
  ].flat()
  const partsOf = (message) => SERVICE_ERROR_PART.filter(([pattern]) => pattern.test(message)).map(([, part]) => part)
  for (const message of errors) assert.equal(partsOf(message).length, 1, message)
  const expected = {
    'Cần ít nhất một giấy tờ bắt buộc': 'giay-to',
    'Danh sách trường thông tin không hợp lệ': 'to-khai',
    'Trường thứ 5 (no_label): thiếu nhãn (tối đa 200 ký tự)': 'to-khai',
    'Các bước người dân thấy cần từ 1 đến 10 bước': 'quy-trinh',
    'Bước người dân thấy thứ 2: ghi chú tối đa 300 ký tự': 'quy-trinh',
    'Thời hạn của giấy phải từ 1 đến 120 tháng': 'thong-tin',
  }
  for (const [message, part] of Object.entries(expected)) {
    assert.ok(errors.includes(message), message)
    assert.deepEqual(partsOf(message), [part], message)
  }
})

test('rejects prototype keys as field types', () => {
  const errors = validateService(service({ 'x:fields': [{ id: 'odd', label: 'Lạ', type: 'constructor' }, { id: 'odd2', label: 'Lạ', type: '__proto__' }] }), [], ARTICLES)
  assert.equal(errors.length, 2, errors.join('\n'))
})

test('requires a fee description', () => {
  assert.equal(validateService(service({ offers: { price: 0, description: ' ' } }), [], ARTICLES).length, 1)
  assert.equal(validateService(service({ offers: { price: 0 } }), [], ARTICLES).length, 1)
})

test('choice options must be distinct and trimmed', () => {
  const field = (options) => service({ 'x:fields': [{ id: 'kind', label: 'Loại', type: 'choice', options }] })
  assert.equal(validateService(field(['A', 'A']), [], ARTICLES).length, 1)
  assert.equal(validateService(field(['A', ' B']), [], ARTICLES).length, 1)
})

test('signed_by and issueError are reserved, ky_by is not', () => {
  assert.ok(RESERVED.includes('signed_by') && RESERVED.includes('issueError') && !RESERVED.includes('ky_by'))
  for (const id of ['flow', 'deadlineAt', 'xac_minh_da_cong', 'supplementFrom', 'result', 'signed_by_name', 'signed_by_title']) assert.ok(RESERVED.includes(id), id)
  for (const id of ['ky_by_name', 'ky_by_title']) assert.equal(RESERVED.includes(id), false, id)
})

test('a field cannot take the name or title printed as the approver', () => {
  for (const id of ['signed_by', 'signed_by_name', 'signed_by_title']) {
    const errors = validateService(service({ 'x:fields': [{ id, label: 'Người ký', type: 'text' }] }), [], ARTICLES)
    assert.deepEqual(errors, [`Trường thứ 1 (${id}): mã "${id}" do hệ thống dùng, hãy đặt mã khác`])
  }
})

/**
 * Stateful stand-in for PostgREST: services rows and the calls made.
 */
function fakePlatform(rows = [], { articles = ARTICLE_ROWS, laws = LAW_ROWS, drafts = [] } = {}) {
  const calls = []
  const services = new Map(rows.map((r) => [r.code, r]))
  const eq = (params) => params.get('code')?.replace(/^eq\./, '')
  const gw = async (_token, path, opts = {}) => {
    const method = opts.method ?? 'GET'
    const [base, query = ''] = path.split('?')
    const params = new URLSearchParams(query)
    calls.push(`${method} ${base}`)
    if (base === '/data/law_articles') return articles
    if (base === '/data/laws') return laws
    if (base === '/data/drafts' && method === 'GET') return drafts
    if (base === '/data/services' && method === 'GET') return [...services.values()].filter((r) => !eq(params) || r.code === eq(params))
    if (base === '/data/services' && method === 'POST') { for (const r of opts.body) services.set(r.code, { ...services.get(r.code), ...r }); return [] }
    if (base === '/data/services' && method === 'PATCH') { services.set(eq(params), { ...services.get(eq(params)), ...opts.body }); return null }
    throw new Error(`Unexpected gateway request: ${method} ${path}`)
  }
  return { calls, services, gw, sync: async () => { calls.push('sync'); return {} } }
}
const writes = (calls) => calls.filter((c) => !c.startsWith('GET'))

test('publish writes the service without touching Flowable', async () => {
  const { calls, services, gw, sync } = fakePlatform()
  const requests = []
  const spy = async (token, path, opts) => { requests.push(path); return gw(token, path, opts) }
  assert.deepEqual(await publish('svc', service(), 'quantri', { gw: spy, sync }), { code: '9.000001' })
  assert.equal(requests.some((path) => path.startsWith('/workflow')), false)
  assert.deepEqual(writes(calls), ['POST /data/services', 'sync'])
  const row = services.get('9.000001')
  assert.deepEqual([row.status, row.process_key, row.draft, row.updated_by, row.jurisdiction], ['xuat-ban', null, null, 'quantri', 'noi-cu-tru'])
  assert.deepEqual(row.jsonld, service())
})

// Approval and the hourly promotion publish later, done by someone else: an edit the officer saved meanwhile must survive.
test('publish keeps a draft saved after the published body, and clears one equal to it', async () => {
  const later = service({ name: 'Bản sửa tiếp sau khi trình' })
  const { services, gw, sync } = fakePlatform([{ code: '9.000001', name: 'Cũ', jsonld: service({ name: 'Bản cũ' }), status: 'xuat-ban', draft: later }])
  await publish('svc', service(), 'lanhdao.so', { gw, sync })
  assert.deepEqual(services.get('9.000001').jsonld, service())
  assert.deepEqual(services.get('9.000001').draft, later)

  const same = fakePlatform([{ code: '9.000001', name: 'Cũ', jsonld: service({ name: 'Bản cũ' }), status: 'xuat-ban', draft: structuredClone(service()) }])
  await publish('svc', service(), 'lanhdao.so', { gw: same.gw, sync: same.sync })
  assert.equal(same.services.get('9.000001').draft, null)
})

test('a draft saved after a dated version was approved survives its promotion', async () => {
  const later = service({ name: 'Bản sửa tiếp sau khi trình' })
  const { services, gw: inner, sync } = fakePlatform([{ code: '9.000001', name: 'Cũ', jsonld: service({ name: 'Bản cũ' }), status: 'xuat-ban', draft: later }])
  const gw = async (token, path, opts) => (path.startsWith('/data/service_versions')
    ? [{ code: '9.000001', effective_from: '2027-03-01', jsonld: service() }]
    : inner(token, path, opts))
  assert.deepEqual(await promoteDueVersions({ gw, svc: 'svc', today: '2027-03-01', sync }), ['9.000001'])
  assert.deepEqual(services.get('9.000001').jsonld, service())
  assert.deepEqual(services.get('9.000001').draft, later)
})

test('publish calls afterPublish with the service once it is stored, and not when invalid', async () => {
  const { calls, gw, sync } = fakePlatform()
  const seen = []
  const afterPublish = async (s) => { seen.push([s.identifier, calls.filter((c) => c.startsWith('POST /data/services')).length]) }
  await publish('svc', service(), 'quantri', { gw, sync, afterPublish })
  assert.deepEqual(seen, [['9.000001', 1]])
  await assert.rejects(publish('svc', service({ name: '' }), 'quantri', { gw, sync, afterPublish }))
  assert.equal(seen.length, 1)
})

test('publish of an invalid service writes nothing and lists the errors', async () => {
  const { calls, gw, sync } = fakePlatform()
  await assert.rejects(publish('svc', service({ legislation: [] }), 'quantri', { gw, sync }), (e) => e.status === 400 && e.errors.length === 1)
  assert.deepEqual(writes(calls), [])
})

async function app(t, roles, rows = [], { snapshots, articles, laws, drafts, now, putFile } = {}) {
  const env = { ...process.env }
  t.after(() => { process.env = env })
  process.env = { ...env, INSTANCE_ID: 'hcm' }
  const fake = fakePlatform(rows, { articles, laws, drafts })
  const instance = await buildApp({ logger: false,
    verifyUser: async (header) => { if (!header) throw new HttpError(401, 'Chưa đăng nhập'); return { username: 'quantri', roles, token: 'user' } },
    bffToken: async () => 'service',
    gw: fake.gw,
    sync: fake.sync,
    snapshots,
    now,
    putFile,
  })
  t.after(() => instance.close())
  const call = (method, url, payload) => instance.inject({ method, url, headers: { authorization: 'Bearer x' }, payload })
  return { call, ...fake }
}

test('non-designer gets 403 on the workshop routes', async (t) => {
  const { call, calls } = await app(t, ['cong-chuc'], [{ code: '9.000001', jsonld: service(), status: 'nhap' }])
  assert.equal((await call('GET', '/api/designer/services')).statusCode, 403)
  assert.equal((await call('PUT', '/api/designer/services/9.000001', service())).statusCode, 403)
  assert.deepEqual(calls, [])
})

test('a new draft is stored as nhap and a bad draft is refused with 400', async (t) => {
  const { call, services } = await app(t, ['chuyen-vien-so'])
  assert.equal((await call('PUT', '/api/designer/services/9.000001', service({ identifier: 'khac' }))).statusCode, 400)
  const saved = await call('PUT', '/api/designer/services/9.000001', service({ legislation: [] }))
  assert.equal(saved.statusCode, 200, saved.body)
  assert.equal(services.get('9.000001').status, 'nhap')
  assert.equal((await call('PUT', '/api/designer/services/9.000001?new=1', service())).statusCode, 400)
})

test('saving a draft keeps the published version live', async (t) => {
  const live = service()
  const { call, services } = await app(t, ['chuyen-vien-so'], [{ code: '9.000001', name: live.name, jsonld: live, status: 'xuat-ban', draft: null }])
  const edit = service({ name: 'Tên mới đang soạn' })
  assert.equal((await call('PUT', '/api/designer/services/9.000001', edit)).statusCode, 200)
  const row = services.get('9.000001')
  assert.equal(row.status, 'xuat-ban')
  assert.equal(row.name, live.name)
  assert.deepEqual(row.jsonld, live)
  assert.deepEqual(row.draft, edit)
  const listed = (await call('GET', '/api/designer/services')).json()
  assert.deepEqual(listed[0].draft, edit)
  assert.deepEqual(listed[0].jsonld, live)
})

test('the list carries each code\'s state', async (t) => {
  const live = service()
  const row = { code: '9.000001', name: live.name, jsonld: live, status: 'xuat-ban', draft: null }
  const { call } = await app(t, ['chuyen-vien-so'], [row], { drafts: [{ ref: '9.000001', status: 'tra-ve' }] })
  const listed = (await call('GET', '/api/designer/services')).json()
  assert.equal(listed[0].state, 'tra-ve')
  assert.equal(listed[0].code, '9.000001')
})

test('there is no direct publish: a draft only goes live through approval', async (t) => {
  const live = service()
  const { call, services } = await app(t, ['chuyen-vien-so'], [{ code: '9.000001', name: live.name, jsonld: live, status: 'xuat-ban', draft: null }])
  const edit = service({ name: 'Tên mới đang soạn' })
  await call('PUT', '/api/designer/services/9.000001', edit)
  const res = await call('POST', '/api/designer/services/9.000001/publish')
  assert.equal(res.statusCode, 404)
  const row = services.get('9.000001')
  assert.deepEqual([row.status, row.name, row.draft], ['xuat-ban', live.name, edit])
  assert.deepEqual(row.jsonld, live)
})

test('the legislation picker searches articles in force by law number, article and title', async (t) => {
  const { call } = await app(t, ['chuyen-vien-so'])
  const found = (q) => call('GET', `/api/designer/articles?q=${encodeURIComponent(q)}`).then((r) => r.json().map((a) => a.id))
  assert.deepEqual(await found('khai sinh'), ['luat-ho-tich-2014/dieu-16'])
  assert.deepEqual(await found('60/2014 điều 16'), ['luat-ho-tich-2014/dieu-16'])
  assert.deepEqual(await found('NỘI DUNG'), [], 'a replaced article is not offered')
  const [annex] = (await call('GET', '/api/designer/articles?q=phụ lục')).json()
  assert.deepEqual(annex, { id: 'luat-ho-tich-2014/phu-luc', law: '60/2014/QH13', article: 'Phụ lục', title: 'Phụ lục biểu mẫu' })
  assert.equal((await call('GET', '/api/designer/articles')).json().length, 2)
})

// Luật Hộ tịch 2026 takes effect on 2027-03-01; the picker follows the day the server is asked, not the day it started.
const FUTURE_LAW = { slug: 'luat-moi', number: '03/2026/QH16', title: 'Luật Hộ tịch', effective_from: '2027-03-01' }
const FUTURE_ARTICLE = { id: 'luat-moi/dieu-1', law_slug: 'luat-moi', number: 1, title: 'Phạm vi điều chỉnh', replaced_by: null, text: 'Điều 1. Phạm vi điều chỉnh' }
const withFutureLaw = { laws: [...LAW_ROWS, FUTURE_LAW], articles: [...ARTICLE_ROWS, FUTURE_ARTICLE] }

test('the legislation picker finds articles by the name of their law, with or without accents, and lifts the article asked for', async (t) => {
  const khaiTu = { id: 'luat-ho-tich-2014/dieu-32', law_slug: 'luat-ho-tich-2014', number: 32, title: 'Đăng ký khai tử', replaced_by: null, text: 'Điều 32' }
  const { call } = await app(t, ['chuyen-vien-so'], [], { articles: [...ARTICLE_ROWS, khaiTu] })
  const found = (q) => call('GET', `/api/designer/articles?q=${encodeURIComponent(q)}`).then((r) => r.json().map((a) => a.id))
  assert.deepEqual(await found('Luật Hộ tịch'), ['luat-ho-tich-2014/dieu-16', 'luat-ho-tich-2014/phu-luc', 'luat-ho-tich-2014/dieu-32'])
  assert.deepEqual((await found('luat ho tich 32'))[0], 'luat-ho-tich-2014/dieu-32')
  assert.deepEqual(await found('60/2014'), ['luat-ho-tich-2014/dieu-16', 'luat-ho-tich-2014/phu-luc', 'luat-ho-tich-2014/dieu-32'])
})

test('the legislation picker filters by a bare number: a whole token of the law number, the article or the title', async (t) => {
  const decree = { slug: 'nd-123-2015', number: '123/2015/NĐ-CP', title: 'Nghị định hướng dẫn', effective_from: '2016-01-01' }
  const dd = { id: 'nd-123-2015/dieu-3', law_slug: 'nd-123-2015', number: 3, title: 'Giải thích', replaced_by: null, text: 'x' }
  const d13 = { id: 'luat-ho-tich-2014/dieu-13', law_slug: 'luat-ho-tich-2014', number: 13, title: 'Đăng ký lại', replaced_by: null, text: 'x' }
  const { call } = await app(t, ['chuyen-vien-so'], [], { laws: [...LAW_ROWS, decree], articles: [...ARTICLE_ROWS, dd, d13] })
  const found = (q) => call('GET', `/api/designer/articles?q=${encodeURIComponent(q)}`).then((r) => r.json().map((a) => a.id))
  assert.deepEqual(await found('123'), ['nd-123-2015/dieu-3'])
  assert.deepEqual(await found('2014'), ['luat-ho-tich-2014/dieu-16', 'luat-ho-tich-2014/phu-luc', 'luat-ho-tich-2014/dieu-13'])
  assert.deepEqual(await found('điều 3'), ['nd-123-2015/dieu-3'], 'Điều 13 and a 3 inside 2014 do not match')
})

test('the legislation picker offers both laws of the same name on a day when both are in force', async (t) => {
  const { call } = await app(t, ['chuyen-vien-so'], [], { ...withFutureLaw, now: () => new Date('2027-03-01T00:00:00+07:00') })
  const found = (await call('GET', `/api/designer/articles?q=${encodeURIComponent('Luật Hộ tịch')}`)).json().map((a) => a.id)
  assert.ok(found.includes('luat-moi/dieu-1') && found.includes('luat-ho-tich-2014/dieu-16'))
})

test('the legislation picker leaves out articles of a law not yet in force, and offers them from the effective day', async (t) => {
  let day = '2027-02-28T10:00:00+07:00'
  const { call } = await app(t, ['chuyen-vien-so'], [], { ...withFutureLaw, now: () => new Date(day) })
  const ids = async () => (await call('GET', '/api/designer/articles?q=phạm vi')).json().map((a) => a.id)
  assert.deepEqual(await ids(), [])
  day = '2027-03-01T00:00:00+07:00'
  assert.deepEqual(await ids(), ['luat-moi/dieu-1'])
})

test('lookup reports a citation of a law not yet in force as pending, and ok from the effective day', async (t) => {
  let day = '2027-02-28T10:00:00+07:00'
  const row = { code: '9.000009', name: 'Thủ tục thử', jsonld: service({ identifier: '9.000009', legislation: ['luat-moi/dieu-1'] }), status: 'nhap', draft: null }
  const { call } = await app(t, ['chuyen-vien-so'], [row], { ...withFutureLaw, now: () => new Date(day) })
  const citation = async () => (await lookupOf(call, '9.000009')).json().citations[0]
  assert.deepEqual(await citation(), { id: 'luat-moi/dieu-1', status: 'pending', label: '03/2026/QH16 – Điều 1. Phạm vi điều chỉnh', replacedBy: null, effectiveFrom: '2027-03-01' })
  day = '2027-03-01T00:00:00+07:00'
  assert.equal((await citation()).status, 'ok')
})

const ENDED_LAW = { slug: 'luat-cu', number: '60/2014/QH13', title: 'Luật Hộ tịch', effective_from: '2016-01-01', effective_to: '2027-02-28' }
const ENDED_ARTICLE = { id: 'luat-cu/dieu-1', law_slug: 'luat-cu', number: 1, title: 'Phạm vi cũ', replaced_by: null, text: 'Điều 1. Phạm vi cũ' }

test('the legislation picker stops offering the articles of a law after its last day', async (t) => {
  let day = '2027-02-28T23:00:00+07:00'
  const { call } = await app(t, ['chuyen-vien-so'], [], { laws: [...LAW_ROWS, ENDED_LAW], articles: [...ARTICLE_ROWS, ENDED_ARTICLE], now: () => new Date(day) })
  const ids = async () => (await call('GET', '/api/designer/articles?q=phạm vi cũ')).json().map((a) => a.id)
  assert.deepEqual(await ids(), ['luat-cu/dieu-1'])
  day = '2027-03-01T00:00:00+07:00'
  assert.deepEqual(await ids(), [])
})

test('lookup reports a citation of a law that has ended as expired with its last day, and ok on that day', async (t) => {
  let day = '2027-03-01T10:00:00+07:00'
  const row = { code: '9.000009', name: 'Thủ tục thử', jsonld: service({ identifier: '9.000009', legislation: ['luat-cu/dieu-1'] }), status: 'nhap', draft: null }
  const { call } = await app(t, ['chuyen-vien-so'], [row], { laws: [...LAW_ROWS, ENDED_LAW], articles: [...ARTICLE_ROWS, ENDED_ARTICLE], now: () => new Date(day) })
  const citation = async () => (await lookupOf(call, '9.000009')).json().citations[0]
  assert.deepEqual(await citation(), { id: 'luat-cu/dieu-1', status: 'expired', label: '60/2014/QH13 – Điều 1. Phạm vi cũ', replacedBy: null, effectiveTo: '2027-02-28' })
  day = '2027-02-28T10:00:00+07:00'
  assert.equal((await citation()).status, 'ok')
})

test('the legislation picker follows the asked day instead of today', async (t) => {
  const { call } = await app(t, ['chuyen-vien-so'], [], { laws: [...LAW_ROWS, ENDED_LAW, FUTURE_LAW], articles: [...ARTICLE_ROWS, ENDED_ARTICLE, FUTURE_ARTICLE], now: () => new Date('2027-02-20T10:00:00+07:00') })
  const ids = async (query) => (await call('GET', `/api/designer/articles?q=phạm vi${query}`)).json().map((a) => a.id)
  assert.deepEqual(await ids(''), ['luat-cu/dieu-1'])
  assert.deepEqual(await ids('&asOf=2027-02-28'), ['luat-cu/dieu-1'])
  assert.deepEqual(await ids('&asOf=2027-03-01'), ['luat-moi/dieu-1'])
  assert.deepEqual(await ids('&asOf=2020-01-01'), ['luat-cu/dieu-1'])
  for (const bad of ['abc', '2027-02-30', '2019-12-31']) assert.equal((await call('GET', `/api/designer/articles?asOf=${bad}`)).statusCode, 400, bad)
})

test('lookup reads the citations as of the asked day, and refuses a bad day', async (t) => {
  const row = { code: '9.000009', name: 'Thủ tục thử', jsonld: service({ identifier: '9.000009', legislation: ['luat-cu/dieu-1', 'luat-moi/dieu-1'] }), status: 'nhap', draft: null }
  const { call } = await app(t, ['chuyen-vien-so'], [row], { laws: [...LAW_ROWS, ENDED_LAW, FUTURE_LAW], articles: [...ARTICLE_ROWS, ENDED_ARTICLE, FUTURE_ARTICLE], now: () => new Date('2027-02-20T10:00:00+07:00') })
  const statuses = async (query) => (await call('GET', `/api/designer/lookup/9.000009${query}`)).json().citations.map((c) => c.status)
  assert.deepEqual(await statuses(''), ['ok', 'pending'])
  assert.deepEqual(await statuses('?asOf=2027-03-01'), ['expired', 'ok'])
  assert.deepEqual(await statuses('?asOf=2027-02-28'), ['ok', 'pending'])
  assert.equal((await call('GET', '/api/designer/lookup/9.000009?asOf=2027-03-32')).statusCode, 400)
  assert.equal((await call('GET', '/api/designer/lookup/9.000009?asOf=')).statusCode, 200, 'an empty asOf is today')
})

test('the legislation picker is for designers only', async (t) => {
  const { call } = await app(t, ['cong-chuc'])
  assert.equal((await call('GET', '/api/designer/articles?q=a')).statusCode, 403)
})

// A snapshot file holds only the national keys; readSnapshots adds flags the lookup must not pass on as service keys.
const SNAPSHOT_SERVICE = {
  '@type': 'GovernmentService', identifier: '9.000002', name: 'Thủ tục chỉ có ảnh chụp', offers: service().offers, processingTime: 'P1D',
  documentsRequired: service().documentsRequired, legislation: ['luat-ho-tich-2014/dieu-16'], 'x:jurisdiction': 'noi-cu-tru',
}
const SNAPSHOT_9_000002 = { ...SNAPSHOT_SERVICE, source: 'snapshot', locked: false, reviewed: false }
const lookupOf = (call, code) => call('GET', `/api/designer/lookup/${encodeURIComponent(code)}`)

test('lookup falls back to the bundled snapshot, unreviewed and unlocked, without the snapshot flags in the service', async (t) => {
  const { call } = await app(t, ['chuyen-vien-so'], [], { snapshots: new Map([['9.000002', SNAPSHOT_9_000002]]) })
  const res = await lookupOf(call, '9.000002')
  assert.equal(res.statusCode, 200, res.body)
  const body = res.json()
  assert.deepEqual([body.source, body.locked, body.ref, body.reviewed, body.existing], ['snapshot', false, null, false, false])
  assert.deepEqual(body.service, SNAPSHOT_SERVICE)
  // The page fills exactly the national keys the snapshot carries.
  assert.deepEqual(body.nationalFields, Object.keys(SNAPSHOT_SERVICE).filter((k) => k !== '@type'))
  assert.deepEqual(body.citations.map((c) => [c.id, c.status]), [['luat-ho-tich-2014/dieu-16', 'ok']])
})

test('a citation the law store lacks is reported missing and the lookup still answers', async (t) => {
  const snapshots = new Map([['9.000002', SNAPSHOT_9_000002]])
  const { call } = await app(t, ['chuyen-vien-so'], [], { snapshots, articles: ARTICLE_ROWS.filter((a) => a.id !== 'luat-ho-tich-2014/dieu-16') })
  const res = await lookupOf(call, '9.000002')
  assert.equal(res.statusCode, 200, res.body)
  assert.deepEqual(res.json().citations, [{ id: 'luat-ho-tich-2014/dieu-16', status: 'missing', label: null, replacedBy: null }])
  assert.deepEqual(res.json().service.legislation, ['luat-ho-tich-2014/dieu-16'])
})

test('lookup of a code that has a snapshot and a row says so, gives the snapshot values and citations, and the row as it is', async (t) => {
  const draft = { ...SNAPSHOT_SERVICE, name: 'Bản đang soạn' }
  const snapshots = new Map([['9.000002', SNAPSHOT_9_000002]])
  const { call } = await app(t, ['chuyen-vien-so'], [{ code: '9.000002', name: SNAPSHOT_SERVICE.name, jsonld: SNAPSHOT_SERVICE, status: 'nhap', draft }], { snapshots })
  const body = (await lookupOf(call, '9.000002')).json()
  assert.deepEqual([body.existing, body.status, body.source], [true, 'nhap', 'snapshot'])
  assert.equal(body.service.name, SNAPSHOT_SERVICE.name)
  assert.equal(body.citations.length, 1)
  assert.deepEqual(body.current, draft, 'the row as the designer left it, draft first')
})

test('lookup of a code with a snapshot and a row reads the citations from the row\'s draft, not the snapshot', async (t) => {
  const draft = { ...SNAPSHOT_SERVICE, legislation: ['luat-ho-tich-2014/phu-luc'] }
  const snapshots = new Map([['9.000002', SNAPSHOT_9_000002]])
  const { call } = await app(t, ['chuyen-vien-so'], [{ code: '9.000002', name: SNAPSHOT_SERVICE.name, jsonld: SNAPSHOT_SERVICE, status: 'nhap', draft }], { snapshots })
  const body = (await lookupOf(call, '9.000002')).json()
  assert.deepEqual(body.citations.map((c) => c.id), ['luat-ho-tich-2014/phu-luc'])
})

// Q12: a code the province already has opens that row, even with no national values to fill from.
test('lookup of a code that only has a row answers with that row', async (t) => {
  const draft = service({ identifier: '9.000008', name: 'Bản nháp tự soạn' })
  const { call } = await app(t, ['chuyen-vien-so'], [
    { code: '9.000008', name: 'Thủ tục tự soạn', jsonld: service({ identifier: '9.000008' }), status: 'xuat-ban', draft },
    { code: '9.000007', name: 'Thủ tục cũ', jsonld: service({ identifier: '9.000007', legislation: ['khong-co/dieu-1', 5] }), status: 'nhap', draft: null },
    { code: '9.000006', name: 'Thủ tục lạ', jsonld: service({ identifier: '9.000006', legislation: 'x' }), status: 'nhap', draft: null },
  ], { snapshots: new Map() })
  const res = await lookupOf(call, '9.000008')
  assert.equal(res.statusCode, 200, res.body)
  const body = res.json()
  assert.deepEqual([body.source, body.locked, body.ref, body.reviewed, body.existing, body.status], ['row', false, null, false, true, 'xuat-ban'])
  assert.deepEqual(body.service, draft)
  assert.deepEqual(body.current, draft)
  assert.deepEqual(body.nationalFields, [])
  assert.deepEqual(body.citations.map((c) => [c.id, c.status]), [['luat-ho-tich-2014/dieu-16', 'ok']])
  // A row is not validated until it is published, so only its string ids are matched.
  assert.deepEqual((await lookupOf(call, '9.000007')).json().citations.map((c) => [c.id, c.status]), [['khong-co/dieu-1', 'missing']])
  assert.deepEqual((await lookupOf(call, '9.000006')).json().citations, [])
})

test('lookup of a code found nowhere answers 404, a malformed code 400', async (t) => {
  const { call } = await app(t, ['chuyen-vien-so'], [{ code: '9.000008', name: 'Thủ tục tự soạn', jsonld: service(), status: 'nhap', draft: null }], { snapshots: new Map() })
  const missing = await lookupOf(call, '9.000009')
  assert.equal(missing.statusCode, 404)
  assert.equal(missing.json().message, 'Mã 9.000009 chưa có trong danh mục quốc gia. Bạn vẫn dựng được: nhập tên thủ tục và nơi nộp ở dưới.')
  const outside = await lookupOf(call, '9.000001')
  assert.equal(outside.statusCode, 404)
  assert.equal(outside.json().message, 'Mã 9.000001 chưa có trong danh mục quốc gia. Bạn vẫn dựng được: nhập tên thủ tục và nơi nộp ở dưới.')
  const bad = await lookupOf(call, 'ABC')
  assert.equal(bad.statusCode, 400)
  assert.equal(bad.json().message, 'Mã thủ tục không hợp lệ')
})

test('lookup answers 401 without a token and 403 for a non-designer', async (t) => {
  const { call, calls } = await app(t, [])
  assert.equal((await lookupOf(call, '9.000001')).statusCode, 403)
  assert.equal(calls.length, 0)
  const anon = await buildApp({ logger: false, verifyUser: async (h) => { if (!h) throw new HttpError(401, 'Chưa đăng nhập'); return { username: 'a', roles: ['chuyen-vien-so'], token: 'x' } }, bffToken: async () => 's', gw: async () => [] })
  t.after(() => anon.close())
  assert.equal((await anon.inject({ method: 'GET', url: '/api/designer/lookup/1.000894' })).statusCode, 401)
})

test('lookup limits each user to 30 requests a minute', async (t) => {
  const instance = await buildApp({ logger: false,
    verifyUser: async (header) => { if (!header) throw new HttpError(401, 'Chưa đăng nhập'); return { username: header.slice(7), roles: ['chuyen-vien-so'], token: 'user' } },
    bffToken: async () => 'service',
    gw: async () => [],
  })
  t.after(() => instance.close())
  // The bundled snapshot answers with no package and an empty law store, so every request is a 200.
  const as = (user) => instance.inject({ method: 'GET', url: '/api/designer/lookup/1.000894', headers: { authorization: `Bearer ${user}` } })
  for (let i = 0; i < 30; i++) assert.equal((await as('user-a')).statusCode, 200, `request ${i + 1}`)
  assert.equal((await as('user-a')).statusCode, 429)
  assert.equal((await as('user-b')).statusCode, 200)
})

// [processingTime, accepted]: the ISO 8601 durations the publish check takes, including ones hoursOf cannot convert to hours.
const DURATION_CASES = [
  ['P5D', true], ['PT8H', true], ['P1W', true], ['P1DT4H', true], ['P1M', true], ['P1Y', true], ['PT30M', true], ['PT45S', true],
  ['', false], ['abc', false], ['P', false], ['PT', false], ['P1DT', false], ['p5d', false], [' P5D', false], ['P5D ', false], ['5D', false],
]
test('validateService accepts exactly the ISO 8601 deadlines', () => {
  const refusal = 'Thời hạn giải quyết phải theo ISO 8601, ví dụ P3D'
  for (const [processingTime, valid] of DURATION_CASES) {
    assert.equal(validateService(service({ processingTime }), [], ARTICLES).includes(refusal), !valid, JSON.stringify(processingTime))
  }
})

// Same table as CODE_CASES in app/web/lib/workshop.test.js: change both together. [what was typed, what the page sends or null].
// The server only sees what the page sends, so it reads the second column; a null row sends what was typed as it is.
const CODE_CASES = [
  [' 1.000894 ', '1.000894'],
  ['1.000894\u200b', '1.000894'],
  ['\ufeff2.000815', '2.000815'],
  ['ABC', null],
  ['ab', null],
  ['a'.repeat(41), null],
  ['1.000894/x', null],
]
test('lookup accepts every code the page sends and refuses what the page would not send', async (t) => {
  const { call } = await app(t, ['chuyen-vien-so'])
  for (const [raw, cleaned] of CODE_CASES) {
    const res = await lookupOf(call, cleaned ?? raw)
    if (cleaned === null) {
      assert.equal(res.statusCode, 400, JSON.stringify(raw))
      assert.equal(res.json().message, 'Mã thủ tục không hợp lệ', JSON.stringify(raw))
    } else {
      assert.ok([200, 404].includes(res.statusCode), `${JSON.stringify(raw)}: ${res.statusCode}`)
    }
  }
})

// Same table as FIELD_TYPES in app/web/lib/workshop.js, checked in app/web/lib/workshop.test.js (web/ and server/ may not
// import each other): change both together. A type that is not an own key falls back to text in the page preview; the server
// refuses it, so the preview never shows a form publishing would reject.
const TYPE_CASES = [
  ['text', true],
  ['number', true],
  ['date', true],
  ['choice', true],
  ['file', true],
  ['toString', false],
  ['constructor', false],
  ['hasOwnProperty', false],
  ['__proto__', false],
]
test('the field type table matches the page table, and a prototype member name is refused', () => {
  for (const [type, accepted] of TYPE_CASES) {
    const field = { id: 'pick', label: 'Chọn', type, required: true, options: ['A', 'B'] }
    const errors = validateService(service({ 'x:fields': [field] }), [], ARTICLES)
    assert.deepEqual(errors, accepted ? [] : ['Trường thứ 1 (pick): kiểu phải là một trong text, number, date, choice, file'], type)
  }
})

test('hoursOf counts a day as the calendar day and gives up on months', () => {
  assert.equal(hoursOf('P1D'), 7.5); assert.equal(hoursOf('P3D'), 22.5); assert.equal(hoursOf('P1W'), 37.5); assert.equal(hoursOf('PT4H'), 4); assert.equal(hoursOf('P1M'), null)
  assert.equal(hoursOf('P'), null); assert.equal(hoursOf(undefined), null); assert.equal(hoursOf('mai'), null)
})
test('hoursOf follows the working calendar it is given', () => {
  assert.equal(hoursOf('P2D', loadWorkCalendar({ WORK_HOURS: '08:00-12:00,13:00-17:00' })), 16)
})

const LAW_ROWS_ONE = [{ slug: 'luat-ho-tich-2014', number: '60/2014/QH13' }]
const CITE_ROWS = [
  { id: 'luat-ho-tich-2014/dieu-16', law_slug: 'luat-ho-tich-2014', number: 16, title: 'Thủ tục đăng ký khai sinh', replaced_by: null },
  { id: 'luat-ho-tich-2014/dieu-3', law_slug: 'luat-ho-tich-2014', number: 3, title: 'Nội dung đăng ký hộ tịch', replaced_by: 'luat-ho-tich-2014/dieu-16' },
  { id: 'luat-ho-tich-2014/phu-luc', law_slug: 'luat-ho-tich-2014', number: null, title: 'Phụ lục biểu mẫu', replaced_by: null },
  { id: 'luat-khac/dieu-1', law_slug: 'luat-khac', number: 1, title: 'Điều của một luật không có trong kho', replaced_by: null },
]
test('citationStatus reports each citation as ok, replaced or missing, with the label the picker shows', () => {
  const ids = ['luat-ho-tich-2014/dieu-16', 'luat-ho-tich-2014/dieu-3', 'khong-co/dieu-9', 'luat-ho-tich-2014/phu-luc']
  assert.deepEqual(citationStatus(ids, CITE_ROWS, LAW_ROWS_ONE), [
    { id: 'luat-ho-tich-2014/dieu-16', status: 'ok', label: '60/2014/QH13 – Điều 16. Thủ tục đăng ký khai sinh', replacedBy: null },
    { id: 'luat-ho-tich-2014/dieu-3', status: 'replaced', label: '60/2014/QH13 – Điều 3. Nội dung đăng ký hộ tịch', replacedBy: 'luat-ho-tich-2014/dieu-16' },
    { id: 'khong-co/dieu-9', status: 'missing', label: null, replacedBy: null },
    { id: 'luat-ho-tich-2014/phu-luc', status: 'ok', label: '60/2014/QH13 – Phụ lục. Phụ lục biểu mẫu', replacedBy: null },
  ])
})
test('citationStatus counts an article whose law is not in the store as missing, and copes with no citations', () => {
  assert.deepEqual(citationStatus(['luat-khac/dieu-1'], CITE_ROWS, LAW_ROWS_ONE), [{ id: 'luat-khac/dieu-1', status: 'missing', label: null, replacedBy: null }])
  assert.deepEqual(citationStatus([], CITE_ROWS, LAW_ROWS_ONE), [])
})
test('citationStatus marks an article of a law not yet in force as pending, and in force from the effective day itself', () => {
  const laws = [...LAW_ROWS_ONE, { slug: 'luat-moi', number: '03/2026/QH16', effective_from: '2027-03-01' }]
  const articles = [
    { id: 'luat-moi/dieu-1', law_slug: 'luat-moi', number: 1, title: 'Phạm vi điều chỉnh', replaced_by: null },
    { id: 'luat-moi/dieu-2', law_slug: 'luat-moi', number: 2, title: 'Điều đã bị thay', replaced_by: 'luat-moi/dieu-1' },
  ]
  assert.deepEqual(citationStatus(['luat-moi/dieu-1', 'khong-co/dieu-9'], articles, laws, '2027-02-28'), [
    { id: 'luat-moi/dieu-1', status: 'pending', label: '03/2026/QH16 – Điều 1. Phạm vi điều chỉnh', replacedBy: null, effectiveFrom: '2027-03-01' },
    { id: 'khong-co/dieu-9', status: 'missing', label: null, replacedBy: null },
  ])
  assert.equal(citationStatus(['luat-moi/dieu-1'], articles, laws, '2027-03-01')[0].status, 'ok')
  assert.equal(citationStatus(['luat-moi/dieu-2'], articles, laws, '2027-02-28')[0].status, 'replaced', 'replaced outranks pending')
})
test('citationStatus marks an article of a law that has ended as expired, with the last day, and ok on that last day', () => {
  const laws = [...LAW_ROWS_ONE, { slug: 'luat-cu', number: '60/2014/QH13', effective_from: '2015-01-01', effective_to: '2027-02-28' }]
  const articles = [
    { id: 'luat-cu/dieu-1', law_slug: 'luat-cu', number: 1, title: 'Phạm vi', replaced_by: null },
    { id: 'luat-cu/dieu-2', law_slug: 'luat-cu', number: 2, title: 'Điều đã bị thay', replaced_by: 'luat-cu/dieu-1' },
  ]
  assert.deepEqual(citationStatus(['luat-cu/dieu-1', 'khong-co/dieu-9'], articles, laws, '2027-03-01'), [
    { id: 'luat-cu/dieu-1', status: 'expired', label: '60/2014/QH13 – Điều 1. Phạm vi', replacedBy: null, effectiveTo: '2027-02-28' },
    { id: 'khong-co/dieu-9', status: 'missing', label: null, replacedBy: null },
  ])
  assert.equal(citationStatus(['luat-cu/dieu-1'], articles, laws, '2027-02-28')[0].status, 'ok')
  assert.equal(citationStatus(['luat-cu/dieu-2'], articles, laws, '2027-03-01')[0].status, 'replaced', 'replaced outranks expired')
})
test('citationStatus lets expired win over pending when a law reads as both', () => {
  const laws = [{ slug: 'luat-la', number: '1/2000', effective_from: '2028-01-01', effective_to: '2027-02-28' }]
  const articles = [{ id: 'luat-la/dieu-1', law_slug: 'luat-la', number: 1, title: 'X', replaced_by: null }]
  assert.equal(citationStatus(['luat-la/dieu-1'], articles, laws, '2027-06-01')[0].status, 'expired')
})
