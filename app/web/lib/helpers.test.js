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
import { fmtDate, citationHref, askHistory, moved, FIELD_TYPES, wardView, entityRows, domainOf, durationText, valueText } from './helpers.js'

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

test('history keeps the last 6 turns: typed questions as user turns, signed answers as assistant tokens', () => {
  const messages = [
    { role: 'user', text: 'x'.repeat(600) },
    { role: 'bot', result: { kind: 'answer', turn: 'tok1' } },
    { role: 'user', text: 'Có', choice: true },
    { role: 'bot', result: { kind: 'clarify' } },
    { role: 'bot', error: 'lỗi' },
    { role: 'user', text: 'hai' },
    { role: 'bot', result: { kind: 'answer', turn: 'tok2' } },
  ]
  assert.deepEqual(askHistory(messages), [
    { role: 'user', content: 'x'.repeat(500) },
    { role: 'assistant', token: 'tok1' },
    { role: 'user', content: 'hai' },
    { role: 'assistant', token: 'tok2' },
  ])
  const many = Array.from({ length: 8 }, (_, i) => ({ role: 'user', text: `${i}` }))
  assert.deepEqual(askHistory(many).map((t) => t.content), ['2', '3', '4', '5', '6', '7'])
})

test('moved returns a reordered copy and leaves the list alone', () => {
  const list = ['a', 'b', 'c']
  assert.deepEqual(moved(list, 0, 2), ['b', 'c', 'a'])
  assert.deepEqual(moved(list, 2, 0), ['c', 'a', 'b'])
  assert.deepEqual(moved(list, 1, 5), ['a', 'c', 'b'])
  assert.equal(moved(list, 0, -1), list)
  assert.deepEqual(list, ['a', 'b', 'c'])
})

// Same list as FIELD_TYPES in app/server/designer.js (web/ and server/ may not import each other): change both together.
test('the field types are the ones the server accepts', () => {
  assert.deepEqual(Object.keys(FIELD_TYPES), ['text', 'number', 'date', 'choice', 'file'])
})

const ID = 'http://h/id'
const LAW_A = { '@type': 'Legislation', name: 'Luật Hộ tịch', legislationIdentifier: '60/2014/QH13' }
const GRAPH = { '@graph': [
  { '@id': `${ID}/area/79`, '@type': 'AdministrativeArea', name: 'Thành phố Hồ Chí Minh' },
  { '@id': `${ID}/legacy-area/25747`, name: 'Phường Phú Cường', containedInPlace: { name: 'Thành phố Thủ Dầu Một' }, isReplacedBy: [`${ID}/area/25747`] },
  { '@id': `${ID}/legacy-area/25750`, name: 'Phường Hiệp Thành', isReplacedBy: [`${ID}/area/25747`] },
  { '@id': `${ID}/legacy-area/25801`, name: 'Xã An Lập', containedInPlace: { name: 'Huyện Dầu Tiếng' }, isReplacedBy: [`${ID}/area/25843`, `${ID}/area/25807`] },
  { '@id': `${ID}/area/25747`, name: 'Phường Thủ Dầu Một', identifier: '25747', replaces: [`${ID}/legacy-area/25747`, `${ID}/legacy-area/25750`] },
  { '@id': `${ID}/area/25843`, name: 'Xã Dầu Tiếng', replaces: [`${ID}/legacy-area/25801`] },
  { '@id': `${ID}/area/25807`, name: 'Xã Long Hòa', replaces: [`${ID}/legacy-area/25801`] },
  { '@id': `${ID}/area/26740`, name: 'Phường Sài Gòn', replaces: [] },
  { '@id': `${ID}/service/1`, '@type': 'GovernmentService', name: 'Khai sinh', identifier: '1.001193', legislation: [`${ID}/law/a/dieu-1`, `${ID}/law/gone/dieu-9`, `${ID}/law/b/dieu-2`, `${ID}/law/a/dieu-3`] },
  { '@id': `${ID}/law/a/dieu-1`, '@type': 'Legislation', name: 'Điều 1', legislationIdentifier: '60/2014/QH13 - Điều 1', isPartOf: LAW_A },
  { '@id': `${ID}/law/a/dieu-3`, '@type': 'Legislation', name: 'Điều 3', legislationIdentifier: '60/2014/QH13 - Điều 3', isPartOf: LAW_A },
  { '@id': `${ID}/law/b/dieu-2`, '@type': 'Legislation', name: 'Điều 2', legislationIdentifier: '1/2026 - Điều 2' },
] }

test('an old ward name shows the new ward with every old ward it took in, the one asked for marked', () => {
  const v = wardView(GRAPH, 'phú cường')
  assert.equal(v.merges.length, 1)
  const [m] = v.merges
  assert.deepEqual([m.area.name, m.area.code, m.area.href, m.area.hit], ['Phường Thủ Dầu Một', '25747', '/id/area/25747', false])
  assert.deepEqual(m.olds.map((o) => [o.name, o.district, o.hit, o.splitInto]), [['Phường Phú Cường', 'Thành phố Thủ Dầu Một', true, 1], ['Phường Hiệp Thành', '', false, 1]])
  assert.equal(m.olds[0].href, '/id/legacy-area/25747')
  assert.deepEqual([v.total, v.shown], [1, 1])
})

test('the services come with their articles grouped by document, a missing article left out', () => {
  const [svc] = wardView(GRAPH, 'Phú Cường').services
  assert.deepEqual([svc.name, svc.code, svc.href, svc.articleCount], ['Khai sinh', '1.001193', '/id/service/1', 3])
  assert.deepEqual(svc.documents.map((d) => [d.code, d.title, d.articles.map((a) => a.name)]), [
    ['60/2014/QH13', 'Luật Hộ tịch', ['Điều 1', 'Điều 3']],
    ['1/2026', '', ['Điều 2']],
  ])
  assert.equal(svc.documents[0].articles[0].href, '/id/law/a/dieu-1')
  assert.deepEqual(wardView(GRAPH, 'Phú Cường').counts, { olds: 2, areas: 1, services: 1, articles: 3, documents: 2 })
})

test('a new ward name marks the new ward and lists the old wards it replaces', () => {
  const [m] = wardView(GRAPH, 'Thủ Dầu Một').merges
  assert.equal(m.area.hit, true)
  assert.deepEqual(m.olds.map((o) => [o.name, o.hit]), [['Phường Phú Cường', false], ['Phường Hiệp Thành', false]])
})

test('an old ward split in two shows both new wards, each saying it was split', () => {
  const v = wardView(GRAPH, 'An Lập')
  assert.deepEqual(v.merges.map((m) => m.area.name), ['Xã Dầu Tiếng', 'Xã Long Hòa'])
  assert.ok(v.merges.every((m) => m.olds[0].splitInto === 2 && m.olds[0].hit))
  assert.equal(v.counts.olds, 1)
})

test('the search ignores accents and case, and prefers whole names over parts of names', () => {
  assert.deepEqual(wardView(GRAPH, 'PHU CUONG').merges.map((m) => m.area.name), ['Phường Thủ Dầu Một'])
  assert.deepEqual(wardView(GRAPH, 'phuong thu dau mot').merges.map((m) => m.area.name), ['Phường Thủ Dầu Một'])
})

test('a name typed with its accents keeps them: Thạnh An is not Thanh An', () => {
  const pair = { '@graph': [
    { '@id': `${ID}/area/1`, name: 'Xã Thanh An', replaces: [] },
    { '@id': `${ID}/area/2`, name: 'Xã Thạnh An', replaces: [] },
  ] }
  assert.deepEqual(wardView(pair, 'Thạnh An').merges.map((m) => m.area.name), ['Xã Thạnh An'])
  assert.deepEqual(wardView(pair, 'xã thạnh an').merges.map((m) => m.area.name), ['Xã Thạnh An'])
  assert.deepEqual(wardView(pair, 'Thanh An').merges.map((m) => m.area.name), ['Xã Thanh An'])
  assert.deepEqual(wardView(pair, 'thanh').merges.map((m) => m.area.name), ['Xã Thanh An', 'Xã Thạnh An'])
})

test('a broad name is cut at ten wards and says how many matched', () => {
  const many = { '@graph': Array.from({ length: 14 }, (_, i) => ({ '@id': `${ID}/area/${i}`, name: `Phường ${i + 10}`, replaces: [] })) }
  const v = wardView(many, 'phường 1')
  assert.deepEqual([v.total, v.shown, v.merges.length], [10, 10, 10])
  const all = wardView({ '@graph': [...many['@graph'], { '@id': `${ID}/area/99`, name: 'Phường 3', replaces: [] }] }, 'phường')
  assert.deepEqual([all.total, all.shown], [15, 10])
})

test('an unknown or empty name shows nothing, and no service', () => {
  for (const q of ['không có', '', '   ']) {
    const v = wardView(GRAPH, q)
    assert.deepEqual([v.merges, v.services, v.total], [[], [], 0])
  }
})

test('a linked-data node becomes labelled rows; /id/ URIs become in-app links and a web source a link out', () => {
  const names = new Map([[`${ID}/area/25747`, 'Phường Thủ Dầu Một']])
  const rows = entityRows({
    '@context': {}, '@id': `${ID}/legacy-area/25747`, '@type': 'AdministrativeArea', name: 'Phường Phú Cường', identifier: '25747',
    containedInPlace: { name: 'Thành phố Thủ Dầu Một', containedInPlace: { name: 'Tỉnh Bình Dương' } },
    isReplacedBy: [`${ID}/area/25747`, `${ID}/area/1`], source: 'https://vbpl.vn/x', offers: { price: 2000, priceCurrency: 'VND', description: 'Theo trang' },
    'x:certificateValidityMonths': 6, 'x:steps': [{ title: 'Nộp hồ sơ', note: 'trong ngày' }, { title: 'Nhận kết quả' }], empty: [],
  }, names)
  assert.deepEqual(rows, [
    { label: 'Mã', values: [{ text: '25747' }] },
    { label: 'Thuộc', values: [{ text: 'Thành phố Thủ Dầu Một, Tỉnh Bình Dương' }] },
    { label: 'Nay là', values: [{ text: 'Phường Thủ Dầu Một', href: '/id/area/25747' }, { text: '/id/area/1', href: '/id/area/1' }] },
    { label: 'Nguồn', values: [{ text: 'https://vbpl.vn/x', href: 'https://vbpl.vn/x', external: true }] },
    { label: 'Lệ phí', values: [{ text: `${(2000).toLocaleString('vi-VN')} VND: Theo trang` }] },
    { label: 'Giá trị của giấy (tháng)', values: [{ text: '6' }] },
    { label: 'Các bước giải quyết', values: [{ text: 'Nộp hồ sơ: trong ngày' }, { text: 'Nhận kết quả' }] },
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
  // A note is shown as one, so marking a row as a note shows up as a change on the comparison screen.
  assert.equal(valueText('documentsRequired', [{ name: 'Tờ khai' }, { name: 'Không được ủy quyền', 'x:kind': 'note' }]), 'Tờ khai; Lưu ý: Không được ủy quyền')
  assert.equal(valueText('legislation', ['a/dieu-1', 'b/dieu-2']), 'a/dieu-1, b/dieu-2')
  assert.equal(valueText('x:fields', [{ label: 'Họ tên' }, { label: 'Số trang' }]), '2 trường: Họ tên, Số trang')
  assert.equal(valueText('x:certificateValidityMonths', 12), '12 tháng')
  assert.equal(valueText('x:jurisdiction', 'bat-ky'), 'Nộp ở phường, xã nào cũng được')
  assert.equal(valueText('name', 'Chứng thực'), 'Chứng thực')
  assert.equal(valueText('provider', { name: 'UBND' }), '{"name":"UBND"}')
  assert.equal(valueText('offers', undefined), 'Không có')
  assert.equal(valueText('offers', { price: 'hai nghìn' }), '{"price":"hai nghìn"}')
})
