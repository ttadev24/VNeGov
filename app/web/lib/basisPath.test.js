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
import test from 'node:test'
import assert from 'node:assert/strict'
import { answerView } from './blocks.js'
import { keepsBar, openKey, saidStillTrue, shownPaths, stepView } from './basisPath.js'

// 10:00 on 9 December 2026 in Vietnam, and 00:10 the next night.
const DAY = new Date('2026-12-09T03:00:00Z')
const NEXT = new Date('2026-12-09T17:10:00Z')

const entry = (extra = {}) => ({ kind: 'knowledge', id: 'KT-0042', title: 'Ly hôn ở nước ngoài', approvedOn: '2026-12-09', today: true, ...extra })
const seeded = [{ kind: 'answer', label: 'Đã ly hôn' }, { kind: 'rule', text: 'Khi Đã ly hôn thì mang theo Giấy.' }]

test('openKey opens one entry at most', () => {
  const paths = [
    { key: 'a', steps: seeded },
    { key: 'b', steps: [...seeded, entry({ approvedOn: '2026-12-08', today: false })] },
    { key: 'c', steps: [...seeded, entry()] },
    { key: 'd', steps: [entry()] },
  ]
  assert.equal(openKey(paths, DAY), 'c')
  assert.equal(openKey(paths.slice(0, 2), DAY), null)
  assert.equal(openKey([], DAY), null)
  assert.equal(openKey(undefined, DAY), null)
})

test('today is worked out from the day of approval, whatever the saved answer says', () => {
  const paths = [{ key: 'c', steps: [entry()] }]
  assert.equal(openKey(paths, NEXT), null)
  assert.equal(stepView(entry(), undefined, DAY).fresh, true)
  const later = stepView(entry(), undefined, NEXT)
  assert.equal(later.fresh, false)
  assert.equal(later.note, 'Lãnh đạo Sở, Sở duyệt 09/12/2026')
})

test('signed words that say "hôm nay" are read only while that is true', () => {
  assert.equal(saidStillTrue([...seeded, entry()], DAY), true)
  assert.equal(saidStillTrue([...seeded, entry()], NEXT), false)
  assert.equal(saidStillTrue([entry({ approvedOn: '2026-12-01', today: false })], NEXT), true)
  assert.equal(saidStillTrue(seeded, NEXT), true)
})

test('a path keeps its buttons while it is read, and loses them once its words are no longer true', () => {
  const steps = [...seeded, entry()]
  assert.equal(keepsBar(steps, null, DAY), true)
  assert.equal(keepsBar(steps, null, NEXT), false)
  for (const state of ['preparing', 'playing', 'paused']) assert.equal(keepsBar(steps, { state }, NEXT), true, state)
  for (const state of ['idle', 'blocked']) assert.equal(keepsBar(steps, { state }, NEXT), false, state)
  assert.equal(keepsBar(seeded, null, NEXT), true)
})

test('a step links to the page of its record', () => {
  assert.equal(stepView(entry(), undefined, DAY).href, '/id/hoi-dap/KT-0042')
  assert.equal(stepView({ kind: 'service', code: '1.004873', name: 'Xác nhận tình trạng hôn nhân' }).href, '/thu-tuc?ma=1.004873')
  const article = stepView({ kind: 'article', id: 'nd-123-2015/dieu-22', quote: 'Điều 22. Hồ sơ.' }, new Map([['nd-123-2015', 'Nghị định 123/2015/NĐ-CP']]))
  assert.deepEqual(article, { title: 'Nghị định 123/2015/NĐ-CP, Điều 22', note: null, href: '/id/law/nd-123-2015/dieu-22', quote: 'Điều 22. Hồ sơ.', fresh: false })
})

test('a link that opens nothing is plain text', () => {
  for (const step of [seeded[0], seeded[1], { kind: 'article', id: 'nd-123-2015/dieu-22' }]) {
    const view = stepView(step)
    assert.equal(view.href, null, step.kind)
    assert.equal(view.quote, null, step.kind)
  }
})

test('each link says what it is', () => {
  assert.equal(stepView(seeded[0]).title, 'Bạn chọn «Đã ly hôn»')
  assert.deepEqual([stepView({ kind: 'service', code: '1.004873', name: 'Đăng ký' })].map((v) => [v.title, v.note]), [['Thủ tục Đăng ký', '1.004873']])
  assert.equal(stepView(seeded[1]).title, 'Quy tắc: Khi Đã ly hôn thì mang theo Giấy.')
  assert.equal(stepView(seeded[1]).note, null)
  assert.equal(stepView({ ...seeded[1], approvedOn: '2026-11-30' }).note, 'Sở duyệt 30/11/2026')
  assert.deepEqual([stepView(entry(), undefined, DAY)].map((v) => [v.title, v.note]), [['KT-0042 Ly hôn ở nước ngoài', 'Lãnh đạo Sở']])
  assert.equal(stepView(entry({ title: undefined }), undefined, DAY).title, 'KT-0042')
})

test('a damaged or unknown step is not drawn', () => {
  for (const step of [null, undefined, {}, { kind: 'ward' }, { kind: 'answer' }, { kind: 'service', code: '1.004873' }, { kind: 'rule' }, { kind: 'article' }, { kind: 'knowledge', id: 'KT-0042' }]) {
    assert.equal(stepView(step), null, JSON.stringify(step))
  }
})

test('shownPaths keeps the papers on screen that have a path, in their order on screen', () => {
  const paths = [{ key: 'a', steps: seeded }, { key: 'b', steps: seeded }, { key: 'c', steps: [] }]
  assert.deepEqual(shownPaths(paths, ['b', 'x', 'c', 'a']).map((p) => p.key), ['b', 'a'])
  assert.deepEqual(shownPaths(undefined, ['a']), [])
})

test('answerView gives the path it can draw and says when it rests on an approved answer', () => {
  const view = answerView({ text: 'Cần tờ khai.', path: [seeded[0], { kind: 'ward' }, entry()], viaOffice: true })
  assert.deepEqual(view.path.map((s) => s.kind), ['answer', 'knowledge'])
  assert.equal(view.viaOffice, true)
  const plain = answerView({ text: 'Cần tờ khai.', path: seeded })
  assert.equal(plain.viaOffice, false)
  for (const path of [undefined, 'hỏng', [null]]) assert.deepEqual(answerView({ text: 'x', path }).path, [])
})
