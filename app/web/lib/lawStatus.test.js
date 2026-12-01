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
import { crosswalkLinks, crosswalkView, bannerDay, legalChip, pageDay, replacementLead, statusDay } from './lawStatus.js'

const NOW = new Date('2026-11-10T05:00:00Z') // 10/11/2026 in Vietnam
const article = (extra = {}) => ({
  '@type': 'Legislation',
  name: 'Điều 5. Nguyên tắc đăng ký hộ tịch',
  isPartOf: { '@type': 'Legislation', name: 'Luật Hộ tịch', legislationIdentifier: '60/2014/QH13' },
  validFrom: '2016-01-01',
  validThrough: '2027-02-28',
  ...extra,
})

test('an article in force says so, and the last day itself is still in force', () => {
  assert.deepEqual(legalChip(article(), '2027-02-28', NOW), { label: 'Còn hiệu lực', tone: 'ok', mark: '✓', status: 'ok' })
  assert.equal(legalChip(article(), null, NOW).status, 'ok')
})

test('the day after validThrough is the first day it has ended, and the label names that day', () => {
  const chip = legalChip(article(), '2027-03-01', NOW)
  assert.deepEqual(chip, { label: 'Hết hiệu lực từ 01/03/2027', tone: 'bad', mark: '✕', status: 'expired' })
})

test('the date after the last day crosses month and year ends from UTC parts', () => {
  assert.equal(legalChip(article({ validThrough: '2026-12-31' }), '2027-01-01', NOW).label, 'Hết hiệu lực từ 01/01/2027')
  assert.equal(legalChip(article({ validThrough: '2028-02-28' }), '2028-03-01', NOW).label, 'Hết hiệu lực từ 29/02/2028')
})

test('a law that starts later is pending until its first day, which is in force', () => {
  const next = article({ validFrom: '2027-03-01', validThrough: undefined })
  assert.deepEqual(legalChip(next, '2027-02-28', NOW), { label: 'Chưa có hiệu lực, từ 01/03/2027', tone: 'warn', mark: '!', status: 'pending' })
  assert.equal(legalChip(next, '2027-03-01', NOW).status, 'ok')
})

test('without a day the chip speaks for today (Vietnam time); a day that is not a day counts as no day', () => {
  const ends = article({ validThrough: '2026-11-09' })
  assert.equal(legalChip(ends, null, NOW).status, 'expired')
  assert.equal(legalChip(article({ validThrough: '2026-11-10' }), null, NOW).status, 'ok')
  for (const bad of [undefined, '', 'abc', '2027-02-30', 20270301, '2041-01-01']) {
    assert.equal(legalChip(ends, bad, NOW).status, 'expired', String(bad))
  }
})

test('the status the server computed wins over the dates', () => {
  const chip = legalChip(article({ 'x:status': 'het-hieu-luc', validThrough: '2027-02-28' }), '2026-11-10', NOW)
  assert.equal(chip.status, 'expired')
  assert.equal(chip.label, 'Hết hiệu lực từ 01/03/2027')
  assert.equal(legalChip(article({ 'x:status': 'chua-hieu-luc', validFrom: '2027-03-01' }), null, NOW).label, 'Chưa có hiệu lực, từ 01/03/2027')
  assert.equal(legalChip(article({ 'x:status': 'con-hieu-luc' }), '2027-03-01', NOW).label, 'Còn hiệu lực')
})

test('a server status with no date to name still gives its words, without a date', () => {
  assert.equal(legalChip(article({ 'x:status': 'het-hieu-luc', validThrough: undefined }), null, NOW).label, 'Hết hiệu lực')
  assert.equal(legalChip(article({ 'x:status': 'chua-hieu-luc', validFrom: null }), null, NOW).label, 'Chưa có hiệu lực')
})

test('an unknown status word falls back to the dates', () => {
  assert.equal(legalChip(article({ 'x:status': 'something-new' }), '2027-03-01', NOW).status, 'expired')
})

test('a date the page cannot read is never a green chip', () => {
  for (const bad of ['abc', '2027-02-30', '2027-13-01', 20270228]) {
    const chip = legalChip(article({ validThrough: bad }), '2026-11-10', NOW)
    assert.deepEqual(chip, { label: 'Chưa rõ hiệu lực', tone: 'warn', mark: '!', status: 'unknown' }, String(bad))
  }
  assert.equal(legalChip(article({ validFrom: 'xx', validThrough: undefined }), null, NOW).tone, 'warn')
})

test('there is no chip for a node that is not an article or has neither date nor status', () => {
  assert.equal(legalChip(null, null, NOW), null)
  assert.equal(legalChip('x', null, NOW), null)
  assert.equal(legalChip({ '@type': 'GovernmentService', validFrom: '2020-01-01' }, null, NOW), null)
  assert.equal(legalChip(article({ validFrom: undefined, validThrough: undefined }), null, NOW), null)
  assert.equal(legalChip(article({ validFrom: null, validThrough: null }), null, NOW), null)
})

test('statusDay is the viewed day when it is a day, else today', () => {
  assert.equal(statusDay('2027-03-01', NOW), '01/03/2027')
  assert.equal(statusDay(null, NOW), '10/11/2026')
  assert.equal(statusDay('2027-02-30', NOW), '10/11/2026')
})

const rows = [
  { id: 'a', from: { article: 5, quote: 'q' }, to: [{ article: 3, quote: 'q' }], change: { key: 'giu-nguyen' } },
  { id: 'b', from: { article: 5, quote: 'q' }, to: [{ article: 3, quote: 'q' }, { article: 4, quote: 'q' }], change: { key: 'gop' } },
  { id: 'c', from: { article: 5, quote: 'q' }, to: [], change: { key: 'bo' } },
  { id: 'd', from: { article: 6, quote: 'q' }, to: [{ article: 9, quote: 'q' }], change: { key: 'giu-nguyen' } },
]

test('crosswalkLinks lists each article of the new law once, in order, as an /id/law path', () => {
  assert.deepEqual(crosswalkLinks(rows, 'luat-ho-tich-2014/dieu-5'), [
    { text: 'Điều 3', href: '/id/law/luat-ho-tich-2026/dieu-3' },
    { text: 'Điều 4', href: '/id/law/luat-ho-tich-2026/dieu-4' },
  ])
})

test('crosswalkLinks is empty for an article with no row, a row with no new side, another law, an annex or bad input', () => {
  assert.deepEqual(crosswalkLinks(rows, 'luat-ho-tich-2014/dieu-7'), [])
  assert.deepEqual(crosswalkLinks([rows[2]], 'luat-ho-tich-2014/dieu-5'), [])
  assert.deepEqual(crosswalkLinks(rows, 'luat-ho-tich-2026/dieu-5'), [])
  assert.deepEqual(crosswalkLinks(rows, 'luat-ho-tich-2014/phu-luc'), [])
  assert.deepEqual(crosswalkLinks(rows, ''), [])
  assert.deepEqual(crosswalkLinks(null, 'luat-ho-tich-2014/dieu-5'), [])
})

const payload = (crosswalk) => ({ crosswalk })
const wire = { rows: [{ id: 'ht-5-1', from: { article: 5, quote: 'q' }, to: [{ article: 3, quote: 'q' }], change: 'giu-nguyen', confidence: 'cao', note: '' }] }

test('crosswalkView reads the crosswalk part of the evidence answer, and an answer it cannot read is an error with a reason', () => {
  const ok = crosswalkView(payload(wire))
  assert.equal(ok.status, 'ready')
  assert.equal(ok.rows[0].to[0].article, 3)
  for (const bad of [null, undefined, {}, payload(null), payload({ rows: 'x' }), payload({ rows: [{ id: 'x' }] }), 'text']) {
    const view = crosswalkView(bad)
    assert.equal(view.status, 'error', JSON.stringify(bad))
    assert.match(view.reason, /\S/)
  }
})

test('an ended article leads its link with the new law, and the day it applied from is not repeated', () => {
  const node = article()
  assert.equal(replacementLead(node, legalChip(node, '2027-03-01', NOW)), 'Điều tương ứng trong Luật Hộ tịch 2026:')
})

test('an article still in force or waiting, with a last day, says from which day it is replaced (last day + 1)', () => {
  const node = article()
  assert.equal(replacementLead(node, legalChip(node, null, NOW)), 'Từ 01/03/2027 được thay bằng Luật Hộ tịch 2026:')
  assert.equal(replacementLead(node, legalChip(node, '2027-02-28', NOW)), 'Từ 01/03/2027 được thay bằng Luật Hộ tịch 2026:')
  const later = article({ validFrom: '2027-01-01' })
  assert.equal(replacementLead(later, legalChip(later, '2026-12-01', NOW)), 'Từ 01/03/2027 được thay bằng Luật Hộ tịch 2026:')
})

test('no last day, or one the page cannot read, or no chip: no lead, so no fetch and no link', () => {
  for (const extra of [{ validThrough: undefined }, { validThrough: null }, { validThrough: 'abc' }, { validThrough: '2027-02-30' }]) {
    const node = article(extra)
    assert.equal(replacementLead(node, legalChip(node, null, NOW)), null, JSON.stringify(extra))
  }
  assert.equal(replacementLead(article(), null), null)
  assert.equal(replacementLead(null, null), null)
})

test('pageDay: a valid ?asOf= in the address is the day of the page, ahead of the stored day; an invalid one is ignored', () => {
  assert.equal(pageDay('?asOf=2027-03-01', null, NOW), '2027-03-01')
  assert.equal(pageDay('?format=html&asOf=2027-03-01', '2026-12-01', NOW), '2027-03-01')
  // Today in the address means today, whatever day is stored.
  assert.equal(pageDay('?asOf=2026-11-10', '2027-03-01', NOW), null)
  for (const bad of ['?asOf=2027-02-30', '?asOf=2050-01-01', '?asOf=', '?asOf=hôm-nay', '', '?other=1']) assert.equal(pageDay(bad, '2026-12-01', NOW), '2026-12-01', bad)
  assert.equal(pageDay(undefined, null, NOW), null)
})

test('bannerDay: on a law page the banner names the day the page uses, and says when it comes from the address', () => {
  const law = '/id/law/luat-ho-tich-2014/dieu-5'
  assert.deepEqual(bannerDay(law, '?asOf=2027-03-01', null, NOW), { day: '2027-03-01', fromLink: true })
  assert.deepEqual(bannerDay(law, '?asOf=2027-03-01', '2026-12-01', NOW), { day: '2027-03-01', fromLink: true })
  assert.deepEqual(bannerDay(law, '?asOf=2027-03-01', '2027-03-01', NOW), { day: '2027-03-01', fromLink: false })
  // Today in the address: the page shows today, so no banner names the stored day.
  assert.deepEqual(bannerDay(law, '?asOf=2026-11-10', '2027-03-01', NOW), { day: null, fromLink: true })
  for (const search of ['', '?asOf=2027-02-30', null]) assert.deepEqual(bannerDay(law, search, '2026-12-01', NOW), { day: '2026-12-01', fromLink: false })
  // Another page does not read ?asOf=: its banner is the stored day.
  assert.deepEqual(bannerDay('/kho', '?asOf=2027-03-01', '2026-12-01', NOW), { day: '2026-12-01', fromLink: false })
  assert.deepEqual(bannerDay('/id/area/x', '?asOf=2027-03-01', null, NOW), { day: null, fromLink: false })
})
