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
import { busyLabel, ended, started } from './useBusy.js'

test('the busy label stays while any action runs, whichever ends first', () => {
  const save = { label: 'Đang lưu…' }
  const apply = { label: 'Đang áp dụng…' }
  let tasks = started(started([], save), apply)
  assert.equal(busyLabel(tasks), 'Đang áp dụng…', 'the latest action is the one said')
  tasks = ended(tasks, save)
  assert.equal(busyLabel(tasks), 'Đang áp dụng…', 'the save ending first does not clear the apply')
  tasks = ended(tasks, apply)
  assert.equal(busyLabel(tasks), '')
})

test('two actions with the same label are still counted apart', () => {
  const a = { label: 'Đang lưu…' }
  const b = { label: 'Đang lưu…' }
  const tasks = ended(started(started([], a), b), a)
  assert.equal(busyLabel(tasks), 'Đang lưu…')
  assert.equal(busyLabel(ended(tasks, b)), '')
})
