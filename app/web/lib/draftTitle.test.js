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
import { draftTitle } from './draftTitle.js'

const precheck = { others: { a: 'Tôi ly hôn ở Hàn Quốc' }, papers: [] }

test('a pre-check question starts with the procedure name, never the words of the citizen', () => {
  const row = { question: 'Cấp Giấy xác nhận tình trạng hôn nhân: Tôi ly hôn ở Hàn Quốc; còn giấy: này?', context: { precheck } }
  assert.equal(draftTitle(row), 'Cấp Giấy xác nhận tình trạng hôn nhân')
})

test('a pre-check question with no procedure name starts empty', () => {
  for (const question of ['Tôi ly hôn ở Hàn Quốc', ': Tôi ly hôn']) assert.equal(draftTitle({ question, context: { precheck } }), '')
})

test('any other question starts with its own words, at most 200 characters', () => {
  assert.equal(draftTitle({ question: 'Nộp ở đâu: phường hay Sở?', context: {} }), 'Nộp ở đâu: phường hay Sở?')
  assert.equal(draftTitle({ question: 'a'.repeat(300) }), 'a'.repeat(200))
  assert.equal(draftTitle({ question: `${'b'.repeat(250)}: x`, context: { precheck } }), 'b'.repeat(200))
})

test('a title starts without the citizen\'s own "tôi"', () => {
  assert.equal(draftTitle({ question: 'Tôi muốn đăng ký nhận cha cho con, người cha đang ở nước ngoài thì làm thế nào?' }), 'Đăng ký nhận cha cho con, người cha đang ở nước ngoài thì làm thế nào?')
  assert.equal(draftTitle({ question: 'Cho tôi hỏi chứng thực bản sao ở đâu?' }), 'Chứng thực bản sao ở đâu?')
  assert.equal(draftTitle({ question: 'Xin hỏi, làm khai sinh cần gì?' }), 'Làm khai sinh cần gì?')
  assert.equal(draftTitle({ question: 'Khai sinh cần gì?' }), 'Khai sinh cần gì?')
})
