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
import { cellProblem } from './precheckForm.js'

const date = { id: 'd', type: 'date' }
const choice = { id: 'c', type: 'choice', options: ['Đăng ký kết hôn', 'Mục đích khác'] }

test('a blank cell has no problem: it is only empty', () => {
  assert.equal(cellProblem(date, '  '), '')
})

test('a date must exist and be written as day, month, year', () => {
  assert.equal(cellProblem(date, '12/03/1990'), '')
  assert.equal(cellProblem(date, '1.3.1990'), '')
  assert.equal(cellProblem(date, 'ngày 20 tháng 09 năm 2019'), '')
  assert.match(cellProblem(date, '12/0'), /Ngày chưa đúng/)
  assert.match(cellProblem(date, '30/02/2020'), /Ngày chưa đúng/)
})

test('a choice must be one of the options', () => {
  assert.equal(cellProblem(choice, 'Mục đích khác'), '')
  assert.match(cellProblem(choice, 'Khác'), /lựa chọn/)
})

test('text over 200 characters is refused', () => {
  assert.match(cellProblem({ id: 't', type: 'text' }, 'a'.repeat(201)), /200/)
  assert.equal(cellProblem({ id: 't', type: 'text' }, 'a'.repeat(200)), '')
})
