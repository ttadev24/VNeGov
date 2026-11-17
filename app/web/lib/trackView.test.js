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
import { holderText, newFromSo, refreshMs, STEP_LABEL, stepNote, trackNews } from './trackView.js'

const so = (text, at) => ({ from: 'so', text, at })
const dan = (text, at) => ({ from: 'dan', text, at })

test('the holder card says in one sentence who holds the question, for every holder', () => {
  const said = (holder, extra = {}) => holderText({ holder, ...extra })
  assert.equal(said('so-nhan'), 'Sở đã nhận câu hỏi')
  assert.equal(said('cho-ban'), 'Sở đang chờ bạn trả lời')
  assert.equal(said('so-doc'), 'Chuyên viên Sở đang đọc câu trả lời của bạn')
  assert.equal(said('so-soan'), 'Chuyên viên Sở đang soạn')
  assert.equal(said('so-duyet'), 'Lãnh đạo Sở đang duyệt')
  assert.equal(said('da-tra-loi'), 'Đã có câu trả lời')
  assert.equal(said('da-dong'), 'Sở đã đóng câu hỏi')
  assert.equal(said('gop-lam-ro'), 'Sở đang làm rõ một câu hỏi giống câu của bạn')
})

test('Chữ lớn addresses the citizen as bác in the sentences that speak to them, and only there', () => {
  const said = (holder) => holderText({ holder }, 'bác')
  assert.equal(said('cho-ban'), 'Sở đang chờ bác trả lời')
  assert.equal(said('so-doc'), 'Chuyên viên Sở đang đọc câu trả lời của bác')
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

test('a passed step shows its time; the clarify step says when the Sở asked and that it waits for you', () => {
  const view = { holder: 'cho-ban', dueAt: '2026-11-20T03:00:00Z' }
  assert.equal(stepNote({ key: 'da-gui', state: 'done', at: '2026-11-16T14:29:00Z' }, view), '16/11/2026 21:29')
  assert.equal(stepNote({ key: 'lam-ro', state: 'now', at: '2026-11-16T15:05:00Z' }, view), 'Sở hỏi 16/11/2026 22:05, đang chờ bạn')
  // Back with the officer the step is still current, but nobody waits for the citizen.
  assert.equal(stepNote({ key: 'lam-ro', state: 'now', at: '2026-11-16T15:05:00Z' }, { holder: 'so-doc' }), 'Sở hỏi 16/11/2026 22:05')
  assert.equal(stepNote({ key: 'lam-ro', state: 'now' }, { holder: 'so-doc' }), '')
  assert.equal(stepNote({ key: 'lam-ro', state: 'done', at: '2026-11-16T15:05:00Z' }, { holder: 'so-soan' }), 'Sở hỏi 16/11/2026 22:05')
})

test('the drafting step carries the expected time while current; a step not reached says nothing', () => {
  assert.equal(stepNote({ key: 'soan', state: 'now' }, { holder: 'so-soan', dueAt: '2026-11-20T03:00:00Z' }), 'Dự kiến trả lời trước 20/11/2026 10:00')
  assert.equal(stepNote({ key: 'soan', state: 'todo' }, { holder: 'cho-ban', dueAt: '2026-11-20T03:00:00Z' }), '')
  assert.equal(stepNote({ key: 'da-tra-loi', state: 'todo' }, { holder: 'so-soan' }), '')
  assert.equal(stepNote({ key: 'da-dong', state: 'done', at: '2026-11-17T01:00:00Z' }, { holder: 'da-dong' }), '17/11/2026 08:00')
})
