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
import { existsSync } from 'node:fs'
import QRCode from 'qrcode'
import rateLimit from '@fastify/rate-limit'
import { HttpError } from '../forms.js'
import checklistRoutes from './checklists.js'
import { createSigner } from '../speechToken.js'

async function build(gw, extra = {}, options = {}) {
  const app = Fastify(options)
  app.setErrorHandler((err, _req, reply) => reply.code(err.status ?? err.statusCode ?? 500).send({ message: err instanceof HttpError ? err.message : 'loi' }))
  await app.register(checklistRoutes, { gw, bffToken: async () => 't', ...extra })
  return app
}

test('unknown code gives 404 with the Vietnamese message', async () => {
  const app = await build(async () => [])
  const res = await app.inject({ url: '/public/checklists/PCB-0000-00' })
  assert.equal(res.statusCode, 404)
  assert.equal(res.json().message, 'Không tìm thấy phiếu, có thể phiếu đã hết hạn')
  const bad = await app.inject({ url: '/public/checklists/nonsense' })
  assert.equal(bad.statusCode, 404)
})

test('qr.svg points at /phieu?ma=', async () => {
  const before = process.env.PUBLIC_URL
  process.env.PUBLIC_URL = 'http://example.test'
  try {
    const app = await build(async () => [])
    const res = await app.inject({ url: '/public/checklists/pcb%207k2q%209m/qr.svg' })
    assert.equal(res.statusCode, 200)
    assert.match(res.headers['content-type'], /^image\/svg\+xml/)
    assert.equal(res.body, await QRCode.toString('http://example.test/phieu?ma=PCB-7K2Q-9M', { type: 'svg' }))
  } finally {
    if (before === undefined) delete process.env.PUBLIC_URL
    else process.env.PUBLIC_URL = before
  }
})

test('create records a lap-phieu usage event and rejects a bad ward', async () => {
  const posts = []
  const gw = async (_svc, path, { method, body } = {}) => {
    if (path.startsWith('/data/services')) return [{ jsonld: { identifier: 'S1', provider: 'UBND', documentsRequired: [] } }]
    if (path.startsWith('/data/service_rules')) return []
    if (method === 'POST') posts.push({ path, body })
    return [body]
  }
  const app = await build(gw)
  const bad = await app.inject({ method: 'POST', url: '/public/checklists', payload: { serviceCode: 'S1', wardCode: 'abc', facts: {} } })
  assert.equal(bad.statusCode, 400)
  const res = await app.inject({ method: 'POST', url: '/public/checklists', payload: { serviceCode: 'S1', facts: {}, confirmed: [] } })
  assert.equal(res.statusCode, 200)
  assert.match(res.json().code, /^PCB-/)
  assert.deepEqual(posts.find((p) => p.path === '/data/usage_events').body, { kind: 'lap-phieu', service_code: 'S1', ward_code: null })
})

test('the checklist summary is signed for reading aloud', async () => {
  const gw = async (_svc, path) => {
    if (path.startsWith('/data/services')) return [{ jsonld: { identifier: 'S1', provider: 'UBND xã', documentsRequired: [{ key: 'a', name: 'Tờ khai', required: true, docType: 'to-khai' }, { key: 'b', name: 'Giấy tuỳ thân', required: true }] } }]
    if (path.startsWith('/data/service_rules')) return []
    if (path.startsWith('/data/checklists')) return [{ service_code: 'S1', ward_code: null, facts: {}, confirmed: [{ docType: 'to-khai', source: 'tai-xuong' }] }]
    return []
  }
  const app = await build(gw, { signer: createSigner() })
  const res = await app.inject({ url: '/public/checklists/PCB-7K2Q-9M' })
  assert.equal(res.statusCode, 200)
  const body = res.json()
  assert.equal(body.checklist.summary, 'Đã có 1 trên 2 giấy bắt buộc. Còn thiếu: Giấy tuỳ thân. Việc tiếp theo: Chuẩn bị: Giấy tuỳ thân. Nộp tại UBND xã.')
  assert.ok(body.speech.length >= 2)
  for (const piece of body.speech) assert.equal(typeof piece.token, 'string')
  // Without a signer the sheet is unchanged: nothing can be read aloud.
  const quiet = await (await build(gw)).inject({ url: '/public/checklists/PCB-7K2Q-9M' })
  assert.equal(quiet.json().speech, undefined)
})

const NAME = 'Nguyễn Văn An'
const ID_NUMBER = '079123456789'
const reading = (source, docType, fields) => ({ source, docType, fields: fields.map(([id, value]) => ({ id, value, checked: true })) })
const papers = () => [reading('anh-1', 'can-cuoc', [['holderName', NAME], ['id_number', ID_NUMBER]]), reading('anh-2', 'giay-khai-sinh', [['holderName', `${NAME}h`]])]

// One stored sheet behind a gateway that records every write.
function sheetGw() {
  const writes = []
  const row = { code: 'PCB-7K2Q-9M', service_code: 'S1', ward_code: null, facts: {}, confirmed: [], ticked: [], issues: [], updated_at: '2026-12-01T00:00:00.000Z' }
  const gw = async (_svc, path, { method = 'GET', body } = {}) => {
    if (method !== 'GET') writes.push({ method, path, body })
    if (path.startsWith('/data/services')) return [{ code: 'S1', name: 'Đăng ký kết hôn', jsonld: { identifier: 'S1', provider: 'UBND', documentsRequired: [{ key: 'cc', name: 'Căn cước', required: true, docType: 'can-cuoc' }] } }]
    if (path.startsWith('/data/service_rules')) return []
    if (path.startsWith('/data/checklists') && method === 'PATCH') return Object.assign(row, body) && null
    if (path.startsWith('/data/checklists') && method === 'GET') return [row]
    return [body]
  }
  return { gw, writes, row }
}
const patch = (app, payload, code = 'PCB-7K2Q-9M') => app.inject({ method: 'PATCH', url: `/public/checklists/${code}`, payload })

test('patching a sheet that does not exist gives 404 with the new message', async () => {
  const app = await build(async () => [])
  const res = await patch(app, { seen: true })
  assert.equal(res.statusCode, 404)
  assert.equal(res.json().message, 'Không tìm thấy phiếu, có thể phiếu đã hết hạn')
  assert.equal((await patch(app, {}, 'nonsense')).statusCode, 404)
})

test('papers of the wrong shape are refused on both POST and PATCH', async () => {
  const { gw } = sheetGw()
  const app = await build(gw)
  const bad = [
    [{ docType: 'can-cuoc' }],
    'nope',
    [{ ...papers()[0], docType: 'khong-co-loai-nay' }],
    Array.from({ length: 11 }, (_, i) => reading(`anh-${i + 1}`, 'can-cuoc', [])),
  ]
  for (const value of bad) {
    assert.equal((await patch(app, { papers: value })).statusCode, 400)
    assert.equal((await app.inject({ method: 'POST', url: '/public/checklists', payload: { serviceCode: 'S1', facts: {}, papers: value } })).statusCode, 400)
  }
})

test('a PATCH that would push the stored papers past the cap gives 400 and writes nothing', async () => {
  const { gw, writes, row } = sheetGw()
  row.confirmed = Array.from({ length: 40 }, (_, i) => ({ docType: `giay-${i}`, source: 'anh-1' }))
  const app = await build(gw)
  const res = await patch(app, { confirmed: [{ docType: 'giay-moi', source: 'anh-1' }] })
  assert.equal(res.statusCode, 400)
  assert.equal(res.json().message, 'Danh sách giấy tờ đã có không hợp lệ')
  assert.deepEqual(writes, [])
})

test('tick lists, seen and the ward are checked before anything is written', async () => {
  const { gw, writes } = sheetGw()
  const app = await build(gw)
  for (const payload of [{ tick: 'cc' }, { untick: [1] }, { seen: 'yes' }, { wardCode: 'abc' }, { tick: ['khong-co'] }]) {
    assert.equal((await patch(app, payload)).statusCode, 400, JSON.stringify(payload))
  }
  assert.deepEqual(writes, [])
})

test('PATCH updates in place, answers with the sheet and the expiry, and records no usage event', async () => {
  const { gw, writes, row } = sheetGw()
  const app = await build(gw)
  const res = await patch(app, { tick: ['cc'] })
  assert.equal(res.statusCode, 200)
  assert.equal(res.headers['cache-control'], 'no-store')
  const body = res.json()
  assert.equal(body.code, 'PCB-7K2Q-9M')
  assert.equal(body.checklist.items[0].source, 'tu-danh-dau')
  assert.match(body.expiresAt, /^\d{4}-\d\d-\d\dT/)
  assert.deepEqual(row.ticked, ['cc'])
  assert.deepEqual(writes.map((w) => w.method), ['PATCH'])
})

test('POST records one usage event and PATCH none', async () => {
  const { gw, writes } = sheetGw()
  const app = await build(gw)
  await app.inject({ method: 'POST', url: '/public/checklists', payload: { serviceCode: 'S1', facts: {} } })
  assert.equal(writes.filter((w) => w.path === '/data/usage_events').length, 1)
  await patch(app, { seen: true })
  assert.equal(writes.filter((w) => w.path === '/data/usage_events').length, 1)
})

test('the CHECKLIST_TTL_DAYS setting decides the expiry, falling back to 30 days', async () => {
  const before = process.env.CHECKLIST_TTL_DAYS
  try {
    const { gw } = sheetGw()
    const app = await build(gw)
    process.env.CHECKLIST_TTL_DAYS = '10'
    assert.equal((await patch(app, {})).json().expiresAt.slice(0, 10), new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10))
    process.env.CHECKLIST_TTL_DAYS = 'many'
    assert.equal((await patch(app, {})).json().expiresAt.slice(0, 10), new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10))
  } finally {
    if (before === undefined) delete process.env.CHECKLIST_TTL_DAYS
    else process.env.CHECKLIST_TTL_DAYS = before
  }
})

test('values sent for the checks reach neither a gateway write nor the log', async () => {
  const { gw, writes, row } = sheetGw()
  const lines = []
  const app = await build(gw, {}, { logger: { level: 'trace', stream: { write: (line) => lines.push(line) } } })
  const made = await app.inject({ method: 'POST', url: '/public/checklists', payload: { serviceCode: 'S1', facts: {}, papers: papers() } })
  assert.equal(made.statusCode, 200)
  const res = await patch(app, { papers: papers() })
  assert.equal(res.statusCode, 200)
  assert.equal(res.json().checklist.issues.length, 1, 'the warning itself is worked out in memory')
  for (const text of [JSON.stringify(writes), JSON.stringify(row), lines.join('')]) {
    assert.ok(!text.includes(NAME))
    assert.ok(!text.includes(ID_NUMBER))
  }
  assert.ok(lines.length > 0, 'the log was captured')
})

const ADDRESS = 'lan.nguyen@example.test'
const ON = { SMTP_HOST: 'smtp.example.test', MAIL_FROM: 'no-reply@example.test' }
const email = (app, payload, code = 'PCB-7K2Q-9M') => app.inject({ method: 'POST', url: `/public/checklists/${code}/email`, payload })
// A mailer that records what it is asked to send, or fails with a message that names the address like a real SMTP error would.
const fakeMailer = (fail) => {
  const sent = []
  return { sent, send: async (message) => { sent.push(message); if (fail) throw Object.assign(new Error(`550 rejected ${message.to}`), { name: 'SmtpError', code: 'EENVELOPE', responseCode: 550 }) } }
}
// Records which sheets gave a unit of the allowance back.
const open = () => ({ take: () => true, released: [], release(code) { this.released.push(code) } })

test('sending is refused with 503 when the server has no SMTP host', async () => {
  const { gw } = sheetGw()
  const mailer = fakeMailer()
  const res = await email(await build(gw, { env: {}, mailer, budget: open() }), { email: ADDRESS })
  assert.equal(res.statusCode, 503)
  assert.equal(res.json().message, 'Máy chủ chưa bật gửi email.')
  assert.equal(mailer.sent.length, 0)
})

test('a bad address gives 400 and the mailer is not called', async () => {
  const { gw } = sheetGw()
  const mailer = fakeMailer()
  const app = await build(gw, { env: ON, mailer, budget: open() })
  for (const payload of [{}, { email: 'lan' }, { email: 'a@b.c, d@e.f' }, { email: `a@b.c\nBcc: x@y.z` }, undefined]) {
    const res = await email(app, payload)
    assert.equal(res.statusCode, 400)
    assert.equal(res.json().message, 'Địa chỉ email không hợp lệ.')
  }
  assert.equal(mailer.sent.length, 0)
})

test('an unknown sheet gives 404 and takes nothing from the budget', async () => {
  const mailer = fakeMailer()
  let taken = 0
  const app = await build(async () => [], { env: ON, mailer, budget: { take: () => { taken += 1; return true } } })
  const res = await email(app, { email: ADDRESS })
  assert.equal(res.statusCode, 404)
  assert.equal(res.json().message, 'Không tìm thấy phiếu, có thể phiếu đã hết hạn')
  assert.equal((await email(app, { email: ADDRESS }, 'nonsense')).statusCode, 404)
  assert.equal(taken, 0)
  assert.equal(mailer.sent.length, 0)
})

test('an exhausted allowance gives 429 and nothing is sent', async () => {
  const { gw } = sheetGw()
  const mailer = fakeMailer()
  const res = await email(await build(gw, { env: ON, mailer, budget: { take: () => false } }), { email: ADDRESS })
  assert.equal(res.statusCode, 429)
  assert.equal(res.json().message, 'Hôm nay chưa gửi thư được, hãy in phiếu hoặc lưu mã.')
  assert.equal(mailer.sent.length, 0)
})

test('a failing mail server gives 502 and the address reaches neither the answer, the gateway nor the log', async () => {
  const { gw, writes } = sheetGw()
  const lines = []
  const budget = open()
  const app = await build(gw, { env: ON, mailer: fakeMailer(true), budget }, { logger: { level: 'trace', stream: { write: (line) => lines.push(line) } } })
  const res = await email(app, { email: ADDRESS })
  assert.equal(res.statusCode, 502)
  assert.equal(res.json().message, 'Chưa gửi được thư lúc này, hãy thử lại hoặc in phiếu.')
  assert.ok(lines.length > 0, 'the log was captured')
  for (const text of [res.body, JSON.stringify(writes), lines.join('')]) assert.ok(!text.includes(ADDRESS))
  assert.ok(lines.join('').includes('"sent":false'))
  // The class, the SMTP code and the reply code say why it failed; none of them carries the address.
  assert.ok(lines.join('').includes('"errName":"SmtpError"') && lines.join('').includes('"errCode":"EENVELOPE"') && lines.join('').includes('"errResponseCode":550'))
  assert.deepEqual(budget.released, ['PCB-7K2Q-9M'], 'a failed send gives its unit of the allowance back')
})

test('a procedure lookup that fails takes nothing from the allowance', async () => {
  const { gw } = sheetGw()
  const mailer = fakeMailer()
  const budget = open()
  let taken = 0
  budget.take = () => { taken += 1; return true }
  // The catalogue answers the page's own reads but not the lookup of the procedure's name for the mail.
  const catalog = { publishedServices: async (_svc, filter) => { if (filter) throw new Error('down'); return [] } }
  const res = await email(await build(gw, { env: ON, mailer, budget, catalog }), { email: ADDRESS })
  assert.equal(res.statusCode, 500)
  assert.equal(taken, 0)
  assert.equal(mailer.sent.length, 0)
})

test('a mail that went out keeps its unit of the allowance', async () => {
  const { gw } = sheetGw()
  const budget = open()
  await email(await build(gw, { env: ON, mailer: fakeMailer(), budget }), { email: ADDRESS })
  assert.deepEqual(budget.released, [])
})

test('the mail route allows five requests an hour from one address', async () => {
  const { gw } = sheetGw()
  const app = Fastify()
  app.setErrorHandler((err, _req, reply) => reply.code(err.status ?? err.statusCode ?? 500).send({ message: err instanceof HttpError ? err.message : 'loi' }))
  await app.register(rateLimit, { global: false })
  await app.register(checklistRoutes, { gw, bffToken: async () => 't', env: ON, mailer: fakeMailer(), budget: open() })
  const codes = []
  for (let i = 0; i < 6; i += 1) codes.push((await email(app, { email: ADDRESS })).statusCode)
  assert.deepEqual(codes, [200, 200, 200, 200, 200, 429])
})

test('a mail that goes out gives { sent: true }, one usage event, and keeps the address out of every record', async () => {
  const { gw, writes } = sheetGw()
  const lines = []
  const mailer = fakeMailer()
  const app = await build(gw, { env: ON, mailer, budget: open() }, { logger: { level: 'trace', stream: { write: (line) => lines.push(line) } } })
  const res = await email(app, { email: ADDRESS })
  assert.equal(res.statusCode, 200)
  assert.deepEqual(res.json(), { sent: true })
  assert.equal(mailer.sent.length, 1)
  assert.equal(mailer.sent[0].to, ADDRESS)
  assert.equal(mailer.sent[0].subject, 'Phiếu chuẩn bị PCB-7K2Q-9M: Đăng ký kết hôn')
  assert.ok(mailer.sent[0].text.includes('/phieu?ma=PCB-7K2Q-9M'))
  assert.ok(!mailer.sent[0].text.includes(ADDRESS))
  const events = writes.filter((w) => w.path === '/data/usage_events')
  assert.deepEqual(events.map((e) => e.body), [{ kind: 'gui-phieu-email', service_code: 'S1' }])
  assert.ok(lines.length > 0, 'the log was captured')
  for (const text of [JSON.stringify(writes), lines.join('')]) assert.ok(!text.includes(ADDRESS))
  assert.ok(lines.join('').includes('"sent":true'))
})

test('a usage event that cannot be written does not spoil a mail that went out', async () => {
  const { gw } = sheetGw()
  const broken = async (svc, path, options) => {
    if (path.startsWith('/data/usage_events')) throw new Error('down')
    return gw(svc, path, options)
  }
  const res = await email(await build(broken, { env: ON, mailer: fakeMailer(), budget: open() }), { email: ADDRESS })
  assert.equal(res.statusCode, 200)
  assert.deepEqual(res.json(), { sent: true })
})

test('every sheet result says whether e-mail is on', async () => {
  const { gw } = sheetGw()
  for (const [env, canEmail] of [[ON, true], [{}, false]]) {
    const app = await build(gw, { env })
    assert.equal((await app.inject({ url: '/public/checklists/PCB-7K2Q-9M' })).json().canEmail, canEmail)
    assert.equal((await patch(app, { seen: true })).json().canEmail, canEmail)
    assert.equal((await app.inject({ method: 'POST', url: '/public/checklists', payload: { serviceCode: 'S1', facts: {} } })).json().canEmail, canEmail)
  }
})

// The same stored sheet, for a procedure that has a declaration and approved rules.
function readyGw() {
  const base = sheetGw()
  const service = { identifier: 'S1', provider: 'UBND', documentsRequired: [{ key: 'cc', name: 'Căn cước', required: true, docType: 'can-cuoc' }], 'x:fields': [{ id: 'holderName', label: 'Họ tên', type: 'text', required: true }] }
  const rules = { facts: [{ id: 'cap-lai', question: 'Cấp lại?', options: [{ value: 'co', label: 'Có' }] }], rules: [{ id: 'r1', when: { any: [{ fact: 'cap-lai', in: ['co'] }] }, then: [{ op: 'note', text: 'Ghi chú' }] }] }
  const gw = async (svc, path, options = {}) => {
    if (path.startsWith('/data/services')) return [{ jsonld: service }]
    if (path.startsWith('/data/service_rules')) return [{ body: rules }]
    if (path === '/data/checklists' && options.method === 'POST') Object.assign(base.row, options.body)
    return base.gw(svc, path, options)
  }
  return { ...base, gw, rules }
}

test('the form and the other case travel through POST and PATCH', async () => {
  const { gw, row, writes } = readyGw()
  const app = await build(gw, { env: ON })
  const unknownPapers = [{ source: 'anh-1', name: 'Bản án nước ngoài' }]
  const made = await app.inject({ method: 'POST', url: '/public/checklists', payload: { serviceCode: 'S1', facts: {}, others: { 'cap-lai': 'Cấp lại ở nơi khác' }, form: { holderName: NAME }, unknownPapers, ticked: ['cc'], email: ADDRESS } })
  assert.equal(made.statusCode, 200)
  assert.equal(made.json().precheck.result.outcome, 'chua-du-can-cu')
  assert.deepEqual(made.json().precheck.form, { holderName: NAME })
  const posted = writes.find((w) => w.path === '/data/checklists').body
  assert.deepEqual([posted.form, posted.others, posted.unknown_papers, posted.ticked, posted.notify_email], [{ holderName: NAME }, { 'cap-lai': 'Cấp lại ở nơi khác' }, unknownPapers, ['cc'], ADDRESS])
  const res = await patch(app, { form: { holderName: 'Lê Thị B' }, others: {}, unknownPapers: [], ticked: [], email: 'moi@example.test' })
  assert.equal(res.statusCode, 200)
  assert.equal(res.json().precheck.result.outcome, 'thieu')
  assert.deepEqual([row.form, row.others, row.unknown_papers, row.ticked, row.notify_email], [{ holderName: 'Lê Thị B' }, {}, [], [], 'moi@example.test'])
  const opened = await app.inject({ url: '/public/checklists/PCB-7K2Q-9M' })
  assert.deepEqual(opened.json().precheck.form, { holderName: 'Lê Thị B' })
  for (const answer of [made, res, opened]) assert.ok(!answer.body.includes('example.test'), 'the address is never sent back')
  for (const payload of [{ email: 'lan' }, { ticked: 'cc' }, { ticked: [1] }, { tick: ['khong-co'] }]) assert.equal((await patch(app, payload)).statusCode, 400, JSON.stringify(payload))
  assert.equal((await app.inject({ method: 'POST', url: '/public/checklists', payload: { serviceCode: 'S1', facts: {}, ticked: [1] } })).statusCode, 400)
  // A well-formed tick for a paper that has left the list is dropped.
  assert.equal((await patch(app, { ticked: ['khong-co', 'cc'] })).statusCode, 200)
  assert.deepEqual(row.ticked, ['cc'])
  const again = await app.inject({ method: 'POST', url: '/public/checklists', payload: { serviceCode: 'S1', facts: {}, ticked: ['khong-co'] } })
  assert.equal(again.statusCode, 200)
  assert.deepEqual(writes.findLast((w) => w.path === '/data/checklists').body.ticked, [])
})

test('POST and PATCH ignore a file code in the body', async () => {
  const { gw, writes, row } = readyGw()
  const app = await build(gw)
  const made = await app.inject({ method: 'POST', url: '/public/checklists', payload: { serviceCode: 'S1', facts: {}, code: 'PCB-AAAA-BB' } })
  assert.equal(made.statusCode, 200)
  assert.notEqual(made.json().code, 'PCB-AAAA-BB')
  assert.equal(writes.find((w) => w.path === '/data/checklists').body.code, made.json().code)
  const own = row.code
  const res = await patch(app, { code: 'PCB-AAAA-BB' }, own)
  assert.equal(res.statusCode, 200)
  assert.equal(res.json().code, own)
  const sent = writes.findLast((w) => w.method === 'PATCH')
  assert.equal(sent.path, `/data/checklists?code=eq.${own}`)
  assert.ok(!('code' in sent.body))
})

test('a linked file carries its track and the department\'s answer; an unreadable question leaves the file readable', async () => {
  const { gw, row } = readyGw()
  row.question_code = 'HD-4F9K-2M7Q'
  row.rechecked_at = '2026-12-03T00:00:00.000Z'
  const question = { id: 'q1', code: 'HD-4F9K-2M7Q', question: 'Hỏi', context: {}, status: 'da-tra-loi', created_at: '2026-12-01T00:00:00.000Z', answered_at: '2026-12-02T00:00:00.000Z', draft: { text: 'Trả lời', citations: [{ id: 'c1', uri: 'u', label: 'l', extra: 'x' }] }, notify_email: 'kin@example.test' }
  let broken = false
  const linked = async (svc, path, options) => {
    if (path.startsWith('/data/questions?code=')) {
      if (broken) throw new Error('down')
      return [question]
    }
    if (path.startsWith('/data/question_messages')) return []
    return gw(svc, path, options)
  }
  const app = await build(linked)
  const body = (await app.inject({ url: '/public/checklists/PCB-7K2Q-9M' })).json()
  assert.deepEqual(body.precheck.track.map((s) => [s.key, s.state]), [['da-gui', 'done'], ['soan', 'done'], ['da-duyet', 'done'], ['kiem-lai', 'done']])
  assert.deepEqual(body.precheck.answer, { text: 'Trả lời', citations: [{ id: 'c1', uri: 'u', label: 'l' }], approvedAt: '2026-12-02T00:00:00.000Z' })
  assert.ok(!JSON.stringify(body).includes('example.test'))
  broken = true
  const res = await app.inject({ url: '/public/checklists/PCB-7K2Q-9M' })
  assert.equal(res.statusCode, 200)
  assert.deepEqual([res.json().precheck.track, res.json().precheck.answer], [null, null])
  row.question_code = null
  assert.equal('track' in (await app.inject({ url: '/public/checklists/PCB-7K2Q-9M' })).json().precheck, false)
})

const pdfSkip = existsSync(process.env.FONT_PATH ?? '/usr/share/fonts/truetype/noto/NotoSerif-Regular.ttf') ? false : 'no Vietnamese font: set FONT_PATH and FONT_BOLD_PATH'

test('the pdf of a pre-check file is served and never cached', { skip: pdfSkip }, async () => {
  const { gw } = readyGw()
  const res = await build(gw).then((app) => app.inject({ url: '/public/checklists/PCB-7K2Q-9M/pdf' }))
  assert.equal(res.statusCode, 200)
  assert.equal(res.headers['content-type'], 'application/pdf')
  assert.equal(res.headers['content-disposition'], 'inline; filename="ho-so-PCB-7K2Q-9M.pdf"')
  assert.equal(res.headers['cache-control'], 'no-store')
  assert.equal(res.rawPayload.subarray(0, 4).toString(), '%PDF')
})

test('a render failure of the pdf is a clean 503 that does not quote the file', async () => {
  const seen = []
  const renderPdf = async (input) => { seen.push(input.publicUrl); throw new Error('boom Nguyễn Văn An') }
  const res = await build(readyGw().gw, { renderPdf, env: { PUBLIC_URL: 'https://vnegov.test/' } }).then((app) => app.inject({ url: '/public/checklists/PCB-7K2Q-9M/pdf' }))
  assert.equal(res.statusCode, 503)
  assert.equal(res.json().message, 'Chưa tạo được bản PDF, hãy thử lại sau')
  assert.ok(!res.body.includes('Nguyễn'))
  assert.deepEqual(seen, ['https://vnegov.test'], 'the injected env decides the link')
})

test('a plain checklist has no pdf', async () => {
  const { gw } = sheetGw()
  const app = await build(gw)
  assert.equal((await app.inject({ url: '/public/checklists/PCB-7K2Q-9M/pdf' })).statusCode, 404)
  assert.equal((await app.inject({ url: '/public/checklists/nonsense/pdf' })).statusCode, 404)
})

test('the mail of a pre-check file carries the pdf, and a plain one carries none', { skip: pdfSkip }, async () => {
  const ready = fakeMailer()
  await email(await build(readyGw().gw, { env: ON, mailer: ready, budget: open() }), { email: ADDRESS })
  assert.equal(ready.sent[0].attachments.length, 1)
  assert.equal(ready.sent[0].attachments[0].filename, 'ho-so-PCB-7K2Q-9M.pdf')
  assert.equal(Buffer.from(ready.sent[0].attachments[0].content).subarray(0, 4).toString(), '%PDF')
  const plain = fakeMailer()
  await email(await build(sheetGw().gw, { env: ON, mailer: plain, budget: open() }), { email: ADDRESS })
  assert.equal('attachments' in plain.sent[0], false)
})

test('a render that throws still sends the mail, without an attachment', async () => {
  const mailer = fakeMailer()
  const renderPdf = async () => { throw new Error('boom Nguyễn Văn An') }
  const res = await email(await build(readyGw().gw, { env: ON, mailer, budget: open(), renderPdf }), { email: ADDRESS })
  assert.equal(res.statusCode, 200)
  assert.equal(mailer.sent.length, 1)
  assert.equal('attachments' in mailer.sent[0], false)
})

test('the saved file routes carry paths that name no question, account or filed value', async () => {
  const from = '3f2c1b8e-0000-4000-8000-000000000001'
  const base = sheetGw()
  Object.assign(base.row, { service_code: '1.004873' })
  const service = { identifier: '1.004873', name: 'Cấp Giấy xác nhận', provider: 'UBND', documentsRequired: [], 'x:fields': [{ id: 'holderName', label: 'Họ tên', type: 'text', required: true }] }
  const rules = { facts: [{ id: 'cap-lai', question: 'Cấp lại?', options: [{ value: 'co', label: 'Có', from }] }], rules: [{ id: 'r1', when: { any: [{ fact: 'cap-lai', in: ['co'] }] }, then: [{ op: 'add-doc', doc: { key: 'giay-cu', name: 'Giấy cũ', required: true } }], basis: { article: 'nd-123-2015/dieu-22', quote: 'nộp lại' } }] }
  const gw = async (svc, path, options = {}) => {
    if (path.startsWith('/data/services')) return [{ jsonld: service }]
    if (path.startsWith('/data/service_rules')) return [{ body: rules }]
    if (path.startsWith('/data/questions')) return [{ id: from, code: 'HD-0001-AAAA', merged_into: null, knowledge_id: 'KT-0007', question: 'LOI NGUOI KHAC' }]
    if (path.startsWith('/data/knowledge_items')) return [{ id: 'KT-0007', title: 'Cấp lại cần gì?', approved_at: '2027-03-01T01:00:00Z', replaced_by: null, approved_by: 'lanh.dao' }]
    if (path.startsWith('/data/approval_events') || path.startsWith('/data/service_rule_versions')) return []
    if (path === '/data/checklists' && options.method === 'POST') Object.assign(base.row, options.body)
    return base.gw(svc, path, options)
  }
  const app = await build(gw, { now: () => new Date('2027-03-01T05:00:00Z') })
  const made = await app.inject({ method: 'POST', url: '/public/checklists', payload: { serviceCode: '1.004873', facts: { 'cap-lai': 'co' }, form: { holderName: NAME } } })
  const opened = await app.inject({ url: '/public/checklists/PCB-7K2Q-9M' })
  const updated = await patch(app, {})
  for (const res of [made, opened, updated]) {
    assert.equal(res.statusCode, 200)
    // The file's own code and the citizen's own values are on the sheet as before; none of them is in a path.
    const { paths } = res.json().precheck
    assert.deepEqual([paths[0].key, paths[0].steps.at(-1).id, paths[0].steps.at(-1).today], ['giay-cu', 'KT-0007', true])
    assert.doesNotMatch(JSON.stringify(paths), /HD-|PCB-|[0-9a-f]{8}-[0-9a-f]{4}-|lanh\.dao|LOI NGUOI KHAC|Nguyễn Văn An/)
  }
})

test('the PDF and the e-mail of a file read no basis path', async () => {
  const base = readyGw()
  const reads = []
  const gw = (svc, path, options) => {
    reads.push(path)
    return base.gw(svc, path, options)
  }
  Object.assign(base.row, { facts: { 'cap-lai': 'co' } })
  const app = await build(gw, { env: ON, mailer: fakeMailer(), budget: open(), renderPdf: async () => new Uint8Array([37]) })
  const opened = await app.inject({ url: '/public/checklists/PCB-7K2Q-9M' })
  assert.deepEqual(opened.json().precheck.paths, [])
  // A rule that asks for a paper would make the page read the ledger; the two other routes show no path and read none.
  base.rules.rules[0].then = [{ op: 'require-doc', key: 'cc' }]
  const PATHS = /^\/data\/(questions|knowledge_items|service_rule_versions|approval_events)/
  reads.length = 0
  assert.equal((await app.inject({ url: '/public/checklists/PCB-7K2Q-9M' })).statusCode, 200)
  assert.ok(reads.some((path) => PATHS.test(path)), 'the page route reads them')
  reads.length = 0
  assert.equal((await app.inject({ url: '/public/checklists/PCB-7K2Q-9M/pdf' })).statusCode, 200)
  assert.equal((await email(app, { email: ADDRESS })).statusCode, 200)
  assert.deepEqual(reads.filter((path) => PATHS.test(path)), [])
})
