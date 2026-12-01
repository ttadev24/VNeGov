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
import { countsFrom } from './soCounts.js'

const questions = [{ status: 'moi' }, { status: 'lam-ro' }, { status: 'dang-soan' }, { status: 'cho-dan' }, { status: 'cho-duyet' }]

test('the queue badge counts the officer own work, the clarification stage included, not what waits for the citizen or the leader', () => {
  assert.deepEqual(countsFrom(questions, null), { '/so/hang-viec': 3 })
})

test('the approval badge adds answers and drafts, and only for someone who can see them', () => {
  assert.deepEqual(countsFrom(questions, { answers: [{}, {}], drafts: [{}] }), { '/so/hang-viec': 3, '/so/duyet': 3 })
})
