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
import { attachInBatches, cardAfterAttach, deadRead, deskCards, dueGroups, failureLine, fewerRowsLine, keepTicks, rowCard, rowsAfterAttach, sheetWords, startTicks } from './deadlineDesk.js'
import { dueLabel } from './due.js'

const NOW = new Date('2026-11-30T03:00:00Z') // 10:00 on 30/11 in Vietnam
const asked = (id, dueAt, status = 'moi', question = id) => ({ id, code: `HD-${id}`, question, status, dueAt })
const byKey = (groups) => Object.fromEntries(groups.map((g) => [g.key, g.rows.map((r) => r.id)]))
const cluster = (id, rows, extra = {}) => ({
  id, representative: { id: rows[0], code: `HD-${rows[0]}`, question: rows[0] }, serviceCode: null, people: rows.length, dueAt: null, rows, knowledge: null, ...extra,
})
const ids = (cards) => cards.map((c) => c.id)

test('the five groups come in one order with their labels, the empty ones too', () => {
  assert.deepEqual(dueGroups([], NOW), [
    { key: 'qua-han', label: 'Quá hạn', rows: [] },
    { key: 'hom-nay', label: 'Hôm nay', rows: [] },
    { key: 'mai', label: 'Mai', rows: [] },
    { key: 'sau', label: 'Sau', rows: [] },
    { key: 'cho-dan', label: 'Chờ dân', rows: [] },
  ])
})

test('a deadline at 23:59 Vietnam time is today and 00:01 is tomorrow', () => {
  const groups = byKey(dueGroups([asked('tonight', '2026-11-30T16:59:00Z'), asked('past-midnight', '2026-11-30T17:01:00Z')], NOW))
  assert.deepEqual(groups['hom-nay'], ['tonight'])
  assert.deepEqual(groups.mai, ['past-midnight'])
})

test('the current day is the day in Vietnam, also while UTC is still on the day before', () => {
  const oneInTheMorning = new Date('2026-11-30T18:00:00Z') // 01:00 on 01/12 in Vietnam
  const groups = byKey(dueGroups([asked('that-evening', '2026-12-01T16:00:00Z'), asked('next-day', '2026-12-02T02:00:00Z')], oneInTheMorning))
  assert.deepEqual(groups['hom-nay'], ['that-evening'])
  assert.deepEqual(groups.mai, ['next-day'])
})

test('a deadline that has passed is overdue even on the same day, as the clock chip says', () => {
  const passed = '2026-11-30T01:00:00Z' // 08:00 in Vietnam, two hours ago
  const groups = byKey(dueGroups([asked('this-morning', passed), asked('last-week', '2026-11-23T03:00:00Z'), asked('this-instant', NOW.toISOString())], NOW))
  assert.deepEqual(groups['qua-han'], ['this-morning', 'last-week'])
  assert.deepEqual(groups['hom-nay'], ['this-instant'])
  assert.equal(dueLabel(passed, NOW).tone, 'late')
  assert.notEqual(dueLabel(NOW.toISOString(), NOW).tone, 'late')
})

test('a deadline after tomorrow, or none that can be read, is later', () => {
  const rows = [asked('day-after', '2026-12-01T17:01:00Z'), asked('absent', undefined), asked('null', null), asked('broken', 'không phải ngày')]
  assert.deepEqual(byKey(dueGroups(rows, NOW)).sau, ['day-after', 'absent', 'null', 'broken'])
})

test('a question waiting for the citizen is never overdue', () => {
  const rows = [asked('passed', '2026-11-01T00:00:00Z', 'cho-dan'), asked('today', '2026-11-30T09:00:00Z', 'cho-dan'), asked('none', null, 'cho-dan')]
  const groups = byKey(dueGroups(rows, NOW))
  assert.deepEqual(groups['cho-dan'], ['passed', 'today', 'none'])
  assert.deepEqual([groups['qua-han'], groups['hom-nay'], groups.mai, groups.sau], [[], [], [], []])
})

test('a cluster of four is wide and one of three is not', () => {
  const four = cluster('four', ['a'], { people: 4 })
  const three = cluster('three', ['b'], { people: 3 })
  assert.deepEqual(deskCards([four, three], [asked('a'), asked('b')]), [{ ...four, wide: true }, { ...three, wide: false }])
})

test('cards go by the nearest deadline, those without one last, and the clusters are left as they were', () => {
  const clusters = [
    cluster('none', ['a']), cluster('later', ['b'], { dueAt: '2026-12-05T00:00:00Z' }),
    cluster('also-none', ['c']), cluster('sooner', ['d'], { dueAt: '2026-11-29T00:00:00Z' }),
  ]
  const before = structuredClone(clusters)
  assert.deepEqual(ids(deskCards(clusters, [])), ['sooner', 'later', 'none', 'also-none'])
  assert.deepEqual(clusters, before)
})

test('one question that matches the search keeps the whole card', () => {
  const rows = [asked('a', null, 'moi', 'Xin giấy độc thân'), asked('b', null, 'moi', 'Đã Ly Hôn ở nước ngoài'), asked('c', null, 'moi', 'Khai sinh cho cháu')]
  const clusters = [cluster('x', ['a', 'b'], { people: 5 }), cluster('y', ['c'])]
  assert.deepEqual(deskCards(clusters, rows, { query: '  ly hôn ' }), [{ ...clusters[0], wide: true }])
  assert.deepEqual(ids(deskCards(clusters, rows, { query: 'hd-c' })), ['y'])
  assert.deepEqual(ids(deskCards(clusters, rows, { query: '   ' })), ['x', 'y'])
})

test('a picked group keeps the cards with a question in it, and the search must match that same question', () => {
  const rows = [
    asked('late', '2026-11-29T00:00:00Z', 'moi', 'Khai sinh'), asked('later', '2026-12-09T00:00:00Z', 'moi', 'Ly hôn'),
    asked('other', '2026-12-09T00:00:00Z', 'moi', 'Ly hôn'),
  ]
  const clusters = [cluster('x', ['late', 'later']), cluster('y', ['other'])]
  const overdue = dueGroups(rows, NOW).find((g) => g.key === 'qua-han')
  const picked = deskCards(clusters, rows, { group: overdue })
  assert.deepEqual(ids(picked), ['x'])
  assert.deepEqual(picked[0].rows, ['late', 'later'])
  assert.deepEqual(deskCards(clusters, rows, { group: overdue, query: 'ly hôn' }), [])
  assert.deepEqual(ids(deskCards(clusters, rows, { group: overdue, query: 'khai sinh' })), ['x'])
})

test('a card whose questions are not in the list yet stays on the whole desk and leaves a filtered one', () => {
  const clusters = [cluster('unread', ['zz'])]
  assert.deepEqual(ids(deskCards(clusters, [])), ['unread'])
  assert.deepEqual(deskCards(clusters, [], { query: 'zz' }), [])
  assert.deepEqual(deskCards(clusters, [], { group: { key: 'sau', label: 'Sau', rows: [] } }), [])
})

const sheetRow = (id, same, attachable = true) => ({ id, same, attachable })

test('a new sheet ticks only the same case that can be attached', () => {
  assert.deepEqual(startTicks([sheetRow('same', true), sheetRow('locked', true, false), sheetRow('different', false)]), new Set(['same']))
})

test('a refreshed sheet keeps the ticks made by hand', () => {
  const ticks = new Set(['different', 'locked', 'gone'])
  const refreshed = [sheetRow('different', false), sheetRow('locked', true, false), sheetRow('unticked', true), sheetRow('arrived', true)]
  assert.deepEqual(keepTicks(ticks, refreshed), new Set(['different']))
  assert.deepEqual(ticks, new Set(['different', 'locked', 'gone']))
})

const worded = (over) => ({ same: false, differs: [], unknown: [], attachable: true, reason: null, ...over })
const married = { question: 'Trước đây đã kết hôn?', a: 'Đã ly hôn', b: 'Trường hợp khác' }

test('each row of the sheet says in words how its case compares', () => {
  assert.deepEqual(sheetWords(worded({ same: true })), ['Cùng thủ tục, cùng hoàn cảnh'])
  assert.deepEqual(sheetWords(worded({ differs: [married, { question: 'Ở đâu?', a: 'Trong nước', b: 'Nước ngoài' }] })),
    ['Khác: Trước đây đã kết hôn? Đã ly hôn / Trường hợp khác', 'Khác: Ở đâu? Trong nước / Nước ngoài'])
  assert.deepEqual(sheetWords(worded({ unknown: ['Ở đâu?'] })), ['Chưa rõ hoàn cảnh'])
  assert.deepEqual(sheetWords(worded({})), ['Chưa rõ hoàn cảnh'], 'not the same with nothing to point at')
  assert.deepEqual(sheetWords(worded({ differs: [married], unknown: ['Ở đâu?'] })),
    ['Khác: Trước đây đã kết hôn? Đã ly hôn / Trường hợp khác', 'Chưa rõ hoàn cảnh'])
})

test('a row that cannot be attached says only why', () => {
  assert.deepEqual(sheetWords(worded({ same: true, attachable: false, reason: 'Đang soạn' })), ['Đang soạn, không gắn được'])
  assert.deepEqual(sheetWords(worded({ differs: [married], attachable: false })), ['Không gắn được'])
})

test('after a send an attached row leaves and one the server will never take is locked', () => {
  const rows = ['done', 'final', 'again', 'unsent'].map((id) => sheetRow(id, true))
  const after = rowsAfterAttach(rows, [{ id: 'done', ok: true }, { id: 'final', ok: false, error: 'x', final: true }, { id: 'again', ok: false, error: 'y' }])
  assert.deepEqual(after, [{ ...rows[1], attachable: false, final: true }, rows[2], rows[3]])
  assert.deepEqual(keepTicks(new Set(['final', 'again']), after), new Set(['again']))
  assert.deepEqual(rows[1], sheetRow('final', true), 'the rows given are not changed')
})

test('a row locked by a send says only the reason of its failure', () => {
  assert.deepEqual(sheetWords(worded({ same: true, attachable: false, final: true })), [])
})

test('a list that can never be read says why, and one that can be tried again does not', () => {
  assert.deepEqual(deadRead({ status: 404, message: 'Không tìm thấy câu hỏi' }),
    ['Cụm câu hỏi này đã đổi, nên phiếu không đọc được nữa.', 'Chưa câu nào được gắn. Hãy bấm Thôi, rồi mở lại «Phân phát» từ thẻ vừa cập nhật.'])
  assert.deepEqual(deadRead({ status: 400, message: 'Không tìm thấy mục tri thức còn hiệu lực' }),
    ['Không tìm thấy mục tri thức còn hiệu lực.', 'Chưa câu nào được gắn. Hãy bấm Thôi để về hàng việc.'])
  for (const status of [undefined, 401, 429, 500, 502]) assert.equal(deadRead({ status, message: 'x' }), null, String(status))
})

test('a sheet says when it lists fewer questions than its card held', () => {
  assert.equal(fewerRowsLine(2, 5), 'Phiếu có 2 câu, ít hơn 5 câu trên thẻ vừa bấm, vì cụm đã đổi từ lần đọc trước. Câu không có trong phiếu thì lần này không được gắn.')
  assert.equal(fewerRowsLine(5, 5), null)
  assert.equal(fewerRowsLine(6, 5), null)
})

const many = (n) => Array.from({ length: n }, (_, i) => `q${i}`)
const answers = (ids) => ids.map((id) => ({ id, ok: true }))

test('more than twenty questions go in batches of twenty, one after the other, each question once', async () => {
  const sent = []
  let running = 0
  const results = await attachInBatches([...many(45), 'q0', 'q44'], async (ids) => {
    assert.equal(running, 0, 'a batch waits for the one before')
    running += 1
    await new Promise((resolve) => setImmediate(resolve))
    running -= 1
    sent.push(ids)
    return answers(ids)
  })
  assert.deepEqual(sent.map((ids) => ids.length), [20, 20, 5])
  assert.deepEqual(sent.flat(), many(45))
  assert.deepEqual(results, answers(many(45)))
})

const unanswered = (ids) => ids.map((id) => ({ id, ok: false, unknown: true }))

const refusal = (status, message) => Object.assign(new Error(message), { status })

test('a batch with no answer leaves the outcome of its questions unknown and stops no other', async () => {
  const lost = [refusal(504, 'Lỗi 504'), new TypeError('Failed to fetch'), refusal(408, 'Lỗi 408')]
  const results = await attachInBatches(many(61), async (ids) => {
    const failure = lost.shift()
    if (failure) throw failure
    return answers(ids)
  })
  assert.deepEqual(results, [...unanswered(many(60)), { id: 'q60', ok: true }])
})

test('a batch the server refuses keeps its reason, since nothing of it was attached', async () => {
  const refused = [refusal(400, 'Hãy chọn từ 1 đến 20 câu hỏi khác nhau'), refusal(429, 'Bạn hỏi hơi nhanh, vui lòng đợi một phút.')]
  const results = await attachInBatches(many(41), async (ids) => {
    const failure = refused.shift()
    if (failure) throw failure
    return answers(ids)
  })
  assert.deepEqual(results, [
    ...many(20).map((id) => ({ id, ok: false, error: 'Hãy chọn từ 1 đến 20 câu hỏi khác nhau' })),
    ...many(40).slice(20).map((id) => ({ id, ok: false, error: 'Bạn hỏi hơi nhanh, vui lòng đợi một phút.' })),
    { id: 'q40', ok: true },
  ])
})

test('a question the answer leaves out has an unknown outcome', async () => {
  const refused = { id: 'a', ok: false, error: 'Câu hỏi đã được phân loại' }
  assert.deepEqual(await attachInBatches(['a', 'b'], async () => [refused]), [refused, ...unanswered(['b'])])
})

test('a failed row says the server\'s reason, or that the outcome is unknown', () => {
  assert.equal(failureLine({ id: 'a', ok: false, error: 'Câu hỏi đã được phân loại' }), 'Chưa gắn được: Câu hỏi đã được phân loại')
  assert.equal(failureLine({ id: 'a', ok: false, unknown: true }), 'Chưa rõ câu này đã được gắn hay chưa vì không nhận được kết quả từ máy chủ.')
})

test('after the sheet the card is chosen only once no cluster holds an attached question', () => {
  const done = new Set(['a'])
  const before = [cluster('a', ['a', 'b'])]
  assert.equal(cardAfterAttach(before, before, ['a', 'b'], done), undefined, 'the desk still shows the attached question')
  const after = [cluster('c', ['c']), cluster('b', ['b'])]
  assert.equal(cardAfterAttach(after, after, ['a', 'b'], done), after[1], 'under whatever id its cluster has now')
  assert.equal(cardAfterAttach(after, [after[0]], ['a', 'b'], done), null, 'a card the filter hides is gone')
  assert.equal(cardAfterAttach([cluster('c', ['c'])], [cluster('c', ['c'])], ['a'], done), null)
  assert.equal(cardAfterAttach(before, before, ['a', 'b'], new Set()), before[0], 'nothing attached: the card is the same')
})

test('a row of the table makes a card of its own question', () => {
  const row = { id: 'q7', code: 'HD-AAAA-BBBB', question: 'Câu hỏi', status: 'moi', dueAt: '2026-11-30T02:00:00.000Z' }
  assert.deepEqual(rowCard(row), {
    id: 'q7', representative: { id: 'q7', code: 'HD-AAAA-BBBB', question: 'Câu hỏi' }, serviceCode: null, people: 1,
    dueAt: '2026-11-30T02:00:00.000Z', rows: ['q7'], knowledge: null,
  })
  assert.equal(rowCard({ ...row, status: 'cho-dan' }).dueAt, null, 'a question waiting for the citizen has its clock stopped')
})
