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
import { fmtDateTime } from './helpers.js'
import { dueLabel } from './due.js'
import { codeKind, dueLine, exchangeOf, fmtSpan, holderRole, holderSub, holderText, newFromSo, noteStep, progressSummary, reasonLine, refreshMs, FILE_STEP_LABEL, ROLE_LABEL, STEP_LABEL, stepLines, trackNews } from './trackView.js'

const so = (text, at) => ({ from: 'so', text, at })
const dan = (text, at) => ({ from: 'dan', text, at })

test('the holder card says in one sentence who holds the question, for every holder', () => {
  const said = (holder, extra = {}) => holderText({ holder, ...extra })
  assert.equal(said('so-nhan'), 'Sở đã nhận câu hỏi')
  assert.equal(said('cho-ban'), 'Sở đang chờ bạn trả lời')
  assert.equal(said('so-doc', { messages: [so('Một?', '2026-11-16T15:05:00Z'), dan('Có', '2026-11-16T15:06:00Z')] }), 'Chuyên viên Sở đang đọc câu trả lời của bạn')
  assert.equal(said('so-soan'), 'Chuyên viên Sở đang soạn')
  assert.equal(said('so-duyet'), 'Lãnh đạo Sở đang duyệt')
  assert.equal(said('da-tra-loi'), 'Đã có câu trả lời')
  assert.equal(said('da-dong'), 'Sở đã đóng câu hỏi')
  assert.equal(said('gop-lam-ro'), 'Sở đang làm rõ một câu hỏi giống câu của bạn')
})

test('Chữ lớn addresses the citizen as bác in the sentences that speak to them, and only there', () => {
  const said = (holder, extra = {}) => holderText({ holder, ...extra }, 'bác')
  assert.equal(said('cho-ban'), 'Sở đang chờ bác trả lời')
  assert.equal(said('so-doc', { messages: [so('Một?', '2026-11-16T15:05:00Z'), dan('Có', '2026-11-16T15:06:00Z')] }), 'Chuyên viên Sở đang đọc câu trả lời của bác')
  assert.equal(said('gop-lam-ro'), 'Sở đang làm rõ một câu hỏi giống câu của bác')
  assert.equal(said('so-nhan'), 'Sở đã nhận câu hỏi')
  assert.equal(said('da-dong'), 'Sở đã đóng câu hỏi')
  assert.equal(holderText({ holder: 'so-soan', dueAt: '2026-11-18T17:30:00Z' }, 'bác'), 'Chuyên viên Sở đang soạn, dự kiến trả lời trước 19/11/2026 00:30')
})

test('while the Sở drafts, the sentence carries the expected day and hour, in Việt Nam time', () => {
  // 17:30 UTC is 00:30 the next day in Việt Nam.
  assert.equal(holderText({ holder: 'so-soan', dueAt: '2026-11-18T17:30:00Z' }), 'Chuyên viên Sở đang soạn, dự kiến trả lời trước 19/11/2026 00:30')
  assert.equal(holderText({ holder: 'so-soan', dueAt: 'not a date' }), 'Chuyên viên Sở đang soạn')
  // Only drafting has a deadline to show.
  assert.equal(holderText({ holder: 'so-duyet', dueAt: '2026-11-18T17:30:00Z' }), 'Lãnh đạo Sở đang duyệt')
})

test('an unknown holder reads as being drafted, never as an answer', () => {
  assert.equal(holderText({ holder: 'something-new' }), 'Chuyên viên Sở đang soạn')
})

test('every step the server returns has its name', () => {
  assert.deepEqual(STEP_LABEL, {
    'da-gui': 'Đã gửi', 'lam-ro': 'Làm rõ', soan: 'Chuyên viên Sở soạn', duyet: 'Lãnh đạo Sở duyệt', 'da-tra-loi': 'Đã trả lời', 'da-dong': 'Sở đã đóng câu hỏi',
  })
})

test('the page asks again every 5 seconds while the question is open and the tab is in view', () => {
  for (const holder of ['so-nhan', 'cho-ban', 'so-doc', 'so-soan', 'so-duyet', 'gop-lam-ro']) assert.equal(refreshMs({ holder }, false), 5000, holder)
})

test('the page stops asking once the question is answered or closed, or while the tab is hidden', () => {
  assert.equal(refreshMs({ holder: 'da-tra-loi' }, false), null)
  assert.equal(refreshMs({ holder: 'da-dong' }, false), null)
  assert.equal(refreshMs({ holder: 'cho-ban' }, true), null)
  assert.equal(refreshMs({ holder: 'da-dong' }, true), null)
})

test('newFromSo counts the messages of the Sở that arrived between two loads', () => {
  const before = { code: 'HD-AAAA-BBBB', messages: [so('Một?', '2026-11-16T15:05:00Z')] }
  const after = { code: 'HD-AAAA-BBBB', messages: [...before.messages, dan('Có', '2026-11-16T15:06:00Z'), so('Hai?', '2026-11-16T15:07:00Z'), so('Ba?', '2026-11-16T15:08:00Z')] }
  assert.equal(newFromSo(before, after), 2)
  assert.equal(newFromSo(after, after), 0)
})

test('newFromSo announces nothing on the first load, for another code, or when the exchange was purged', () => {
  const view = { code: 'HD-AAAA-BBBB', messages: [so('Một?', '2026-11-16T15:05:00Z')] }
  assert.equal(newFromSo(null, view), 0)
  assert.equal(newFromSo({ code: 'HD-CCCC-DDDD', messages: [] }, view), 0)
  assert.equal(newFromSo(view, { ...view, messages: [] }), 0)
})

test('a citizen\'s own message is not news from the Sở', () => {
  const before = { code: 'HD-AAAA-BBBB', messages: [so('Một?', '2026-11-16T15:05:00Z')] }
  assert.equal(newFromSo(before, { ...before, messages: [...before.messages, dan('Có', '2026-11-16T15:06:00Z')] }), 0)
})

test('the status line tells new messages and a change of holder once, in one sentence each', () => {
  const before = { code: 'HD-AAAA-BBBB', holder: 'so-doc', messages: [] }
  const asked = { ...before, holder: 'cho-ban', messages: [so('Một?', '2026-11-16T15:05:00Z')] }
  assert.equal(trackNews(before, asked), 'Sở vừa gửi một tin mới. Sở đang chờ bạn trả lời.')
  const twice = { ...asked, messages: [...asked.messages, so('Hai?', '2026-11-16T15:06:00Z')] }
  assert.equal(trackNews(before, twice), 'Sở vừa gửi 2 tin mới. Sở đang chờ bạn trả lời.')
  assert.equal(trackNews(asked, { ...asked, holder: 'so-doc', messages: [...asked.messages, dan('Có', '2026-11-16T15:06:00Z')] }), 'Chuyên viên Sở đang đọc câu trả lời của bạn.')
  assert.equal(trackNews(asked, asked), '')
  assert.equal(trackNews(null, asked), '')
})

const T = (hhmm, day = '19') => `2026-11-${day}T${hhmm}:00Z`
const ms = (a, b) => new Date(b).getTime() - new Date(a).getTime()

test('a question the officer has not been answered on reads as being looked at, not as an answer being read', () => {
  const sentence = 'Chuyên viên Sở đang xem câu hỏi'
  assert.equal(holderText({ holder: 'so-doc', messages: [] }), sentence)
  assert.equal(holderText({ holder: 'so-doc', messages: [so('Một?', T('01:12'))] }), sentence)
  assert.equal(holderText({ holder: 'so-doc', messages: [so('Một?', T('01:12')), dan('Có', T('01:20'))] }), 'Chuyên viên Sở đang đọc câu trả lời của bạn')
  // A note the citizen wrote before the Sở asked anything is not an answer to read.
  assert.equal(holderText({ holder: 'so-doc', messages: [dan('Thêm', T('01:00'))] }), sentence)
})

test('holderRole names who holds the question for every holder', () => {
  const role = (holder) => holderRole({ holder })
  assert.equal(role('cho-ban'), 'ban')
  assert.equal(role('so-doc'), 'chuyen-vien')
  assert.equal(role('so-soan'), 'chuyen-vien')
  assert.equal(role('gop-lam-ro'), 'chuyen-vien')
  assert.equal(role('so-duyet'), 'lanh-dao')
  assert.equal(role('so-nhan'), null)
  assert.equal(role('da-tra-loi'), null)
  assert.equal(role('da-dong'), null)
  assert.deepEqual(ROLE_LABEL, { ban: 'Bạn', 'chuyen-vien': 'Chuyên viên Sở', 'lanh-dao': 'Lãnh đạo Sở' })
})

test('fmtSpan reads a span in whole minutes, hours and days, and drops the minutes of a day', () => {
  assert.equal(fmtSpan(30_000), 'dưới 1 phút')
  assert.equal(fmtSpan(35 * 60e3), '35 phút')
  assert.equal(fmtSpan(60 * 60e3), '1 giờ')
  assert.equal(fmtSpan(78 * 60e3), '1 giờ 18 phút')
  assert.equal(fmtSpan(120 * 60e3), '2 giờ')
  assert.equal(fmtSpan(24 * 3600e3), '1 ngày')
  assert.equal(fmtSpan(28 * 3600e3), '1 ngày 4 giờ')
  assert.equal(fmtSpan(28 * 3600e3 + 59 * 60e3), '1 ngày 4 giờ')
  assert.equal(fmtSpan(-5), 'dưới 1 phút')
})

test('exchangeOf puts the Sở messages in rounds, each run of them with no citizen message between one round', () => {
  const [a, b, c, d, e] = [so('a', T('01:12')), so('b', T('01:14')), dan('c', T('01:44')), dan('d', T('01:50')), so('e', T('02:30'))]
  const view = { steps: [{ key: 'da-gui', state: 'done' }, { key: 'lam-ro', state: 'now' }], messages: [a, b, c, d, e] }
  const { byStep, rounds, count } = exchangeOf(view)
  assert.equal(rounds, 2)
  assert.equal(count, 5)
  assert.deepEqual(Object.keys(byStep), ['lam-ro'])
  const [ea, eb, ec, ed, ee] = byStep['lam-ro']
  assert.deepEqual([ea.from, ea.kind, ea.round], ['so', 'ask', 1])
  assert.deepEqual([eb.from, eb.kind, eb.round], ['so', 'ask', 1])
  assert.deepEqual([ec.from, ec.kind, ec.text, ec.at], ['dan', 'answer', 'c', c.at])
  assert.equal(ec.after, `sau ${fmtSpan(ms(b.at, c.at))}`)
  assert.equal(ed.kind, 'more')
  assert.equal('after' in ed, false)
  assert.deepEqual([ee.from, ee.kind, ee.round], ['so', 'ask', 2])
})

test('an answer sent within a minute of the Sở message reads as less than a minute after it', () => {
  const view = { steps: [{ key: 'da-gui', state: 'done' }, { key: 'lam-ro', state: 'now' }], messages: [so('hỏi', '2026-11-19T01:12:00Z'), dan('Có', '2026-11-19T01:12:40Z')] }
  assert.equal(exchangeOf(view).byStep['lam-ro'][1].after, 'chưa tới 1 phút sau')
})

test('exchangeOf puts a citizen message sent before the Sở asked under the sent step, as a message added', () => {
  const view = { steps: [{ key: 'da-gui', state: 'done' }, { key: 'lam-ro', state: 'now' }], messages: [dan('thêm', T('01:00')), so('hỏi', T('01:12'))] }
  const { byStep, rounds } = exchangeOf(view)
  assert.equal(rounds, 1)
  assert.equal(byStep['da-gui'].length, 1)
  assert.deepEqual([byStep['da-gui'][0].from, byStep['da-gui'][0].kind], ['dan', 'more'])
  assert.equal(byStep['lam-ro'][0].text, 'hỏi')
})

test('exchangeOf keeps every message under the sent step when the question has no clarify step', () => {
  const view = { steps: [{ key: 'da-gui', state: 'done' }, { key: 'soan', state: 'now' }], messages: [dan('một', T('01:00')), dan('hai', T('01:05'))] }
  const { byStep, rounds, count } = exchangeOf(view)
  assert.deepEqual(byStep['da-gui'].map((m) => [m.text, m.kind]), [['một', 'more'], ['hai', 'more']])
  assert.equal('lam-ro' in byStep, false)
  assert.equal(rounds, 0)
  assert.equal(count, 2)
})

test('exchangeOf keeps the mark of a choice and gives nothing for an exchange that was purged', () => {
  const view = { steps: [{ key: 'da-gui', state: 'done' }, { key: 'lam-ro', state: 'now' }], messages: [so('hỏi', T('01:12')), { ...dan('Có', T('01:13')), picked: true }, dan('gõ', T('01:14'))] }
  const [, answered, typed] = exchangeOf(view).byStep['lam-ro']
  assert.equal(answered.picked, true)
  assert.equal('picked' in typed, false)
  assert.deepEqual(exchangeOf({ steps: [], messages: [] }), { byStep: {}, rounds: 0, count: 0 })
  assert.deepEqual(exchangeOf({}), { byStep: {}, rounds: 0, count: 0 })
})

test('noteStep names the step a message the citizen sends now lands in, by the rule of exchangeOf', () => {
  const steps = [{ key: 'da-gui', state: 'done' }, { key: 'lam-ro', state: 'done' }, { key: 'soan', state: 'now' }]
  const asked = { steps, messages: [so('hỏi', T('01:12')), dan('Có', T('01:13'))] }
  assert.equal(noteStep(asked), 'lam-ro')
  const sent = { ...asked, messages: [...asked.messages, dan('thêm', T('02:00'))] }
  assert.equal(exchangeOf(sent).byStep[noteStep(asked)].at(-1).text, 'thêm')
  assert.equal(noteStep({ steps, messages: [dan('thêm', T('01:00'))] }), 'da-gui')
  assert.equal(noteStep({ steps: [{ key: 'da-gui', state: 'done' }, { key: 'soan', state: 'now' }], messages: [so('hỏi', T('01:12'))] }), 'da-gui')
})

test('dueLine counts the days left, then the hours, then says overdue', () => {
  const now = new Date(T('03:00'))
  const left = (ms2) => ({ holder: 'so-soan', dueAt: new Date(now.getTime() + ms2).toISOString() })
  const day = 24 * 3600e3
  const week = dueLine(left(7 * day + 2 * 3600e3), now)
  assert.deepEqual(week, { label: 'Hạn trả lời', value: fmtDateTime(left(7 * day + 2 * 3600e3).dueAt), note: 'còn 7 ngày' })
  assert.equal(dueLine(left(5 * 3600e3), now).note, 'còn 5 giờ')
  assert.equal(dueLine(left(day), now).note, 'còn 1 ngày')
  assert.equal(dueLine(left(20 * 60e3), now).note, 'còn dưới 1 giờ')
  assert.equal(dueLine(left(-60e3), now).note, 'quá hạn')
  assert.equal(dueLine({ holder: 'so-soan' }, now).note, '')
})

test('dueLine says the deadline waits while the Sở waits for the citizen', () => {
  const view = { holder: 'cho-ban', dueAt: T('03:00', '25') }
  assert.deepEqual(dueLine(view, new Date(T('03:00'))), { label: 'Hạn trả lời', value: fmtDateTime(view.dueAt), note: 'tạm dừng trong lúc chờ bạn' })
  assert.equal(dueLine(view, new Date(T('03:00')), 'bác').note, 'tạm dừng trong lúc chờ bác')
})

test('dueLine gives the time of the answer or of the close once the question is over', () => {
  const steps = [{ key: 'da-gui', state: 'done', at: T('01:00') }, { key: 'da-tra-loi', state: 'done', at: T('04:30') }]
  assert.deepEqual(dueLine({ holder: 'da-tra-loi', dueAt: T('03:00', '25'), steps }, new Date(T('05:00'))), { label: 'Trả lời lúc', value: fmtDateTime(T('04:30')), note: '' })
  const closed = [{ key: 'da-gui', state: 'done', at: T('01:00') }, { key: 'da-dong', state: 'done', at: T('06:00') }]
  assert.deepEqual(dueLine({ holder: 'da-dong', dueAt: T('03:00', '25'), steps: closed }, new Date(T('07:00'))), { label: 'Đóng lúc', value: fmtDateTime(T('06:00')), note: '' })
})

const STEPS_5 = (now, closed = false) => [
  { key: 'da-gui', state: 'done', at: T('00:00') }, { key: 'lam-ro', state: now === 'lam-ro' ? 'now' : 'done' },
  { key: 'soan', state: closed ? 'todo' : now === 'soan' ? 'now' : now === 'lam-ro' ? 'todo' : 'done' }, { key: 'duyet', state: closed ? 'todo' : now === 'duyet' ? 'now' : 'todo' },
  closed ? { key: 'da-dong', state: 'done', at: T('09:00') } : { key: 'da-tra-loi', state: 'todo' },
]
const step = (view, key) => view.steps.find((s) => s.key === key)
const linesOf = (view, key, you) => stepLines(step(view, key), view, you)

test('the sent step says the citizen sent it, and that the Sở merged it when it did', () => {
  const view = { holder: 'so-soan', steps: STEPS_5('soan'), messages: [] }
  assert.deepEqual(linesOf(view, 'da-gui'), { notes: ['Bạn gửi câu hỏi.'], box: '' })
  assert.deepEqual(linesOf(view, 'da-gui', 'bác').notes, ['Bác gửi câu hỏi.'])
  const merged = { holder: 'gop-lam-ro', steps: STEPS_5('lam-ro'), messages: [] }
  assert.deepEqual(linesOf(merged, 'da-gui').notes, ['Bạn gửi câu hỏi.', 'Sở gộp câu của bạn với một câu giống.'])
  assert.deepEqual(linesOf(merged, 'da-gui', 'bác').notes, ['Bác gửi câu hỏi.', 'Sở gộp câu của bác với một câu giống.'])
})

test('a finished clarify step sums up the rounds and when the exchange ran', () => {
  const view = { holder: 'so-soan', steps: STEPS_5('soan'), messages: [so('a', T('01:12')), dan('b', T('01:30')), so('c', T('02:00')), dan('d', T('03:40'))] }
  // 01:12 UTC is 08:12 in Việt Nam, 03:40 UTC is 10:40.
  assert.deepEqual(linesOf(view, 'lam-ro'), { notes: ['2 lượt hỏi, trao đổi từ 19/11/2026 08:12 đến 19/11/2026 10:40'], box: '' })
})

test('the exchange runs from the first Sở message to the last message of the clarify step, not to the step time', () => {
  const view = { holder: 'so-soan', steps: STEPS_5('soan').map((s) => (s.key === 'lam-ro' ? { ...s, at: T('02:00') } : s)), messages: [so('a', T('01:12')), dan('b', T('03:40'))] }
  assert.equal(linesOf(view, 'lam-ro').notes[0], '1 lượt hỏi, trao đổi từ 19/11/2026 08:12 đến 19/11/2026 10:40')
})

test('an ended question whose exchange is gone says the exchange was deleted', () => {
  const view = { holder: 'da-tra-loi', steps: STEPS_5('duyet').map((s) => (s.key === 'duyet' ? { ...s, state: 'done' } : s.key === 'da-tra-loi' ? { ...s, state: 'done', at: T('09:00') } : s)), messages: [] }
  assert.deepEqual(linesOf(view, 'lam-ro'), { notes: [], box: 'Nội dung trao đổi đã được xoá sau khi câu hỏi có kết quả.' })
})

test('the current clarify step says who is on it, from the messages and not from the holder alone', () => {
  const steps = STEPS_5('lam-ro')
  const read = linesOf({ holder: 'so-doc', steps, messages: [so('a', T('01:12')), dan('b', T('01:20'))] }, 'lam-ro')
  assert.deepEqual(read, { notes: ['Chuyên viên đang đọc câu trả lời mới nhất của bạn. Có thể Sở hỏi thêm.'], box: '' })
  assert.deepEqual(linesOf({ holder: 'so-doc', steps, messages: [so('a', T('01:12')), dan('b', T('01:20'))] }, 'lam-ro', 'bác').notes, ['Chuyên viên đang đọc câu trả lời mới nhất của bác. Có thể Sở hỏi thêm.'])
  assert.deepEqual(linesOf({ holder: 'so-doc', steps, messages: [] }, 'lam-ro').notes, ['Chuyên viên đang xem câu hỏi và sẽ hỏi thêm bạn nếu cần.'])
  assert.deepEqual(linesOf({ holder: 'so-doc', steps, messages: [] }, 'lam-ro', 'bác').notes, ['Chuyên viên đang xem câu hỏi và sẽ hỏi thêm bác nếu cần.'])
  assert.deepEqual(linesOf({ holder: 'so-doc', steps, messages: [dan('thêm', T('01:00'))] }, 'lam-ro').notes, ['Chuyên viên đang xem câu hỏi và sẽ hỏi thêm bạn nếu cần.'])
  assert.deepEqual(linesOf({ holder: 'so-doc', steps, messages: [so('a', T('01:12'))] }, 'lam-ro').notes, ['Sở chưa nhận được trả lời của bạn trong thời hạn chờ. Bạn vẫn có thể viết thêm cho Sở.'])
  assert.deepEqual(linesOf({ holder: 'so-doc', steps, messages: [so('a', T('01:12'))] }, 'lam-ro', 'bác').notes, ['Sở chưa nhận được trả lời của bác trong thời hạn chờ. Bác vẫn có thể viết thêm cho Sở.'])
  assert.deepEqual(linesOf({ holder: 'cho-ban', steps, messages: [so('a', T('01:12'))] }, 'lam-ro'), { notes: [], box: '' })
})

test('a merged question says in a dashed box that the other exchange is not shown', () => {
  const view = { holder: 'gop-lam-ro', steps: STEPS_5('lam-ro'), messages: [] }
  const box = 'Sở đang hỏi thêm người gửi câu kia. Trao đổi đó là của người khác nên không hiện ở đây. Câu trả lời cho câu kia cũng sẽ là câu trả lời cho bạn.'
  assert.deepEqual(linesOf(view, 'lam-ro'), { notes: [], box })
  assert.equal(linesOf(view, 'lam-ro', 'bác').box, box.replace('cho bạn', 'cho bác'))
})

test('the drafting step gives the expected time while current and says what comes before it otherwise', () => {
  const drafting = { holder: 'so-soan', dueAt: T('03:00', '25'), steps: STEPS_5('soan'), messages: [] }
  assert.deepEqual(linesOf(drafting, 'soan'), { notes: [`Dự kiến trả lời trước ${fmtDateTime(T('03:00', '25'))}.`], box: '' })
  const received = { holder: 'so-nhan', steps: [{ key: 'da-gui', state: 'done' }, { key: 'soan', state: 'todo' }, { key: 'duyet', state: 'todo' }, { key: 'da-tra-loi', state: 'todo' }], messages: [] }
  assert.deepEqual(linesOf(received, 'soan').notes, ['Một chuyên viên sẽ nhận câu hỏi, hỏi thêm bạn nếu cần, rồi soạn trả lời.'])
  assert.deepEqual(linesOf(received, 'soan', 'bác').notes, ['Một chuyên viên sẽ nhận câu hỏi, hỏi thêm bác nếu cần, rồi soạn trả lời.'])
  assert.deepEqual(linesOf({ holder: 'so-doc', steps: STEPS_5('lam-ro'), messages: [] }, 'soan').notes, ['Sau khi đủ thông tin, chuyên viên soạn trả lời.'])
})

test('the review step, the answer step and the closed step each say one thing', () => {
  const waiting = { holder: 'so-soan', steps: STEPS_5('soan'), messages: [] }
  assert.deepEqual(linesOf(waiting, 'duyet').notes, ['Lãnh đạo Sở duyệt trước khi gửi bạn.'])
  assert.deepEqual(linesOf(waiting, 'duyet', 'bác').notes, ['Lãnh đạo Sở duyệt trước khi gửi bác.'])
  assert.deepEqual(linesOf(waiting, 'da-tra-loi').notes, ['Bạn nhận câu trả lời ở trang này.'])
  assert.deepEqual(linesOf(waiting, 'da-tra-loi', 'bác').notes, ['Bác nhận câu trả lời ở trang này.'])
  const answered = { holder: 'da-tra-loi', steps: STEPS_5('duyet').map((s) => (s.key === 'da-tra-loi' ? { ...s, state: 'done', at: T('09:00') } : { ...s, state: 'done' })), messages: [] }
  assert.deepEqual(linesOf(answered, 'da-tra-loi').notes, ['Câu trả lời ở phía trên.'])
  // Chữ lớn shows the answer on the screen after the progress, not above it.
  assert.deepEqual(stepLines(step(answered, 'da-tra-loi'), answered, 'bác', { large: true }).notes, ['Câu trả lời ở màn kế tiếp.'])
  assert.deepEqual(stepLines(step(waiting, 'da-tra-loi'), waiting, 'bác', { large: true }).notes, ['Bác nhận câu trả lời ở trang này.'])
  const closed = { holder: 'da-dong', closedReason: 'Câu hỏi trùng', steps: STEPS_5('soan', true), messages: [] }
  assert.deepEqual(linesOf(closed, 'da-dong'), { notes: ['Lý do: Câu hỏi trùng'], box: '' })
  assert.deepEqual(linesOf({ ...closed, closedReason: '' }, 'da-dong'), { notes: [], box: '' })
  assert.deepEqual(linesOf({ ...closed, closedReason: undefined }, 'da-dong'), { notes: [], box: '' })
})

test('the reason of a closed question is one line, trimmed, and no line at all when it is blank', () => {
  assert.equal(reasonLine({ holder: 'da-dong', closedReason: '  Câu hỏi trùng \n' }), 'Lý do: Câu hỏi trùng')
  assert.equal(reasonLine({ holder: 'da-dong', closedReason: '   ' }), '')
  assert.equal(reasonLine({ holder: 'da-dong' }), '')
  const closed = { holder: 'da-dong', closedReason: '   ', steps: STEPS_5('soan', true), messages: [] }
  assert.deepEqual(linesOf(closed, 'da-dong'), { notes: [], box: '' })
})

test('a closed question leaves the steps it never reached empty', () => {
  const closed = { holder: 'da-dong', closedReason: 'Câu hỏi trùng', steps: STEPS_5('soan', true), messages: [] }
  assert.deepEqual(linesOf(closed, 'soan'), { notes: [], box: '' })
  assert.deepEqual(linesOf(closed, 'duyet'), { notes: [], box: '' })
})

test('progressSummary counts the rounds and the messages, and says when there is nothing', () => {
  const steps = STEPS_5('lam-ro')
  const five = [so('a', T('01:00')), dan('b', T('01:01')), so('c', T('01:02')), dan('d', T('01:03')), dan('e', T('01:04'))]
  assert.equal(progressSummary({ holder: 'cho-ban', steps, messages: five }), '2 lượt Sở hỏi, 5 tin trao đổi.')
  assert.equal(progressSummary({ holder: 'so-soan', steps: [{ key: 'da-gui', state: 'done' }], messages: [dan('a', T('01:00')), dan('b', T('01:01')), dan('c', T('01:02'))] }), '3 tin trao đổi.')
  assert.equal(progressSummary({ holder: 'so-soan', steps: [{ key: 'da-gui', state: 'done' }], messages: [] }), 'Chưa có trao đổi nào.')
  assert.equal(progressSummary({ holder: 'da-tra-loi', steps, messages: [] }), '')
})

test('holderSub gives the step the question is at, or the line of a question not yet taken or over', () => {
  const fifth = { holder: 'so-duyet', steps: [{ key: 'da-gui', state: 'done' }, { key: 'lam-ro', state: 'done' }, { key: 'soan', state: 'done' }, { key: 'duyet', state: 'now' }, { key: 'da-tra-loi', state: 'todo' }] }
  assert.equal(holderSub(fifth), 'Bước 4/5')
  assert.equal(holderSub({ holder: 'so-nhan', steps: [{ key: 'da-gui', state: 'done' }, { key: 'soan', state: 'todo' }, { key: 'duyet', state: 'todo' }, { key: 'da-tra-loi', state: 'todo' }] }), 'Đang chờ một chuyên viên nhận câu hỏi.')
  assert.equal(holderSub({ holder: 'da-tra-loi', steps: [{ key: 'da-tra-loi', state: 'done', at: T('04:30') }] }), `Trả lời lúc ${fmtDateTime(T('04:30'))}`)
  assert.equal(holderSub({ holder: 'da-dong', steps: [{ key: 'da-dong', state: 'done', at: T('06:00') }] }), `Đóng lúc ${fmtDateTime(T('06:00'))}`)
})

test('codeKind reads PCB and HD codes typed loosely and refuses others', () => {
  assert.equal(codeKind('HD-4F9K-2M7Q'), 'HD')
  assert.equal(codeKind(' hd 4f9k 2m7q '), 'HD')
  assert.equal(codeKind('hd4f9k2m7q'), 'HD')
  assert.equal(codeKind('PCB-7K2Q-9M'), 'PCB')
  assert.equal(codeKind('pcb7k2q9m'), 'PCB')
  for (const raw of ['', 'ABC-123', 'XPCB-7K2Q-9M', null, undefined, 5]) assert.equal(codeKind(raw), null, String(raw))
  assert.deepEqual(Object.keys(FILE_STEP_LABEL), ['da-gui', 'soan', 'da-duyet', 'kiem-lai'])
})

test('dueLine counts the days as the Sở\'s queue does, so both sides show the same number', () => {
  const now = new Date(T('03:00'))
  const dueAt = new Date(now.getTime() + 47 * 3600e3 + 59 * 60e3).toISOString()
  assert.equal(dueLine({ holder: 'so-soan', dueAt }, now).note, 'còn 2 ngày')
  assert.equal(dueLabel(dueAt, now).text, 'Còn 2 ngày')
})
