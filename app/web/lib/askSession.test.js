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
import { END_SESSION_KEYS, NEW_CONVERSATION_KEYS, SESSION_START_KEY, askedTurns, canEdit, clearKeys, copyText, dropFrom, editSend, nextStepService, paperCount, receiptText, requestOf, revealDelta, sessionCountText, sessionStart, splitCodes, stillEditing } from './askSession.js'
import { deadlineText } from './checklistView.js'

const memory = () => {
  const data = new Map()
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k), data }
}

test('END_SESSION_KEYS clears the person and keeps the device', () => {
  const s = memory()
  for (const k of [...END_SESSION_KEYS, 'vnegov.hoi-ma', 'vnegov.readMode']) s.setItem(k, 'x')
  clearKeys(END_SESSION_KEYS, s)
  assert.deepEqual([...s.data.keys()].sort(), ['vnegov.hoi-ma', 'vnegov.readMode'])
})

test('NEW_CONVERSATION_KEYS keeps the papers', () => {
  const s = memory()
  for (const k of [...END_SESSION_KEYS, 'vnegov.hoi-ma']) s.setItem(k, 'x')
  clearKeys(NEW_CONVERSATION_KEYS, s)
  for (const k of ['vnegov.giay', 'vnegov.phieu', 'vnegov.hoi']) assert.equal(s.getItem(k), 'x')
  assert.equal(s.getItem('chat'), null)
  assert.equal(s.getItem('officer-marks'), null)
})

test('clearKeys keeps going when one removal throws', () => {
  const s = memory()
  s.setItem('b', 'x')
  const broken = { removeItem: (k) => { if (k === 'a') throw new Error('blocked'); s.removeItem(k) } }
  clearKeys(['a', 'b'], broken)
  assert.equal(s.getItem('b'), null)
})

test('sessionStart keeps the first mark', () => {
  const s = memory()
  const first = sessionStart(s, () => '2026-11-17T06:00:00.000Z')
  const second = sessionStart(s, () => '2026-11-17T09:00:00.000Z')
  assert.equal(first, '2026-11-17T06:00:00.000Z')
  assert.equal(second, first)
  assert.equal(s.getItem(SESSION_START_KEY), first)
})

test('sessionStart falls back to now when storage is broken', () => {
  const broken = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } }
  assert.equal(sessionStart(broken, () => 'NOW'), 'NOW')
})

test('askedTurns numbers typed questions and photos, not choices', () => {
  const messages = [{ id: 1, role: 'user', text: 'A' }, { id: 2, role: 'bot' }, { id: 3, role: 'user', text: 'Có', choice: true }, { id: 4, role: 'user', text: '', files: [{ name: 'bang.jpg' }] }]
  assert.deepEqual(askedTurns(messages), [{ id: 1, n: 1, label: 'A' }, { id: 4, n: 2, label: 'Ảnh: bang.jpg' }])
})

test('askedTurns labels a photo with its text when it has one', () => {
  assert.deepEqual(askedTurns([{ id: 1, role: 'user', text: 'Giấy này đủ chưa', files: [{ name: 'a.jpg' }] }]), [{ id: 1, n: 1, label: 'Ảnh: Giấy này đủ chưa' }])
})

test('paperCount counts each paper once', () => {
  const messages = [{ id: 1, role: 'bot', kind: 'papers', items: [{ key: 'k1', source: 'anh-1', state: 'paper' }, { key: 'k2', source: 'anh-2', state: 'error' }] }]
  assert.equal(paperCount(messages, [{ source: 'anh-1' }, { source: 'anh-3' }]), 2)
})

test('sessionCountText drops a zero part', () => {
  assert.equal(sessionCountText(2, 1), '2 câu hỏi, 1 giấy tờ đã đọc')
  assert.equal(sessionCountText(0, 1), '1 giấy tờ đã đọc')
  assert.equal(sessionCountText(2, 0), '2 câu hỏi')
  assert.equal(sessionCountText(0, 0), '')
})

test('splitCodes keeps codes sent since the session started', () => {
  const codes = [{ code: 'HD-A', at: '2026-11-17T07:00:00Z' }, { code: 'HD-B', at: '2026-11-17T05:00:00Z' }]
  assert.deepEqual(splitCodes(codes, '2026-11-17T06:00:00Z'), { session: [{ code: 'HD-A', at: '2026-11-17T07:00:00Z' }], earlier: [{ code: 'HD-B', at: '2026-11-17T05:00:00Z' }] })
})

test('copyText strips markers and lists basis', () => {
  const blocks = [{ type: 'basis', items: [{ n: 1, label: 'NĐ 23/2015, Điều 5' }, { n: 2, label: 'NĐ 23/2015, Điều 21' }] }]
  assert.equal(copyText({ text: 'Mang bản chính [1]. Trong ngày [2].', blocks }), 'Mang bản chính. Trong ngày.\n\nCăn cứ 1: NĐ 23/2015, Điều 5\nCăn cứ 2: NĐ 23/2015, Điều 21')
  assert.equal(copyText({ text: 'Lệ phí [5000000] đồng.' }), 'Lệ phí [5000000] đồng.')
})

test('receiptText holds codes only', () => {
  const text = receiptText({ at: new Date('2026-11-17T06:52:00Z'), sheets: [{ serviceCode: '1.000894', code: 'PCB-YMSH-JQ' }], sent: [{ code: 'HD-AB12-CD34' }] })
  assert.deepEqual(text.split('\n'), ['Biên nhận phiên hỏi VNeGov', 'Kết thúc lúc 13:52, 17/11/2026', 'Phiếu chuẩn bị: PCB-YMSH-JQ', 'Câu hỏi gửi Sở: HD-AB12-CD34'])
})

test('nextStepService reads the newest procedure', () => {
  const messages = [
    { id: 1, role: 'bot', result: { kind: 'answer', serviceCode: '1.000894' } },
    { id: 2, role: 'user', text: 'x' },
    { id: 3, role: 'bot', kind: 'papers', items: [], reply: { text: 'y', serviceCode: '2.000815' } },
  ]
  const services = [
    { code: '1.000894', name: 'Khác', price: 0 },
    { code: '2.000815', name: 'Cấp bản sao', price: 2000, processingTime: 'P1D', documentsRequired: [{ name: 'a', required: true }, { name: 'b', required: false }] },
  ]
  assert.deepEqual(nextStepService(messages, services), {
    code: '2.000815',
    name: 'Cấp bản sao',
    line: [
      { key: 'fee', label: 'Lệ phí', value: '2.000 đồng' },
      { key: 'time', label: 'Thời hạn', value: deadlineText({ iso: 'P1D' }).figure },
      { key: 'papers', label: 'Hồ sơ', value: '1 giấy bắt buộc' },
    ],
  })
  assert.equal(nextStepService([{ id: 1, role: 'bot', result: { kind: 'answer' } }], services), null)
  assert.equal(nextStepService([{ id: 1, role: 'bot', result: { serviceCode: '9.999999' } }], services), null)
})

test('nextStepService says free for a zero fee and leaves out empty lines', () => {
  const messages = [{ id: 1, role: 'bot', result: { serviceCode: '1.000894' } }]
  const { line } = nextStepService(messages, [{ code: '1.000894', name: 'N', price: 0, documentsRequired: [] }])
  assert.deepEqual(line.map((l) => l.key), ['fee'])
  assert.equal(line[0].value, 'Miễn phí')
})

test('canEdit only for typed questions', () => {
  assert.equal(canEdit({ role: 'user', text: 'A' }), true)
  assert.equal(canEdit({ role: 'user', text: 'A', choice: true }), false)
  assert.equal(canEdit({ role: 'user', text: 'A', suggested: true }), false)
  assert.equal(canEdit({ role: 'user', text: 'A', files: [{ name: 'a.jpg' }] }), false)
  assert.equal(canEdit({ role: 'user', text: '' }), false)
  assert.equal(canEdit({ role: 'bot', text: 'A' }), false)
})

test('requestOf keeps what a retry sends', () => {
  const m = {
    id: 7, role: 'bot', question: 'Q', history: [{ role: 'user', text: 'a' }], wardCode: '26734', serviceCode: '1.1', prevServiceCode: '2.2',
    facts: { f: 1 }, clarifyRounds: 1, replyTo: 'r', wardReply: 'w', withPhotos: true, result: { kind: 'stopped' }, askedByVoice: true,
  }
  assert.deepEqual(requestOf(m), {
    question: 'Q', history: [{ role: 'user', text: 'a' }], wardCode: '26734', serviceCode: '1.1', prevServiceCode: '2.2',
    facts: { f: 1 }, clarifyRounds: 1, replyTo: 'r', wardReply: 'w', withPhotos: true,
  })
  assert.deepEqual(requestOf({ id: 8, role: 'bot', question: 'Q', history: [], result: { kind: 'stopped' } }), { question: 'Q', history: [] })
  assert.equal('wardCode' in requestOf({ question: 'Q', wardCode: undefined }), false)
})

test('editing drops the old pair only when the new question goes', () => {
  assert.deepEqual(dropFrom([{ id: 1 }, { id: 2 }, { id: 3 }], 2), [{ id: 1 }])
  const messages = [{ id: 1 }, { id: 2 }, { id: 3 }]
  assert.deepEqual(editSend(messages, 2, '  Câu mới  '), { messages: [{ id: 1 }], ask: true })
  assert.deepEqual(editSend(messages, 2, '   '), { messages, ask: false })
  assert.deepEqual(editSend(messages, 2, ''), { messages, ask: false })
  assert.deepEqual(editSend(messages, null, 'Câu mới'), { messages, ask: true })
})

test('emptying the box drops the edit, so the next words are a new question', () => {
  assert.equal(stillEditing(2, 'Câu đã sửa'), 2, 'words replacing the old ones keep the edit')
  assert.equal(stillEditing(2, ''), null)
  assert.equal(stillEditing(2, '   '), null)
  assert.equal(stillEditing(null, 'Câu mới'), null)
  const messages = [{ id: 1 }, { id: 2 }, { id: 3 }]
  assert.deepEqual(editSend(messages, stillEditing(2, ''), 'Câu khác'), { messages, ask: true }, 'nothing is deleted')
})

test('a new turn is brought up until its end clears the ask box, never past its own top', () => {
  const band = { top: 141, bottom: 680 }
  assert.equal(revealDelta({ top: 300, bottom: 600 }, band), 0, 'already in the band')
  assert.equal(revealDelta({ top: 600, bottom: 800 }, band), 120, 'its end goes just above the ask box')
  assert.equal(revealDelta({ top: 900, bottom: 1100 }, band), 420, 'a turn wholly under the box comes up too')
  assert.equal(revealDelta({ top: 500, bottom: 1500 }, band), 359, 'a turn taller than the band shows its top under the session bar')
  assert.equal(revealDelta({ top: 141, bottom: 1500 }, band), 0, 'a tall turn whose top is in place stays: what grows below it moves nothing')
  assert.equal(revealDelta({ top: -200, bottom: 900 }, band), 0, 'a person reading inside the turn is never pulled back up')
  assert.equal(revealDelta({ top: -400, bottom: 100 }, band), 0, 'the page never scrolls up to follow')
})
