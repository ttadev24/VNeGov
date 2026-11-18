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
import { spanText } from './workflowSource.js'

const lines = [{ n: 1, text: 'Bước một' }, { n: 2, text: 'Thẩm định | 03 giờ' }, { n: 3, text: 'Trả kết quả' }]

test('the span is the stored lines from..to, rows joined by " | "; no span or no document gives an empty text', () => {
  assert.equal(spanText(lines, 2, 3), 'Thẩm định | 03 giờ | Trả kết quả')
  assert.equal(spanText(lines, 1, null), 'Bước một')
  assert.equal(spanText(lines, null, null), '')
  assert.equal(spanText(undefined, 1, 1), '')
})
