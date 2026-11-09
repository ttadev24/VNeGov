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
import { existsSync, readFileSync } from 'node:fs'
import vm from 'node:vm'

const KC = new URL('../../platform/keycloak/', import.meta.url)
const read = (path) => readFileSync(new URL(path, KC), 'utf8')
// The app image holds only app/, so this repo-level check runs from a checkout (CI, `npm test` in app/) and not inside the image build.
const inCheckout = existsSync(new URL('realm-vnegov.json', KC))
const ROLES = ['citizen', 'mot-cua', 'cong-chuc', 'lanh-dao', 'designer']

// The sign-in page lists the accounts from a script; this keeps that list equal to the users the realm file imports.
for (const [realm, theme] of [['realm-vnegov.json', 'vnegov'], ['realm-dong-nai.json', 'vnegov-dong-nai']]) {
  test(`${realm}: the sign-in theme ${theme} lists exactly the realm's demo accounts`, { skip: !inCheckout }, () => {
    const file = JSON.parse(read(realm).replaceAll('${DEMO_USER_PASSWORD}', 'x'))
    assert.equal(file.loginTheme, theme)
    const sandbox = { window: {} }
    vm.runInNewContext(read(`theme/${theme}/login/resources/js/tai-khoan-du-lieu.js`), sandbox)
    const listed = Array.from(sandbox.window.VNEGOV_ACCOUNTS, (a) => `${a.username}:${a.role}`).sort()
    // A service account (vnegov-guest) is not a person anyone signs in as.
    const imported = file.users.filter((u) => !u.serviceAccountClientId).map((u) => `${u.username}:${u.realmRoles.find((r) => ROLES.includes(r))}`).sort()
    assert.deepEqual(listed, imported)
  })
}

test('the Đồng Nai theme builds on the main one and the main one loads the list before the script', { skip: !inCheckout }, () => {
  assert.match(read('theme/vnegov-dong-nai/login/theme.properties'), /^parent=vnegov$/m)
  assert.match(read('theme/vnegov/login/theme.properties'), /^scripts=js\/tai-khoan-du-lieu\.js js\/tai-khoan\.js$/m)
})
