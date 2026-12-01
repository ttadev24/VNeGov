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
import { expiryOf, validityAnswer, expiredIssues, VALIDITY_NOTE } from './paperValidity.js'
import { catalogOf } from './paperCatalog.js'

// 16/11/2026 at 20:00 in Hà Nội is still the 16th there, while UTC is already past 13:00: the day is the Vietnamese one.
const NOW = new Date('2026-11-16T13:00:00Z')
const card = (expiresAt) => ({ docType: 'can-cuoc', fields: [{ id: 'holderName', value: 'A' }, ...(expiresAt === undefined ? [] : [{ id: 'expiresAt', value: expiresAt }])] })

test('expiryOf compares the printed date with today in Vietnam; the day itself still counts', () => {
  assert.deepEqual(expiryOf(card('15/03/2031'), NOW), { state: 'valid', label: 'Có giá trị đến', date: '15/03/2031', today: '16/11/2026' })
  assert.equal(expiryOf(card('16/11/2026'), NOW).state, 'valid')
  assert.equal(expiryOf(card('15/11/2026'), NOW).state, 'expired')
  assert.equal(expiryOf(card('ngày 15 tháng 3 năm 2021'), NOW).date, '15/03/2021')
  assert.equal(expiryOf(card('16/11/2026'), new Date('2026-11-16T17:30:00Z')).state, 'expired', 'past midnight in Vietnam it is the 17th')
})

test('expiryOf tells a type that prints no expiry from one whose expiry was not read, unreadable or without limit', () => {
  assert.equal(expiryOf({ docType: 'van-bang', fields: [{ id: 'holderName', value: 'A' }] }, NOW).state, 'not-printed')
  for (const docType of ['giay-khai-sinh', 'giay-chung-nhan-ket-hon', 'giay-chung-nhan-quyen-su-dung-dat']) assert.equal(expiryOf({ docType, fields: [] }, NOW).state, 'not-printed', docType)
  // A term set by law or counted from the day of issue is not printed as a date: the server cannot say, the corpus may.
  for (const docType of ['xac-nhan-hon-nhan-cu', 'xac-nhan-cu-tru', 'so-ho-khau', 'to-khai-1.004873']) assert.equal(expiryOf({ docType, fields: [] }, NOW).state, 'unknown', docType)
  assert.equal(expiryOf(card(), NOW).state, 'not-read')
  assert.equal(expiryOf(card('  '), NOW).state, 'not-read')
  assert.equal(expiryOf(card('Không thời hạn'), NOW).state, 'no-limit')
  assert.equal(expiryOf(card('15/13/2031'), NOW).state, 'unreadable')
  assert.equal(expiryOf({ docType: 'the-bao-hiem-y-te', fields: [{ id: 'expiresAt', value: '31/12/2026' }] }, NOW).label, 'Giá trị sử dụng đến')
})

test('expiryOf finds a generic paper\'s expiry by its printed label', () => {
  const generic = (label, value) => ({ docType: 'giay-to-khac', name: 'Giấy phép', fields: [{ id: 'f1', label: 'Số', value: '12' }, { id: 'f2', label, value }] })
  assert.deepEqual(expiryOf(generic('Giấy phép có giá trị đến', '01/01/2020'), NOW), { state: 'expired', label: 'Giấy phép có giá trị đến', date: '01/01/2020', today: '16/11/2026' })
  assert.equal(expiryOf(generic('Ngày hết hạn', '01/01/2030'), NOW).state, 'valid')
  assert.equal(expiryOf(generic('Hiệu lực đến', '01/01/2030'), NOW).state, 'valid')
  for (const label of ['Hạn sử dụng', 'Giá trị đến ngày', 'Thời hạn', 'Có giá trị tới', 'Hết hiệu lực ngày']) assert.equal(expiryOf(generic(label, '01/01/2020'), NOW).state, 'expired', label)
  assert.equal(expiryOf(generic('Ngày cấp', '01/01/2030'), NOW).state, 'unknown', 'no expiry line found is not "prints none"')
})

test('validityAnswer says per paper what is printed and ends with what the server does not decide', () => {
  const text = validityAnswer([
    { name: 'Căn cước/Căn cước công dân', ...card('15/03/2031') },
    { name: 'Hộ chiếu', docType: 'ho-chieu', fields: [{ id: 'expiresAt', label: 'Có giá trị đến', value: '15/03/2021' }] },
    { name: 'Bằng tốt nghiệp/Văn bằng', docType: 'van-bang', fields: [] },
  ], NOW)
  assert.match(text, /^Căn cước\/Căn cước công dân: trên giấy ghi Có giá trị đến 15\/03\/2031, hôm nay 16\/11\/2026 vẫn còn hạn\./)
  assert.match(text, /Hộ chiếu: trên giấy ghi Có giá trị đến 15\/03\/2021, nay đã quá ngày đó nên giấy đã hết hạn\./)
  assert.match(text, /Bằng tốt nghiệp\/Văn bằng: trên giấy không ghi thời hạn sử dụng\./)
  assert.ok(text.endsWith(VALIDITY_NOTE))
  assert.doesNotMatch(text, /hợp lệ|đầy đủ/)
})

test('validityAnswer answers only the papers it can, and nothing when it can answer none', () => {
  const status = { name: 'Giấy xác nhận tình trạng hôn nhân đã cấp', docType: 'xac-nhan-hon-nhan-cu', fields: [] }
  assert.equal(validityAnswer([status], NOW), null)
  const mixed = validityAnswer([status, { name: 'Căn cước/Căn cước công dân', ...card('15/03/2031') }], NOW)
  assert.match(mixed, /^Căn cước\/Căn cước công dân: /)
  assert.doesNotMatch(mixed, /tình trạng hôn nhân/)
})

test('expiryOf reads a date standing inside the value, or in ISO form', () => {
  assert.equal(expiryOf(card('Có giá trị đến 14/03/2030'), NOW).date, '14/03/2030')
  assert.equal(expiryOf(card('2030-03-14'), NOW).date, '14/03/2030')
  assert.equal(expiryOf(card('đến ngày 14 tháng 3 năm 2030'), NOW).date, '14/03/2030')
})

test('validityAnswer hides a number in a generic paper\'s printed title or label', () => {
  const text = validityAnswer([{ name: 'Giấy phép số 079123456789', docType: 'giay-to-khac', fields: [{ id: 'f1', label: 'Có giá trị đến (số 079123456789)', value: '01/01/2030' }] }], NOW)
  assert.doesNotMatch(text, /079123456789/)
  assert.match(text, /01\/01\/2030/)
})

test('validityAnswer never echoes a value other than a date', () => {
  const text = validityAnswer([{ name: 'Căn cước/Căn cước công dân', docType: 'can-cuoc', fields: [{ id: 'id_number', value: '079185001234' }, { id: 'expiresAt', value: 'hạn 079185001234' }] }], NOW)
  assert.doesNotMatch(text, /079185001234/)
  assert.match(text, /chưa đọc được ngày/)
  assert.match(validityAnswer([{ name: 'Căn cước/Căn cước công dân', ...card() }], NOW), /chưa đọc được dòng Có giá trị đến/)
  assert.match(validityAnswer([{ name: 'Căn cước/Căn cước công dân', ...card('Không thời hạn') }], NOW), /ghi không thời hạn/)
})

test('expiredIssues warns about a paper whose printed expiry is before today, and nothing else', () => {
  const catalog = catalogOf([])
  const issues = expiredIssues([{ source: 'anh-1', ...card('15/03/2021') }, { source: 'anh-2', ...card('15/03/2031') }, { source: 'anh-3', ...card('Không thời hạn') }], catalog, NOW)
  assert.deepEqual(issues, [{ kind: 'expired', source: 'anh-1', docType: 'can-cuoc', fieldId: 'expiresAt', label: 'Có giá trị đến', text: 'Căn cước chỉ có giá trị đến 15/03/2021, nay đã hết hạn.' }])
  const generic = { source: 'anh-4', docType: 'giay-to-khac', name: 'Giấy phép kinh doanh', fields: [{ id: 'f1', label: 'Có giá trị đến', value: '01/01/2020' }] }
  assert.equal(expiredIssues([generic], catalog, NOW)[0].text, 'Giấy phép kinh doanh chỉ có giá trị đến 01/01/2020, nay đã hết hạn.')
})
