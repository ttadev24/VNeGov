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
import { newCode, normalizeCode } from './codes.js'

test('newCode has the prefix and group sizes', () => {
  assert.match(newCode('PCB', [4, 2]), /^PCB-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{2}$/)
  assert.match(newCode('HD', [4, 4]), /^HD-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/)
})

test('normalizes hd 4f9k 2m7q and O for zero', () => {
  assert.equal(normalizeCode('hd 4f9k 2m7q'), 'HD-4F9K-2M7Q')
  assert.equal(normalizeCode(' pcb-7k2q-9m '), 'PCB-7K2Q-9M')
  assert.equal(normalizeCode('PCB-O1LI-9M'), 'PCB-0111-9M')
})

test('rejects a code of the wrong length', () => {
  assert.equal(normalizeCode('PCB-7K2Q-9'), null)
  assert.equal(normalizeCode('HD-4F9K-2M7Q8'), null)
  assert.equal(normalizeCode('XX-7K2Q-9M'), null)
  assert.equal(normalizeCode('PCB-7K2U-9M'), null)
  assert.equal(normalizeCode(42), null)
})
