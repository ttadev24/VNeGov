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
import { createMailer, mailBudget } from './mail.js'
import { MAX_MAILS, questionMail, sendOnce } from './questionMail.js'

const ADDRESS = 'lan@example.com'
const CODE = 'HD-4F9K-2M0A'
const URL_BASE = 'http://example.test'
const LINK = `Mở câu hỏi: ${URL_BASE}/theo-doi?ma=${CODE}`
const LAST = 'Nếu không phải bạn gửi câu hỏi này, hãy bỏ qua thư; mở link và bấm "Ngừng nhận email" để không nhận thêm.'
const ON = { SMTP_HOST: 'smtp.example.test', MAIL_FROM: 'no-reply@example.test' }
const mail = (kind, extra = {}) => questionMail({ kind, code: CODE, publicUrl: URL_BASE, ...extra })

test('every mail carries the code, the link to the question and the closing sentence', () => {
  const extras = { 'hoi-them': { ask: { text: 'Bạn đã ly hôn chưa?', options: [] } }, nhac: { expiresAt: '2026-11-20T05:00:00.000Z' }, dong: { reason: 'Người dân không bổ sung thông tin' } }
  for (const kind of ['nhan', 'hoi-them', 'nhac', 'tra-loi', 'dong']) {
    const { subject, text } = mail(kind, extras[kind])
    assert.ok(subject.includes(CODE), kind)
    assert.ok(text.includes(CODE), kind)
    assert.ok(text.split('\n').includes(LINK), kind)
    assert.equal(text.split('\n').at(-1), LAST, kind)
  }
})

test('the ask mail quotes the department\'s question and its option labels word for word', () => {
  const { text } = mail('hoi-them', { ask: { text: 'Trước đây bạn đã từng kết hôn chưa?', options: ['Chưa từng', 'Đã ly hôn'] } })
  assert.ok(text.includes('Trước đây bạn đã từng kết hôn chưa?'))
  assert.ok(text.includes('- Chưa từng'))
  assert.ok(text.includes('- Đã ly hôn'))
})

test('the reminder gives the end of the wait as a date in Vietnam', () => {
  // 18:00 UTC on the 19th is already the 20th in Vietnam.
  assert.ok(mail('nhac', { expiresAt: '2026-11-19T18:00:00.000Z' }).text.includes('20/11/2026'))
})

test('a mail missing its own part is refused rather than sent with a gap', () => {
  assert.throws(() => mail('hoi-them'))
  assert.throws(() => mail('nhac'))
  assert.throws(() => mail('dong', { reason: '  ' }))
  assert.throws(() => mail('khac'))
})

test('the closing mail gives the reason, and the answer mail does not carry the answer', () => {
  assert.ok(mail('dong', { reason: 'Người dân không bổ sung thông tin' }).text.includes('Người dân không bổ sung thông tin'))
  const answered = mail('tra-loi', { answer: 'Cần ghi chú ly hôn trước' })
  assert.ok(!answered.text.includes('Cần ghi chú ly hôn trước'))
  assert.ok(!answered.subject.includes('Cần ghi chú ly hôn trước'))
})

// A row in memory whose PATCH applies the filters sendOnce sends, as PostgREST would.
function store(row) {
  const state = { row: structuredClone(row), patches: 0 }
  const gw = async (_t, path, { method = 'GET', body } = {}) => {
    if (method !== 'PATCH' || !path.startsWith('/data/questions?')) throw new Error(`unexpected ${method} ${path}`)
    state.patches += 1
    const q = new URLSearchParams(path.split('?')[1])
    const r = state.row
    if (q.get('id') !== `eq.${r.id}`) return []
    if (q.get('notify_email') === 'not.is.null' && !r.notify_email) return []
    if (q.has('mails') && q.get('mails') !== `eq.${JSON.stringify(r.mails)}`) return []
    Object.assign(r, structuredClone(body))
    return [structuredClone(r)]
  }
  return { gw, state }
}

function mailer({ fail = false } = {}) {
  const sent = []
  const transport = nodemailer.createTransport({ jsonTransport: true })
  const real = transport.sendMail.bind(transport)
  transport.sendMail = async (message) => {
    if (fail) throw Object.assign(new Error(`550 mailbox ${message.to} unavailable`), { code: 'EENVELOPE' })
    sent.push(message)
    return real(message)
  }
  return { sent, mailer: createMailer({ env: ON, transport }) }
}

function logger() {
  const lines = []
  const at = (level) => (obj, msg) => lines.push(JSON.stringify({ level, ...obj, msg }))
  return { lines, log: { info: at('info'), warn: at('warn'), error: at('error') } }
}

const ROW = { id: 'q-1', code: CODE, notify_email: ADDRESS, mails: [] }
const send = (gw, row, kind, wait, extra = {}) => sendOnce({ gw, token: 't', row, kind, wait, publicUrl: URL_BASE, env: ON, ...extra })

test('sendOnce sends once for one kind and wait, even when the second run reads the row from before the first', async () => {
  const { gw, state } = store(ROW)
  const { sent, mailer: m } = mailer()
  const budget = mailBudget({ dailyMax: 100 })
  assert.equal(await send(gw, ROW, 'hoi-them', 1, { mailer: m, budget, extra: { ask: { text: 'Bạn đã ly hôn chưa?', options: [] } } }), true)
  assert.equal(await send(gw, ROW, 'hoi-them', 1, { mailer: m, budget, extra: { ask: { text: 'Bạn đã ly hôn chưa?', options: [] } } }), false)
  assert.equal(await send(gw, state.row, 'hoi-them', 1, { mailer: m, budget, extra: { ask: { text: 'Bạn đã ly hôn chưa?', options: [] } } }), false)
  assert.equal(sent.length, 1)
  assert.equal(sent[0].to, ADDRESS)
  assert.deepEqual(state.row.mails, [{ kind: 'hoi-them', wait: 1 }])
})

test('sendOnce writes its mark before the send: a failed mail along the way keeps the mark, returns false and logs no address', async () => {
  const { gw, state } = store(ROW)
  const { mailer: m } = mailer({ fail: true })
  const { lines, log } = logger()
  assert.equal(await send(gw, ROW, 'nhan', 0, { mailer: m, budget: mailBudget({ dailyMax: 100 }), log }), false)
  assert.deepEqual(state.row.mails, [{ kind: 'nhan', wait: 0 }])
  assert.equal(lines.length, 1)
  assert.deepEqual(JSON.parse(lines[0]), { level: 'warn', kind: 'nhan', sent: false, errName: 'Error', errCode: 'EENVELOPE', msg: 'question mail not sent' })
  assert.ok(!lines.join('').includes(ADDRESS))
})

test('a failed send gives its unit of the day back', async () => {
  const { gw } = store(ROW)
  const budget = mailBudget({ dailyMax: 1 })
  await send(gw, ROW, 'nhan', 0, { mailer: mailer({ fail: true }).mailer, budget })
  assert.equal(budget.takeDaily(), true)
})

test('past MAX_MAILS the mails along the way stop but the answer mail still goes', async () => {
  const full = { ...ROW, mails: Array.from({ length: MAX_MAILS }, (_, i) => ({ kind: 'nhac', wait: i + 1 })) }
  const { gw, state } = store(full)
  const { sent, mailer: m } = mailer()
  const budget = mailBudget({ dailyMax: 100 })
  assert.equal(await send(gw, full, 'hoi-them', MAX_MAILS + 1, { mailer: m, budget, extra: { ask: { text: 'Bạn đã ly hôn chưa?', options: [] } } }), false)
  assert.equal(sent.length, 0)
  assert.equal(await send(gw, state.row, 'tra-loi', MAX_MAILS, { mailer: m, budget }), true)
  assert.equal(sent.length, 1)
  assert.ok(sent[0].subject.includes('câu trả lời'))
})

test('no address, mail off or no unit left for the last mail: nothing is sent and no mark is written', async () => {
  const { sent, mailer: m } = mailer()
  const none = store({ ...ROW, notify_email: null })
  assert.equal(await send(none.gw, none.state.row, 'nhan', 0, { mailer: m, budget: mailBudget({ dailyMax: 100 }) }), false)
  const off = store(ROW)
  assert.equal(await sendOnce({ gw: off.gw, token: 't', row: ROW, kind: 'nhan', wait: 0, mailer: m, budget: mailBudget({ dailyMax: 100 }), publicUrl: URL_BASE, env: {} }), false)
  const spent = store(ROW)
  const budget = mailBudget({ dailyMax: 1 })
  assert.equal(budget.takeDaily(), true)
  const { lines, log } = logger()
  assert.equal(await send(spent.gw, ROW, 'tra-loi', 1, { mailer: m, budget, log }), false)
  assert.ok(lines.join('').includes('"sent":false'))
  assert.equal(sent.length, 0)
  for (const s of [none, off, spent]) assert.deepEqual(s.state.row.mails, [])
  assert.equal(none.state.patches + off.state.patches + spent.state.patches, 0)
})

test('a mail along the way with no unit left for the day is marked and dropped, so the sweep does not try it all day', async () => {
  const { gw, state } = store(ROW)
  const { sent, mailer: m } = mailer()
  const { lines, log } = logger()
  assert.equal(await send(gw, ROW, 'nhac', 1, { mailer: m, budget: mailBudget({ dailyMax: 0 }), log, extra: { expiresAt: '2026-11-20T05:00:00.000Z' } }), false)
  assert.equal(sent.length, 0)
  assert.deepEqual(state.row.mails, [{ kind: 'nhac', wait: 1 }])
  assert.deepEqual(JSON.parse(lines[0]), { level: 'warn', kind: 'nhac', sent: false, reason: 'daily-max', msg: 'question mail not sent' })
  assert.equal(await send(gw, state.row, 'nhac', 1, { mailer: m, budget: mailBudget({ dailyMax: 100 }), extra: { expiresAt: '2026-11-20T05:00:00.000Z' } }), false)
  assert.equal(sent.length, 0)
})

test('a last mail whose send fails takes its mark back, so a later sweep tries again', async () => {
  const { gw, state } = store(ROW)
  const budget = mailBudget({ dailyMax: 1 })
  assert.equal(await send(gw, ROW, 'tra-loi', 0, { mailer: mailer({ fail: true }).mailer, budget }), false)
  assert.deepEqual(state.row.mails, [])
  const { sent, mailer: m } = mailer()
  assert.equal(await send(gw, state.row, 'tra-loi', 0, { mailer: m, budget }), true)
  assert.equal(sent.length, 1)
  assert.deepEqual(state.row.mails, [{ kind: 'tra-loi', wait: 0 }])
})

test('a mark that matches nothing is logged as a warning, since a filter the platform reads differently would stop every mail', async () => {
  const { gw } = store({ ...ROW, mails: [{ kind: 'nhan', wait: 0 }] })
  const { lines, log } = logger()
  assert.equal(await send(gw, ROW, 'tra-loi', 0, { mailer: mailer().mailer, budget: mailBudget({ dailyMax: 100 }), log }), false)
  assert.deepEqual(JSON.parse(lines[0]), { level: 'warn', kind: 'tra-loi', sent: false, reason: 'marked', msg: 'question mail already handled' })
})

test('the daily count is shared: question mails use the same day as the checklist mails, without a per-code limit', async () => {
  const budget = mailBudget({ dailyMax: 3 })
  assert.equal(budget.take('PCB-AAAA-AA'), true)
  const { sent, mailer: m } = mailer()
  for (const [i, kind] of ['nhan', 'hoi-them'].entries()) {
    const { gw } = store(ROW)
    assert.equal(await send(gw, ROW, kind, i, { mailer: m, budget, extra: { ask: { text: 'Bạn đã ly hôn chưa?', options: [] } } }), true)
  }
  assert.equal(sent.length, 2)
  assert.equal(budget.take('PCB-BBBB-BB'), false, 'the day is used up by one sheet and two question mails')
})

test('sendOnce never throws, even when the platform does', async () => {
  const gw = async () => { throw Object.assign(new Error('down'), { detail: 'PATCH -> 500' }) }
  const budget = mailBudget({ dailyMax: 1 })
  const { lines, log } = logger()
  assert.equal(await send(gw, ROW, 'nhan', 0, { mailer: mailer().mailer, budget, log }), false)
  assert.equal(budget.takeDaily(), true, 'the unit went back')
  assert.ok(!lines.join('').includes(ADDRESS))
})

// The routes call sendOnce without waiting for it, so a rejection would be unhandled: it resolves false whatever goes wrong.
test('sendOnce resolves false on a platform that throws before it answers, a mailer that throws and a missing budget', async () => {
  const { lines, log } = logger()
  const throwsAtOnce = () => { throw new Error('no connection') }
  const refuses = { send: () => { throw new Error(`550 ${ADDRESS} unknown`) } }
  assert.equal(await send(throwsAtOnce, ROW, 'nhan', 0, { mailer: mailer().mailer, budget: mailBudget({ dailyMax: 5 }), log }), false)
  assert.equal(await send(store(ROW).gw, ROW, 'nhan', 0, { mailer: refuses, budget: mailBudget({ dailyMax: 5 }), log }), false)
  assert.equal(await send(store(ROW).gw, ROW, 'nhan', 0, { mailer: mailer().mailer, budget: undefined, log }), false)
  assert.ok(!lines.join('').includes(ADDRESS))
})
