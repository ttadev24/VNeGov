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
import { citeHref, citeLabel, deadlineText, expiryText, formButtonText, itemDetail, nextAction, progressText, sourceText } from './checklistView.js'

test('sourceText names the photo or the download', () => {
  assert.equal(sourceText('anh-2'), 'Đọc từ ảnh 2')
  assert.equal(sourceText('tai-xuong'), 'Tải từ phiếu này')
  assert.equal(sourceText('tu-danh-dau'), 'Bạn tự đánh dấu')
  assert.equal(sourceText(undefined), '')
})

test('citeLabel and citeHref turn an article slug into a label and a link', () => {
  assert.equal(citeLabel('nd-123-2015/dieu-22'), 'NĐ 123/2015, Điều 22')
  assert.equal(citeLabel('nq-18-2026-hdnd-hcm/phu-luc'), 'NQ 18/2026, Phụ lục')
  assert.equal(citeHref('nd-123-2015/dieu-22'), '/id/law/nd-123-2015/dieu-22')
})

test('progressText says how many required papers are in', () => {
  assert.equal(progressText({ requiredDone: 1, requiredTotal: 3 }), 'Đã có 1 trên 3 giấy bắt buộc')
  assert.equal(progressText({ requiredDone: 3, requiredTotal: 3 }), 'Đủ 3 giấy bắt buộc')
  assert.equal(progressText({ requiredDone: 0, requiredTotal: 0 }), 'Không có giấy bắt buộc')
})

const LONG_NOTE = 'Giải quyết ngay sau khi nhận đủ giấy tờ (Luật Hộ tịch Điều 18 khoản 2); trường hợp nhận hồ sơ sau 15 giờ mà không giải quyết được ngay thì trả kết quả trong ngày làm việc tiếp theo.'

test('deadlineText: a long legal note goes under the short figure of the duration', () => {
  assert.deepEqual(deadlineText({ iso: 'P1D', text: LONG_NOTE }), { figure: '1 ngày làm việc', note: LONG_NOTE })
  assert.deepEqual(deadlineText({ iso: 'P3D' }), { figure: '3 ngày làm việc', note: '' })
})

test('deadlineText: a short text is the figure itself, up to 40 characters', () => {
  assert.deepEqual(deadlineText({ iso: 'P3D', text: '03 ngày làm việc' }), { figure: '03 ngày làm việc', note: '' })
  const forty = 'x'.repeat(40)
  assert.deepEqual(deadlineText({ iso: 'P1D', text: forty }), { figure: forty, note: '' })
  assert.deepEqual(deadlineText({ iso: 'P1D', text: `${forty}y` }), { figure: '1 ngày làm việc', note: `${forty}y` })
})

test('deadlineText: a duration it cannot read is never shown raw', () => {
  assert.deepEqual(deadlineText({ iso: 'P1M', text: LONG_NOTE }), { figure: '', note: LONG_NOTE })
  assert.deepEqual(deadlineText({ iso: 'P1M' }), { figure: 'Chưa rõ', note: '' })
  assert.deepEqual(deadlineText(undefined), { figure: 'Chưa rõ', note: '' })
  assert.deepEqual(deadlineText({ text: '  ' }), { figure: 'Chưa rõ', note: '' })
})

const FORM = { key: 'to-khai', docType: 'to-khai', status: 'missing' }

test('itemDetail: the form is called prefilled only when confirmed values will fill it', () => {
  assert.equal(itemDetail(FORM, { prefilled: true }), 'Điền sẵn từ thông tin bạn đã xác nhận')
  const blank = itemDetail(FORM, { prefilled: false })
  assert.equal(blank, 'Tờ khai tải về để trống. Chụp giấy tờ của bạn trước thì máy điền sẵn tờ khai.')
  assert.doesNotMatch(itemDetail(FORM), /Điền sẵn từ/)
})

test('itemDetail: the other rows say where the paper came from or its condition; a missing paper says nothing, the chip says it', () => {
  assert.equal(itemDetail({ docType: 'can-cuoc', status: 'have', source: 'anh-1' }), 'Đọc từ ảnh 1')
  assert.equal(itemDetail({ docType: 'to-khai', status: 'have', source: 'tai-xuong' }, { prefilled: false }), 'Tải từ phiếu này')
  assert.equal(itemDetail({ docType: 'xac-nhan-cu-tru', status: 'maybe', condition: 'chỉ khi không khai thác được' }), 'chỉ khi không khai thác được')
  assert.equal(itemDetail({ docType: 'can-cuoc', status: 'missing' }), '')
  assert.equal(itemDetail({ docType: 'can-cuoc', status: 'have', source: 'tu-danh-dau' }), 'Bạn tự đánh dấu')
})

test('formButtonText: "Tải tờ khai" for the blank form, "điền sẵn" only with values', () => {
  assert.equal(formButtonText({ prefilled: false }), 'Tải tờ khai')
  assert.equal(formButtonText({ prefilled: true }), 'Tải tờ khai điền sẵn')
  assert.equal(formButtonText({ prefilled: true, prefilling: true }), 'Đang tạo…')
})

// DESIGN.md section 5, Citation chip: the reader's name of the law, never the slug in capitals.
test('citeLabel names the law from the loaded labels, else in the short form of a decree, circular or resolution', () => {
  const labels = new Map([['luat-ho-tich-2014', 'Luật Hộ tịch 2014']])
  assert.equal(citeLabel('luat-ho-tich-2014/dieu-18', labels), 'Luật Hộ tịch 2014, Điều 18')
  assert.equal(citeLabel('tt-04-2020-btp/phu-luc'), 'TT 04/2020, Phụ lục')
  assert.equal(citeLabel('nd-123-2015'), 'NĐ 123/2015')
  assert.equal(citeLabel('luat-ho-tich-2014/dieu-18'), 'luat-ho-tich-2014, Điều 18')
  assert.equal(citeLabel('nd-123-2015/dieu-22', new Map()), 'NĐ 123/2015, Điều 22')
  for (const slug of ['nd-123-2015/dieu-22', 'luat-ho-tich-2014/dieu-1', 'tt-04-2020-btp']) assert.doesNotMatch(citeLabel(slug), /ND-|[A-Z]{2}-/)
})

const CHAT = '/hoi-dap?dinh-kem=1&thu-tuc=1.000689'

test('nextAction: a warning leads to the chat to photograph the paper again', () => {
  assert.deepEqual(nextAction({ action: 'retake' }, { serviceCode: '1.000689' }), { label: 'Chụp lại giấy tờ', kind: 'link', href: CHAT })
})

test('nextAction: a missing paper that can be photographed has no button on the card', () => {
  assert.equal(nextAction({ action: 'photo' }, { serviceCode: '1.000689' }), null)
})

test('nextAction: the code of the procedure is escaped in the address', () => {
  assert.equal(nextAction({ action: 'retake' }, { serviceCode: 'a b' }).href, '/hoi-dap?dinh-kem=1&thu-tuc=a%20b')
})

test('nextAction: a paper without a category is ticked by hand', () => {
  assert.deepEqual(nextAction({ action: 'tick' }, { serviceCode: '1.000689' }), { label: 'Tôi có sẵn', kind: 'button' })
})

test('nextAction: the form button is the download button, prefilled or busy as it is', () => {
  assert.deepEqual(nextAction({ action: 'form' }, {}), { label: 'Tải tờ khai', kind: 'button' })
  assert.equal(nextAction({ action: 'form' }, { prefilled: true }).label, 'Tải tờ khai điền sẵn')
  assert.equal(nextAction({ action: 'form' }, { prefilled: true, prefilling: true }).label, 'Đang tạo…')
})

test('nextAction: the last step opens the portal', () => {
  assert.deepEqual(nextAction({ action: 'portal' }, { portalUrl: 'https://dichvucong.gov.vn/x' }), { label: 'Nộp trên Cổng Dịch vụ công', kind: 'link', href: 'https://dichvucong.gov.vn/x' })
})

test('nextAction: no action, no button', () => {
  assert.equal(nextAction({ action: null }, { serviceCode: '1.000689' }), null)
  assert.equal(nextAction(undefined, {}), null)
})

test('expiryText: the day the sheet is kept until, on the Vietnamese calendar', () => {
  assert.equal(expiryText('2026-12-16T03:00:00Z'), 'giữ đến 16/12/2026')
  assert.equal(expiryText('2026-12-16T18:00:00Z'), 'giữ đến 17/12/2026')
  assert.equal(expiryText('x'), '')
  assert.equal(expiryText(undefined), '')
})
