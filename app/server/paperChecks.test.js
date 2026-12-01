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
import { readFileSync, readdirSync } from 'node:fs'
import { paperCatalog } from './paperCatalog.js'
import { buildAreaIndex } from './areas.js'
import { fieldIssues, sameHolder, crossCheck, oldPlaces, procedureCandidates } from './paperChecks.js'

const read = (path) => JSON.parse(readFileSync(new URL(`../data/${path}`, import.meta.url), 'utf8'))
const docTypes = read('doc-types.json')
const services = readdirSync(new URL('../data/services/', import.meta.url)).filter((f) => f.endsWith('.jsonld')).map((f) => read(`services/${f}`))
const catalog = paperCatalog(docTypes, services, ['1.004873'])

const f = (id, value, checked = true) => ({ id, value, checked })
const reading = (source, docType, fields) => ({ source, docType, fields })
const formFields = [f('holderName', 'TRẦN THỊ BÍCH PHƯỢNG'), f('holderBirthDate', '14/03/1985'), f('id_number', '079185001234'), f('purpose', 'Đăng ký kết hôn')]

test('fieldIssues flags 30/02/2020 and an 11-digit id number', () => {
  const issues = fieldIssues(reading('anh-1', 'can-cuoc', [f('holderName', 'A'), f('id_number', '0791850012 3'), f('issuedAt', '30/02/2020')]), catalog)
  assert.deepEqual(issues.map((i) => [i.kind, i.fieldId, i.source, i.docType]), [['format', 'id_number', 'anh-1', 'can-cuoc'], ['format', 'issuedAt', 'anh-1', 'can-cuoc']])
  assert.ok(issues.every((i) => i.label && i.text))
  assert.deepEqual(fieldIssues(reading('anh-1', 'can-cuoc', [f('id_number', '079 185 001 234'), f('issuedAt', '29/02/2020')]), catalog), [], '2020 is a leap year and spaces in the id number are ignored')
  assert.deepEqual(fieldIssues(reading('anh-1', 'can-cuoc', [f('issuedAt', '29/02/2021')]), catalog).map((i) => i.fieldId), ['issuedAt'])
})

test('fieldIssues checks every field the catalogue types as a date, and no expiry, which may read "Không thời hạn"', () => {
  const issues = fieldIssues(reading('anh-1', 'ho-chieu', [f('holderBirthDate', '31/04/1990'), f('issuedAt', '2020'), f('expiresAt', 'Không thời hạn')]), catalog)
  assert.deepEqual(issues.map((i) => i.fieldId), ['holderBirthDate', 'issuedAt'])
  assert.deepEqual(fieldIssues(reading('anh-1', 'giay-chung-tu', [f('deathDate', '30/02/2023')]), catalog).map((i) => i.fieldId), ['deathDate'])
  assert.deepEqual(fieldIssues(reading('anh-1', 'van-bang', [f('graduationYear', '2008'), f('issuedAt', '15/07/2008')]), catalog), [], 'a year alone is no date field')
  const dates = docTypes.flatMap((t) => t.fields.filter((d) => d.type === 'date').map((d) => d.id))
  assert.ok(dates.includes('holderBirthDate') && dates.includes('issuedAt'), 'the old date fields are typed in the catalogue too')
  assert.ok(!dates.includes('expiresAt'))
})

test('the catalogue keeps every old field id and reads both sides of a căn cước', () => {
  const ids = (code) => docTypes.find((t) => t.code === code).fields.map((d) => d.id)
  const old = {
    'can-cuoc': ['holderName', 'id_number', 'holderBirthDate', 'issuedAt'], 'quyet-dinh-ly-hon': ['issuer', 'number', 'issuedAt', 'partyName'],
    'giay-chung-tu': ['issuer', 'number', 'issuedAt', 'deceasedName'], 'giay-khai-sinh': ['holderName', 'holderBirthDate', 'number', 'issuer'],
    'giay-chung-nhan-ket-hon': ['husbandName', 'wifeName', 'number', 'issuedAt'], 'xac-nhan-cu-tru': ['holderName', 'address', 'issuedAt'],
    'xac-nhan-hon-nhan-cu': ['holderName', 'issuedAt'], 'van-ban-uy-quyen': ['principal', 'agent', 'issuedAt'],
  }
  for (const [code, list] of Object.entries(old)) assert.deepEqual(ids(code).slice(0, list.length), list, code)
  for (const id of ['holderSex', 'nationality', 'hometown', 'residence', 'expiresAt', 'issuer']) assert.ok(ids('can-cuoc').includes(id), id)
  for (const code of ['giay-phep-lai-xe', 'ho-chieu', 'so-ho-khau', 'giay-chung-nhan-quyen-su-dung-dat', 'van-bang', 'the-bao-hiem-y-te']) assert.ok(ids(code).length >= 5, code)
  // /public/papers/reply and /public/ask take at most 20 fields of a paper.
  assert.ok(docTypes.every((t) => t.fields.length <= 20 && new Set(t.fields.map((d) => d.id)).size === t.fields.length))
})

test('fieldIssues flags an empty required field on the 1.004873 form', () => {
  const issues = fieldIssues(reading('anh-1', 'to-khai-1.004873', formFields.filter((x) => x.id !== 'id_number').concat(f('purpose_detail', ''))), catalog)
  assert.deepEqual(issues.map((i) => [i.kind, i.fieldId, i.label]), [['missing', 'id_number', 'Số định danh cá nhân']])
  const none = fieldIssues(reading('anh-1', 'to-khai-1.004873', [f('holderName', 'A')]), catalog)
  assert.deepEqual(none.filter((i) => i.kind === 'missing').map((i) => i.fieldId), ['holderBirthDate', 'id_number', 'purpose'])
})

test('fieldIssues says nothing about a complete, well-formed form', () => {
  assert.deepEqual(fieldIssues(reading('anh-1', 'to-khai-1.004873', formFields), catalog), [])
  assert.deepEqual(fieldIssues(reading('anh-1', 'giay-khai-sinh', [f('holderName', 'A')]), catalog), [], 'a paper that is not a form has no required fields')
  assert.deepEqual(fieldIssues(reading('anh-1', 'khong-co', [f('x', 'y')]), catalog), [])
})

test('sameHolder tells same, near and different apart', () => {
  assert.equal(sameHolder('  Trần Thị Bích Phượng ', 'TRẦN THỊ BÍCH PHƯỢNG'), 'same')
  assert.equal(sameHolder('TRẦN THỊ BÍCH PHƯỢNG', 'TRAN THI BICH PHUONG'), 'near')
  assert.equal(sameHolder('NGUYỄN VĂN AN', 'NGUYỄN VĂN ÂN'), 'near')
  assert.equal(sameHolder('NGUYỄN VĂN HÙNG', 'NGUYỄN VĂN HÙNH'), 'near')
  assert.equal(sameHolder('NGUYỄN VĂN HÙNG', 'TRẦN THỊ BÍCH PHƯỢNG'), 'different')
  assert.equal(sameHolder('NGUYỄN VĂN HÙNG', ''), 'different')
})

test('crossCheck flags a different birth date for the same name', () => {
  const out = crossCheck([
    reading('anh-1', 'can-cuoc', [f('holderName', 'TRẦN THỊ BÍCH PHƯỢNG'), f('holderBirthDate', '14/03/1985')]),
    reading('anh-2', 'giay-khai-sinh', [f('holderName', 'TRẦN THỊ BÍCH PHƯỢNG'), f('holderBirthDate', '14/03/1986', false)]),
  ])
  assert.equal(out.length, 1)
  assert.equal(out[0].fieldId, 'holderBirthDate')
  assert.deepEqual(out[0].a, { source: 'anh-1', docType: 'can-cuoc', value: '14/03/1985' })
  assert.deepEqual(out[0].b, { source: 'anh-2', docType: 'giay-khai-sinh', value: '14/03/1986' })
  assert.equal(out[0].unchecked, true)
  assert.ok(out[0].text.endsWith(' (cần kiểm lại ảnh)'))
  const checked = crossCheck([
    reading('anh-1', 'can-cuoc', [f('holderName', 'A B'), f('holderBirthDate', '5/3/1985')]),
    reading('anh-2', 'giay-khai-sinh', [f('holderName', 'a b'), f('holderBirthDate', '05/03/1985')]),
  ])
  assert.deepEqual(checked, [], 'the same date written two ways is no mismatch')
  const sure = crossCheck([
    reading('anh-1', 'can-cuoc', [f('holderName', 'A B'), f('holderBirthDate', '01/01/1985')]),
    reading('anh-2', 'giay-khai-sinh', [f('holderName', 'A B'), f('holderBirthDate', '01/01/1986')]),
  ])
  assert.equal(sure[0].unchecked, false)
  assert.ok(!sure[0].text.includes('cần kiểm lại ảnh'))
})

test('crossCheck flags Phượng against Phuong as near', () => {
  const out = crossCheck([
    reading('anh-1', 'can-cuoc', [f('holderName', 'TRẦN THỊ BÍCH PHƯỢNG'), f('holderBirthDate', '14/03/1985')]),
    reading('anh-2', 'giay-khai-sinh', [f('holderName', 'TRẦN THỊ BÍCH PHUONG'), f('holderBirthDate', '14/03/1985')]),
  ])
  assert.deepEqual(out.map((m) => m.fieldId), ['holderName'])
  assert.deepEqual([out[0].a.value, out[0].b.value], ['TRẦN THỊ BÍCH PHƯỢNG', 'TRẦN THỊ BÍCH PHUONG'])
  assert.equal(out[0].unchecked, false)
})

test('crossCheck takes the name and birth date of a generic paper from its "Họ và tên" and "Ngày sinh" labels', () => {
  const generic = (fields) => ({ source: 'anh-2', docType: 'giay-to-khac', name: 'Bằng tốt nghiệp', fields })
  const out = crossCheck([
    reading('anh-1', 'can-cuoc', [f('holderName', 'TRẦN THỊ BÍCH PHƯỢNG'), f('holderBirthDate', '14/03/1985')]),
    generic([{ id: 'f1', label: 'Họ và tên', value: 'TRAN THI BICH PHUONG', checked: true }, { id: 'f2', label: 'ngày sinh', value: '15/03/1985', checked: true }]),
  ])
  assert.deepEqual(out.map((m) => [m.fieldId, m.b.source, m.b.docType]), [['holderName', 'anh-2', 'giay-to-khac'], ['holderBirthDate', 'anh-2', 'giay-to-khac']])
  const other = crossCheck([
    reading('anh-1', 'can-cuoc', [f('holderName', 'TRẦN THỊ BÍCH PHƯỢNG')]),
    generic([{ id: 'f1', label: 'Họ tên người nộp', value: 'TRAN THI BICH PHUONG', checked: true }, { id: 'f2', label: 'Họ tên', value: 'TRẦN THỊ BÍCH PHƯỢNG', checked: true }]),
  ])
  assert.deepEqual(other, [], 'only a label that is the holder\'s name counts, "Họ tên" matching exactly')
  assert.deepEqual(fieldIssues(generic([{ id: 'f1', label: 'Ngày cấp', value: 'ngày 05 tháng 3 năm 2024', checked: true }]), catalog), [], 'a generic paper has no format rules')
})

test('crossCheck says nothing for a parent and a child', () => {
  assert.deepEqual(crossCheck([
    reading('anh-1', 'can-cuoc', [f('holderName', 'TRẦN VĂN HÙNG'), f('holderBirthDate', '01/01/1960')]),
    reading('anh-2', 'giay-khai-sinh', [f('holderName', 'TRẦN THỊ BÍCH PHƯỢNG'), f('holderBirthDate', '14/03/1985')]),
  ]), [])
})

test('crossCheck compares a spouse on a marriage certificate and never a paper with itself', () => {
  const out = crossCheck([
    reading('anh-1', 'can-cuoc', [f('holderName', 'LÊ THỊ HOA')]),
    reading('anh-2', 'giay-chung-nhan-ket-hon', [f('husbandName', 'NGUYỄN VĂN AN'), f('wifeName', 'LÊ THỊ HOÀ')]),
  ])
  assert.deepEqual(out.map((m) => [m.fieldId, m.b.value]), [['holderName', 'LÊ THỊ HOÀ']])
  assert.deepEqual(crossCheck([reading('anh-1', 'giay-chung-nhan-ket-hon', [f('husbandName', 'AN'), f('wifeName', 'AN')])]), [])
})

const csv = (file) => readFileSync(new URL(`../data/${file}`, import.meta.url), 'utf8').trim().split('\n').slice(1).map((l) => l.split(','))
const hcm = csv('areas-hcm.csv')
const index = buildAreaIndex(
  hcm.map((r) => ({ code: r[0], name: r[1], district: r[2], province: r[3], new_code: r[4], is_default: r[7] === 'true' })),
  [...new Map(hcm.map((r) => [r[4], { code: r[4], name: r[5] }])).values()],
  csv('areas-vn-names.csv').map(([name, province]) => ({ name, province })))

test('oldPlaces labels Phường Bến Nghé, Quận 1 as now Phường Sài Gòn', () => {
  const rs = [
    reading('anh-1', 'xac-nhan-cu-tru', [f('address', '12 Lê Lợi, Phường Bến Nghé, Quận 1')]),
    reading('anh-2', 'giay-khai-sinh', [f('issuer', 'UBND Phường Bến Nghé, Quận 1'), f('number', '12')]),
  ]
  assert.deepEqual(oldPlaces(rs, index), [{ old: 'Phường Bến Nghé (Quận 1)', now: 'Phường Sài Gòn' }])
  assert.deepEqual(oldPlaces([reading('anh-1', 'can-cuoc', [f('holderName', 'Phường Sài Gòn')])], index).map((p) => p.old), [], 'a new name is not an old place')
  assert.deepEqual(oldPlaces([reading('anh-1', 'can-cuoc', [f('number', 'Bến Nghé')])], index), [])
})

test('oldPlaces does not guess when a name is both a current and a former ward', () => {
  const address = reading('anh-1', 'xac-nhan-cu-tru', [f('address', '12 Lê Lợi, Phường Phú Thọ, TP Hồ Chí Minh')])
  assert.deepEqual(oldPlaces([address], index), [])
})

test('fieldIssues checks the value as the message shows it, without stray punctuation', () => {
  assert.deepEqual(fieldIssues(reading('anh-1', 'can-cuoc', [f('id_number', '079185001234.')]), catalog), [])
  assert.deepEqual(fieldIssues(reading('anh-1', 'can-cuoc', [f('issuedAt', '14/03/2020,')]), catalog), [])
})

test('fieldIssues takes 1-2 digit days and months and the separators / - .', () => {
  for (const date of ['5/3/1985', '14-03-1985', '14.03.1985', '05/03/1985']) {
    assert.deepEqual(fieldIssues(reading('anh-1', 'can-cuoc', [f('holderBirthDate', date)]), catalog), [], date)
  }
  for (const date of ['30/02/2020', '31-04-2020', '14/03/85', '14/13/1985', '0/3/1985']) {
    assert.deepEqual(fieldIssues(reading('anh-1', 'can-cuoc', [f('holderBirthDate', date)]), catalog).map((i) => i.fieldId), ['holderBirthDate'], date)
  }
})

test('fieldIssues takes a date written in words, with a place before it and with or without marks, and still refuses one that does not exist', () => {
  for (const date of ['ngày 15 tháng 6 năm 2025', 'Thái Bình, ngày 20 tháng 09 năm 2019', 'Ngày  5  tháng 3  năm 2024.', 'ngay 15 thang 6 nam 2025', 'TP. Hồ Chí Minh, ngày 01 tháng 01 năm 2000', '15 tháng 06 năm 2008', 'Hà Nội, 15 tháng 6 năm 2025']) {
    assert.deepEqual(fieldIssues(reading('anh-1', 'van-bang', [f('issuedAt', date)]), catalog), [], date)
  }
  for (const date of ['ngày 30 tháng 02 năm 2020', 'ngày 15 tháng 13 năm 2025', 'ngày 15 tháng 6', 'tháng 6 năm 2025', '31 tháng 4 năm 2025', 'ngày15 tháng 6 năm 2025', 'ngày 15 tháng 6 năm 2025 và ngày 1 tháng 1 năm 2026x']) {
    assert.deepEqual(fieldIssues(reading('anh-1', 'van-bang', [f('issuedAt', date)]), catalog).map((i) => i.fieldId), ['issuedAt'], date)
  }
})

test('crossCheck takes a date in words and in figures as the same day', () => {
  const out = crossCheck([
    reading('anh-1', 'can-cuoc', [f('holderName', 'PHAN GIA BẢO'), f('holderBirthDate', '11/02/2007')]),
    reading('anh-2', 'van-bang', [f('holderName', 'PHAN GIA BẢO'), f('holderBirthDate', 'ngày 11 tháng 2 năm 2007')]),
  ])
  assert.deepEqual(out, [])
})

test('crossCheck compares the birth date of a spouse on a marriage certificate', () => {
  const out = crossCheck([
    reading('anh-1', 'can-cuoc', [f('holderName', 'LÊ THỊ HOA'), f('holderBirthDate', '01/02/1990')]),
    reading('anh-2', 'giay-chung-nhan-ket-hon', [f('husbandName', 'NGUYỄN VĂN AN'), f('husbandBirthDate', '01/02/1990'), f('wifeName', 'LÊ THỊ HOA'), f('wifeBirthDate', '02/02/1990')]),
  ])
  assert.deepEqual(out.map((m) => [m.fieldId, m.b.value]), [['holderBirthDate', '02/02/1990']])
})

test('crossCheck reads dates the way fieldIssues does', () => {
  const pair = (a, b) => crossCheck([
    reading('anh-1', 'can-cuoc', [f('holderName', 'A B'), f('holderBirthDate', a)]),
    reading('anh-2', 'giay-khai-sinh', [f('holderName', 'A B'), f('holderBirthDate', b)]),
  ])
  assert.deepEqual(pair('14-03-1985', '14/03/1985'), [])
  assert.deepEqual(pair('14.03.1985', '14/3/1985'), [])
  assert.equal(pair('14-03-1985', '14/03/1986').length, 1)
})

test('procedureCandidates lists 1.004873 for a can-cuoc', () => {
  // 1.004873 requires can-cuoc in app/data/services.
  const out = procedureCandidates([reading('anh-1', 'can-cuoc', [])], services.filter((s) => ['1.004873', '1.000894'].includes(s.identifier)))
  assert.ok(out.some((c) => c.code === '1.004873'))
  assert.deepEqual(Object.keys(out[0]), ['code', 'name'])
  assert.deepEqual(procedureCandidates([reading('anh-1', 'to-khai-1.004873', [])], services).map((c) => c.code), ['1.004873'])
  assert.ok(procedureCandidates([reading('anh-1', 'can-cuoc', [])], services).length <= 5)
  assert.deepEqual(procedureCandidates([reading('anh-1', 'khong-co', [])], services), [])
  assert.deepEqual(procedureCandidates([{ source: 'anh-1', fields: [] }], [{ identifier: 'x', name: 'X', documentsRequired: [{ name: 'n' }] }]), [], 'no docType matches nothing')
})
