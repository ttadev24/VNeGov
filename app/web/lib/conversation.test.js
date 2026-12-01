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
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { isDontKnow, isGreeting } from './conversation.js'

// The same cases as app/server/conversation.test.js: the browser must read a turn as the server does.
const cases = JSON.parse(readFileSync(new URL('../../test-fixtures/conversation-cases.json', import.meta.url), 'utf8'))

test('greetings and dont-know replies are read as the server reads them', () => {
  for (const [name, fn] of Object.entries({ isGreeting, isDontKnow })) {
    for (const t of cases[name].true) assert.equal(fn(t), true, `${name}(${JSON.stringify(t)})`)
    for (const t of cases[name].false) assert.equal(fn(t), false, `${name}(${JSON.stringify(t)})`)
  }
})
