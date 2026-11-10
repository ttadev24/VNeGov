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
import { BO_NO_FLOW, BO_ROLE, BO_STORE_BANNER, BO_WORKSHOP_BANNER, LAW_UPDATE_SO_BANNER, SO_ROLE, lawUpdateAccess, workshopAccess } from './roles.js'

// Same cases as app/server/routes/roles.test.js: change both together.
const ACCESS_CASES = [[['designer'], 'so'], [['designer-bo'], 'bo'], [['designer', 'designer-bo'], 'so'], [['citizen'], null], [[], null]]

test('workshopAccess gives the same answer as the server guards for every role set', () => {
  for (const [roles, access] of ACCESS_CASES) assert.equal(workshopAccess(roles), access, JSON.stringify(roles))
})

test('workshopAccess is null when the roles are missing or not a list', () => {
  for (const roles of [undefined, null, 'designer', 'designer-bo', { designer: true }]) assert.equal(workshopAccess(roles), null, String(roles))
})

test('the role names are the ones the server uses', () => {
  assert.equal(SO_ROLE, 'designer')
  assert.equal(BO_ROLE, 'designer-bo')
})

test('the two banners say what the Bộ role can and cannot do', () => {
  assert.equal(BO_WORKSHOP_BANNER, 'Bạn xem Xưởng với vai Bộ: chỉ xem và chạy thử, không lưu hay xuất bản.')
  assert.equal(BO_STORE_BANNER, 'Bạn xem Kho với vai Bộ: chỉ xem và so sánh gói, không cài, lấy về, nâng cấp hay sửa nguồn.')
  assert.equal(BO_NO_FLOW, 'Thủ tục này chưa có luồng; người của Sở cần lưu nháp trước')
})

// The server's boOnly lets every holder of designer-bo write a law update, even one who is also Sở (routes/roles.test.js).
const LAW_UPDATE_CASES = [[['designer'], 'so'], [['designer-bo'], 'bo'], [['designer', 'designer-bo'], 'bo'], [['citizen'], null], [[], null]]

test('lawUpdateAccess writes exactly where boOnly lets the role through', () => {
  for (const [roles, access] of LAW_UPDATE_CASES) assert.equal(lawUpdateAccess(roles), access, JSON.stringify(roles))
  for (const roles of [undefined, null, 'designer-bo', { 'designer-bo': true }]) assert.equal(lawUpdateAccess(roles), null, String(roles))
})

test('the Sở banner of the law update page says who approves and publishes', () => {
  assert.equal(LAW_UPDATE_SO_BANNER, 'Bạn xem bản cập nhật với vai Sở: Bộ là người duyệt và phát hành.')
})
