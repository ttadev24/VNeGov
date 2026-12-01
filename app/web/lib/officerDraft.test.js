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
import { DRAFT_WAIT_MS, draftNote, historyOf, officerWindow, papersLine } from './officerDraft.js'
import { clearChat, readChat, readOfficerMarks, saveChat, saveOfficerMarks } from './intent.js'
import { chatToSave } from './paperTurn.js'

const user = (id, text, extra = {}) => ({ id, role: 'user', text, ...extra })
const bot = (id, result) => ({ id, role: 'bot', question: 'q', result })

const LIST = [
  user(1, 'Đăng ký kết hôn?'),
  bot(2, { kind: 'answer', serviceCode: 'A' }),
  user(3, 'Khai sinh cần gì?'),
  bot(4, { kind: 'answer', serviceCode: 'B' }),
  user(5, 'Con tôi sinh 2025'),
  bot(6, { kind: 'no-basis' }),
  user(7, 'Vậy cha là ai?'),
]

test('the page stops waiting for a summary after 9 seconds, after the server\'s 7', () => {
  assert.equal(DRAFT_WAIT_MS, 9000)
})

test('officerWindow takes the citizen\'s words since the procedure changed', () => {
  const r = officerWindow(LIST, { question: 'Vậy cha là ai?', marks: [] })
  assert.deepEqual(r.turns, ['Khai sinh cần gì?', 'Con tôi sinh 2025'])
})

test('officerWindow stops at the card pressed', () => {
  const r = officerWindow(LIST, { at: 6, question: 'Con tôi sinh 2025', marks: [] })
  assert.deepEqual(r.turns, ['Khai sinh cần gì?'])
})

test('officerWindow stops at a question already sent', () => {
  const r = officerWindow(LIST, { question: 'Vậy cha là ai?', marks: [4] })
  assert.deepEqual(r.turns, ['Con tôi sinh 2025'])
})

test('officerWindow keeps six turns, skips choices and photo-only turns, takes paper codes', () => {
  const messages = []
  for (let i = 1; i <= 8; i++) messages.push(user(i, `Câu số ${i}`))
  messages.push(user(9, 'Đã ly hôn', { choice: true }))
  messages.push(user(10, '', { files: [{ name: 'a.jpg' }] }))
  messages.push({
    id: 11,
    role: 'bot',
    kind: 'papers',
    items: [
      { state: 'paper', reading: { docType: 'can-cuoc', name: 'Nguyễn Văn A' } },
      { state: 'failed' },
    ],
  })
  const r = officerWindow(messages, { question: 'Câu cuối khác', marks: [] })
  assert.equal(r.turns.length, 6)
  assert.deepEqual(r.turns, ['Câu số 3', 'Câu số 4', 'Câu số 5', 'Câu số 6', 'Câu số 7', 'Câu số 8'])
  assert.deepEqual(r.papers, ['can-cuoc'])
  assert.ok(!JSON.stringify(r).includes('Nguyễn Văn A'))
})

test('officerWindow counts six earlier turns, not the question itself', () => {
  const messages = []
  for (let i = 1; i <= 9; i++) messages.push(user(i, `Câu số ${i}`))
  const r = officerWindow(messages, { question: 'Câu số 9', marks: [] })
  assert.deepEqual(r.turns, ['Câu số 3', 'Câu số 4', 'Câu số 5', 'Câu số 6', 'Câu số 7', 'Câu số 8'])
})

test('officerWindow drops the newest turn only when it is the question itself, and cuts long turns', () => {
  const long = 'x'.repeat(600)
  const r = officerWindow([user(1, long), user(2, 'Hỏi gì đó')], { question: '  Hỏi gì đó ', marks: [] })
  assert.deepEqual(r.turns, ['x'.repeat(500)])
  const same = officerWindow([user(1, 'Hỏi gì đó')], { question: 'Hỏi gì đó', marks: [] })
  assert.deepEqual(same.turns, [])
})

test('officerWindow with no procedure anywhere keeps everything up to the limit, and dedupes papers', () => {
  const paper = (id) => ({ id, role: 'bot', kind: 'papers', items: [{ state: 'paper', reading: { docType: 'can-cuoc' } }] })
  const r = officerWindow([user(1, 'Một'), paper(2), user(3, 'Hai'), paper(4)], { question: 'Ba', marks: [] })
  assert.deepEqual(r.turns, ['Một', 'Hai'])
  assert.deepEqual(r.papers, ['can-cuoc'])
})

test('historyOf leaves out empty history', () => {
  assert.equal(historyOf({ turns: [], papers: [], summarized: false }), undefined)
  assert.deepEqual(historyOf({ turns: ['a'], papers: [], summarized: false }), { turns: ['a'], papers: [] })
  assert.deepEqual(historyOf({ turns: [], papers: ['can-cuoc'], summarized: true }), { turns: [], papers: ['can-cuoc'], summarized: true })
})

test('historyOf keeps the AI-summary flag when the citizen removed every turn', () => {
  assert.deepEqual(historyOf({ turns: [], papers: [], summarized: true }), { turns: [], papers: [], summarized: true })
})

test('draftNote says what happened to the summary', () => {
  assert.equal(draftNote({ summarized: true, failed: false, count: 4 }), 'Tóm tắt từ 4 câu bạn đã hỏi. Hãy đọc và sửa nếu chưa đúng.')
  assert.equal(draftNote({ summarized: false, failed: true, count: 4 }), 'Chưa tóm tắt được. Ô đang là câu cuối của bạn; các câu trước vẫn gửi kèm bên dưới.')
  assert.equal(draftNote({ summarized: false, failed: false, count: 1 }), '')
})

test('draftNote for a draft from papers alone names no earlier question', () => {
  assert.equal(draftNote({ summarized: true, failed: false, count: 1 }), 'Tóm tắt từ câu hỏi và giấy tờ bạn đã gửi. Hãy đọc và sửa nếu chưa đúng.')
  assert.equal(draftNote({ summarized: false, failed: true, count: 1 }), 'Chưa tóm tắt được. Ô đang là câu cuối của bạn.')
})

test('officerWindow leaves out a tapped suggestion but keeps what the citizen typed', () => {
  const messages = [user(1, 'Làm giấy khai sinh cho con'), user(2, 'Giấy chứng sinh của Nguyễn Thị B', { suggested: true }), user(3, 'Con tôi sinh 2025')]
  assert.deepEqual(officerWindow(messages, { question: 'Con tôi sinh 2025', marks: [] }).turns, ['Làm giấy khai sinh cho con'])
})

test('officerWindow counts a tapped question as the question itself, not as an earlier turn', () => {
  const messages = [user(1, 'Khai sinh'), user(2, 'Khai sinh', { suggested: true })]
  assert.deepEqual(officerWindow(messages, { question: 'Khai sinh', marks: [] }).turns, ['Khai sinh'])
})

test('a tapped suggestion keeps its mark through the saved chat', () => {
  const data = new Map()
  globalThis.sessionStorage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k) }
  try {
    saveChat(chatToSave([user(1, 'Giấy này để làm gì?', { suggested: true })]))
    assert.equal(readChat()[0].suggested, true)
  } finally {
    delete globalThis.sessionStorage
  }
})

test('papersLine names the kinds of paper, never more', () => {
  assert.equal(papersLine([]), 'Ảnh giấy tờ không gửi cho Sở.')
  assert.equal(papersLine(null), 'Ảnh giấy tờ không gửi cho Sở.')
  assert.equal(papersLine(['Căn cước']), 'Ảnh giấy tờ không gửi cho Sở. Sở chỉ biết bạn có: Căn cước.')
  assert.equal(papersLine(['Căn cước', 'Giấy chứng sinh']), 'Ảnh giấy tờ không gửi cho Sở. Sở chỉ biết bạn có: Căn cước, Giấy chứng sinh.')
})

test('officer marks survive a reload', () => {
  const data = new Map()
  globalThis.sessionStorage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k) }
  try {
    assert.deepEqual(readOfficerMarks(), [])
    saveOfficerMarks([3, 'x', 7])
    assert.deepEqual(readOfficerMarks(), [3, 7])
    clearChat()
    assert.deepEqual(readOfficerMarks(), [])
  } finally {
    delete globalThis.sessionStorage
  }
})
