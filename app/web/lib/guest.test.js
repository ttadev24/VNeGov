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
import { GUEST_KEY, isGuest, guestLabel, loadGuest, saveGuest, clearGuest, hoursLeft, initOptions, onRefreshError, takeEndedNotice } from './guest.js'

const storage = (init = {}) => {
  const data = { ...init }
  return { getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = String(v) }, removeItem: (k) => { delete data[k] }, data }
}
const broken = { getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') }, removeItem() { throw new Error('blocked') } }
const NOW = new Date('2026-11-10T00:00:00Z')
const session = { token: 'a', refreshToken: 'r', idToken: 'i', expiresAt: '2026-11-10T23:10:00Z' }

test('isGuest and guestLabel follow the server rule', () => {
  assert.equal(isGuest('khach-ab12cd34'), true)
  assert.equal(isGuest('dan.an'), false)
  assert.equal(isGuest(undefined), false)
  assert.equal(guestLabel('khach-ab12cd34'), 'Khách CD34')
})

test('loadGuest returns a valid session and nothing for a broken, expired or blocked one', () => {
  const s = storage()
  saveGuest(session, s)
  assert.deepEqual(loadGuest(s, NOW), session)
  assert.equal(loadGuest(storage({ [GUEST_KEY]: '{not json' }), NOW), null)
  assert.equal(loadGuest(storage({ [GUEST_KEY]: JSON.stringify({ ...session, expiresAt: '2026-11-09T00:00:00Z' }) }), NOW), null)
  assert.equal(loadGuest(storage({ [GUEST_KEY]: JSON.stringify({ token: 'a' }) }), NOW), null)
  assert.equal(loadGuest(broken, NOW), null)
  saveGuest(session, broken)
  clearGuest(broken)
  clearGuest(s)
  assert.equal(loadGuest(s, NOW), null)
})

test('initOptions starts from the saved guest tokens, else with check-sso', () => {
  assert.equal(initOptions(null, 'http://x').onLoad, 'check-sso')
  const opts = initOptions(session, 'http://x')
  assert.equal(opts.onLoad, undefined)
  assert.deepEqual([opts.token, opts.refreshToken, opts.idToken, opts.checkLoginIframe, opts.pkceMethod], ['a', 'r', 'i', false, 'S256'])
})

test('hoursLeft rounds up and never goes below zero', () => {
  assert.equal(hoursLeft('2026-11-10T23:10:00Z', NOW), 24)
  assert.equal(hoursLeft('2026-11-09T00:00:00Z', NOW), 0)
})

test('guest session that cannot refresh is cleared once', () => {
  const s = storage()
  saveGuest(session, s)
  let reloads = 0
  onRefreshError({ refused: true, storage: s, reload: () => { reloads++ } })
  onRefreshError({ refused: true, storage: s, reload: () => { reloads++ } })
  assert.equal(reloads, 1)
  assert.equal(s.getItem(GUEST_KEY), null)
  assert.equal(takeEndedNotice(s), true)
  assert.equal(takeEndedNotice(s), false)
})

test('a refresh that fails without being refused keeps the guest session', () => {
  const s = storage()
  saveGuest(session, s)
  let reloads = 0
  onRefreshError({ refused: false, storage: s, reload: () => { reloads++ } })
  assert.equal(reloads, 0)
  assert.deepEqual(loadGuest(s, NOW), session)
  assert.equal(takeEndedNotice(s), false)
})
