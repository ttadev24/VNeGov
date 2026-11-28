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
import { adoptCreated, adoptStored, blank, citationWarnings, pendingCitations, withServerParts, discardQuestion, durationIso, durationParts, fieldIdFromLabel, focusIsFree, isUntouched, fillFromLookup, linkedCode, lookupCode, lookupFailure, lookupFor, lookupLine, lookupNext, lookupOnDay, lookupQuestion, lookupSummary, renameDocument, shownTab, tabAfter, withCleanCode, withOptional, withoutLookupQuestion } from './workshop.js'

test('a part the assistant wrote is taken from the server, the rest stays as typed', () => {
  const base = { ...blank(), identifier: '1.004873' }
  const server = { ...blank(), identifier: '1.004873', name: 'Tên mới', documentsRequired: [{ name: 'Đơn', required: true }], 'x:fields': [{ id: 'ho-ten' }], 'x:steps': [{ title: 'S' }] }
  const here = { ...blank(), identifier: '1.004873', name: 'Tên đang gõ', documentsRequired: [{ name: 'Giấy đang gõ', required: true }], 'x:steps': [{ title: 'Đang gõ' }] }
  const papers = withServerParts(here, server, ['to-khai', 'giay-to'], base)
  assert.equal(papers.name, 'Tên đang gõ')
  assert.deepEqual(papers.documentsRequired, server.documentsRequired)
  assert.deepEqual(papers['x:fields'], server['x:fields'])
  assert.deepEqual(papers['x:steps'], here['x:steps'])
  const info = withServerParts(here, server, ['thong-tin'], base)
  assert.equal(info.name, 'Tên mới')
  assert.deepEqual(info.documentsRequired, here.documentsRequired)
  assert.deepEqual(info['x:steps'], here['x:steps'])
  assert.deepEqual(withServerParts(here, server, ['thong-tin', 'to-khai', 'giay-to'], base), { ...server, 'x:steps': here['x:steps'] })
  assert.notEqual(withServerParts(here, server, ['to-khai', 'giay-to'], base).documentsRequired, server.documentsRequired)
})

test('a key the step did not write keeps what the officer typed since the last save', () => {
  const base = { ...blank(), identifier: '1.004873', name: 'Tên đã lưu', serviceType: 'Hộ tịch' }
  // The step wrote the fee only: the name on the server is still the saved one.
  const server = { ...base, offers: { ...base.offers, price: 8000 } }
  const here = { ...base, name: 'Tên đang gõ' }
  const merged = withServerParts(here, server, ['thong-tin'], base)
  assert.equal(merged.name, 'Tên đang gõ')
  assert.equal(merged.offers.price, 8000)
  // A key both changed: the step's write is what the server holds now, so it wins.
  const both = withServerParts({ ...here, serviceType: 'Chứng thực' }, { ...server, serviceType: 'Tư pháp' }, ['thong-tin'], base)
  assert.equal(both.serviceType, 'Tư pháp')
  // Nothing written at all: the screen stays exactly as typed.
  assert.deepEqual(withServerParts(here, base, ['thong-tin', 'to-khai', 'giay-to'], base), here)
})

test('a stored procedure met by a new one is shown whole, and what the officer typed is named', () => {
  const base = blank()
  const server = { ...blank(), identifier: '1.004873', name: 'Tên đang dùng', 'x:steps': [{ title: 'Nộp hồ sơ' }] }
  const here = { ...blank(), identifier: '1.004873', name: 'Tên tôi tự gõ', 'x:steps': [{ title: 'Bước tôi tự gõ' }] }
  const { draft, notice } = adoptStored(here, server, base)
  assert.deepEqual(draft, server)
  assert.notEqual(draft['x:steps'], server['x:steps'])
  assert.equal(notice, 'Mã 1.004873 đã có thủ tục trong hệ thống, nên bạn đang thấy nội dung đã lưu của thủ tục đó. Chưa áp dụng những mục bạn vừa nhập: «Tên thủ tục», «Các bước người dân thấy».')
})

test('every box the officer typed into is named by its label on the screen', () => {
  const base = blank()
  const server = { ...blank(), identifier: '1.004873' }
  const here = {
    ...server, serviceType: 'Hộ tịch', name: 'Tên', processingTime: 'P3D', 'x:verificationTime': 'P5D',
    offers: { ...base.offers, price: 8000, description: 'Theo nghị quyết' }, 'x:processingTimeNote': 'Ghi chú', 'x:jurisdiction': 'bat-ky',
    legislation: ['luat-ho-tich-2014/dieu-5'], documentsRequired: [{ name: 'Đơn', required: true }], 'x:fields': [{ id: 'ho-ten' }], 'x:steps': [{ title: 'S' }],
  }
  const labels = ['Lĩnh vực', 'Tên thủ tục', 'Thời hạn giải quyết', 'Thời hạn khi có xác minh', 'Lệ phí', 'Mô tả lệ phí', 'Ghi chú thời hạn',
    'Nơi nộp hồ sơ', 'Căn cứ pháp lý', 'Giấy tờ phải nộp', 'Thông tin người dân khai', 'Các bước người dân thấy']
  assert.ok(adoptStored(here, server, base).notice.endsWith(`: ${labels.map((l) => `«${l}»`).join(', ')}.`))
})

test('a stored procedure met by a new one says nothing when nothing typed differs from it', () => {
  const base = blank()
  const server = { ...blank(), identifier: '1.004873', name: 'Tên đang dùng', legislation: ['a'] }
  const nothing = { ...blank(), identifier: '1.004873' }
  assert.deepEqual(adoptStored(nothing, server, base), { draft: server, notice: '' })
  assert.equal(adoptStored({ ...nothing, name: 'Tên đang dùng' }, server, base).notice, '')
})

// A new procedure may be typed into before the run that creates it writes its parts: the boxes it replaced are named.
test('a procedure the assistant has just created says which boxes typed before it gave way', () => {
  const base = { ...blank(), identifier: '1.004873' }
  const server = { ...blank(), identifier: '1.004873', name: 'Tên từ danh mục', documentsRequired: [{ name: 'Đơn', required: true }] }
  const here = { ...base, name: 'Tên đang gõ', 'x:steps': [{ title: 'Đang gõ' }] }
  const { draft, notice } = adoptCreated(here, server, ['thong-tin', 'to-khai', 'giay-to'], base)
  assert.deepEqual(draft, withServerParts(here, server, ['thong-tin', 'to-khai', 'giay-to'], base))
  // The steps a citizen meets are no part a step writes: they stay as typed and are not named.
  assert.deepEqual(draft['x:steps'], here['x:steps'])
  assert.equal(notice, 'Trợ lý vừa tạo thủ tục 1.004873 và ghi các phần của nó, nên bạn đang thấy nội dung trợ lý đã ghi. Chưa áp dụng những mục bạn vừa nhập: «Tên thủ tục».')
  assert.equal(adoptCreated({ ...base }, server, ['thong-tin'], base).notice, '')
  assert.equal(adoptCreated({ ...base, name: 'Tên từ danh mục' }, server, ['thong-tin'], base).notice, '')
})

test('only the cited articles that are not in force are warned about', () => {
  const citations = [{ id: 'a', status: 'pending' }, { id: 'b', status: 'expired' }, { id: 'c', status: 'ok' }, { id: 'd', status: 'expired' }]
  assert.deepEqual(pendingCitations(citations, ['a', 'b', 'c']).map((c) => c.id), ['a', 'b'])
  assert.deepEqual(pendingCitations(undefined, ['a']), [])
  assert.deepEqual(pendingCitations(citations, undefined), [])
})

test('blank is a fresh draft each call', () => {
  const a = blank()
  assert.equal(a['@type'], 'GovernmentService')
  assert.deepEqual(a['x:fields'], [])
  a['x:fields'].push({})
  assert.deepEqual(blank()['x:fields'], [])
})

const TABS = ['nguyen-lieu', 'thu-tuc', 'xem-truoc']

test('tabAfter moves with the arrows and wraps at both ends', () => {
  assert.equal(tabAfter(TABS, 'nguyen-lieu', 'ArrowRight'), 'thu-tuc')
  assert.equal(tabAfter(TABS, 'xem-truoc', 'ArrowRight'), 'nguyen-lieu')
  assert.equal(tabAfter(TABS, 'thu-tuc', 'ArrowLeft'), 'nguyen-lieu')
  assert.equal(tabAfter(TABS, 'nguyen-lieu', 'ArrowLeft'), 'xem-truoc')
})

test('tabAfter goes to the first and last tab with Home and End', () => {
  assert.equal(tabAfter(TABS, 'thu-tuc', 'Home'), 'nguyen-lieu')
  assert.equal(tabAfter(TABS, 'thu-tuc', 'End'), 'xem-truoc')
  assert.equal(tabAfter(TABS, 'nguyen-lieu', 'Home'), 'nguyen-lieu')
})

test('tabAfter ignores every other key', () => {
  for (const key of ['ArrowUp', 'ArrowDown', 'Enter', ' ', 'Tab', 'a']) assert.equal(tabAfter(TABS, 'thu-tuc', key), null)
})

test('discardQuestion adds the jobs still running', () => {
  const q = discardQuestion({ dirty: false, reading: null, running: true })
  assert.match(q.note, /Còn việc AI đang chạy/)
  assert.match(discardQuestion({ dirty: true, reading: 'form', running: true }).note, /Còn việc AI đang chạy/)
})

test('discardQuestion names what leaving would lose', () => {
  assert.deepEqual(discardQuestion({ dirty: true, reading: null }), { title: 'Bỏ các thay đổi chưa lưu?', note: '' })
  const reading = discardQuestion({ dirty: false, reading: 'flow' })
  assert.equal(reading.title, 'Bỏ lần đọc tài liệu đang mở?')
  assert.match(reading.note, /chưa áp dụng vào bản nháp/)
  const both = discardQuestion({ dirty: true, reading: 'form' })
  assert.equal(both.title, 'Bỏ các thay đổi chưa lưu và lần đọc tài liệu đang mở?')
  assert.equal(both.note, reading.note)
})

// Same table as CODE_CASES in app/server/designer.test.js (web/ and server/ may not import each other): change both together.
// [what was typed, what the page sends or null]. The server reads the second column.
const CODE_CASES = [
  [' 1.000894 ', '1.000894'],
  ['1.000894\u200b', '1.000894'],
  ['\ufeff2.000815', '2.000815'],
  ['ABC', null],
  ['ab', null],
  ['a'.repeat(41), null],
  ['1.000894/x', null],
]
test('lookupCode cleans a typed code the way the server reads it', () => {
  for (const [raw, cleaned] of CODE_CASES) assert.equal(lookupCode(raw), cleaned, JSON.stringify(raw))
})

test('lookupCode accepts the length limits, refuses an empty or non-string value, and strips every invisible character', () => {
  assert.equal(lookupCode('abc'), 'abc')
  assert.equal(lookupCode('a'.repeat(40)), 'a'.repeat(40))
  assert.equal(lookupCode(''), null)
  assert.equal(lookupCode(undefined), null)
  assert.equal(lookupCode(null), null)
  assert.equal(lookupCode(12345), null)
  assert.equal(lookupCode('\u2060\u200c'), null)
  for (const mark of ['\u200b', '\u200c', '\u200d', '\u2060', '\ufeff']) assert.equal(lookupCode(`a${mark}b.1`), 'ab.1', JSON.stringify(mark))
  // The server also reads NFC, which maps no non-ASCII character into the code set, so no case here can tell it apart.
  assert.equal(lookupCode('e\u0301abc'), null)
})

const lookupOf = (over = {}) => ({
  code: '1.000894', source: 'national', locked: true, ref: '1.000894/quoc-gia@1.0.0', reviewed: false,
  service: {
    '@type': 'GovernmentService', identifier: '1.000894', name: 'Đăng ký khai sinh',
    serviceType: 'Hộ tịch', provider: 'UBND cấp xã',
    offers: { '@type': 'Offer', price: 0, priceCurrency: 'VND', description: 'Miễn lệ phí' },
    processingTime: 'P1D', documentsRequired: [{ name: ' Tờ khai ', required: true }, { name: 'Giấy chứng sinh', required: false }],
    legislation: ['luat-ho-tich/dieu-16', 'luat-ho-tich/dieu-17'],
    'x:jurisdiction': 'noi-cu-tru', 'dcterms:source': 'https://dichvucong.gov.vn',
  },
  nationalFields: ['identifier', 'name', 'serviceType', 'provider', 'documentsRequired', 'processingTime', 'x:processingTimeNote', 'x:verificationTime', 'x:jurisdiction', 'dcterms:source'],
  citations: [
    { id: 'luat-ho-tich/dieu-16', status: 'ok', label: '60/2014/QH13 – Điều 16. Thẩm quyền', replacedBy: null },
    { id: 'luat-ho-tich/dieu-17', status: 'ok', label: '60/2014/QH13 – Điều 17. Hồ sơ', replacedBy: null },
  ],
  existing: false, status: null,
  ...over,
})

test('isUntouched is true for the blank draft whatever code was typed, and false once anything else changes', () => {
  assert.equal(isUntouched(blank()), true)
  assert.equal(isUntouched({ ...blank(), identifier: '1.000894' }), true)
  assert.equal(isUntouched({ ...blank(), name: 'Khai sinh' }), false)
  assert.equal(isUntouched({ ...blank(), 'x:fields': [{ id: 'a' }] }), false)
  assert.equal(isUntouched({ ...blank(), documentsRequired: [{ name: 'x', required: true }] }), false)
  assert.equal(isUntouched({ ...blank(), offers: { ...blank().offers, price: 10 } }), false)
  assert.equal(isUntouched({ ...blank(), 'x:steps': [{ title: 'Nộp hồ sơ' }] }), false)
  assert.equal(isUntouched({ ...blank(), legislation: ['a/b'] }), false)
})

test('fillFromLookup copies every national value verbatim and keeps the province part of the draft', () => {
  const draft = { ...blank(), identifier: '1.000894', 'x:fields': [{ id: 'ten', label: 'Họ tên', type: 'text', required: true }], 'x:steps': [{ title: 'Nộp hồ sơ' }], 'x:processingTimeNote': 'cũ' }
  const lookup = lookupOf()
  const out = fillFromLookup(draft, lookup)
  assert.deepEqual(out.documentsRequired, lookup.service.documentsRequired)
  assert.equal(out.documentsRequired[0].name, ' Tờ khai ')
  assert.deepEqual(out.legislation, lookup.service.legislation)
  assert.deepEqual(out.offers, lookup.service.offers)
  assert.equal(out.name, 'Đăng ký khai sinh')
  assert.equal(out.identifier, '1.000894')
  assert.equal(out.processingTime, 'P1D')
  assert.equal(out['dcterms:source'], 'https://dichvucong.gov.vn')
  assert.deepEqual(out['x:fields'], draft['x:fields'])
  assert.deepEqual(out['x:steps'], draft['x:steps'])
})

test('fillFromLookup removes a national key the package does not hold, and carries x:verificationTime when it does', () => {
  const draft = { ...blank(), 'x:processingTimeNote': 'cũ', 'x:verificationTime': 'PT1H' }
  const out = fillFromLookup(draft, lookupOf())
  assert.equal(Object.hasOwn(out, 'x:processingTimeNote'), false)
  assert.equal(Object.hasOwn(out, 'x:verificationTime'), false)
  const withTime = fillFromLookup(blank(), lookupOf({ service: { ...lookupOf().service, 'x:verificationTime': 'P5D' } }))
  assert.equal(withTime['x:verificationTime'], 'P5D')
})

test('fillFromLookup leaves the draft and the lookup untouched and shares no object with either', () => {
  const draft = { ...blank(), 'x:fields': [{ id: 'a', label: 'A', type: 'text' }] }
  const lookup = lookupOf()
  const draftBefore = structuredClone(draft)
  const lookupBefore = structuredClone(lookup)
  const out = fillFromLookup(draft, lookup)
  assert.deepEqual(draft, draftBefore)
  assert.deepEqual(lookup, lookupBefore)
  assert.notEqual(out['x:fields'], draft['x:fields'])
  assert.notEqual(out.documentsRequired, lookup.service.documentsRequired)
  assert.notEqual(out.offers, lookup.service.offers)
  assert.notEqual(out.legislation, lookup.service.legislation)
  out.documentsRequired.push({ name: 'z', required: true })
  out.legislation.push('z/z')
  assert.equal(lookup.service.documentsRequired.length, 2)
  assert.equal(lookup.service.legislation.length, 2)
})

test('fillFromLookup resets offers and legislation to blank when the lookup holds none, so an earlier fill does not stay', () => {
  // A second fill from a snapshot without them must not publish the first code's fee and citations on the second code.
  const { offers, legislation, ...rest } = lookupOf().service
  const draft = { ...blank(), legislation: ['a/b'], offers: { '@type': 'Offer', price: 5000, priceCurrency: 'VND', description: 'phí cũ' } }
  const out = fillFromLookup(draft, lookupOf({ source: 'snapshot', locked: false, ref: null, service: rest }))
  assert.deepEqual(out.legislation, [])
  // Kept as a key: the fee field reads s.offers.price.
  assert.deepEqual(out.offers, blank().offers)
  assert.notEqual(out.offers, blank().offers)
})

test('a fill whose answer has no fee says so instead of counting one', () => {
  const { offers, ...rest } = lookupOf().service
  assert.equal(lookupSummary(lookupOf({ service: rest })).text, 'Điền từ gói quốc gia 1.000894/quoc-gia@1.0.0, 2 giấy tờ, chưa có lệ phí, 2 căn cứ')
  assert.match(lookupSummary(lookupOf()).text, /, 2 giấy tờ, lệ phí, /)
  const docs = [{ name: 'Tờ khai', required: true }, { name: 'Không được ủy quyền', required: false, 'x:kind': 'note' }]
  assert.match(lookupSummary(lookupOf({ service: { ...lookupOf().service, documentsRequired: docs } })).text, /, 1 giấy tờ, lệ phí, /, 'a note is not counted as a paper')
})

test('fillFromLookup keeps the typed code when the answer carries none', () => {
  const { identifier, ...rest } = lookupOf().service
  assert.equal(fillFromLookup({ ...blank(), identifier: '1.000894' }, lookupOf({ service: rest })).identifier, '1.000894')
})

test('a snapshot fill reads as a warning that names the missing review and signature', () => {
  const s = lookupSummary(lookupOf({ source: 'snapshot', locked: false, ref: null }))
  assert.equal(s.tone, 'warn')
  assert.equal(s.text, 'Điền từ ảnh chụp đi kèm (chưa thẩm định, không chữ ký), 2 giấy tờ, lệ phí, 2 căn cứ')
})

test('a national fill with every citation in the store is the only ok summary', () => {
  const s = lookupSummary(lookupOf())
  assert.deepEqual(s, { tone: 'ok', text: 'Điền từ gói quốc gia 1.000894/quoc-gia@1.0.0, 2 giấy tờ, lệ phí, 2 căn cứ', missing: [], replaced: [], open: false })
})

test('a missing article is listed, counted and keeps the summary from turning ok', () => {
  const citations = [lookupOf().citations[0], { id: 'luat-ho-tich/dieu-17', status: 'missing', label: null, replacedBy: null }]
  const s = lookupSummary(lookupOf({ citations }))
  assert.equal(s.tone, 'warn')
  assert.equal(s.text, 'Điền từ gói quốc gia 1.000894/quoc-gia@1.0.0, 2 giấy tờ, lệ phí, 2 căn cứ; 1 căn cứ chưa có trong kho điều luật')
  assert.deepEqual(s.missing, [{ id: 'luat-ho-tich/dieu-17', label: 'luat-ho-tich/dieu-17' }])
  assert.deepEqual(s.replaced, [])
})

test('a replaced article is listed with what replaced it and keeps the summary from turning ok', () => {
  const citations = [{ id: 'a/dieu-1', status: 'replaced', label: '1/2020 – Điều 1. Cũ', replacedBy: 'b/dieu-2' }, { id: 'a/dieu-2', status: 'ok', label: 'L – Điều 2. X', replacedBy: null }]
  const s = lookupSummary(lookupOf({ citations }))
  assert.equal(s.tone, 'warn')
  assert.equal(s.text, 'Điền từ gói quốc gia 1.000894/quoc-gia@1.0.0, 2 giấy tờ, lệ phí, 2 căn cứ; 1 căn cứ đã bị thay thế')
  assert.deepEqual(s.replaced, [{ id: 'a/dieu-1', label: '1/2020 – Điều 1. Cũ', replacedBy: 'b/dieu-2' }])
})

test('missing and replaced counts appear together, missing first', () => {
  const citations = [
    { id: 'm/1', status: 'missing', label: null, replacedBy: null },
    { id: 'm/2', status: 'missing', label: null, replacedBy: null },
    { id: 'r/1', status: 'replaced', label: 'R', replacedBy: 'n/1' },
  ]
  assert.match(lookupSummary(lookupOf({ citations })).text, /3 căn cứ; 2 căn cứ chưa có trong kho điều luật; 1 căn cứ đã bị thay thế$/)
})

test('no reference at all is never ok and says so', () => {
  const s = lookupSummary(lookupOf({ citations: [] }))
  assert.equal(s.tone, 'warn')
  assert.equal(s.text, 'Điền từ gói quốc gia 1.000894/quoc-gia@1.0.0, 2 giấy tờ, lệ phí, không có căn cứ nào')
  assert.equal(lookupSummary(lookupOf({ citations: undefined })).tone, 'warn')
})

test('a service with no document list counts zero documents', () => {
  const { documentsRequired, ...rest } = lookupOf().service
  assert.match(lookupSummary(lookupOf({ service: rest })).text, /, 0 giấy tờ, lệ phí,/)
})

test('a lookup that answers with an existing row is not a fill and never reads ok', () => {
  const s = lookupSummary(lookupOf({ source: 'row', locked: false, ref: null, existing: true, status: 'nhap' }))
  assert.equal(s.tone, 'warn')
  assert.doesNotMatch(s.text, /Điền từ/)
  assert.deepEqual([s.missing, s.replaced], [[], []])
  assert.equal(lookupSummary(lookupOf({ source: 'other' })).tone, 'warn')
  assert.doesNotMatch(lookupSummary(lookupOf({ source: 'other' })).text, /Điền từ/)
})

test('a repeated citation id is counted and listed once', () => {
  const dup = { id: 'luat-ho-tich/dieu-17', status: 'missing', label: null, replacedBy: null }
  const ok = lookupOf().citations[0]
  const s = lookupSummary(lookupOf({ citations: [ok, dup, ok, dup, dup] }))
  assert.equal(s.text, 'Điền từ gói quốc gia 1.000894/quoc-gia@1.0.0, 2 giấy tờ, lệ phí, 2 căn cứ; 1 căn cứ chưa có trong kho điều luật')
  assert.deepEqual(s.missing, [{ id: dup.id, label: dup.id }])
  const gone = { id: 'a/dieu-1', status: 'replaced', label: 'L', replacedBy: 'b/dieu-2' }
  assert.equal(lookupSummary(lookupOf({ citations: [ok, gone, gone] })).replaced.length, 1)
  const all = lookupSummary(lookupOf({ citations: [ok, ok, ok] }))
  assert.equal(all.tone, 'ok')
  assert.match(all.text, /, 1 căn cứ$/)
})

test('an existing row is opened, not filled: the summary says so and fillFromLookup returns null', () => {
  // The national version a lookup reads may differ from the base the installation publishes on, so its values must not land on the row.
  for (const source of ['national', 'snapshot', 'row']) {
    const lookup = lookupOf({ source, existing: true, status: 'nhap' })
    const s = lookupSummary(lookup)
    assert.equal(s.tone, 'warn', source)
    assert.equal(s.open, true, source)
    assert.doesNotMatch(s.text, /Điền từ/, source)
    assert.deepEqual([s.missing, s.replaced], [[], []], source)
    assert.equal(fillFromLookup(blank(), lookup), null, source)
  }
  assert.equal(lookupSummary(lookupOf({ source: 'row' })).open, true)
  assert.equal(lookupSummary(lookupOf()).open, false)
  assert.notEqual(fillFromLookup(blank(), lookupOf({ existing: false })), null)
})

test('linkedCode reads ?ma= with the lookup cleaning and ignores anything the server would refuse', () => {
  assert.equal(linkedCode('?ma=1.000894'), '1.000894')
  assert.equal(linkedCode('?ma=%201.000894%E2%80%8B'), '1.000894')
  assert.equal(linkedCode('?x=1&ma=2.000815'), '2.000815')
  for (const search of ['', '?', '?ma=', '?ma=ABC', '?ma=1.000894%2Fx', '?ma=..', `?ma=${'a'.repeat(41)}`, '?code=1.000894']) assert.equal(linkedCode(search), null, search)
})

test('lookupFailure keeps the server sentence and puts plain Vietnamese where there is none', () => {
  const notReady = 'Kho khoá chưa sẵn sàng nên chưa kiểm được chữ ký của gói quốc gia đã giữ; thử lại sau ít phút'
  assert.equal(lookupFailure(Object.assign(new Error(notReady), { status: 503 })), notReady)
  const absent = 'Mã 9.9 không có trong gói quốc gia đã giữ hay ảnh chụp đi kèm. Hãy nhập tay, hoặc lấy gói quốc gia về ở Kho.'
  assert.equal(lookupFailure(Object.assign(new Error(absent), { status: 404 })), absent)
  // A 404 that is not "not found" (a held package whose file is gone) still says what the server said.
  assert.equal(lookupFailure(Object.assign(new Error('Không tìm thấy tệp (đã thử 1 bản)'), { status: 404 })), 'Không tìm thấy tệp (đã thử 1 bản)')
  assert.equal(lookupFailure(Object.assign(new Error('Bạn hỏi hơi nhanh, vui lòng đợi một phút.'), { status: 429 })), 'Bạn hỏi hơi nhanh, vui lòng đợi một phút.')
  assert.equal(lookupFailure(new TypeError('Failed to fetch')), 'Không kết nối được máy chủ, chưa tra được mã.')
  // A lookup the person cut off by changing the viewed day is not a lost connection.
  assert.equal(lookupFailure(Object.assign(new Error('Bạn vừa đổi ngày xem nên yêu cầu này đã bị huỷ. Hãy thử lại.'), { superseded: true })), 'Bạn vừa đổi ngày xem nên yêu cầu này đã bị huỷ. Hãy thử lại.')
  assert.equal(lookupFailure(Object.assign(new Error('Lỗi 502'), { status: 502 })), 'Máy chủ đang bận hoặc tạm dừng, thử lại sau ít phút.')
  assert.equal(lookupFailure(Object.assign(new Error('Lỗi 418'), { status: 418 })), 'Chưa tra được mã (lỗi 418).')
  assert.equal(lookupFailure(Object.assign(new Error('  '), { status: 500 })), 'Máy chủ đang bận hoặc tạm dừng, thử lại sau ít phút.')
})

test('lookupOnDay gives the line and citations as before when the lookup was made for the day viewed', () => {
  const pending = { id: 'luat-ho-tich/dieu-17', status: 'pending', label: null, replacedBy: null, effectiveFrom: '2027-03-01' }
  const lookup = lookupOf({ reviewed: true, citations: [lookupOf().citations[0], pending] })
  for (const day of [null, '2027-03-01']) {
    const shown = lookupOnDay({ code: '1.000894', lookup, day, undo: null }, day)
    assert.deepEqual(shown.line, lookupLine(lookup))
    assert.deepEqual(shown.citations, lookup.citations)
    assert.equal(shown.stale, false)
  }
  const done = lookupOnDay({ lookup: lookupOf({ reviewed: true }), day: null }, null)
  assert.equal(done.line.state, 'done')
})

test('lookupOnDay never shows a lookup made for another day as done, and carries none of its citations', () => {
  const pending = { id: 'luat-ho-tich/dieu-17', status: 'pending', label: null, replacedBy: null, effectiveFrom: '2027-03-01' }
  const lookup = lookupOf({ reviewed: true, citations: [lookupOf().citations[0], pending] })
  for (const [made, viewed] of [[null, '2027-03-01'], ['2027-03-01', null], ['2027-03-01', '2027-04-01']]) {
    const looked = { code: '1.000894', lookup: lookupOf({ reviewed: true }), day: made, undo: { identifier: 'x' }, filled: '{}' }
    const before = JSON.stringify(looked)
    const shown = lookupOnDay(looked, viewed)
    assert.equal(shown.stale, true, `${made} -> ${viewed}`)
    assert.equal(shown.line.state, 'warn')
    assert.equal(shown.line.tone, 'warn')
    assert.equal(shown.line.text, 'Kết quả tra mã theo ngày khác; bấm «Tra mã» lại')
    assert.deepEqual([shown.line.missing, shown.line.replaced, shown.citations], [[], [], []])
    assert.equal(JSON.stringify(looked), before, 'the undo record and the rest of the lookup are untouched')
    assert.deepEqual(citationWarnings(lookupOnDay({ lookup, day: made }, viewed).citations), [])
  }
})

test('lookupOnDay leaves a lookup that opened an existing procedure alone: the day does not change that line', () => {
  const lookup = lookupOf({ reviewed: true, existing: true, status: 'nhap' })
  const shown = lookupOnDay({ lookup, day: null }, '2027-03-01')
  assert.equal(shown.stale, false)
  assert.deepEqual(shown.line, lookupLine(lookup))
  assert.deepEqual(shown.citations, [])
})

test('lookupLine is done only for a reviewed national package with every citation in the store', () => {
  const reviewed = lookupLine(lookupOf({ reviewed: true }))
  assert.equal(reviewed.state, 'done')
  assert.equal(reviewed.text, 'Điền từ gói quốc gia 1.000894/quoc-gia@1.0.0, 2 giấy tờ, lệ phí, 2 căn cứ')
  const unreviewed = lookupLine(lookupOf())
  assert.equal(unreviewed.state, 'warn')
  assert.equal(unreviewed.text, 'Điền từ gói quốc gia 1.000894/quoc-gia@1.0.0, 2 giấy tờ, lệ phí, 2 căn cứ; gói chưa thẩm định')
  const snapshot = lookupLine(lookupOf({ source: 'snapshot', locked: false, ref: null, reviewed: true }))
  assert.equal(snapshot.state, 'warn')
  assert.equal(snapshot.text, 'Điền từ ảnh chụp đi kèm (chưa thẩm định, không chữ ký), 2 giấy tờ, lệ phí, 2 căn cứ')
  const missing = [lookupOf().citations[0], { id: 'luat-ho-tich/dieu-17', status: 'missing', label: null, replacedBy: null }]
  assert.equal(lookupLine(lookupOf({ reviewed: true, citations: missing })).state, 'warn')
  assert.deepEqual(lookupLine(lookupOf({ reviewed: true, citations: missing })).missing, [{ id: 'luat-ho-tich/dieu-17', label: 'luat-ho-tich/dieu-17' }])
  assert.equal(lookupLine(lookupOf({ reviewed: true, citations: [] })).state, 'warn')
  assert.equal(lookupLine(lookupOf({ reviewed: 'true' })).state, 'warn')
  const existing = lookupLine(lookupOf({ reviewed: true, existing: true, status: 'nhap' }))
  assert.equal(existing.state, 'warn')
  assert.doesNotMatch(existing.text, /thẩm định/)
})

const pending = (over = {}) => ({ s: { ...blank(), identifier: '1.000894' }, isNew: true, reading: null, ...over })

test('lookupNext fills or opens a draft that is still blank, and asks once something was typed', () => {
  assert.equal(lookupNext(pending(), '1.000894', lookupOf()), 'fill')
  assert.equal(lookupNext(pending(), '1.000894', lookupOf({ existing: true, status: 'nhap' })), 'open')
  const typed = pending({ s: { ...blank(), identifier: '1.000894', name: 'Đăng ký' } })
  assert.equal(lookupNext(typed, '1.000894', lookupOf()), 'ask-fill')
  assert.equal(lookupNext(typed, '1.000894', lookupOf({ existing: true, status: 'xuat-ban' })), 'ask-open')
  // The code as typed may carry spaces or invisible marks: it is compared as the lookup sent it.
  assert.equal(lookupNext(pending({ s: { ...blank(), identifier: ' 1.000894\u200b' } }), '1.000894', lookupOf()), 'fill')
})

test('lookupNext drops an answer that no longer belongs to the draft on screen', () => {
  assert.equal(lookupNext(pending({ s: null }), '1.000894', lookupOf()), 'drop')
  assert.equal(lookupNext(pending({ isNew: false }), '1.000894', lookupOf()), 'drop')
  assert.equal(lookupNext(pending({ reading: 'flow' }), '1.000894', lookupOf()), 'drop')
  assert.equal(lookupNext(pending({ s: { ...blank(), identifier: '2.000815' } }), '1.000894', lookupOf()), 'drop')
  assert.equal(lookupNext(pending({ s: { ...blank(), identifier: '1.00089' } }), '1.000894', lookupOf({ existing: true })), 'drop')
  // A question answered later checks the draft again without asking whether it is blank.
  assert.equal(lookupFor(pending({ s: { ...blank(), identifier: '1.000894', name: 'Đăng ký' } }), '1.000894'), true)
  assert.equal(lookupFor(pending({ isNew: false }), '1.000894'), false)
  assert.equal(lookupFor(pending({ reading: 'form' }), '1.000894'), false)
})

test('lookupQuestion names the source of a fill and what opening an existing row gives up', () => {
  assert.deepEqual(lookupQuestion('open-existing', { code: '1.000894', lookup: lookupOf({ existing: true }) }),
    { title: 'Mã 1.000894 đã có. Mở thủ tục đó?', note: 'Các ô đã nhập ở thủ tục mới sẽ bỏ.', keep: 'Tiếp tục sửa', go: 'Mở thủ tục đó' })
  assert.deepEqual(lookupQuestion('fill', { code: '1.000894', lookup: lookupOf() }),
    { title: 'Thay các ô đã nhập bằng giá trị từ gói quốc gia 1.000894/quoc-gia@1.0.0?', note: '', keep: 'Hủy', go: 'Thay' })
  assert.equal(lookupQuestion('fill', { code: '1.000894', lookup: lookupOf({ source: 'snapshot', ref: null }) }).title,
    'Thay các ô đã nhập bằng giá trị từ ảnh chụp đi kèm (chưa thẩm định, không chữ ký)?')
  assert.equal(lookupQuestion('fill', { code: '1.000894', lookup: lookupOf({ source: 'constructor' }) }).title, 'Thay các ô đã nhập bằng giá trị từ kết quả tra mã?')
  assert.equal(lookupQuestion('publish', { code: '1.000894', lookup: lookupOf() }), null)
  assert.equal(lookupQuestion('fill', null), null)
})

test('lookupQuestion asks to sketch into an existing code', () => {
  assert.deepEqual(lookupQuestion('sketch-existing', { code: '1.004873', lookup: lookupOf({ existing: true }) }),
    { title: 'Mã 1.004873 đã có. Mở thủ tục đó và phác thêm từ các tệp này?', note: 'Các tệp đã thả vẫn giữ.', keep: 'Hủy', go: 'Mở và phác thêm' })
})

test('lookupQuestion offers the sample reset, or only opening while it waits', () => {
  assert.deepEqual(lookupQuestion('sample-reset', { code: '2.000635', waiting: false }),
    { title: 'Đã có bản nháp mẫu 2.000635.', note: '', keep: 'Mở bản đang làm', go: 'Làm lại từ đầu' })
  assert.deepEqual(lookupQuestion('sample-reset', { code: '2.000635', waiting: true }),
    { title: 'Bản mẫu đang chờ Lãnh đạo Sở duyệt.', keep: 'Hủy', go: 'Mở bản đang làm' })
})

test('lookupFailure says the server took too long when the lookup timed out', () => {
  assert.equal(lookupFailure(new DOMException('signal timed out', 'TimeoutError')), 'Máy chủ trả lời quá lâu, thử lại.')
})

test('withoutLookupQuestion closes a lookup question and leaves the other questions open', () => {
  assert.equal(withoutLookupQuestion('fill'), null)
  assert.equal(withoutLookupQuestion('open-existing'), null)
  assert.equal(withoutLookupQuestion('sketch-existing'), null)
  assert.equal(withoutLookupQuestion('sample-reset'), null)
  assert.equal(withoutLookupQuestion('publish'), 'publish')
  assert.equal(withoutLookupQuestion('discard'), 'discard')
  assert.equal(withoutLookupQuestion(null), null)
})

test('withCleanCode files a reading under the code the server accepts, and leaves a clean or invalid code alone', () => {
  const padded = { ...blank(), identifier: ' 1.000894\u200b ' }
  assert.deepEqual(withCleanCode(padded), { ...padded, identifier: '1.000894' })
  const clean = { ...blank(), identifier: '1.000894' }
  assert.equal(withCleanCode(clean), clean)
  const invalid = { ...blank(), identifier: 'AB' }
  assert.equal(withCleanCode(invalid), invalid)
  assert.equal(withCleanCode(null), null)
})

test('focusIsFree lets an error move focus only when nobody is using it', () => {
  const el = (tagName, id = '', inHidden = false) => ({ tagName, id, closest: (sel) => (inHidden && sel.includes('[hidden]') ? {} : null) })
  assert.equal(focusIsFree(null), true)
  assert.equal(focusIsFree(undefined), true)
  assert.equal(focusIsFree(el('BODY')), true)
  assert.equal(focusIsFree(el('H3', 'h-procedure')), true)
  assert.equal(focusIsFree(el('INPUT', 'd-name', true)), true, 'in a panel that is hidden now')
  // Typing in another field, or on a button or the code itself: focus stays where the person is.
  for (const busy of [el('INPUT', 'd-name'), el('TEXTAREA', 'd-fee'), el('BUTTON', 'ws-tab-thu-tuc'), el('INPUT', 'd-code'), el('BUTTON', 'd-lookup'), el('H3', 'h-other')]) {
    assert.equal(focusIsFree(busy), false, `${busy.tagName}#${busy.id}`)
  }
})

test('shownTab keeps a tab that is still in the row, and falls back for one that went', () => {
  const four = ['nguyen-lieu', 'thu-tuc', 'xem-truoc', 'chay-thu']
  assert.equal(shownTab(four, 'chay-thu'), 'chay-thu')
  assert.equal(shownTab(four.slice(0, 3), 'chay-thu'), 'thu-tuc')
  assert.equal(shownTab(four.slice(0, 3), 'nguyen-lieu'), 'nguyen-lieu')
})

const pendingCite = (over) => ({ id: 'luat-moi/dieu-3', status: 'pending', label: '99/2026/QH15 – Điều 3. Thẩm quyền', replacedBy: null, effectiveFrom: '2027-03-01', ...over })

test('citationWarnings: a pending citation names its label and its day as dd/mm/yyyy', () => {
  assert.deepEqual(citationWarnings([pendingCite()]), ['Căn cứ chưa có hiệu lực: 99/2026/QH15 – Điều 3. Thẩm quyền (từ 01/03/2027)'])
  assert.deepEqual(citationWarnings([pendingCite({ effectiveFrom: '2026-12-31' })]), ['Căn cứ chưa có hiệu lực: 99/2026/QH15 – Điều 3. Thẩm quyền (từ 31/12/2026)'])
})

test('citationWarnings: a pending citation without a label or a readable day still warns', () => {
  assert.deepEqual(citationWarnings([pendingCite({ label: null, effectiveFrom: null })]), ['Căn cứ chưa có hiệu lực: luat-moi/dieu-3'])
  assert.deepEqual(citationWarnings([pendingCite({ effectiveFrom: 'sau này' })]), ['Căn cứ chưa có hiệu lực: 99/2026/QH15 – Điều 3. Thẩm quyền'])
})

const expiredCite = (over) => ({ id: 'luat-cu/dieu-3', status: 'expired', label: '60/2014/QH13 – Điều 3. Thẩm quyền', replacedBy: null, effectiveTo: '2027-02-28', ...over })

test('citationWarnings: an expired citation names its label and the first day it no longer applies, as dd/mm/yyyy', () => {
  assert.deepEqual(citationWarnings([expiredCite()]), ['Căn cứ đã hết hiệu lực từ 01/03/2027: 60/2014/QH13 – Điều 3. Thẩm quyền'])
  assert.deepEqual(citationWarnings([expiredCite({ effectiveTo: '2026-12-31' })]), ['Căn cứ đã hết hiệu lực từ 01/01/2027: 60/2014/QH13 – Điều 3. Thẩm quyền'])
  assert.deepEqual(citationWarnings([expiredCite({ effectiveTo: '2028-02-28' })]), ['Căn cứ đã hết hiệu lực từ 29/02/2028: 60/2014/QH13 – Điều 3. Thẩm quyền'], 'a leap year has a 29 February')
})

test('citationWarnings: an expired citation without a label or a readable day still warns', () => {
  assert.deepEqual(citationWarnings([expiredCite({ label: null, effectiveTo: null })]), ['Căn cứ đã hết hiệu lực: luat-cu/dieu-3'])
  assert.deepEqual(citationWarnings([expiredCite({ effectiveTo: 'sau này' })]), ['Căn cứ đã hết hiệu lực: 60/2014/QH13 – Điều 3. Thẩm quyền'])
  assert.deepEqual(citationWarnings([expiredCite({ effectiveTo: '2027-02-30' })]), ['Căn cứ đã hết hiệu lực: 60/2014/QH13 – Điều 3. Thẩm quyền'], 'a day that does not exist is not shown')
})

test('citationWarnings: an expired citation keeps a summary from turning ok', () => {
  assert.equal(lookupSummary(lookupOf({ citations: [lookupOf().citations[0], expiredCite()] })).tone, 'warn')
})

test('citationWarnings: an ok citation, no list and a malformed list give none', () => {
  assert.deepEqual(citationWarnings([{ id: 'a/dieu-1', status: 'ok', label: 'L – Điều 1. X', replacedBy: null }]), [])
  assert.deepEqual(citationWarnings([]), [])
  assert.deepEqual(citationWarnings(undefined), [])
  assert.deepEqual(citationWarnings([null, 7, {}]), [])
})

test('citationWarnings keeps the wording the lookup slot had for a missing and a replaced citation', () => {
  const missing = { id: 'luat-ho-tich/dieu-17', status: 'missing', label: null, replacedBy: null }
  const replaced = { id: 'a/dieu-1', status: 'replaced', label: '1/2020 – Điều 1. Cũ', replacedBy: 'b/dieu-2' }
  assert.deepEqual(citationWarnings([missing]), ['Căn cứ chưa có trong kho điều luật: luat-ho-tich/dieu-17'])
  assert.deepEqual(citationWarnings([replaced]), ['Căn cứ đã bị thay thế: 1/2020 – Điều 1. Cũ, thay bằng b/dieu-2'])
  // What replaced it is named by its label when the page knows one, and by a plain phrase when nothing names it.
  assert.deepEqual(citationWarnings([replaced], new Map([['b/dieu-2', '2/2026 – Điều 2. Mới']])), ['Căn cứ đã bị thay thế: 1/2020 – Điều 1. Cũ, thay bằng 2/2026 – Điều 2. Mới'])
  assert.deepEqual(citationWarnings([{ ...replaced, replacedBy: null }]), ['Căn cứ đã bị thay thế: 1/2020 – Điều 1. Cũ, thay bằng văn bản khác'])
})

test('citationWarnings keeps the order of the citations and counts a repeated article once', () => {
  const ok = { id: 'a/dieu-2', status: 'ok', label: 'L – Điều 2. X', replacedBy: null }
  const missing = { id: 'm/1', status: 'missing', label: null, replacedBy: null }
  const lines = citationWarnings([pendingCite(), ok, missing, pendingCite(), missing])
  assert.deepEqual(lines, ['Căn cứ chưa có hiệu lực: 99/2026/QH15 – Điều 3. Thẩm quyền (từ 01/03/2027)', 'Căn cứ chưa có trong kho điều luật: m/1'])
})

test('citationWarnings does not change a summary: a pending citation keeps it from turning ok', () => {
  const citations = [lookupOf().citations[0], pendingCite()]
  assert.equal(lookupSummary(lookupOf({ citations })).tone, 'warn')
})

test('withOptional sets a key, and removes it for undefined while a key set again keeps its place', () => {
  const s = { a: 1, b: 2, c: 3 }
  assert.deepEqual(Object.keys(withOptional(s, 'b', 5)), ['a', 'b', 'c'])
  assert.equal(withOptional(s, 'b', 5).b, 5)
  assert.deepEqual(withOptional(s, 'b', undefined), { a: 1, c: 3 })
  assert.deepEqual(withOptional(s, 'd', 'x'), { a: 1, b: 2, c: 3, d: 'x' })
  assert.deepEqual(s, { a: 1, b: 2, c: 3 })
})

test('blank carries an empty step list and no flow, branch or certificate keys', () => {
  const draft = blank()
  assert.deepEqual(draft['x:steps'], [])
  assert.deepEqual(Object.keys(draft).filter((key) => /^x:(flow|xac|issues)/.test(key)), [])
})

test('durationParts reads a duration of one unit and nothing else', () => {
  assert.deepEqual(durationParts('P3D'), { amount: 3, unit: 'D' })
  assert.deepEqual(durationParts('PT8H'), { amount: 8, unit: 'H' })
  assert.deepEqual(durationParts('P2W'), { amount: 2, unit: 'W' })
  for (const other of ['', 'P1DT4H', 'P1M', 'P', 'PT', '3', 'P3d', null, undefined, 3]) assert.equal(durationParts(other), null, String(other))
})

test('durationIso builds the duration the server reads, and nothing for a number that is not a positive whole one', () => {
  assert.equal(durationIso('3', 'D'), 'P3D')
  assert.equal(durationIso(8, 'H'), 'PT8H')
  assert.equal(durationIso(' 2 ', 'W'), 'P2W')
  for (const amount of ['', ' ', '0', '-1', '1.5', 'ba', null, undefined]) assert.equal(durationIso(amount, 'D'), '', String(amount))
  assert.equal(durationIso('3', 'M'), '')
  for (const iso of ['P3D', 'PT8H', 'P2W']) assert.equal(durationIso(durationParts(iso).amount, durationParts(iso).unit), iso)
})

test('fieldIdFromLabel makes an id the server takes from a Vietnamese label', () => {
  const FIELD_ID = /^[a-zA-Z][a-zA-Z0-9_]{1,30}$/
  assert.equal(fieldIdFromLabel('Họ và tên'), 'ho_va_ten')
  assert.equal(fieldIdFromLabel('  Địa chỉ thường trú (nếu có) '), 'dia_chi_thuong_tru_neu_co')
  assert.equal(fieldIdFromLabel('2 người làm chứng'), 'truong_2_nguoi_lam_chung')
  assert.equal(fieldIdFromLabel(''), '')
  assert.equal(fieldIdFromLabel('***'), '')
  for (const label of ['Họ và tên', 'Số định danh cá nhân của người được khai sinh theo giấy tờ', '9', 'Ý kiến']) {
    assert.match(fieldIdFromLabel(label, ['ho_va_ten']), FIELD_ID, label)
  }
})

test('fieldIdFromLabel numbers an id that another field or the system already uses', () => {
  assert.equal(fieldIdFromLabel('Họ tên', ['ho_ten']), 'ho_ten_2')
  assert.equal(fieldIdFromLabel('Họ tên', ['ho_ten', 'ho_ten_2']), 'ho_ten_3')
  assert.equal(fieldIdFromLabel('Kết quả'), 'ket_qua')
  assert.equal(fieldIdFromLabel('Result'), 'result_2')
  assert.equal(fieldIdFromLabel('Flow'), 'flow_2')
})

test('renaming a paper drops its short name', () => {
  const doc = { key: 'can-cuoc', name: 'Giấy tờ tùy thân (của hai bên)', docType: 'can-cuoc', required: true, 'x:shortName': 'Căn cước của hai bên' }
  const renamed = renameDocument(doc, 'Giấy tờ tùy thân của một bên')
  assert.equal(renamed.name, 'Giấy tờ tùy thân của một bên')
  assert.equal('x:shortName' in renamed, false)
  assert.deepEqual({ ...renamed, name: doc.name, 'x:shortName': doc['x:shortName'] }, doc)
  assert.equal(doc['x:shortName'], 'Căn cước của hai bên')
})

test('saving the same name keeps the short name', () => {
  const doc = { key: 'can-cuoc', name: 'Giấy tờ tùy thân', required: true, 'x:shortName': 'Căn cước' }
  assert.deepEqual(renameDocument(doc, 'Giấy tờ tùy thân'), doc)
})

test('renaming a paper that has no short name only changes the name', () => {
  assert.deepEqual(renameDocument({ key: 'a', name: 'A', required: true }, 'B'), { key: 'a', name: 'B', required: true })
})
