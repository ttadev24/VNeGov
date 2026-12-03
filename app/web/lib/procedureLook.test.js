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
import { fold, groupsOf, matches, procedureLook, sorted } from './procedureLook.js'

test('a procedure gets the icon and tint of its subject', () => {
  assert.deepEqual(procedureLook('Đăng ký khai sinh'), { icon: 'Baby', tone: 'blue' })
  assert.deepEqual(procedureLook('Đăng ký kết hôn'), { icon: 'Heart', tone: 'pink' })
  assert.deepEqual(procedureLook('Cấp Giấy xác nhận tình trạng hôn nhân'), { icon: 'UsersThree', tone: 'purple' })
  assert.deepEqual(procedureLook('Cấp bản sao trích lục hộ tịch'), { icon: 'Copy', tone: 'amber' })
})

test('the first rule wins, and a name no rule knows gets a document', () => {
  assert.deepEqual(procedureLook('Chứng thực bản sao từ bản chính'), { icon: 'Stamp', tone: 'green' })
  assert.deepEqual(procedureLook('Thủ tục khác'), { icon: 'FileText', tone: 'blue' })
  assert.deepEqual(procedureLook(), { icon: 'FileText', tone: 'blue' })
})

test('a procedure falls in its subject group and in the group of where its papers are filed', () => {
  assert.deepEqual(groupsOf({ name: 'Đăng ký kết hôn', jurisdiction: 'noi-cu-tru' }), ['ho-tich', 'noi-cu-tru'])
  assert.deepEqual(groupsOf({ name: 'Chứng thực bản sao từ bản chính', jurisdiction: 'bat-ky' }), ['chung-thuc', 'bat-ky'])
  assert.deepEqual(groupsOf({ name: 'Thủ tục khác' }), [])
})

test('the search ignores marks and case, and finds a code', () => {
  assert.equal(fold('Đăng Ký KẾT HÔN'), 'dang ky ket hon')
  const s = { name: 'Đăng ký kết hôn', code: '1.000894' }
  assert.equal(matches(s, 'ket hon'), true)
  assert.equal(matches(s, '1.0008'), true)
  assert.equal(matches(s, 'khai sinh'), false)
  assert.equal(matches(s, '  '), true)
})

test('the list sorts by name in Vietnamese order or by code, and keeps its order by default', () => {
  const list = [{ name: 'Đăng ký kết hôn', code: '1.2' }, { name: 'Chứng thực', code: '2.1' }, { name: 'Cấp giấy', code: '1.1' }]
  assert.deepEqual(sorted(list, 'ten').map((s) => s.name), ['Cấp giấy', 'Chứng thực', 'Đăng ký kết hôn'])
  assert.deepEqual(sorted(list, 'ma').map((s) => s.code), ['1.1', '1.2', '2.1'])
  assert.equal(sorted(list, 'mac-dinh'), list)
})
