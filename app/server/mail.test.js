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
import nodemailer from 'nodemailer'
import { createMailer, mailBudget, mailOn, recheckMail, sheetMail, validAddress } from './mail.js'

const ADDRESS = 'lan@example.com'
const checklist = {
  serviceCode: 'S1',
  requiredDone: 1,
  requiredTotal: 2,
  items: [
    { key: 'a', title: 'Tờ khai', status: 'have', required: 'yes' },
    { key: 'b', title: 'Căn cước của hai bên nam, nữ (bản chính)', status: 'missing', required: 'yes' },
    { key: 'c', title: 'Giấy xác nhận cư trú', status: 'maybe', required: 'maybe' },
  ],
  notes: [{ text: 'Hai bên phải có mặt khi nộp.' }],
  issues: [{ text: 'Họ tên ghi khác nhau giữa Căn cước và Giấy khai sinh.', seen: false }],
  next: { step: 'paper', text: 'Chuẩn bị: Căn cước của hai bên nam, nữ (bản chính)' },
  fee: { text: 'Miễn lệ phí' },
  time: { text: '3 ngày làm việc' },
  place: 'UBND phường Bến Nghé',
}
const mail = (extra = {}) => sheetMail({ code: 'PCB-7K2Q-9M', name: 'Đăng ký kết hôn', checklist, expiresAt: '2026-12-31T20:00:00.000Z', publicUrl: 'http://example.test', ...extra })

test('mail is off without SMTP_HOST', () => {
  assert.equal(mailOn({}), false)
  assert.equal(mailOn({ SMTP_HOST: '' }), false)
  assert.equal(mailOn({ SMTP_HOST: 'smtp.example.test', MAIL_FROM: 'no-reply@example.test' }), true)
})

test('mail is off when there is a host but no sender', () => {
  assert.equal(mailOn({ SMTP_HOST: 'smtp.example.test' }), false)
  assert.equal(mailOn({ SMTP_HOST: 'smtp.example.test', MAIL_FROM: ' ', SMTP_USER: '' }), false)
  assert.equal(mailOn({ SMTP_HOST: 'smtp.example.test', SMTP_USER: 'user@example.test' }), true)
  assert.equal(mailOn({ SMTP_HOST: 'smtp.example.test', MAIL_FROM: 'VNeGov <no-reply@example.test>' }), true)
})

test('validAddress accepts one plain address and refuses lists, headers and long strings', () => {
  assert.equal(validAddress('lan@example.com'), true)
  for (const bad of ['', 'lan', 'a@b.c, d@e.f', 'a@b.c; d@e.f', 'a@b.c\nBcc: x@y.z', '<a@b.c>', 'a b@c.d', 'a@@b.c', `${'a'.repeat(250)}@b.c`, `${'a'.repeat(65)}@b.cc`, undefined, 42]) {
    assert.equal(validAddress(bad), false, JSON.stringify(bad))
  }
  assert.equal(validAddress(`${'a'.repeat(64)}@b.cc`), true)
})

test('validAddress needs a dot in the domain, with something on both sides of it', () => {
  for (const bad of ['lan@localhost', 'lan@example', 'lan@.com', 'lan@example.', 'lan@a..com']) assert.equal(validAddress(bad), false, bad)
  assert.equal(validAddress('lan@mail.example.com'), true)
})

test('the mail carries the sheet and its link', () => {
  const { subject, text } = mail()
  assert.equal(subject, 'Phiếu chuẩn bị PCB-7K2Q-9M: Đăng ký kết hôn')
  assert.ok(text.includes('Đăng ký kết hôn'))
  assert.ok(text.includes('Đã có 1 trên 2 giấy bắt buộc.'))
  assert.ok(text.includes('Việc tiếp theo: Chuẩn bị: Căn cước của hai bên nam, nữ (bản chính)'))
  assert.ok(text.includes('- [Chưa có] Căn cước của hai bên nam, nữ (bản chính)'))
  assert.ok(text.includes('- [Đã có] Tờ khai'))
  assert.ok(text.includes('- [Có thể cần] Giấy xác nhận cư trú'))
  assert.ok(text.includes('Hai bên phải có mặt khi nộp.'))
  assert.ok(text.includes('Họ tên ghi khác nhau giữa Căn cước và Giấy khai sinh.'))
  assert.ok(text.includes('Miễn lệ phí') && text.includes('3 ngày làm việc') && text.includes('UBND phường Bến Nghé'))
  assert.ok(text.includes('Mở lại phiếu: http://example.test/phieu?ma=PCB-7K2Q-9M'))
  // 20:00 UTC on 31 December is already 1 January in Vietnam.
  assert.ok(text.includes('Phiếu được giữ đến 01/01/2027.'))
  assert.ok(text.includes('Phiếu chỉ để chuẩn bị, không thay hồ sơ nộp.'))
  assert.ok(text.includes('Ai đó đã nhập địa chỉ này trên VNeGov.'))
  assert.ok(text.includes('giữ cùng phiếu đến khi phiếu hết hạn'))
  assert.ok(!/không lưu địa chỉ|không gửi thêm/.test(text))
})

test('the mail has no free text and no address in its body', () => {
  const { subject, text } = mail()
  assert.ok(!text.includes(ADDRESS) && !subject.includes(ADDRESS))
  assert.deepEqual(Object.keys(mail()).sort(), ['subject', 'text'])
})

test('the fee reads as the page words it: Miễn phí for zero, thousands with a dot otherwise', () => {
  const real = { amount: 0, currency: 'VND', text: '', exemptNote: 'Miễn lệ phí đăng ký kết hôn theo quy định.' }
  const free = mail({ checklist: { ...checklist, fee: real } }).text.split('\n')
  assert.ok(free.includes('Lệ phí: Miễn phí'))
  assert.ok(free.includes('Miễn lệ phí đăng ký kết hôn theo quy định.'), 'the exemption note stands on its own line')
  assert.ok(!free.join('\n').includes('0 VND'))
  const paid = mail({ checklist: { ...checklist, fee: { amount: 4000, currency: 'VND', text: '' } } }).text.split('\n')
  assert.ok(paid.includes('Lệ phí: 4.000 đồng'))
  assert.ok(mail({ checklist: { ...checklist, fee: { amount: 1500000, currency: 'VND', text: '' } } }).text.includes('Lệ phí: 1.500.000 đồng'))
  assert.ok(!mail({ checklist: { ...checklist, fee: { amount: null, currency: 'VND', text: '' } } }).text.includes('Lệ phí'))
})

test('the mail leaves out the sections a sheet does not have', () => {
  const { text } = mail({ checklist: { ...checklist, notes: [], issues: [], fee: {}, time: {}, place: '' }, expiresAt: null })
  assert.ok(!text.includes('Lưu ý') && !text.includes('Cần xem lại') && !text.includes('Lệ phí') && !text.includes('Phiếu được giữ đến'))
})

test('the mailer sends to one address with the configured sender', async () => {
  const sent = []
  const transport = nodemailer.createTransport({ jsonTransport: true })
  const real = transport.sendMail.bind(transport)
  transport.sendMail = async (message) => { sent.push(message); return real(message) }
  await createMailer({ env: { SMTP_HOST: 'h', SMTP_USER: 'user@example.test', MAIL_FROM: 'VNeGov <no-reply@example.test>' }, transport }).send({ to: ADDRESS, subject: 's', text: 't' })
  assert.deepEqual(sent, [{ from: 'VNeGov <no-reply@example.test>', to: ADDRESS, subject: 's', text: 't' }])
  const fallback = []
  const quiet = { sendMail: async (message) => { fallback.push(message) } }
  await createMailer({ env: { SMTP_HOST: 'h', SMTP_USER: 'user@example.test' }, transport: quiet }).send({ to: ADDRESS, subject: 's', text: 't' })
  assert.equal(fallback[0].from, 'user@example.test')
})

test('the transport asks for STARTTLS on every port but 25, and 465 is TLS from the start', async () => {
  const options = []
  const real = nodemailer.createTransport
  nodemailer.createTransport = (o) => { options.push(o); return { sendMail: async () => {} } }
  try {
    for (const SMTP_PORT of ['587', '2525', '465', '25', undefined]) {
      await createMailer({ env: { SMTP_HOST: 'h', SMTP_PORT, SMTP_USER: 'u', SMTP_PASS: 'p' } }).send({ to: ADDRESS, subject: 's', text: 't' })
    }
  } finally {
    nodemailer.createTransport = real
  }
  assert.deepEqual(options.map((o) => [o.port, o.secure, o.requireTLS]), [[587, false, true], [2525, false, true], [465, true, true], [25, false, false], [587, false, true]])
})

test('the mailer refuses an address that is not valid before it reaches the transport', async () => {
  const quiet = { sendMail: async () => assert.fail('must not send') }
  await assert.rejects(createMailer({ env: {}, transport: quiet }).send({ to: 'a@b.c, d@e.f', subject: 's', text: 't' }))
})

test('the budget stops the fourth mail of a sheet in one day and starts again the next day', () => {
  let now = new Date('2026-12-01T03:00:00Z')
  const budget = mailBudget({ dailyMax: 100, now: () => now })
  assert.deepEqual([1, 2, 3, 4].map(() => budget.take('PCB-AAAA-AA')), [true, true, true, false])
  assert.equal(budget.take('PCB-BBBB-BB'), true)
  now = new Date('2026-12-02T03:00:00Z')
  assert.equal(budget.take('PCB-AAAA-AA'), true)
})

test('a mail that failed gives its unit back, so failures do not lock the sheet or use up the day', () => {
  const budget = mailBudget({ dailyMax: 2, perCode: 1 })
  assert.equal(budget.take('PCB-AAAA-AA'), true)
  budget.release('PCB-AAAA-AA')
  assert.equal(budget.take('PCB-AAAA-AA'), true, 'the sheet can try again')
  assert.equal(budget.take('PCB-BBBB-BB'), true)
  assert.equal(budget.take('PCB-CCCC-CC'), false, 'the two that went out used the daily maximum')
  budget.release('PCB-ZZZZ-ZZ')
  assert.equal(budget.take('PCB-CCCC-CC'), false, 'releasing a unit nobody took gives nothing away')
})

test('a release after midnight does not touch the new day', () => {
  let now = new Date('2026-12-01T16:59:00Z')
  const budget = mailBudget({ dailyMax: 5, perCode: 1, now: () => now })
  assert.equal(budget.take('PCB-AAAA-AA'), true)
  now = new Date('2026-12-01T17:01:00Z')
  budget.release('PCB-AAAA-AA')
  assert.equal(budget.take('PCB-AAAA-AA'), true)
  assert.equal(budget.take('PCB-AAAA-AA'), false)
})

test('the budget stops at the daily maximum', () => {
  const budget = mailBudget({ dailyMax: 2 })
  assert.deepEqual(['PCB-AAAA-AA', 'PCB-BBBB-BB', 'PCB-CCCC-CC'].map((c) => budget.take(c)), [true, true, false])
})

test('a refused mail does not use up the allowance', () => {
  const budget = mailBudget({ dailyMax: 5, perCode: 1 })
  assert.equal(budget.take('PCB-AAAA-AA'), true)
  assert.equal(budget.take('PCB-AAAA-AA'), false)
  assert.equal(budget.take('PCB-AAAA-AA'), false)
  assert.deepEqual(['PCB-BBBB-BB', 'PCB-CCCC-CC', 'PCB-DDDD-DD', 'PCB-EEEE-EE'].map((c) => budget.take(c)), [true, true, true, true])
})

test('the re-check mail speaks of a pre-check result, never of an approval', () => {
  const result = { outcome: 'thieu', missing: [{ text: 'Chưa có: Biên bản hoà giải' }], unknown: [] }
  const mail = recheckMail({ code: 'PCB-AAAA-BB', name: 'Cấp giấy xác nhận tình trạng hôn nhân', result, publicUrl: 'https://vnegov.test', expiresAt: '2026-12-20T00:00:00Z' })
  assert.equal(mail.subject, 'Kết quả kiểm trước của hồ sơ PCB-AAAA-BB: Còn thiếu 1 việc')
  assert.match(mail.text, /Cấp giấy xác nhận tình trạng hôn nhân/)
  assert.match(mail.text, /Chưa có: Biên bản hoà giải/)
  assert.match(mail.text, /https:\/\/vnegov\.test\/phieu\?ma=PCB-AAAA-BB/)
  assert.doesNotMatch(mail.text, /theo-doi|không gửi thêm|không lưu địa chỉ/)
  assert.match(mail.text, /giữ cùng hồ sơ đến khi hồ sơ hết hạn/)
  assert.match(mail.text, /20\/12\/2026/)
  assert.match(mail.text, /Đây là kết quả kiểm trước của máy, không phải quyết định của cơ quan nào\./)
  assert.doesNotMatch(`${mail.subject}\n${mail.text}`, /được duyệt/i)
})

test('an attachment reaches the transport', async () => {
  const sent = []
  const transport = { sendMail: async (message) => { sent.push(message) } }
  const attachments = [{ filename: 'ho-so.pdf', content: Buffer.from('%PDF') }]
  await createMailer({ env: { SMTP_HOST: 'h', MAIL_FROM: 'a@example.test' }, transport }).send({ to: ADDRESS, subject: 's', text: 't', attachments })
  assert.deepEqual(sent[0].attachments, attachments)
  await createMailer({ env: { SMTP_HOST: 'h', MAIL_FROM: 'a@example.test' }, transport }).send({ to: ADDRESS, subject: 's', text: 't' })
  assert.equal('attachments' in sent[1], false)
})
