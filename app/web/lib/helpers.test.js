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
import { fmtDate, citationHref, askHistory, mergeDraft, dateInputValue, moved, withCertificate, wardChain, entityRows, domainOf, durationText, valueText, guestPrefill } from './helpers.js'

test('dates show as dd/mm/yyyy in the ward calendar', () => {
  assert.equal(fmtDate('2026-11-04T10:15:00.000+07:00'), '04/11/2026')
  assert.equal(fmtDate('2026-11-04T23:30:00.000Z'), '05/11/2026')
  assert.equal(fmtDate('2026-11-04'), '04/11/2026')
  assert.equal(fmtDate(null), '')
  assert.equal(fmtDate('không phải ngày'), '')
})

test('citations link to the hash route of an /id/ path only', () => {
  assert.equal(citationHref('http://localhost:8000/id/law/luat-ho-tich-2014/dieu-16'), '/id/law/luat-ho-tich-2014/dieu-16')
  assert.equal(citationHref('https://mc.example/id/area/26740'), '/id/area/26740')
  assert.equal(citationHref('javascript:alert(1)'), null)
  assert.equal(citationHref('https://evil.example/other'), null)
  assert.equal(citationHref(undefined), null)
})

test('history keeps the last 6 questions, cut to 500 characters, all as user turns', () => {
  const h = askHistory(Array.from({ length: 8 }, (_, i) => `${i}`.padEnd(600, 'x')))
  assert.equal(h.length, 6)
  assert.ok(h.every((t) => t.role === 'user' && t.content.length === 500))
  assert.equal(h[0].content[0], '2')
})

const fields = [
  { id: 'name', type: 'string', writable: true },
  { id: 'sex', type: 'enum', writable: true, enumValues: [{ id: 'Nam' }, { id: 'Nữ' }] },
  { id: 'born', type: 'date', writable: true },
  { id: 'age', type: 'long', writable: true },
  { id: 'proof', type: 'string', writable: true },
  { id: 'wardCode', type: 'string', writable: false },
]

test('a draft fills only what a field accepts and keeps what the citizen typed', () => {
  const draft = { name: ' An ', sex: 'Khác', born: '04/11/2026', age: 'ba', proof: 'tep.pdf', wardCode: '1', extra: 'x' }
  assert.deepEqual(mergeDraft(fields, { age: '30' }, draft, ['proof']), { age: '30', name: 'An' })
  assert.deepEqual(mergeDraft(fields, {}, { sex: 'Nữ', born: '2026-11-04', age: 7 }), { sex: 'Nữ', born: '2026-11-04', age: '7' })
  assert.deepEqual(mergeDraft(fields, { name: 'B' }, null), { name: 'B' })
})

test('date inputs get the day part of an ISO datetime', () => {
  assert.equal(dateInputValue('2026-11-04T00:00:00.000+0000'), '2026-11-04')
  assert.equal(dateInputValue('2026-11-04'), '2026-11-04')
  assert.equal(dateInputValue(undefined), undefined)
})

test('moved returns a reordered copy and leaves the list alone', () => {
  const list = ['a', 'b', 'c']
  assert.deepEqual(moved(list, 0, 2), ['b', 'c', 'a'])
  assert.deepEqual(moved(list, 2, 0), ['c', 'a', 'b'])
  assert.deepEqual(moved(list, 1, 5), ['a', 'c', 'b'])
  assert.equal(moved(list, 0, -1), list)
  assert.deepEqual(list, ['a', 'b', 'c'])
})

test('the QR certificate toggle adds the holder fields once and removes them when off', () => {
  const base = { name: 'X', 'x:issuesCertificate': false, 'x:fields': [{ id: 'purpose', type: 'text' }] }
  const on = withCertificate(base, true)
  assert.deepEqual(on['x:fields'].map((f) => [f.id, f.type, f.required]), [['holderName', 'text', true], ['holderBirthDate', 'date', true], ['purpose', 'text', undefined]])
  assert.equal(on['x:certificateValidityMonths'], 12)
  assert.equal(withCertificate(on, true)['x:fields'].length, 3)
  const off = withCertificate(on, false)
  assert.deepEqual(off['x:fields'], base['x:fields'])
  assert.equal('x:certificateValidityMonths' in off, false)
  assert.equal(base['x:fields'].length, 1)
})

const ID = 'http://h/id'
const GRAPH = { '@graph': [
  { '@id': `${ID}/area/79`, '@type': 'AdministrativeArea', name: 'Thành phố Hồ Chí Minh' },
  { '@id': `${ID}/legacy-area/25747`, name: 'Phường Phú Cường', containedInPlace: { name: 'Thành phố Thủ Dầu Một' }, isReplacedBy: [`${ID}/area/25747`] },
  { '@id': `${ID}/legacy-area/25750`, name: 'Phường Hiệp Thành', isReplacedBy: [`${ID}/area/25747`] },
  { '@id': `${ID}/area/25747`, name: 'Phường Thủ Dầu Một', replaces: [`${ID}/legacy-area/25747`, `${ID}/legacy-area/25750`] },
  { '@id': `${ID}/area/26740`, name: 'Phường Sài Gòn', replaces: [] },
  { '@id': `${ID}/service/1`, '@type': 'GovernmentService', name: 'Khai sinh', legislation: [`${ID}/law/a/dieu-1`, `${ID}/law/gone/dieu-9`] },
  { '@id': `${ID}/law/a/dieu-1`, '@type': 'Legislation', name: 'Điều 1', legislationIdentifier: '60/2014/QH13 - Điều 1' },
] }

test('a legacy ward name shows the chain to the new ward, services and articles', () => {
  const { columns, edges } = wardChain(GRAPH, 'phú cường')
  assert.deepEqual(columns.map((c) => c.map((n) => n.name)), [['Phường Phú Cường'], ['Phường Thủ Dầu Một'], ['Khai sinh'], ['Điều 1']])
  assert.equal(columns[0][0].note, 'Thành phố Thủ Dầu Một')
  assert.deepEqual(edges, [[`${ID}/legacy-area/25747`, `${ID}/area/25747`], [`${ID}/area/25747`, `${ID}/service/1`], [`${ID}/service/1`, `${ID}/law/a/dieu-1`]])
})

test('a new ward name shows the legacy wards it replaces; unknown names show nothing', () => {
  assert.deepEqual(wardChain(GRAPH, 'Thủ Dầu Một').columns[0].map((n) => n.name), ['Phường Phú Cường', 'Phường Hiệp Thành'])
  assert.deepEqual(wardChain(GRAPH, 'không có').columns, [[], [], [], []])
  assert.deepEqual(wardChain(GRAPH, '').columns, [[], [], [], []])
})

test('a linked-data node becomes labelled rows; only /id/ URIs become links', () => {
  const names = new Map([[`${ID}/area/25747`, 'Phường Thủ Dầu Một']])
  const rows = entityRows({
    '@context': {}, '@id': `${ID}/legacy-area/25747`, '@type': 'AdministrativeArea', name: 'Phường Phú Cường', identifier: '25747',
    containedInPlace: { name: 'Thành phố Thủ Dầu Một', containedInPlace: { name: 'Tỉnh Bình Dương' } },
    isReplacedBy: [`${ID}/area/25747`, `${ID}/area/1`], source: 'https://vbpl.vn/x', offers: { price: 2000, priceCurrency: 'VND', description: 'Theo trang' },
    'x:issuesCertificate': true, empty: [],
  }, names)
  assert.deepEqual(rows, [
    { label: 'Mã', values: [{ text: '25747' }] },
    { label: 'Thuộc', values: [{ text: 'Thành phố Thủ Dầu Một, Tỉnh Bình Dương' }] },
    { label: 'Nay là', values: [{ text: 'Phường Thủ Dầu Một', href: '/id/area/25747' }, { text: '/id/area/1', href: '/id/area/1' }] },
    { label: 'Nguồn', values: [{ text: 'https://vbpl.vn/x' }] },
    { label: 'Lệ phí', values: [{ text: `${(2000).toLocaleString('vi-VN')} VND — Theo trang` }] },
    { label: 'Cấp giấy có mã QR', values: [{ text: 'Có' }] },
  ])
})

test('a law article lists its validity days as dd/mm/yyyy and leaves the status word to the chip', () => {
  const rows = entityRows({ '@type': 'Legislation', validFrom: '2016-01-01', validThrough: '2027-02-28', 'x:status': 'het-hieu-luc', legislationIdentifier: '60/2014/QH13 - Điều 5' })
  assert.deepEqual(rows, [
    { label: 'Có hiệu lực từ', values: [{ text: '01/01/2016' }] },
    { label: 'Còn hiệu lực đến hết ngày', values: [{ text: '28/02/2027' }] },
    { label: 'Số hiệu', values: [{ text: '60/2014/QH13 - Điều 5' }] },
  ])
  assert.deepEqual(entityRows({ validFrom: 'không rõ' }), [{ label: 'Có hiệu lực từ', values: [{ text: 'không rõ' }] }])
})

test('domainOf colours a service by its code, then by words in its name', () => {
  assert.equal(domainOf('1.000894'), 'hon-nhan')
  assert.equal(domainOf('1.001193'), 'khai-sinh')
  assert.equal(domainOf('9.999999', 'Chứng thực chữ ký trong giấy tờ'), 'chung-thuc')
  assert.equal(domainOf('', 'CẤP GIẤY XÁC NHẬN TÌNH TRẠNG HÔN NHÂN'), 'hon-nhan')
  assert.equal(domainOf('x', 'Đăng ký thường trú'), 'khac')
  assert.equal(domainOf(undefined, undefined), 'khac')
})

test('durationText reads an ISO 8601 working time in words and leaves anything else as it is', () => {
  assert.equal(durationText('P1D'), '1 ngày làm việc')
  assert.equal(durationText('PT4H'), '4 giờ làm việc')
  assert.equal(durationText('P2W3DT4H'), '2 tuần 3 ngày 4 giờ làm việc')
  assert.equal(durationText('P1M'), 'P1M')
  assert.equal(durationText('P'), 'P')
  assert.equal(durationText(undefined), '')
})

test('valueText shows each compared field the way a clerk reads it', () => {
  assert.equal(valueText('processingTime', 'PT4H'), '4 giờ làm việc')
  assert.equal(valueText('offers', { price: 2000, priceCurrency: 'VND', description: 'Một trang' }), '2.000 đồng: Một trang')
  assert.equal(valueText('offers', { price: 0, priceCurrency: 'VND' }), '0 đồng')
  assert.equal(valueText('documentsRequired', [{ name: 'Bản chính' }, { name: 'Bản sao' }]), 'Bản chính; Bản sao')
  assert.equal(valueText('legislation', ['a/dieu-1', 'b/dieu-2']), 'a/dieu-1, b/dieu-2')
  assert.equal(valueText('x:fields', [{ label: 'Họ tên' }, { label: 'Số trang' }]), '2 trường: Họ tên, Số trang')
  assert.equal(valueText('x:flow', [{ ten: 'Tiếp nhận', so_gio: 2 }, { ten: 'Ký', so_gio: 1 }]), 'Tổng 3 giờ qua 2 bước: Tiếp nhận 2 giờ, Ký 1 giờ')
  assert.equal(valueText('x:flow', [{ ten: 'Ký', vai: 'lanh-dao', so_gio: 1 }, { ten: 'Trả', vai: 'mot-cua', so_gio: 0 }]), 'Tổng 1 giờ qua 2 bước: Ký (Lãnh đạo) 1 giờ, Trả (Một cửa) 0 giờ')
  assert.equal(valueText('x:xacMinh', { buoc: 'tham-dinh', vai: 'cong-chuc', so_gio: 22.5 }), 'Xác minh 22.5 giờ, vai Công chức, gắn với bước tham-dinh')
  assert.equal(valueText('x:xacMinh', { vai: 'cong-chuc', so_gio: 8 }), 'Xác minh 8 giờ, vai Công chức, gắn với bước Công chức đầu tiên')
  assert.equal(valueText('x:xacMinh', { so_gio: 'hỏng' }), '{"so_gio":"hỏng"}')
  assert.equal(valueText('x:issuesCertificate', false), 'Không cấp giấy')
  assert.equal(valueText('x:certificateValidityMonths', 12), '12 tháng')
  assert.equal(valueText('x:jurisdiction', 'bat-ky'), 'Nộp ở phường, xã nào cũng được')
  assert.equal(valueText('name', 'Chứng thực'), 'Chứng thực')
  assert.equal(valueText('provider', { name: 'UBND' }), '{"name":"UBND"}')
  assert.equal(valueText('offers', undefined), 'Không có')
  assert.equal(valueText('x:flow', 'hỏng'), '"hỏng"')
  assert.equal(valueText('offers', { price: 'hai nghìn' }), '{"price":"hai nghìn"}')
})

test('guestPrefill fills a made-up name and birth date for a guest only', () => {
  const both = [{ id: 'holderName' }, { id: 'holderBirthDate' }, { id: 'reason' }]
  assert.deepEqual(guestPrefill(both, 'khach-ab12cd34'), { holderName: 'Khách CD34', holderBirthDate: '1990-01-01' })
  assert.deepEqual(guestPrefill([{ id: 'holderName' }], 'khach-ab12cd34'), { holderName: 'Khách CD34' })
  assert.deepEqual(guestPrefill(both, 'dan.an'), {})
})
