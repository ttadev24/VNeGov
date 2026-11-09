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
import { STATE_LABEL, STATE_ICON, noteText } from './stepPath.js'

test('each state of a step has its own words and its own icon, so colour is never the only signal', () => {
  const states = ['done', 'now', 'todo', 'stop']
  assert.deepEqual(Object.keys(STATE_LABEL).sort(), [...states].sort())
  assert.equal(new Set(states.map((s) => STATE_LABEL[s])).size, 4)
  assert.equal(new Set(states.map((s) => STATE_ICON[s])).size, 4)
})

test('a note has words only when the case waits for the citizen or was refused', () => {
  assert.equal(noteText('cho-bo-sung'), 'Đang chờ bạn bổ sung')
  assert.equal(noteText('tu-choi'), 'Hồ sơ không được duyệt')
  assert.equal(noteText(null), null)
  assert.equal(noteText('khac'), null)
})
