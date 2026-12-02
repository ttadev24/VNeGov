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
import { adoptCreated, adoptStored, blank, citationWarnings, pendingCitations, withServerParts, discardQuestion, durationIso, durationParts, fieldIdFromLabel, linkedCode, lookupCode, lookupQuestion, renameDocument, withOptional } from './workshop.js'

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

test('discardQuestion adds the jobs still running', () => {
  assert.match(discardQuestion({ dirty: false, running: true }).note, /Còn việc AI đang chạy/)
  assert.match(discardQuestion({ dirty: true, running: true }).note, /Còn việc AI đang chạy/)
})

test('discardQuestion names what leaving would lose', () => {
  assert.deepEqual(discardQuestion({ dirty: true }), { title: 'Bỏ các thay đổi chưa lưu?', note: '' })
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

test('linkedCode reads ?ma= with the lookup cleaning and ignores anything the server would refuse', () => {
  assert.equal(linkedCode('?ma=1.000894'), '1.000894')
  assert.equal(linkedCode('?ma=%201.000894%E2%80%8B'), '1.000894')
  assert.equal(linkedCode('?x=1&ma=2.000815'), '2.000815')
  for (const search of ['', '?', '?ma=', '?ma=ABC', '?ma=1.000894%2Fx', '?ma=..', `?ma=${'a'.repeat(41)}`, '?code=1.000894']) assert.equal(linkedCode(search), null, search)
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
