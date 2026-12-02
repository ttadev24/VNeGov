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
import { CV, LD, cvOnly, ldOnly, staffAny } from './roles.js'

const as = (...roles) => ({ user: { roles } })
const refusal = async (guard, req) => {
  try {
    await guard(req)
  } catch (e) {
    return e
  }
  return null
}

test('cvOnly rejects lanh-dao-so', async () => {
  const e = await refusal(cvOnly, as(LD))
  assert.equal(e.status, 403)
  assert.equal(e.message, 'Tài khoản không có quyền này')
  assert.equal(await refusal(cvOnly, as(CV)), null)
})

test('ldOnly rejects chuyen-vien-so', async () => {
  const e = await refusal(ldOnly, as(CV))
  assert.equal(e.status, 403)
  assert.equal(e.message, 'Tài khoản không có quyền này')
  assert.equal(await refusal(ldOnly, as(LD)), null)
})

test('staffAny accepts both and rejects a token without roles', async () => {
  assert.equal(await refusal(staffAny, as(CV)), null)
  assert.equal(await refusal(staffAny, as(LD)), null)
  for (const req of [as(), as('default-roles-vnegov'), { user: {} }]) assert.equal((await refusal(staffAny, req)).status, 403)
})

test('the role names are the realm role names', () => {
  assert.equal(CV, 'chuyen-vien-so')
  assert.equal(LD, 'lanh-dao-so')
})
