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
import { byDue, lanesOf, queueView, reasonText, rowNote, saveQueueView, SOURCE_LABEL, STATUS_FILTER, VIEWS, waitLabel, wroteNote } from './queue.js'

const row = (id, status) => ({ id, status })

test('questions go to the lane of their status; the clarification stage has its own lane between Mới and Đang soạn', () => {
  const lanes = lanesOf([row('a', 'moi'), row('b', 'dang-soan'), row('c', 'cho-dan'), row('d', 'cho-duyet'), row('e', 'moi'), row('f', 'lam-ro')])
  assert.deepEqual(lanes.map((l) => [l.key, l.title, l.rows.map((r) => r.id)]), [
    ['moi', 'Mới', ['a', 'e']], ['lam-ro', 'Làm rõ', ['f', 'c']], ['soan', 'Đang soạn', ['b']], ['duyet', 'Chờ duyệt', ['d']],
  ])
})

test('the Làm rõ lane puts the questions the officer can act on before those waiting for the citizen, each in its own order', () => {
  const lane = lanesOf([row('w1', 'cho-dan'), row('r1', 'lam-ro'), row('w2', 'cho-dan'), row('r2', 'lam-ro')]).find((l) => l.key === 'lam-ro')
  assert.deepEqual(lane.rows.map((r) => r.id), ['r1', 'r2', 'w1', 'w2'])
})

test('the status filter knows the clarification stage', () => {
  assert.equal(STATUS_FILTER['lam-ro'], 'Làm rõ')
})

test('a question in the clarification stage says where it stands', () => {
  assert.equal(rowNote({ status: 'lam-ro', citizenWrote: true, waitExpired: false }), 'Người dân đã trả lời')
  assert.equal(rowNote({ status: 'lam-ro', citizenWrote: false, waitExpired: true }), 'Hết hạn chờ')
  assert.equal(rowNote({ status: 'cho-dan', citizenWrote: false, waitExpired: false }), 'Chờ người dân trả lời')
  assert.equal(rowNote({ status: 'lam-ro', citizenWrote: false, waitExpired: false }), '')
  assert.equal(rowNote({ status: 'dang-soan', citizenWrote: true, waitExpired: false }), '')
})

test('a citizen who wrote to a question nobody waits on is marked, outside the clarification stage', () => {
  assert.equal(wroteNote({ status: 'moi', citizenWrote: true }), 'Người dân vừa viết')
  assert.equal(wroteNote({ status: 'dang-soan', citizenWrote: true }), 'Người dân vừa viết')
  assert.equal(wroteNote({ status: 'dang-soan', citizenWrote: false }), '')
  assert.equal(wroteNote({ status: 'lam-ro', citizenWrote: true }), '')
  assert.equal(wroteNote({ status: 'cho-dan', citizenWrote: true }), '')
})

test('a status no lane knows is dropped, not shown in the wrong lane', () => {
  assert.deepEqual(lanesOf([row('x', 'da-tra-loi')]).flatMap((l) => l.rows), [])
})

test('the reason a question was handed up is shown in words, never as a raw code', () => {
  assert.equal(reasonText('no-basis'), 'Trợ lý chưa có căn cứ để trả lời')
  assert.equal(reasonText('Người dân muốn hỏi cán bộ sau câu trả lời'), 'Người dân muốn hỏi cán bộ sau câu trả lời')
  assert.equal(reasonText('some-new-code'), '')
  assert.equal(reasonText(''), '')
  assert.equal(reasonText(undefined), '')
})

test('the waiting time counts from when the question came, in hours then days', () => {
  const now = new Date('2026-11-14T10:00:00Z')
  assert.equal(waitLabel('2026-11-14T09:30:00Z', now), 'Chờ dưới 1 giờ')
  assert.equal(waitLabel('2026-11-14T07:00:00Z', now), 'Chờ 3 giờ')
  assert.equal(waitLabel('2026-11-12T09:00:00Z', now), 'Chờ 2 ngày')
  assert.equal(waitLabel(undefined, now), '')
  assert.equal(waitLabel('không phải ngày', now), '')
})

test('the table puts the most overdue first, a question waiting for the citizen last, and keeps the input as it was', () => {
  const rows = [
    { id: 'cho-dan', status: 'cho-dan', dueAt: '2026-11-10T00:00:00Z' },
    { id: 'later', status: 'moi', dueAt: '2026-11-20T00:00:00Z' },
    { id: 'no-due', status: 'dang-soan' },
    { id: 'late', status: 'cho-duyet', dueAt: '2026-11-12T00:00:00Z' },
    { id: 'same-newer', status: 'moi', dueAt: '2026-11-20T00:00:00Z', createdAt: '2026-11-15T00:00:00Z' },
    { id: 'same-older', status: 'moi', dueAt: '2026-11-20T00:00:00Z', createdAt: '2026-11-14T00:00:00Z' },
  ]
  const order = byDue(rows).map((r) => r.id)
  assert.deepEqual(order.slice(0, 1), ['late'])
  assert.deepEqual(order.slice(1, 3), ['same-older', 'same-newer'])
  assert.deepEqual(order.slice(-2), ['no-due', 'cho-dan'])
  assert.equal(rows[0].id, 'cho-dan')
})

test('a saved view survives and a new browser starts on the desk', () => {
  const store = new Map()
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }
  assert.deepEqual(VIEWS, ['ban', 'bang', 'cot'])
  assert.equal(queueView(storage), 'ban')
  for (const view of ['bang', 'cot', 'ban']) {
    saveQueueView(view, storage)
    assert.equal(queueView(storage), view)
  }
  store.set('vnegov.queueView', 'something-else')
  assert.equal(queueView(storage), 'ban')
  const blocked = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } }
  assert.equal(queueView(blocked), 'ban')
  assert.doesNotThrow(() => saveQueueView('cot', blocked))
})

test('a pre-check question is labelled "Từ tiền kiểm"', () => {
  assert.equal(SOURCE_LABEL['tien-kiem'], 'Từ tiền kiểm')
})

// new Date(null) reads as 1970, so a missing deadline must not be read through it.
test('a question without a deadline sorts after those with one, also when the field is null', () => {
  const rows = [
    { id: 'none', status: 'moi', dueAt: null, createdAt: '2026-11-01T00:00:00Z' },
    { id: 'unreadable', status: 'moi', dueAt: 'chưa rõ', createdAt: '2026-11-02T00:00:00Z' },
    { id: 'dated', status: 'moi', dueAt: '2026-11-20T00:00:00Z', createdAt: '2026-11-10T00:00:00Z' },
  ]
  assert.deepEqual(byDue(rows).map((r) => r.id), ['dated', 'none', 'unreadable'])
})

test('a question handed up from the assistant is labelled by where it came from, not by a reason it may not have', () => {
  // The citizen may press «Hỏi cán bộ» under an answer that had a basis; the reason line says why it came.
  assert.equal(SOURCE_LABEL['tro-ly'], 'Từ trợ lý')
})
