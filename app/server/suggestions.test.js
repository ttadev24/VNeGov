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
import { sampleQuestions } from './suggestions.js'

const catalog = [
  { code: '1.004873', name: 'Cấp Giấy xác nhận tình trạng hôn nhân' },
  { code: '1.001193', name: 'Đăng ký khai sinh' },
  { code: '1.000894', name: 'Đăng ký kết hôn' },
  { code: '2.000815', name: 'Chứng thực bản sao từ bản chính giấy tờ, văn bản do cơ quan có thẩm quyền của Việt Nam cấp' },
  { code: '1.000656', name: 'Đăng ký khai tử' },
]

test('sample questions are built from published procedure names, each with its procedure as source', () => {
  const out = sampleQuestions(catalog)
  assert.equal(out.length, 4)
  for (const s of out) {
    const code = s.source.replace(/^service:/, '')
    const service = catalog.find((c) => c.code === code)
    assert.ok(service, s.source)
    assert.ok(s.question.startsWith(service.name), s.question)
    assert.match(s.question, /\?$/)
  }
  assert.equal(new Set(out.map((s) => s.question)).size, 4)
  assert.deepEqual(out.map((s) => s.question), ['Đăng ký khai tử cần giấy tờ gì?', 'Đăng ký kết hôn mất bao lâu?',
    'Đăng ký khai sinh nộp ở đâu?', 'Cấp Giấy xác nhận tình trạng hôn nhân tốn bao nhiêu tiền?'])
})

test('the shortest names are asked about first, so the questions read naturally', () => {
  assert.ok(!sampleQuestions(catalog).some((s) => s.source === 'service:2.000815'))
})

test('fewer procedures give fewer questions, and rows without a code or name are skipped', () => {
  assert.deepEqual(sampleQuestions([]), [])
  assert.deepEqual(sampleQuestions([{ code: '1.001193', name: 'Đăng ký khai sinh' }, { code: '1.1' }, { name: 'X' }, null]),
    [{ question: 'Đăng ký khai sinh cần giấy tờ gì?', source: 'service:1.001193' }])
})
