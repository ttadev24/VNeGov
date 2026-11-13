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
import { citeHref, citeLabel, deadlineText, progressText, sourceText } from './checklistView.js'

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
