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
import { AUTH_WAIT_MS, shellView } from './shellView.js'

test('nothing is drawn before the large-text flag and the viewed day are read, in either group', () => {
  assert.equal(shellView({ group: 'public', local: false, auth: 'ready' }), 'blank')
  assert.equal(shellView({ group: 'so', local: false, auth: 'ready' }), 'blank')
})

test('the citizen pages never wait for the login service, and draw when it is down', () => {
  for (const auth of ['starting', 'ready', 'failed']) assert.equal(shellView({ group: 'public', local: true, auth }), 'page', auth)
})

test('the pages of the Sở wait for the login, then draw, or say the login service is down', () => {
  assert.equal(shellView({ group: 'so', local: true, auth: 'starting' }), 'blank')
  assert.equal(shellView({ group: 'so', local: true, auth: 'ready' }), 'page')
  assert.equal(shellView({ group: 'so', local: true, auth: 'failed' }), 'error')
})

test('a login check that never settles counts as failed after a bounded wait', () => {
  assert.ok(AUTH_WAIT_MS >= 5000 && AUTH_WAIT_MS <= 30_000)
})
