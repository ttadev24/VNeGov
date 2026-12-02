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
import { readFileSync } from 'node:fs'
import { withKeptOption } from '../web/lib/ruleEdit.js'
import { adoptOptions } from '../server/recheck.js'

// The two ends of one value: the officer's page keeps an option, and the re-check reads the saved rule set. Neither side may
// import the other, so the test that joins them lives here.
const rules = JSON.parse(readFileSync(new URL('../data/rules/1.004873.json', import.meta.url), 'utf8'))
const QID = '3f2c1b8e-0000-4000-8000-000000000001'
const FACT = 'tinh-trang-truoc'
const CASE = 'Chúng tôi hoà giải tại toà'

test('an option kept on the officer\'s page is the one the re-check adopts', () => {
  // The group of proposals as the page holds it, kept through the function the page's «Giữ lựa chọn» runs.
  const group = { source: 'HD-AAAA-BBBB', option: { fact: FACT, value: 'hoa-giai', label: 'Hoà giải tại toà', from: QID } }
  const { ruleSet, origin } = withKeptOption(rules, group)
  const saved = JSON.parse(JSON.stringify(ruleSet))
  assert.deepEqual(adoptOptions({ facts: {}, others: { [FACT]: CASE } }, saved, [QID]), { facts: { [FACT]: 'hoa-giai' }, others: {} })
  assert.deepEqual(origin, { [QID]: 'HD-AAAA-BBBB' })
})
