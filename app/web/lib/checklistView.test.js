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
import { citeHref, citeLabel, progressText, sourceText, withConfirmed } from './checklistView.js'

const sheet = () => ({
  items: [
    { key: 'to-khai', docType: 'to-khai', required: 'yes', status: 'missing' },
    { key: 'can-cuoc', docType: 'can-cuoc', required: 'yes', status: 'have', source: 'anh-1' },
    { key: 'cu-tru', docType: 'xac-nhan-cu-tru', required: 'maybe', status: 'maybe' },
    { key: 'khac', docType: null, required: 'yes', status: 'missing' },
  ],
  requiredDone: 1,
  requiredTotal: 3,
})

test('withConfirmed ticks the item of a downloaded declaration and recounts', () => {
  const view = withConfirmed(sheet(), [{ docType: 'to-khai', source: 'tai-xuong' }])
  assert.equal(view.items[0].status, 'have')
  assert.equal(view.items[0].source, 'tai-xuong')
  assert.equal(view.requiredDone, 2)
  assert.equal(view.requiredTotal, 3)
})

test('withConfirmed keeps what the server already ticked and leaves papers that match nothing', () => {
  const view = withConfirmed(sheet(), [{ docType: 'can-cuoc', source: 'anh-9' }, { docType: 'giay-lạ', source: 'anh-3' }])
  assert.equal(view.items[1].source, 'anh-1')
  assert.equal(view.items[3].status, 'missing')
  assert.equal(view.requiredDone, 1)
})

test('withConfirmed does not change the sheet it was given', () => {
  const original = sheet()
  withConfirmed(original, [{ docType: 'to-khai', source: 'tai-xuong' }])
  assert.equal(original.items[0].status, 'missing')
})

test('sourceText names the photo or the download', () => {
  assert.equal(sourceText('anh-2'), 'Đọc từ ảnh 2')
  assert.equal(sourceText('tai-xuong'), 'Tải từ phiếu này')
  assert.equal(sourceText(undefined), '')
})

test('citeLabel and citeHref turn an article slug into a label and a link', () => {
  assert.equal(citeLabel('nd-123-2015/dieu-22'), 'ND-123-2015, Điều 22')
  assert.equal(citeLabel('nq-18-2026-hdnd-hcm/phu-luc'), 'NQ-18-2026-HDND-HCM, Phụ lục')
  assert.equal(citeHref('nd-123-2015/dieu-22'), '/id/law/nd-123-2015/dieu-22')
})

test('progressText says how many required papers are in', () => {
  assert.equal(progressText({ requiredDone: 1, requiredTotal: 3 }), 'Đã có 1 trên 3 giấy bắt buộc')
  assert.equal(progressText({ requiredDone: 3, requiredTotal: 3 }), 'Đủ 3 giấy bắt buộc')
  assert.equal(progressText({ requiredDone: 0, requiredTotal: 0 }), 'Không có giấy bắt buộc')
})
