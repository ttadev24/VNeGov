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
import { HIDDEN } from '../server/redact.js'
import { maskedParts } from '../web/lib/precheck.js'

// The two ends of one string: the server writes it where it hides something, and the citizen's page marks it. Neither side may
// import the other, so the test that joins them lives here.
test('the pre-check box marks exactly what the server writes in place of a hidden segment', () => {
  assert.deepEqual(maskedParts(HIDDEN), [{ text: HIDDEN, hidden: true }])
})
