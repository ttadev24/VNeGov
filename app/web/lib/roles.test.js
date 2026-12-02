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
import { CV_ROLE, LD_ROLE, workshopAccess } from './roles.js'

// Same cases as app/server/roles.test.js: change both together.
const ACCESS_CASES = [[['chuyen-vien-so'], 'cv'], [['lanh-dao-so'], 'ld'], [['chuyen-vien-so', 'lanh-dao-so'], 'cv'], [['default-roles-vnegov'], null], [[], null]]

test('workshopAccess gives the same answer as the server guards for every role set', () => {
  for (const [roles, access] of ACCESS_CASES) assert.equal(workshopAccess(roles), access, JSON.stringify(roles))
})

test('workshopAccess is null when the roles are missing or not a list', () => {
  for (const roles of [undefined, null, 'chuyen-vien-so', 'lanh-dao-so', { 'chuyen-vien-so': true }]) assert.equal(workshopAccess(roles), null, String(roles))
})

test('the role names are the ones the server uses', () => {
  assert.equal(CV_ROLE, 'chuyen-vien-so')
  assert.equal(LD_ROLE, 'lanh-dao-so')
})
